# 11 · Seguridad

← [Índice](README.md)

> La **política** de seguridad y el canal de reporte de vulnerabilidades están en
> [`../../SECURITY.md`](../../SECURITY.md). Este documento es el análisis de la
> superficie: qué controles hay, qué controles faltan y qué no se pudo comprobar.
>
> **Este análisis es estático.** No se realizaron pruebas destructivas, ni
> ataques contra sistemas externos, ni fuzzing.

## Modelo de amenaza

Lo primero es decir contra qué protege el sistema y contra qué no.

| Adversario | ¿Se defiende? | Cómo |
|---|---|---|
| **Una página web abierta en el navegador** | **Sí** — es el adversario principal | Guardas de `Host` y `Origin`, CSP, bind a loopback |
| **Un sitio de phishing con ventana simulada** | Parcialmente | Browser Guard, heurístico y declarado como tal |
| **Un emisor que manda un snapshot manipulado** | **Sí** | Normalización estricta y recálculo de todo puntaje |
| **Una extensión maliciosa ya instalada** | **Se detecta, no se impide** | Puntaje por permisos; RootCause no puede desinstalar |
| **Otro proceso local con los permisos del usuario** | **No** | Limitación conocida y declarada — ver abajo |
| **Quien tiene acceso físico al equipo desbloqueado** | **No** | Fuera de alcance: ya tiene los datos por otras vías |
| **Un atacante de red** | **No aplica** | No hay superficie de red alcanzable |
| **La cadena de suministro de dependencias** | **No aplica** | Cero dependencias |

## Autenticación

**No existe, y es correcto que no exista.** No hay cuentas, contraseñas,
sesiones, tokens ni JWT. El modelo de confianza es: *quien puede ejecutar
procesos en este equipo ya tiene acceso a estos datos por otras vías*.

## Autorización

No hay roles ni permisos de usuario. Lo que sí hay es **control de acceso a la
API local**, cuya función es distinta: impedir que una página web cualquiera
hable con el panel.

### Guarda 1 — bind exclusivo a loopback

```javascript
const HOST = '127.0.0.1';        // server/cli.js
server.listen(args.port, HOST, …);
```

**El host no es configurable a propósito.** Publicar el panel en `0.0.0.0` sería
publicar la evidencia del navegador en la red local.

Verificado en CI: `checkServerBinding()` en `check-local-only.mjs` falla ante
cualquier `'0.0.0.0'` o `'::'` literal en `server/`.

### Guarda 2 — validación de `Host` (defensa contra DNS rebinding)

```javascript
export function hostIsLoopback(req) {
  const raw = req.headers?.host;
  if (!raw) return false;
  const hostname = String(raw).replace(/:\d+$/, '').replace(/^\[|\]$/g, '').toLowerCase();
  return hostname === '127.0.0.1' || hostname === 'localhost' || hostname === '::1';
}
```

**El ataque.** Una página maliciosa puede hacer que su dominio resuelva a
`127.0.0.1`; entonces un `fetch` desde esa página llega a tu servidor local
saltándose la política de mismo origen. **Lo que no puede** es cambiar la
cabecera `Host` que envía el navegador: seguirá diciendo `malicioso.example`.

Nota: se devuelve `false` si **no hay** cabecera `Host` — HTTP/1.1 la exige, y
una petición sin ella es sospechosa.

Cubierto por dos tests de integración contra el servidor real.

### Guarda 3 — allowlist de `Origin`

```javascript
const EXTENSION_ORIGIN = /^(chrome-extension|moz-extension|extension|safari-web-extension):\/\/[a-z0-9-]+$/i;

export function originIsAllowed(req) {
  const origin = req.headers?.origin;
  if (!origin) return true;
  if (EXTENSION_ORIGIN.test(origin)) return true;
  try {
    const url = new URL(origin);
    return url.hostname === '127.0.0.1' || url.hostname === 'localhost' || url.hostname === '[::1]';
  } catch { return false; }
}
```

Solo en rutas `/api/`. Los estáticos no la necesitan: son públicos por
definición dentro del equipo.

**Sobre aceptar `Origin` ausente.** Puede parecer un agujero y no lo es: esa
petición ya pasó el filtro de `Host`, así que solo es alcanzable desde el propio
equipo, y hay emisores legítimos sin `Origin` (`curl`, la propia extensión en
algunos navegadores). Una página web **siempre** envía `Origin` en una petición
cross-origin.

`Requiere validación:` el patrón de extensión acepta **cualquier** id de
extensión, no solo el de RootCause. Una extensión maliciosa ya instalada podría
enviar un snapshot falso al panel. El impacto es acotado —falsearía el propio
diagnóstico del usuario, no exfiltraría nada— y una extensión con esos permisos
tiene problemas mayores. Registrado en
[15 · Riesgos](15-risks-and-technical-debt.md).

### Guarda 4 — cabeceras de seguridad

En **todas** las respuestas:

| Cabecera | Valor | Qué corta |
|---|---|---|
| `Content-Security-Policy` | `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'` | Carga de recursos externos, inyección de `<base>`, envío de formularios a terceros, *clickjacking* |
| `X-Content-Type-Options` | `nosniff` | *MIME sniffing* |
| `X-Frame-Options` | `DENY` | *Clickjacking* (redundante con `frame-ancestors`, deliberado) |
| `Referrer-Policy` | `no-referrer` | Fuga de URL en navegaciones salientes |
| `Cache-Control` | `no-store` | Evidencia cacheada que ya no es actual |

Test: *«toda respuesta lleva CSP y nosniff»*.

## Validación y sanitización de entradas

| Entrada | Validación | Dónde |
|---|---|---|
| Cuerpo HTTP | Tope de 12 MB **contado durante la lectura**, con `req.destroy()` al pasarse | `readBody()` |
| Cuerpo JSON | `JSON.parse` en `try/catch` → `400` | `readBody()` |
| Snapshot | `normalizeSnapshot()` — superficie ausente ≠ vacía; `available` exige `=== true`; `reason` truncado a 200 car. | `core/models.js` |
| Eventos de Browser Guard | `normalizePageThreatEvent()` — tipo, fecha y host obligatorios y válidos; **puntaje recalculado**; enteros acotados | `core/page_guard_engine.js` |
| Configuración | Allowlist de claves + solo números finitos ≥ 0 | `resolveConfig()` |
| Descriptor del content script | `validateDescriptor()` — 7 claves, 12 rasgos booleanos, hosts acotados, `candidateId` con patrón | `page_guard_background.js` |
| Hostnames | `normalizeHostname()` — sin esquema, ruta, puerto ni credenciales; IDN → ASCII vía `URL`; regex de plausibilidad; ≤ 253 car. | `core/page_guard_engine.js` |
| Ruta de estático | `resolve` + comparación con la raíz + `sep` | `serveStatic()` |
| `--port` | Entero 1-65535, si no `exit 2` | `parseArgs()` |
| Salida a la interfaz | **`textContent` siempre**, nunca `innerHTML` | `web/app.js`, `popup.js`, `warning.js` |

### Prevención de inyecciones

| Vector | ¿Aplica? | Defensa |
|---|---|---|
| **SQL injection** | **No aplica** — no hay SQL | — |
| **Command injection** | Superficie mínima | El único `spawn` es `openBrowser()`, con una URL construida a partir de un puerto ya validado como entero |
| **XSS** | **Sí aplica** — se pintan dominios controlados por terceros | `textContent` en las tres superficies de interfaz. Reforzado por CSP `script-src 'self'` |
| **Path traversal** | **Sí aplica** | Comparación de ruta resuelta contra la raíz + separador. Test dedicado |
| **Prototype pollution** | Superficie acotada | `normalizeSnapshot()` y `resolveConfig()` copian por allowlist de claves. `Inferencia basada en el código:` un `__proto__` en el cuerpo no llega a `Object.assign` sobre un objeto sensible |
| **ReDoS** | Superficie acotada | Los regex son simples y las entradas están acotadas (240 car. de texto, hostnames ≤ 253) |
| **DNS rebinding** | **Sí aplica** | Guarda de `Host` |
| **CSRF** | **Sí aplica** | Allowlist de `Origin`; no hay cookies de sesión que un formulario cross-site pudiera reutilizar |
| **Deserialización insegura** | **No aplica** | Solo `JSON.parse`, sin *revivers* |

## Gestión de sesiones

No hay sesiones. No hay cookies emitidas por el panel. No hay tokens.

## Cifrado

| Aspecto | Estado | Comentario |
|---|---|---|
| Tráfico en reposo | **HTTP plano** | El tráfico es loopback: no sale de la máquina. TLS aquí añadiría complejidad de certificados sin ganancia real |
| Datos en disco | **Sin cifrar** | `history.jsonl` y `config.json` en texto plano. `Requiere validación` si el caso de uso exige cifrado en reposo — la mitigación actual es que viven en el perfil del usuario |
| Integridad del export | **SHA-256** | `crypto.subtle`, sobre JSON canónico |
| Firma criptográfica del export | **No existe** | La huella detecta ediciones, **no** demuestra autoría. Quien edite el documento puede recalcular la huella. Es integridad, no no-repudio |

> La distinción del último punto importa y el propio código es honesto al
> respecto: `fingerprintAlgorithm: 'sha256-canonical-json'`, sin pretender ser
> una firma.

## Manejo de secretos

**No hay secretos que manejar.** Ver
[10 · Configuración](10-configuration.md#secretos-detectados) para el resultado
de las dos búsquedas ejecutadas (árbol de trabajo e historial completo de git):
sin hallazgos.

Las dos garantías estructurales:

1. **El valor de las cookies nunca se recoge.** Verificado leyendo
   `collectCookies()`: `c.value` no aparece. El valor de una cookie de sesión
   *es* la credencial que un atacante querría.
2. **`.gitignore` excluye** la evidencia local, los exports, `*.pem` y `*.crx`.

## Registro y auditoría

| Aspecto | Estado |
|---|---|
| Log de aplicación | **No existe.** El servidor solo escribe el banner de arranque y el mensaje de parada |
| Log de acceso HTTP | **No existe.** `Inferencia basada en el código:` deliberado — un log de acceso sería otro archivo con evidencia |
| Registro de errores | Se devuelven al cliente, no se persisten |
| Auditoría de acciones | El historial de capturas es el registro forense del producto |
| Telemetría | **Cero**, verificado en CI |

`Requiere validación:` no hay traza de quién borró el historial ni cuándo. Para
el modelo de un solo usuario en su propio equipo es coherente; para un uso
compartido sería una carencia.

## Protección de datos personales

| Principio | Cómo se cumple |
|---|---|
| **Minimización** | Solo atributos de cookies, nunca valores. Solo el número de claves de `localStorage`, nunca las claves |
| **Limitación de propósito** | Los datos solo se usan para evaluar y mostrar |
| **Limitación de conservación** | 500 capturas de historial, 24 h de eventos de Browser Guard |
| **Consentimiento** | Browser Guard exige activación informada explícita |
| **Localidad** | Nada sale del equipo. Verificado en CI |
| **Derecho al borrado** | Dos botones con confirmación, más desinstalar la extensión |
| **Transparencia** | El popup explica qué se analiza y qué nunca se lee **antes** de poder activarlo |

### La frontera de Browser Guard, comprobada en CI

`scripts/check-page-guard-privacy.mjs` hace cumplir 11 reglas sobre los cinco
archivos de Browser Guard. Su salida, verificada durante este análisis:

```text
  ✔ Frontera de privacidad de Browser Guard, comprobada:
    · 5 archivo(s) de Browser Guard sin APIs prohibidas
    · descriptor limitado a 7 clave(s): candidateId,claimedHosts,counts,detector,features,geometry,observedAt
    · 2 lectura(s) de textContent, todas acotadas y solo para extraer hostnames
    · content script: mundo aislado, document_start, solo http/https, panel local excluido
    · notifications es opcional; sin webRequest, proxy ni debugger
    · sin lectura de campos, sin HTML crudo, sin capturas ni OCR
    · sin listeners de teclado, pegado o entrada, sin FormData
    · sin webRequest y sin un solo destino de red nuevo
```

APIs prohibidas que el script detecta y que tumban el build: `.value`,
`innerHTML`/`outerHTML`/`insertAdjacentHTML`, `document.write`,
`captureVisibleTab`, `getDisplayMedia`, `MediaRecorder`,
`toDataURL`/`getImageData`/`toBlob`, listeners de
`keydown`/`keyup`/`keypress`/`input`/`beforeinput`/`paste`/`cut`/`copy`/`change`
y de composición, `FormData`, `webRequest`/`declarativeNetRequest`, `eval`,
`new Function`, y cualquier sumidero de red.

> **Detalle notable:** el script **elimina los comentarios antes de analizar**,
> con un tokenizador que respeta cadenas y plantillas. Sin ese paso, la cabecera
> del content script —que enumera lo prohibido para que quien la lea sepa dónde
> está la línea— rompería la regla que documenta.

## Superficie de ataque

### Del panel local

| Superficie | Alcanzable desde | Riesgo |
|---|---|---|
| `127.0.0.1:7317` | El propio equipo | **Bajo** con las guardas; **la limitación conocida es que cualquier proceso local puede hablarle** |
| Estáticos de `web/` y `core/` | Ídem | Bajo — código público del repositorio |
| Escritura en `~/.rootcause-web/` | El proceso Node | Bajo |

### De la extensión

| Superficie | Riesgo | Mitigación |
|---|---|---|
| **8 permisos concedidos** | **El más alto del producto** — puede leer cookies, extensiones y descargas | Todo el uso de `chrome.*` está en un solo archivo auditable |
| `<all_urls>` | Alto — permite content script en todo sitio | Mundo aislado, `document_start`, panel local excluido, y **sale sin observar si Guard está apagado** |
| Content script | Alto — se ejecuta en páginas ajenas | 11 reglas de frontera verificadas en CI + presupuesto de trabajo acotado |
| `chrome.scripting.executeScript` | Medio — inyecta en cada pestaña | La función inyectada solo **cuenta** bytes y claves |
| Único destino de red | Bajo | Escrito una sola vez en `panelUrl()`, e impuesto por la CSP del navegador |

### La limitación conocida, dicha por el propio proyecto

La landing del producto la declara sin adornos:

> Hoy no hay token entre la extensión y el panel: otro programa local con tus
> permisos podría hablarle.

Es exacto. `originIsAllowed()` acepta cualquier `chrome-extension://…` y acepta
peticiones sin `Origin`. Un proceso local con los permisos del usuario puede:

- leer el estado y el historial (`GET /api/status`, `GET /api/history`);
- inyectar un snapshot falso (`POST /api/snapshot`);
- borrar el historial (`DELETE /api/history`).

**Impacto real:** un proceso con los permisos del usuario ya puede leer
`~/.rootcause-web/` directamente. La API no le da acceso a nada que no tuviera
ya. Lo que sí añadiría un token compartido es integridad del emisor: hoy nada
demuestra que el snapshot venga de la extensión de RootCause.

Está en el roadmap del proyecto y declarado en la landing y en
[`../POLITICA_DE_PRIVACIDAD_LOCAL.md`](../POLITICA_DE_PRIVACIDAD_LOCAL.md).

## Dependencias vulnerables

**Superficie nula.** Cero dependencias de runtime y de desarrollo, sin lockfile,
sin `node_modules`. Verificado en dos frentes independientes en CI:
`check-local-only.mjs` lee `package.json`, y el job `local-only` ejecuta además
`npm ls --all --json` y falla si el árbol no está vacío.

Las únicas dependencias externas son **seis acciones de GitHub**, todas pinneadas
a commit SHA. Ver [09](09-apis-and-integrations.md#github-actions).

`Requiere validación:` no se ejecutó un escáner de CVE. Con cero dependencias, la
superficie se reduce a Node.js y al navegador, ambos responsabilidad del usuario.

## Carga de archivos

**No hay carga de archivos.** El panel no acepta subidas. La única entrada de
datos estructurados es `POST /api/snapshot`, acotada a 12 MB y validada como
JSON.

## Controles implementados

| # | Control | Verificado por |
|---|---|---|
| 1 | Bind exclusivo a loopback | `check-local-only.mjs` + test |
| 2 | Validación de `Host` (anti DNS rebinding) | 2 tests de integración |
| 3 | Allowlist de `Origin` | 4 tests de integración |
| 4 | CSP `default-src 'none'` y 4 cabeceras más | Test |
| 5 | Bloqueo de *path traversal* | Test |
| 6 | Tope de cuerpo de 12 MB | Código |
| 7 | Cero dependencias | CI, dos frentes |
| 8 | Cero red saliente | `check-local-only.mjs` |
| 9 | CSP de la extensión limitada a loopback | `check-local-only.mjs` |
| 10 | Sin `webRequest`, `proxy` ni `debugger` | `check-page-guard-privacy.mjs` |
| 11 | `notifications` como permiso opcional | `check-page-guard-privacy.mjs` |
| 12 | Content script en mundo aislado, `document_start` | `check-page-guard-privacy.mjs` |
| 13 | Panel local excluido del content script | `check-page-guard-privacy.mjs` |
| 14 | Frontera de privacidad (11 reglas) | `check-page-guard-privacy.mjs` |
| 15 | `textContent` en toda la interfaz | Convención + CSP |
| 16 | Normalización estricta de todo dato externo | 20+ tests |
| 17 | Recálculo de puntaje en tres capas | 3 tests |
| 18 | El valor de las cookies nunca se recoge | Código |
| 19 | Ruta, query y fragmento nunca se persisten | Test |
| 20 | Ids de pestaña nunca se persisten | Test |
| 21 | Huella SHA-256 del export | 3 tests |
| 22 | Consentimiento informado para Browser Guard | Código + test de defecto |
| 23 | Acciones de CI pinneadas a SHA | Los propios workflows |
| 24 | Coherencia de versión en el release | `release-web.yml` |
| 25 | Artefactos generados verificados con `git diff --exit-code` | CI |

## Controles ausentes o no comprobados

| # | Control | Estado | Impacto | Detalle |
|---|---|---|---|---|
| 1 | Token compartido extensión ↔ panel | **Ausente, conocido y declarado** | Medio | Cualquier proceso local puede hablarle a la API |
| 2 | Cifrado en reposo del historial | Ausente | Bajo-medio | Vive en el perfil del usuario |
| 3 | Firma criptográfica del export | Ausente | Bajo | La huella da integridad, no no-repudio |
| 4 | Escritura atómica del historial | Ausente | Bajo | Un corte durante el recorte puede truncar una línea; `readHistory()` la descarta |
| 5 | Bloqueo de archivo para instancias concurrentes | Ausente | Bajo | Dos paneles con el mismo `ROOTCAUSE_WEB_HOME` podrían interferir |
| 6 | Verificación del id de extensión emisora | Ausente | Bajo | Cualquier `chrome-extension://…` es aceptado |
| 7 | Límite de tasa en la API HTTP | Ausente | Muy bajo | Solo alcanzable localmente |
| 8 | Log de auditoría de acciones destructivas | Ausente | Bajo | No hay traza de quién borró el historial |
| 9 | Escaneo de CVE en CI | Ausente | Muy bajo | Cero dependencias |
| 10 | Escaneo de secretos con firma de entropía | Ausente | Muy bajo | Dos búsquedas por patrón ejecutadas, sin hallazgos |
| 11 | Coherencia entre umbrales configurados | Ausente | Muy bajo | Se puede poner crítico por debajo de advertencia |
| 12 | Pruebas en Firefox y Safari | **No comprobado** | Desconocido | `minimum_chrome_version: 114`; el código contempla otros esquemas de extensión |
| 13 | Tasa de falsos positivos en la web real | **No comprobado** | Desconocido | Requiere navegación prolongada |

Cada uno está desarrollado con severidad, probabilidad y recomendación en
[15 · Riesgos y deuda técnica](15-risks-and-technical-debt.md).

## Reporte de vulnerabilidades

Procedimiento en [`../../SECURITY.md`](../../SECURITY.md):

1. **No abrir un issue público** con el detalle del fallo.
2. Usar **GitHub Security Advisories** (`Security → Report a vulnerability`).
3. Incluir versión afectada, navegador, sistema operativo, pasos de reproducción
   e impacto estimado.

Versiones con soporte: `0.2.x`. La serie `0.1.x` está sustituida.

---

← [10 · Configuración](10-configuration.md) · [Índice](README.md) · Siguiente → [12 · Pruebas y calidad](12-testing-and-quality.md)
