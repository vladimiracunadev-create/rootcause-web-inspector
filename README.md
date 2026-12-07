# RootCause Web Inspector

```text
╔═══════════════════════════════════════════════════════════════════════════════════╗
║                                                                                   ║
║  ██████╗  ██████╗  ██████╗ ████████╗ ██████╗  █████╗ ██╗   ██╗███████╗███████╗    ║
║  ██╔══██╗██╔═══██╗██╔═══██╗╚══██╔══╝██╔════╝ ██╔══██╗██║   ██║██╔════╝██╔════╝    ║
║  ██████╔╝██║   ██║██║   ██║   ██║   ██║      ███████║██║   ██║███████╗█████╗      ║
║  ██╔══██╗██║   ██║██║   ██║   ██║   ██║      ██╔══██║██║   ██║╚════██║██╔══╝      ║
║  ██║  ██║╚██████╔╝╚██████╔╝   ██║   ╚██████╗ ██║  ██║╚██████╔╝███████║███████╗    ║
║  ╚═╝  ╚═╝ ╚═════╝  ╚═════╝   ╚═╝    ╚═════╝ ╚═╝  ╚═╝ ╚═════╝╚══════╝╚══════╝      ║
║                                                                                   ║
║                          W E B   I N S P E C T O R                                ║
║              Sensor forense del navegador · Node + JS · v0.2.0                    ║
╚═══════════════════════════════════════════════════════════════════════════════════╝
```

[![CI](https://github.com/vladimiracunadev-create/rootcause-web-inspector/actions/workflows/ci.yml/badge.svg)](https://github.com/vladimiracunadev-create/rootcause-web-inspector/actions/workflows/ci.yml)
[![License: Apache-2.0](https://img.shields.io/badge/License-Apache%202.0-blue.svg)](LICENSE)
[![Node](https://img.shields.io/badge/node-%E2%89%A5%2020.11-green.svg)](docs/REQUIREMENTS.md)
[![Dependencias](https://img.shields.io/badge/dependencias-0-success.svg)](docs/JAVASCRIPT_PARA_ROOTCAUSE.md)
[![Telemetría](https://img.shields.io/badge/telemetr%C3%ADa-cero-success.svg)](docs/POLITICA_DE_PRIVACIDAD_LOCAL.md)
[![Version](https://img.shields.io/badge/version-0.2.0-green.svg)](docs/ROADMAP.md)

🌐 **[Página del producto →](https://vladimiracunadev-create.github.io/rootcause-web-inspector/)**  ·  📘 **[Manual de usuario →](docs/MANUAL_USUARIO.md)** (qué es cada cosa, en claro)

---

**RootCause Web Inspector es el hermano de navegador de
[rootcause-windows-inspector](https://github.com/vladimiracunadev-create/rootcause-windows-inspector)
y [rootcause-mobile-inspector](https://github.com/vladimiracunadev-create/rootcause-mobile-inspector):**
un sensor forense de **la superficie del navegador**, escrito en JavaScript
sobre Node, **sin una sola dependencia**.

Hereda la misma razón de existir: **cualquier distorsión anómala de lo que el
navegador guarda, deja entrar o deja salir —cookies, sesiones de correo,
extensiones, descargas, permisos de sitio, o una página que finge ser una
ventana del navegador— puede ser el primer indicio de que algo está
ocurriendo.** RootCause vigila esas distorsiones de forma agnóstica,
las evalúa con un motor de reglas local y explica el veredicto con evidencia.
Todo se queda en tu equipo: **el panel escucha solo en `127.0.0.1` y no hay una
sola petición saliente.**

> **Diagnóstico primero. Intervención después.**

Es un **sensor de apoyo a la decisión**, no un antivirus: no borra cookies, no
desinstala extensiones y no lee el contenido de tu correo — detecta indicios
(sesiones de correo con cookies inseguras, extensiones que pueden leerlo todo,
ejecutables que entraron por una descarga sin cifrar, sitios con la cámara
concedida) y deja evidencia exportable.

![Panel local de RootCause Web Inspector: semáforo en crítico, siete métricas de superficie y la lista de hallazgos con su evidencia](docs/img/panel-resumen.png)

> 🛡️ **Qué detecta hoy, amenaza por amenaza (con honestidad):** [`docs/DETECCION_AMENAZAS.md`](docs/DETECCION_AMENAZAS.md)

---

## 🆕 v0.2.0 — RootCause Browser Guard

Una capacidad **local y en tiempo real** que detecta:

- ataques **Browser-in-the-Browser**: páginas que dibujan dentro de sí mismas
  algo con forma de ventana real del navegador;
- **barras de direcciones falsas** pintadas dentro de una página;
- la **diferencia** entre el dominio que esa ventana afirma mostrar y el dominio
  real de la pestaña;
- **contraseñas, OTP o datos de pago** dentro de una ventana sospechosa;
- dominios **homógrafos, Punycode** o visualmente parecidos a un proveedor de
  identidad protegido.

![Pestaña «Páginas sospechosas» del panel local: un evento crítico de Browser-in-the-Browser con su dominio real, el dominio que la ventana afirmaba, las señales observadas y el puntaje](docs/img/panel-paginas-sospechosas.png)

> ### ⚠️ Lo que NO es
>
> **No es detección universal de phishing.** Detecta variantes concretas y
> declara cuáles. Un phishing en su propio dominio, sin ventana simulada, **no
> dispara nada**. Una ventana falsa dibujada entera en un `canvas` **puede
> escapar** al detector — y hay un fixture en el repositorio que lo demuestra.
>
> 📐 **El alcance exacto, en una sola página con su árbol de decisión:**
> [`docs/ALCANCE_BROWSER_GUARD.md`](docs/ALCANCE_BROWSER_GUARD.md)

Tres decisiones que lo sostienen:

| Decisión | Por qué |
|---|---|
| **Viene desactivado y exige consentimiento informado** | Es la única capa que analiza la estructura de las páginas que visitas. Apagada, no instala un solo observador |
| **La advertencia no se dibuja dentro de la página** | La página atacante controla su DOM: podría tapar, imitar o borrar el aviso. Va en el badge, el popup y una página interna de la extensión |
| **No bloquea nada** | *Diagnóstico primero, intervención después.* No impide enviar un formulario ni cierra pestañas |

**La frontera de privacidad, dicha con precisión:** Browser Guard analiza
localmente geometría, atributos estructurales, tipos de campo y posibles nombres
de dominio visibles. **Nunca** recoge valores introducidos por el usuario, texto
libre, HTML completo, imágenes, capturas de pantalla ni contenido de correo.
Solo conserva evidencia mínima cuando existe un evento sospechoso.

Y no es una promesa del README —
[`scripts/check-page-guard-privacy.mjs`](scripts/check-page-guard-privacy.mjs)
tumba el build si alguien añade lectura de campos, HTML crudo, capturas,
listeners de teclado o un destino de red.

```bash
node scripts/check-page-guard-privacy.mjs   # córrelo tú mismo
```

---

## ⚡ Inicio rápido

```bash
# 1. Clonar (no hay npm install: cero dependencias)
git clone https://github.com/vladimiracunadev-create/rootcause-web-inspector.git
cd rootcause-web-inspector

# 2. Arrancar el panel local
node server/cli.js --open

# 3. Abre http://127.0.0.1:7317
```

Arranca con un **snapshot de demostración** marcado como tal, para que puedas
evaluar el panel entero antes de instalar nada. Para ver tu estado real, carga
la extensión → [`docs/INSTALACION_EXTENSION.md`](docs/INSTALACION_EXTENSION.md).

```bash
npm run ci        # las tres puertas de calidad + los 160 tests
```

Requisitos completos → [`docs/REQUIREMENTS.md`](docs/REQUIREMENTS.md)

---

## 🔍 Qué problema resuelve

| Pregunta | Cómo RootCause ayuda |
|---|---|
| ¿Tengo el correo abierto en este equipo? | Detecta sesiones vivas por sus cookies — **sin leer un solo mensaje** |
| ¿Alguna de mis sesiones viaja sin cifrar? | Cookies sin `Secure`; **crítico** si son de un proveedor de correo |
| ¿Qué extensión puede leer todas mis páginas y sus cookies? | Puntaje de riesgo 0-100 por permisos concedidos |
| ¿Hay alguna extensión que yo no instalé? | Detecta `sideload` y modo desarrollador |
| ¿Qué ha entrado a mi equipo desde el navegador? | Ejecutables descargados, con origen, fecha y si vinieron por HTTP |
| ¿Qué sitios tienen mi cámara o mi micrófono? | Permisos de sensor concedidos de forma permanente |
| ¿Cuánto me rastrean? | Recuento de cookies de rastreo y de identificadores de más de un año |
| ¿Qué guarda cada sitio en mi disco? | Almacenamiento por origen |
| ¿Esta «ventana de Google» que me pide la contraseña es de verdad? | Browser Guard compara el dominio que la ventana afirma con el real de la pestaña |
| ¿Este dominio se parece sospechosamente al de mi proveedor? | Homógrafos, Punycode y parecidos tipográficos contra una lista local |
| ¿Puedo demostrar cómo estaba todo hoy? | Export JSON forense con huella SHA-256 verificable |

---

## 🧠 Motor de reglas local

```mermaid
flowchart LR
    C["🧩 Extensión MV3<br/>colectores"] -->|"POST 127.0.0.1<br/>(único destino posible)"| S["🖥 Panel local"]
    S --> E["🧠 Motor de reglas<br/>JavaScript puro"]
    E --> V{"Veredicto"}
    V -->|"🟢"| OK["Normal"]
    V -->|"🟡"| W["Advertencia + hallazgos"]
    V -->|"🔴"| CR["Crítico + hallazgos"]
    E --> H[("🗃 Historial local<br/>500 capturas")]
    E --> X["📤 Export JSON forense"]
```

El mismo principio del rule engine de la edición Windows (Rust) y de la Mobile
(Dart), portado a JavaScript puro — 100 % testeable sin navegador y sin
extensión. **Dieciséis familias de regla:**

| Superficie | Reglas |
|---|---|
| 🍪 Cookies | `cookie-insecure` · `cookie-tracker` · `cookie-longlived` |
| 📧 Correo | `mail-session-open` · `mail-session-insecure` |
| 🧩 Extensiones | `extension-risky` · `extension-sideloaded` |
| ⬇️ Descargas | `download-executable` · `download-insecure-origin` |
| 🎛️ Permisos | `site-permission-dangerous` · `site-permission-notifications` |
| 🗃️ Almacenamiento | `storage-heavy-origin` |
| 🌐 Navegador | `browser-surface-exposed` |
| 🛡️ Páginas sospechosas | `browser-in-browser-suspected` · `phishing-lookalike-domain` |
| 🔎 Cobertura | `surface-unavailable` |

> El repositorio decía «doce familias» desde la v0.1.0 mientras
> [`docs/HEURISTICAS.md`](docs/HEURISTICAS.md) numeraba catorce. Corregido: son
> **16**, contadas sobre `core/strings/es.js`.

Cada hallazgo lleva **severidad**, **evidencia concreta** y **recomendación**.
El veredicto global es el máximo de severidad; el puntaje es acumulativo. Los
umbrales son **modificables** desde la pestaña Configuración.

### La regla que audita al propio diagnóstico

`surface-unavailable` es la más importante del conjunto y no detecta ninguna
amenaza: detecta **al propio RootCause diagnosticando a medias**. Si alguna
superficie no se pudo leer, el veredicto se marca como **PARCIAL** y la pestaña
Navegador dice cuál falta y por qué.

Un diagnóstico incompleto presentado como completo es peor que no diagnosticar.

> Especificación exacta de cada regla, con su umbral y su evidencia →
> [`docs/HEURISTICAS.md`](docs/HEURISTICAS.md)

---

## 🔒 «Solo local» es comprobable, no una promesa

El claim central de este producto es que tu evidencia no sale de tu equipo. Un
README no garantiza eso. Lo que sí lo garantiza:

**1 · El navegador lo impide.** La CSP del manifiesto limita `connect-src` de la
extensión a `http://127.0.0.1:*` y `http://localhost:*`. Aunque alguien colara
un `fetch` a un servidor remoto, el navegador lo bloquearía.

**2 · CI tumba el build si eso cambiara.**
[`scripts/check-local-only.mjs`](scripts/check-local-only.mjs) corre en cada
push y en cada PR, y verifica cinco cosas:

- cero dependencias declaradas (runtime **y** desarrollo);
- ninguna llamada de red fuera de loopback;
- ningún recurso remoto en el HTML/CSS del panel ni de la extensión;
- que la CSP de la extensión siga cerrada;
- que el servidor no escuche en `0.0.0.0`.

**3 · Cero dependencias.** Lo que no se instala no se puede comprometer. Los
ataques de cadena de suministro en npm no son hipotéticos, y una herramienta que
te advierte sobre extensiones con permisos amplios no puede arrastrar 300
paquetes transitivos sin contradecirse.

**4 · El valor de las cookies nunca se lee.** Solo sus atributos de seguridad.
El valor *es* la credencial: recogerlo convertiría el informe forense en un
botín.

**5 · La frontera de Browser Guard también es un paso de build.**
[`scripts/check-page-guard-privacy.mjs`](scripts/check-page-guard-privacy.mjs)
falla si algún archivo de Browser Guard usa `.value` de un campo, `innerHTML`,
capturas de pantalla o de pestaña, rasterizado de canvas, listeners de teclado o
pegado, `FormData`, `webRequest`, `eval` o **cualquier** sumidero de red. Y
comprueba que el descriptor que sale de la página se filtre por una lista de
claves declarada, que coincide con la del motor.

Es el mismo principio que sostiene el «cero red» de la edición Mobile (un APK
que no declara el permiso `INTERNET`), aplicado a una superficie distinta.

```bash
node scripts/check-local-only.mjs   # córrelo tú mismo
```

---

## 🛡️ El canal local, cerrado

El panel es un servidor HTTP en tu equipo. Eso, hecho sin cuidado, es una puerta
abierta: **cualquier página web que abras puede intentar hablarle a
`127.0.0.1`.** Cuatro guardas lo impiden, y las cuatro tienen test.

| Guarda | Qué ataque corta |
|---|---|
| Bind exclusivo a `127.0.0.1` | Acceso desde la red local o desde internet |
| Validación de la cabecera `Host` | **DNS rebinding** — el navegador no deja a una web falsear `Host` |
| Allowlist de `Origin` | Una página leyendo tu evidencia o inyectando un snapshot falso |
| Normalización estricta del snapshot | Un emisor que omite superficies para fingir un verde limpio |

Más una CSP `default-src 'none'` en cada respuesta.

> Lo que **no** hay todavía es un token entre extensión y panel: otro programa
> local con tus permisos podría hablarle. Está en el roadmap y se dice aquí, en
> vez de dejarlo implícito. → [`docs/LIMITACIONES.md`](docs/LIMITACIONES.md)

---

## 🗂️ Secciones del panel

| Pestaña | Descripción |
|---|---|
| **Resumen** | Semáforo global + métricas + hallazgos con evidencia y recomendación |
| **Cookies** | Todas, con `Secure`/`HttpOnly`/`SameSite`/caducidad y filtros por tipo |
| **Correo** | Sesiones vivas por proveedor — **sin leer un solo mensaje** |
| **Extensiones** | Puntaje de riesgo 0-100 por permisos, con origen de instalación |
| **Descargas** | Lo que entró al equipo, marcando ejecutables y transporte inseguro |
| **Permisos** | Cámara, micrófono, ubicación y notificaciones concedidos a sitios |
| **Almacenamiento** | Bytes y claves por origen, con proporción visual |
| **Páginas sospechosas** | Eventos de Browser Guard: dominio real vs. reclamado, señales y puntaje **recalculado** |
| **Navegador** | Variables del navegador + **cobertura de la captura** |
| **Historial** | Capturas locales con veredicto y puntaje |
| **Configuración** | Los umbrales que deciden cada severidad, editables |
| **Acerca** | Versión, filosofía y garantías verificables |

Toda captura puede exportarse como **JSON forense** con ids de hallazgo
neutrales al idioma (comparables entre equipos y con las ediciones Windows y
Mobile) y una **huella SHA-256** que detecta cualquier edición posterior.

---

## 📐 Estructura del repositorio

```text
rootcause-web-inspector/
├── package.json          ← versión, scripts, CERO dependencias
├── core/                 ← motor de reglas: JS puro, sin red ni disco
│   ├── models.js         ← forma del snapshot, veredicto y puntaje
│   ├── config.js         ← umbrales, rastreadores y proveedores de correo
│   ├── rule_engine.js    ← las 16 familias de regla
│   ├── page_guard_engine.js ← Browser Guard: FUENTE CANÓNICA del motor
│   ├── snapshot_json.js  ← export forense: JSON canónico + SHA-256
│   ├── demo_snapshot.js  ← datos de ejemplo marcados como `demo`
│   └── strings/          ← textos ES/EN (los ids son neutrales al idioma)
├── server/               ← panel local
│   ├── server.js         ← node:http, enrutado y las cuatro guardas
│   ├── cli.js            ← --port, --open, --no-demo, --check
│   ├── history_store.js  ← historial JSON Lines + configuración
│   └── paths.js          ← los datos viven en $HOME, fuera del repo
├── web/                  ← panel: HTML + CSS + JS, sin framework ni bundler
├── extension/            ← extensión MV3
│   ├── manifest.json     ← permisos + CSP que cierra `connect-src`
│   ├── collectors.js     ← TODO el acceso a chrome.*, en un solo archivo
│   ├── background.js     ← service worker: captura y envío al panel
│   ├── page_guard_content.js    ← Browser Guard: observación estructural
│   ├── page_guard_background.js ← Browser Guard: correlación y persistencia
│   ├── page_guard_engine.js     ← COPIA GENERADA del motor (no editar)
│   ├── warning.*         ← página interna de evidencia
│   └── popup.*           ← semáforo en la barra y ajustes
├── test/                 ← 160 tests con node:test + fixtures manuales
├── scripts/              ← tres puertas de calidad, sincronizador del motor,
│                           generadores de iconos y capturas, servidor de
│                           fixtures, CI local
├── docs/                 ← 21 documentos + capturas generadas desde codigo
├── landing/              ← landing servida por GitHub Pages
└── .github/workflows/    ← ci.yml · deploy-landing.yml · release-web.yml
```

---

## 🚀 Validación automática

- **`ci.yml`** — sintaxis, **160 tests** y humo del CLI y del panel HTTP en una
  matriz de **Node 20, 22 y 24**; el guardián de «solo local»; la frontera de
  privacidad de Browser Guard con su motor sincronizado (`core → extension`
  regenerado y comparado con `git diff --exit-code`); y el empaquetado de la
  extensión verificando que **los iconos versionados coinciden con su
  generador**.
- **`release-web.yml`** — tag `v*` → las puertas de calidad como requisito +
  coherencia de versión (tag = `package.json` = `manifest.json`) + zips +
  `SHA256SUMS.txt` + GitHub Release.
- **`deploy-landing.yml`** — landing en GitHub Pages.
- Actions pinneadas a **commit SHA** y permisos mínimos por workflow.

Réplica local: `./scripts/ci-local.sh` · `.\scripts\ci-local.ps1`

Guía completa → [`docs/CI_GITHUB.md`](docs/CI_GITHUB.md)

---

## 📁 Estado de entrega del repositorio

### ✅ Incluye

- Código fuente completo: núcleo, panel, extensión MV3 y scripts
- **Cero dependencias** de runtime y de desarrollo, verificado en CI
- Motor de reglas con 16 familias + auditoría de la propia cobertura
- **RootCause Browser Guard**: Browser-in-the-Browser, barras falsas y dominios
  homógrafos, con consentimiento informado y frontera de privacidad verificada
- Panel de 12 secciones con tema claro/oscuro y umbrales editables
- Historial local en JSON Lines y export forense con huella SHA-256
- Cuatro guardas de seguridad del canal local, todas con test
- **160 tests** con `node:test`, **tres** puertas de calidad propias y cinco
  fixtures manuales de Browser Guard
- Iconos PNG generados desde código (codificador propio con `node:zlib`)
- Documentación de arquitectura, heurísticas, amenazas, límites y operación
- Landing en GitHub Pages y release automatizado por tag

### ❌ No incluye

- Extensión publicada en la Chrome Web Store (se carga sin empaquetar)
- Soporte de Firefox y Safari → [`docs/ROADMAP.md`](docs/ROADMAP.md)
- Token entre la extensión y el panel → [`docs/LIMITACIONES.md`](docs/LIMITACIONES.md)
- Inspección del tráfico de red — **renuncia deliberada**, ver abajo
- Detección universal de phishing — se detectan **variantes concretas**, y se
  dice cuáles → [`docs/DETECCION_AMENAZAS.md`](docs/DETECCION_AMENAZAS.md)
- Listas de reputación, Safe Browsing, VirusTotal o APIs de IA — todas exigen
  mandar a un tercero lo que estás visitando
- Bloqueo automático de formularios o navegaciones — *diagnóstico primero*
- Cualquier promesa que el navegador no permita cumplir a una extensión

---

## ⚠️ Limitaciones honestas

- **Los permisos de sitio no se pueden enumerar.** `chrome.contentSettings`
  permite preguntar por un origen, no listar los que tienen un permiso. Se
  pregunta por los orígenes conocidos, y la pestaña lo declara.
- **El almacenamiento solo se mide en orígenes con pestaña abierta.** No existe
  API para el resto.
- **El puntaje de una extensión mide capacidad, no comportamiento.** Un 100
  puede ser un gestor de contraseñas legítimo.
- **La lista de rastreadores es corta y verificable**, no exhaustiva. Sirve para
  medir orden de magnitud, no para prometer cobertura.
- **RootCause aparece en su propia lista** de extensiones con su puntaje real.
  Queda fuera de la regla para no generar ruido permanente, y su fila sigue
  visible.
- **Browser Guard es heurístico y se equivoca en los dos sentidos.** Una ventana
  falsa pintada entera en `canvas` puede escapar; un modal legítimo muy elaborado
  puede marcarse. Por eso el veredicto dice *posible*, la evidencia va entera y
  hay un botón para marcar un dominio como confiable.
- **Browser Guard no cubre las páginas internas del navegador** ni los sitios
  donde la extensión no puede inyectarse. Tampoco el propio panel local, que
  está excluido a propósito.

### La renuncia deliberada

Una extensión con `webRequest` podría ver cada petición de tu navegador y
detectar exfiltración en vivo. **No se hace, y no se hará.** Una herramienta de
seguridad que necesita leer todo tu tráfico para protegerte es un objetivo mucho
más valioso que la amenaza de la que te protege — la misma decisión que tomó la
edición Mobile con el permiso `INTERNET`.

Detalle completo → [`docs/LIMITACIONES.md`](docs/LIMITACIONES.md)

---

## 📚 Rutas de lectura

| Perfil | Documento |
|---|---|
| 🧑‍💻 Desarrollador | [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) · [`docs/JAVASCRIPT_PARA_ROOTCAUSE.md`](docs/JAVASCRIPT_PARA_ROOTCAUSE.md) · [`docs/HEURISTICAS.md`](docs/HEURISTICAS.md) · [`docs/TESTING.md`](docs/TESTING.md) · [`docs/COMMANDS.md`](docs/COMMANDS.md) |
| 👤 Usuario final | [`docs/MANUAL_USUARIO.md`](docs/MANUAL_USUARIO.md) · [`docs/INSTALACION_EXTENSION.md`](docs/INSTALACION_EXTENSION.md) · [`docs/OPERACION.md`](docs/OPERACION.md) · [`docs/TROUBLESHOOTING.md`](docs/TROUBLESHOOTING.md) |
| 🛡️ Seguridad | [`docs/ALCANCE_BROWSER_GUARD.md`](docs/ALCANCE_BROWSER_GUARD.md) · [`docs/DETECCION_AMENAZAS.md`](docs/DETECCION_AMENAZAS.md) · [`docs/LIMITACIONES.md`](docs/LIMITACIONES.md) · [`docs/POLITICA_DE_PRIVACIDAD_LOCAL.md`](docs/POLITICA_DE_PRIVACIDAD_LOCAL.md) · [`SECURITY.md`](SECURITY.md) |
| 📋 Release | [`docs/RELEASE_CHECKLIST.md`](docs/RELEASE_CHECKLIST.md) · [`docs/CI_GITHUB.md`](docs/CI_GITHUB.md) · [`CHANGELOG.md`](CHANGELOG.md) · [`docs/ROADMAP.md`](docs/ROADMAP.md) |
| 🧭 Producto | [`docs/CATALOGO_PRODUCTO.md`](docs/CATALOGO_PRODUCTO.md) · [`docs/LICENCIA_Y_DECISION.md`](docs/LICENCIA_Y_DECISION.md) · [`docs/RECLUTADORES.md`](docs/RECLUTADORES.md) |
| 📑 Todo | [`docs/INDEX.md`](docs/INDEX.md) |

---

## 🗂️ Documentación del sistema

Análisis completo del repositorio en 20 documentos: mapa del código, referencia
de símbolos, explicación profunda, trazabilidad y deuda técnica. Complementa a
`docs/` sin duplicarlo — donde un documento previo ya es la fuente canónica, se
enlaza en vez de copiarse.

- [Índice general de documentación](docs/system-documentation/README.md)
- [Descripción general](docs/system-documentation/01-system-overview.md) — incluye *«el sistema explicado para una persona no técnica»*
- [Instalación y ejecución](docs/system-documentation/02-installation-and-execution.md)
- [Arquitectura](docs/system-documentation/03-architecture.md) — 8 diagramas Mermaid
- [Mapa del código](docs/system-documentation/04-code-map.md)
- [Referencia técnica](docs/system-documentation/05-technical-reference.md)
- [Explicación profunda del código](docs/system-documentation/06-deep-code-explanation.md)
- [Persistencia y diccionario de datos](docs/system-documentation/07-database.md)
- [Flujo de datos](docs/system-documentation/08-data-flow.md)
- [APIs e integraciones](docs/system-documentation/09-apis-and-integrations.md)
- [Configuración](docs/system-documentation/10-configuration.md)
- [Seguridad](docs/system-documentation/11-security.md)
- [Pruebas y calidad](docs/system-documentation/12-testing-and-quality.md)
- [Despliegue y operación](docs/system-documentation/13-deployment-and-operations.md)
- [Solución de problemas](docs/system-documentation/14-troubleshooting.md)
- [Riesgos y deuda técnica](docs/system-documentation/15-risks-and-technical-debt.md)
- [Glosario](docs/system-documentation/16-glossary.md)
- [Resumen ejecutivo](docs/system-documentation/17-executive-summary.md)
- [Guía para nuevos desarrolladores](docs/system-documentation/18-new-developer-guide.md)
- [Matriz de trazabilidad](docs/system-documentation/19-traceability-matrix.md)
- [Documentos en PDF](docs/system-documentation/pdf/)

Los PDF se generan desde el Markdown, que es la fuente:

```bash
node scripts/docs-to-pdf.mjs
```

---

## 👥 Familia RootCause

| Edición | Superficie | Stack |
|---|---|---|
| [🖥 Windows Inspector](https://github.com/vladimiracunadev-create/rootcause-windows-inspector) | El sistema operativo | Rust |
| [📱 Mobile Inspector](https://github.com/vladimiracunadev-create/rootcause-mobile-inspector) | Android e iOS | Flutter |
| 🐧 [Linux Inspector](https://github.com/vladimiracunadev-create/rootcause-linux-inspector) *(alfa)* | La estación Linux | Python + Tk, cero deps |
| 🌐 **Web Inspector** | El navegador | Node + JS, cero deps |

**El navegador ve qué entró; el inspector de Windows ve qué pasó después.**
Ninguna edición finge cubrir a la otra → [`docs/CATALOGO_PRODUCTO.md`](docs/CATALOGO_PRODUCTO.md)

---

## 📄 Licencia

Apache 2.0 — ver [`LICENSE`](LICENSE) y [`docs/LICENCIA_Y_DECISION.md`](docs/LICENCIA_Y_DECISION.md).

## ✍️ Autor

Vladimir Acuña · [@vladimiracunadev-create](https://github.com/vladimiracunadev-create)
