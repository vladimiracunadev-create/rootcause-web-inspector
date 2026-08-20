# Arquitectura

RootCause Web Inspector son **tres piezas** que se comunican por un único canal
local. La separación no es estética: cada pieza tiene un nivel de privilegio
distinto, y mezclarlas convertiría la herramienta en el problema que dice
diagnosticar.

```mermaid
flowchart LR
    subgraph NAV["🌐 Navegador"]
      C["🧩 Extensión MV3<br/>colectores"]
    end
    subgraph EQ["💻 Tu equipo (127.0.0.1)"]
      S["🖥 Panel local<br/>node:http, cero deps"]
      E["🧠 core/ · motor de reglas<br/>JavaScript puro"]
      H[("🗃 Historial local<br/>JSON Lines")]
    end
    U["👤 Panel en el navegador"]

    C -->|"POST /api/snapshot<br/>(único destino posible)"| S
    S --> E
    E --> V{"Veredicto"}
    V -->|"🟢"| OK["Normal"]
    V -->|"🟡"| W["Advertencia + hallazgos"]
    V -->|"🔴"| CR["Crítico + hallazgos"]
    E --> H
    S -->|"GET /api/status"| U
    E --> X["📤 Export JSON forense<br/>con huella SHA-256"]
```

---

## 1 · `extension/` — el colector

**Privilegio: alto.** Es la única pieza con acceso a `chrome.cookies`,
`chrome.management`, `chrome.downloads` y `chrome.contentSettings`.

| Archivo | Responsabilidad |
|---|---|
| `manifest.json` | Permisos declarados y CSP que limita `connect-src` a loopback |
| `collectors.js` | **Todo** el acceso a `chrome.*`, en un solo archivo auditable |
| `background.js` | Service worker: captura periódica y envío al panel local |
| `popup.js` / `popup.html` | Semáforo en la barra del navegador y ajustes |
| `page_guard_content.js` | Browser Guard: observación **estructural** de la página, en mundo aislado |
| `page_guard_background.js` | Browser Guard: correlación, validación y persistencia mínima |
| `page_guard_engine.js` | **Copia generada** del motor de `core/` — nunca se edita a mano |
| `warning.html` / `warning.js` / `warning.css` | Página interna de evidencia, fuera del alcance de la página analizada |

Dos decisiones de diseño que sostienen el producto:

- **El valor de las cookies nunca se recoge.** Solo sus atributos de seguridad
  (`Secure`, `HttpOnly`, `SameSite`, caducidad). El valor de una cookie *es* la
  credencial; recogerlo convertiría el informe forense en un botín.
- **Un solo destino de red posible.** La URL del panel se construye en una sola
  función (`panelUrl()`), y la CSP de la extensión hace que el navegador
  bloquee físicamente cualquier otro destino. El claim no depende de confiar en
  el código: lo hace cumplir el propio navegador.

## 2 · `core/` — el motor de reglas

**Privilegio: ninguno.** JavaScript puro, sin acceso a red, disco ni APIs del
navegador. Entra un snapshot, sale un veredicto.

| Archivo | Responsabilidad |
|---|---|
| `models.js` | Forma del snapshot y del hallazgo; veredicto y puntaje |
| `config.js` | Umbrales, proveedores de correo, rastreadores conocidos |
| `page_guard_engine.js` | **Fuente canónica** del motor de Browser Guard: señales, pesos, familias, dominios protegidos y normalización estricta |
| `rule_engine.js` | Las 16 familias de regla → [`HEURISTICAS.md`](HEURISTICAS.md) |
| `snapshot_json.js` | Export forense con JSON canónico y huella SHA-256 |
| `demo_snapshot.js` | Datos de ejemplo marcados como `source: 'demo'` |
| `strings/es.js`, `strings/en.js` | Textos; los **ids** de hallazgo son neutrales al idioma |

Por ser puro se prueba entero con `node --test`, sin navegador y sin extensión.
Es el mismo principio del rule engine de la edición Windows (Rust) y de la
Mobile (Dart), portado a la superficie del navegador.

## 3 · `server/` + `web/` — el panel local

**Privilegio: medio.** Escribe en tu carpeta de usuario y sirve el panel.

| Archivo | Responsabilidad |
|---|---|
| `server/server.js` | HTTP con `node:http`, enrutado, estáticos y **guardas de seguridad** |
| `server/cli.js` | Entrada de línea de comandos (`--port`, `--open`, `--check`) |
| `server/history_store.js` | Historial JSON Lines + configuración persistida |
| `server/paths.js` | Dónde viven los datos (fuera del repositorio, en `$HOME`) |
| `web/` | Panel: HTML + CSS + JS sin framework ni bundler |

---

## 4 · RootCause Browser Guard

La capa más nueva, y la única que mira **dentro** de una página. Está partida en
tres piezas con privilegios muy distintos a propósito.

```mermaid
flowchart LR
    subgraph PAG["🌐 Página analizada"]
      CS["page_guard_content.js<br/>mundo AISLADO<br/>solo estructura"]
    end
    subgraph EXT["🧩 Service worker"]
      BG["page_guard_background.js<br/>correlación + validación"]
      EN["page_guard_engine.js<br/>(copia generada)"]
    end
    subgraph EQ["💻 Panel local"]
      CORE["core/page_guard_engine.js<br/>FUENTE CANÓNICA"]
      RE["core/rule_engine.js<br/>recalcula el puntaje"]
    end

    CS -->|"descriptor reducido<br/>SIN la URL real"| BG
    BG -->|"actualHost desde sender.tab.url"| EN
    BG -->|"POST /api/snapshot"| RE
    CORE -.->|"scripts/sync-page-guard.mjs<br/>CI: git diff --exit-code"| EN
    RE --> CORE
```

**Por qué el content script no manda la URL.** Porque la página no es una fuente
fiable sobre su propia identidad. El dominio real lo pone el service worker
desde `sender.tab.url`, que la página no puede falsear. El descriptor que sale
del frame solo lleva booleanos, recuentos acotados, geometría resumida,
hostnames normalizados y un identificador efímero — siete claves, verificadas en
CI contra una lista declarada.

**Por qué el motor está duplicado.** Una extensión MV3 **no puede importar**
módulos fuera de su raíz, y la extensión necesita el mismo motor que el panel
para poder advertir en el acto. La solución no es mantener dos copias a mano:

| Archivo | Papel |
|---|---|
| `core/page_guard_engine.js` | **Fuente canónica.** Aquí se edita |
| `extension/page_guard_engine.js` | **Copia generada.** Nunca se edita |
| `scripts/sync-page-guard.mjs` | Regenera la copia; `--check` falla si divergen |
| CI (`page-guard`) | Regenera y corre `git diff --exit-code` |

Es el mismo principio que ya se aplicaba a los iconos PNG: se versionan, pero se
generan desde código. Y el mismo que se aplica a las capturas de pantalla de la
documentación (`scripts/make-screenshots.mjs`): una imagen en un repositorio de
seguridad es una afirmación sobre el producto, y una afirmación que nadie puede
reproducir vale lo mismo que un rumor.

**Por qué la advertencia no se dibuja en la página.** Porque la página atacante
controla su propio DOM: podría taparla, imitarla o borrarla. El aviso vive en
superficies que controla la extensión — badge por pestaña, título del icono,
popup, notificación (permiso **opcional**) y la página interna `warning.html`.

**Consentimiento.** Browser Guard arranca **desactivado**. Cada content script
pregunta al service worker antes de mirar nada; si la respuesta es `false`, no
instala observadores. Las escuchas de `tabs` y `windows` solo se registran
mientras la protección está activa.

---

## El canal local, y por qué está cerrado

El panel es un servidor HTTP en tu equipo. Eso, hecho sin cuidado, es una
puerta abierta: **cualquier página web que abras puede intentar hablarle a
`127.0.0.1`**. Cuatro guardas lo impiden, y las cuatro tienen test.

| Guarda | Qué ataque corta |
|---|---|
| Bind exclusivo a `127.0.0.1` | Acceso desde la red local o desde internet |
| Validación de la cabecera `Host` | **DNS rebinding** — un dominio que resuelve a `127.0.0.1`. El navegador no deja a la página falsear `Host` |
| Allowlist de `Origin` | Una página web leyendo tu evidencia o inyectando un snapshot falso |
| `normalizeSnapshot()` estricto | Un snapshot manipulado que omite superficies para fingir un verde limpio |

A eso se suma una CSP `default-src 'none'` en cada respuesta: el panel no puede
cargar nada externo aunque alguien lo escribiera en el HTML.

> Lo que **no** hay todavía es un token compartido entre extensión y panel. Con
> las guardas actuales otro programa local con permisos de usuario podría
> hablarle al panel. Está en [`ROADMAP.md`](ROADMAP.md), y se dice aquí en vez
> de dejarlo implícito.

---

## Flujo completo de una captura

1. El service worker de la extensión despierta (manual o por `chrome.alarms`),
   o lo despierta un evento crítico de Browser Guard con debounce.
2. `captureSnapshot()` recorre las **siete** superficies. Cada una devuelve
   `{ available, reason, items }` — si el navegador no deja mirar, se dice. Con
   Browser Guard apagado, `pageThreats` llega como **no disponible** con ese
   motivo, no como una lista vacía.
3. `POST http://127.0.0.1:7317/api/snapshot`.
4. El panel valida `Host` y `Origin`, normaliza y llama a `evaluate()`.
5. El veredicto se guarda en memoria y una entrada compacta va al historial
   (veredicto + hallazgos; **nunca las cookies crudas**).
6. El panel del navegador consulta `/api/status` y lo pinta.

## Una sola fuente de verdad para el front

El panel no reimplementa nada: el servidor sirve `core/` bajo `/core/` y el
front lo importa como módulo ES.

```js
import { findingText, UI } from '/core/strings/es.js';
import { isTrackerDomain, extensionRiskScore } from '/core/rule_engine.js';
```

Sin bundler, sin duplicar la tabla de hallazgos, sin posibilidad de que el
front y el back se desincronicen.

## Dónde vive la evidencia

`~/.rootcause-web/` (configurable con `ROOTCAUSE_WEB_HOME`):

| Archivo | Contenido |
|---|---|
| `history.jsonl` | Una captura por línea: veredicto, puntaje y hallazgos |
| `config.json` | Umbrales del usuario |

Los eventos de Browser Guard **no viven aquí**: viven en el
`chrome.storage.local` de la extensión, con retención de 24 h y un techo de 100
eventos, y se borran desde el popup. Solo llegan al panel cuando se envía un
snapshot.

Fuera del repositorio a propósito: un `git add .` distraído no puede publicar
los dominios y las sesiones de nadie. El `.gitignore` lo cubre igualmente, con
cinturón y tirantes.

## Por qué JSON Lines y no SQLite

La edición Windows usa SQLite porque persiste series temporales densas. Aquí no
hace falta: una captura por vez, apéndice al final del archivo, sin reescribir.
JSON Lines es legible con cualquier editor si un día hay que auditar la
evidencia a mano — y no arrastra una dependencia nativa, que es la regla de la
casa en este repositorio. Detalle en
[`JAVASCRIPT_PARA_ROOTCAUSE.md`](JAVASCRIPT_PARA_ROOTCAUSE.md).
