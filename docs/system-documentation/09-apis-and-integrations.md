# 09 · APIs e integraciones

← [Índice](README.md)

## Resumen de superficies de API

| API | Tipo | Alcance | Autenticación |
|---|---|---|---|
| **API HTTP del panel** | REST-ish sobre `node:http` | `127.0.0.1` únicamente | Ninguna — control por `Host` y `Origin` |
| **Mensajería de la extensión** | `chrome.runtime.sendMessage` | Interna a la extensión | Comprobación de `sender.id` |
| **APIs `chrome.*` consumidas** | Del navegador | Local | Permisos del manifiesto |
| **Integraciones externas** | — | **Ninguna en tiempo de ejecución** | — |

> **No hay APIs de terceros.** No hay lista de reputación, ni servicio de
> geolocalización, ni telemetría, ni analítica. Ver
> [08 · Flujo de datos](08-data-flow.md#qué-se-envía-a-servicios-externos).

---

## API HTTP del panel local

**Base:** `http://127.0.0.1:<puerto>` — por defecto `7317`.
**Formato:** JSON en petición y respuesta (`application/json; charset=utf-8`).
**Implementación:** `server/server.js` → `handleApi()`.

### Requisitos de acceso

Toda petición a `/api/` debe pasar **dos guardas**:

| Guarda | Requisito | Fallo |
|---|---|---|
| `Host` | Debe ser `127.0.0.1`, `localhost` o `::1` (con o sin puerto, con o sin corchetes) | `403 host-not-allowed` |
| `Origin` | Ausente, un origen loopback, o `chrome-extension://…` / `moz-extension://…` / `extension://…` / `safari-web-extension://…` | `403 origin-not-allowed` |

`Origin` ausente se acepta a propósito: la petición ya pasó el filtro de `Host`
y por tanto solo es alcanzable desde el propio equipo. Una página web siempre
envía `Origin` en una petición cross-origin, de modo que la guarda cubre el caso
que importa.

### Cabeceras de respuesta

Presentes en **todas** las respuestas (`securityHeaders()`):

| Cabecera | Valor |
|---|---|
| `X-Content-Type-Options` | `nosniff` |
| `Referrer-Policy` | `no-referrer` |
| `X-Frame-Options` | `DENY` |
| `Content-Security-Policy` | `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'` |
| `Cache-Control` | `no-store` |

CORS, solo en rutas `/api/` y solo si el origen está permitido:

| Cabecera | Valor |
|---|---|
| `Access-Control-Allow-Origin` | El origen de la petición (reflejado) |
| `Vary` | `Origin` |
| `Access-Control-Allow-Methods` | `GET, POST, PUT, DELETE, OPTIONS` |
| `Access-Control-Allow-Headers` | `Content-Type` |

---

### `GET /api/health`

Comprobación de vida. Es lo que usa el humo de CI.

```bash
curl -s http://127.0.0.1:7317/api/health
```

```json
{
  "product": "rootcause-web-inspector",
  "version": "0.2.0",
  "hasSnapshot": true,
  "source": "demo"
}
```

| Campo | Tipo | Significado |
|---|---|---|
| `product` | `string` | Identificador fijo |
| `version` | `string` | `PRODUCT_VERSION` |
| `hasSnapshot` | `boolean` | ¿Hay una evaluación en memoria? |
| `source` | `string\|null` | `extension`, `demo` o `null` |

---

### `GET /api/status`

El estado completo. Es lo que consume el panel.

```bash
curl -s http://127.0.0.1:7317/api/status
```

Con captura cargada:

```json
{
  "empty": false,
  "version": "0.2.0",
  "verdict": "critical",
  "score": 240,
  "findings": [ { "id": "cookie-insecure", "severity": "critical", "surface": "cookies", "subjects": ["ejemplo.test"], "evidence": { "count": 3 } } ],
  "snapshot": { "schema": 2, "…": "…" },
  "config": { "cookieLongLivedDays": 400, "…": "…" }
}
```

Sin captura:

```json
{ "empty": true, "version": "0.2.0" }
```

> Es la respuesta más pesada de la API: incluye el snapshot completo. En un
> navegador cargado puede rondar 1-2 MB.

---

### `POST /api/snapshot`

Recibe una captura, la evalúa, la deja como estado actual y la persiste.

| Aspecto | Valor |
|---|---|
| Cuerpo | Snapshot JSON |
| Tamaño máximo | **12 MB** (`MAX_BODY_BYTES`) |
| Emisor previsto | La extensión colectora |
| Efectos | Muta `state.evaluation` **y escribe en `history.jsonl`** |

```bash
curl -s -X POST http://127.0.0.1:7317/api/snapshot \
  -H "Content-Type: application/json" \
  -d '{"schema":2,"version":"0.2.0","capturedAt":"2026-08-27T10:00:00.000Z","source":"manual","browser":{"name":"Ejemplo"},"cookies":{"available":true,"reason":"","items":[]}}'
```

`201 Created`:

```json
{ "verdict": "info", "score": 0, "findings": 1 }
```

> El `findings` de la respuesta es un **número**, no la lista. La extensión solo
> necesita el recuento para pintar el popup; el detalle se consulta en el panel.

| Error | Código | Cuerpo |
|---|---|---|
| Cuerpo no parseable | `400` | `{"error":"invalid-json"}` |
| Cuerpo > 12 MB | `413` | `{"error":"payload-too-large","maxBytes":12582912}` |

Un snapshot incompleto **no falla**: `normalizeSnapshot()` marca las superficies
que faltan como no disponibles y `ruleSurfaceAvailability()` lo declara.

---

### `POST /api/demo`

Carga el snapshot de demostración. No persiste en el historial.

```bash
curl -s -X POST http://127.0.0.1:7317/api/demo
```

```json
{ "loaded": true, "verdict": "critical" }
```

---

### `GET /api/history`

| Parámetro | Tipo | Por defecto | Efecto |
|---|---|---|---|
| `limit` | entero | `0` | `0` o negativo devuelve todas; `>0`, las N más recientes |

```bash
curl -s "http://127.0.0.1:7317/api/history?limit=5"
```

```json
{ "entries": [ { "id": "1756200000000-warning", "capturedAt": "2026-08-27T10:00:00.000Z", "source": "extension", "verdict": "warning", "score": 30, "browser": "Chromium", "findings": [], "surfaces": {} } ] }
```

Orden: **de la más reciente a la más antigua**.

---

### `DELETE /api/history`

Borra toda la evidencia local del historial. **Irreversible.**

```bash
curl -s -X DELETE http://127.0.0.1:7317/api/history
```

```json
{ "cleared": true }
```

El panel pide confirmación explícita antes de llamarla.

---

### `GET /api/config` · `PUT /api/config`

```bash
curl -s http://127.0.0.1:7317/api/config
```

Devuelve las 15 claves resueltas.

```bash
curl -s -X PUT http://127.0.0.1:7317/api/config \
  -H "Content-Type: application/json" \
  -d '{"cookieLongLivedDays": 180, "clave-inventada": 99}'
```

La respuesta devuelve las 15 claves; `cookieLongLivedDays` valdrá `180` y
`clave-inventada` **no aparecerá**: `resolveConfig()` recorre las claves de
`DEFAULT_CONFIG`, no las del cuerpo.

Restaurar los valores por defecto:

```bash
curl -s -X PUT http://127.0.0.1:7317/api/config -H "Content-Type: application/json" -d '{}'
```

**Efecto adicional:** si hay una captura en memoria, se **reevalúa** con los
nuevos umbrales sin necesidad de capturar otra vez.

---

### `GET /api/export`

Documento forense como descarga.

```bash
curl -s -OJ http://127.0.0.1:7317/api/export
```

| Cabecera | Valor |
|---|---|
| `Content-Type` | `application/json; charset=utf-8` |
| `Content-Disposition` | `attachment; filename="rootcause-web-<capturedAt con : y . sustituidos por ->.json"` |

Estructura (abreviada, **datos ficticios**):

```json
{
  "product": "rootcause-web-inspector",
  "productVersion": "0.2.0",
  "schema": 2,
  "generatedAt": "2026-08-27T12:00:00.000Z",
  "capturedAt": "2026-08-27T10:00:00.000Z",
  "source": "extension",
  "verdict": "warning",
  "light": "🟡",
  "score": 30,
  "thresholds": { "cookieLongLivedDays": 400 },
  "browser": { "name": "Chromium", "version": "131.0" },
  "findings": [ { "id": "cookie-longlived", "severity": "warning", "surface": "cookies", "subjects": ["ejemplo.test"], "evidence": { "count": 2 } } ],
  "surfaces": { "cookies": { "available": true, "count": 12, "reason": "" } },
  "fingerprint": "…64 caracteres hexadecimales…",
  "fingerprintAlgorithm": "sha256-canonical-json"
}
```

| Error | Código | Cuerpo |
|---|---|---|
| Sin captura cargada | `409` | `{"error":"no-snapshot"}` |

---

### `OPTIONS /api/*` — preflight

Devuelve `204` con las cabeceras CORS si el origen está permitido; `403` sin
cuerpo si no lo está. Test dedicado: *«el preflight de un origen no permitido
tambien se corta»*.

---

### Rutas estáticas

| Ruta | Sirve | Nota |
|---|---|---|
| `GET /` | `web/index.html` | — |
| `GET /<archivo>` | `web/<archivo>` | Con bloqueo de *path traversal* |
| `GET /core/<archivo>` | `core/<archivo>` | Permite que el panel importe el **motor real** |

Métodos distintos de `GET`/`HEAD` en un estático → `405 method-not-allowed`.

### No hay reintentos, límites de tasa ni webhooks

| Mecanismo | Estado |
|---|---|
| Reintentos automáticos | **No existen.** Si el envío falla, se informa al usuario y este decide |
| Límite de tasa | **No en la API HTTP.** Sí en Browser Guard: 3 avisos por pestaña y minuto, 6 informes por frame y minuto, 40 por frame en total |
| Webhooks | **No existen** |
| Paginación | Solo `limit` en `/api/history` |
| Versionado de API | **No hay prefijo de versión.** El versionado va en el esquema del snapshot (`schema: 2`) |

---

## Mensajería interna de la extensión

Canal: `chrome.runtime.sendMessage`. Todos los manejadores en
`extension/background.js`; el listener devuelve `true` para permitir respuesta
asíncrona.

### Del popup al service worker

| `type` | Carga | Respuesta |
|---|---|---|
| `capture` | — | `{ok:true, verdict, findings}` o `{ok:false, error}` |
| `get-state` | — | `{settings, lastCapture, lastError}` |
| `set-settings` | `{patch:{port?, autoCapture?, intervalMinutes?, downloadWindowDays?}}` | Ajustes resultantes |
| `page-guard/state` | `{tabId?}` | `{settings, lastEvent, events, notificationsGranted}` |
| `page-guard/set` | `{patch:{pageGuardEnabled?, pageGuardNotifications?, pageGuardTrustedHosts?, pageGuardRetentionHours?}}` | Ajustes resultantes |
| `page-guard/trust` | `{host}` | Ajustes resultantes |
| `page-guard/clear` | — | `{cleared:true}` |

### Del content script al service worker

| `type` | Carga | Respuesta |
|---|---|---|
| `page-guard/enabled` | — | `{enabled: boolean}` |
| `page-guard/report` | `{descriptor}` | `{enabled, accepted?, level?}` |

Validaciones aplicadas a `page-guard/report`:

1. `sender.id === chrome.runtime.id` — solo content scripts de esta extensión.
2. `sender.tab` existe y `sender.tab.id` es entero.
3. `pageGuardEnabled === true`.
4. `validateDescriptor()` — solo las 7 claves declaradas, con longitudes acotadas.
5. `actualHost` derivado de `sender.tab.url`, **nunca del mensaje**.

### Del service worker al content script

| `type` | Carga | Efecto |
|---|---|---|
| `page-guard/state` | `{enabled:false}` | El content script hace `teardown()` |

Se difunde con `broadcastState()` a todas las pestañas `http(s)` al desactivar la
protección. Si falla (sin permiso de pestañas), el próximo `document_start` ya
preguntará por su cuenta.

---

## APIs del navegador consumidas

| API | Permiso | Dónde | Para qué |
|---|---|---|---|
| `chrome.cookies.getAll` | `cookies` | `collectCookies()` | Atributos de cookies, **nunca el valor** |
| `chrome.management.getAll` | `management` | `collectExtensions()` | Extensiones y sus permisos |
| `chrome.downloads.search` | `downloads` | `collectDownloads()` | Descargas recientes |
| `chrome.contentSettings.<perm>.get` | `contentSettings` | `collectSitePermissions()` | Permisos por origen |
| `chrome.scripting.executeScript` | `scripting` + `<all_urls>` | `collectStorage()` | Inyectar `measureStorage` |
| `chrome.tabs.query` | `tabs` | `collectStorage()`, `knownOrigins()`, `activeTabId()` | Pestañas abiertas |
| `chrome.tabs.get` | `tabs` | `pageGuardState()` | Respaldo por dominio |
| `chrome.tabs.onCreated/onUpdated/onRemoved` | `tabs` | `page_guard_background.js` | Correlación de ventanas |
| `chrome.windows.onCreated` | — | `page_guard_background.js` | Correlación de ventanas |
| `chrome.storage.local` | `storage` | Toda la extensión | Ajustes y eventos |
| `chrome.alarms` | `alarms` | `background.js` | Auto-captura periódica |
| `chrome.action.setBadge*` / `setTitle` | — | `background.js`, `page_guard_background.js` | Semáforo en el icono |
| `chrome.runtime.sendMessage` / `onMessage` | — | Toda la extensión | Mensajería |
| `chrome.permissions.contains` / `request` | — | `popup.js`, `page_guard_background.js` | Permiso opcional |
| `chrome.notifications.create` | `notifications` **(opcional)** | `maybeNotify()` | Aviso del sistema |
| `chrome.privacy.websites.thirdPartyCookiesAllowed` | *(no declarado)* | `collectBrowser()` | Estado de cookies de terceros |

> **Nota sobre `chrome.privacy`:** el permiso `privacy` **no** está declarado en
> el manifiesto. `collectBrowser()` lo intenta dentro de un `try/catch` y, si no
> está disponible, deja `thirdPartyCookies` en `'unknown'` — que es exactamente
> lo que hará en la práctica. Es coherente con el principio de mínimo privilegio:
> se prefiere no saber a pedir un permiso más. Y `ruleBrowserSurface()` no emite
> hallazgo con `'unknown'`, así que no se inventa nada. Registrado como
> observación en [15 · Riesgos](15-risks-and-technical-debt.md).

### Permisos que el producto NO pide, a propósito

| Permiso | Por qué queda fuera |
|---|---|
| `webRequest` / `webRequestBlocking` | Vería el tráfico. Renuncia deliberada; `check-page-guard-privacy.mjs` falla si aparece |
| `declarativeNetRequest` | Ídem |
| `proxy` | Podría redirigir tráfico |
| `debugger` | Control total del navegador |
| `history` | El historial de navegación no entra en el modelo de datos |
| `nativeMessaging` | Comunicación con procesos nativos |
| `clipboardRead` | — |

Los cinco primeros están **verificados en CI**: `check-page-guard-privacy.mjs`
recorre `manifest.permissions` y falla si encuentra `webRequest`,
`webRequestBlocking`, `declarativeNetRequest`, `proxy` o `debugger`.

Y `notifications` está verificado en la dirección contraria: el script falla si
aparece en `permissions` (obligatorio) en vez de en `optional_permissions`.

---

## Integraciones externas

Ninguna en tiempo de ejecución. Las que existen son de desarrollo y
distribución:

### GitHub Actions

| Workflow | Disparador | Jobs |
|---|---|---|
| `ci.yml` | `push`/`pull_request` a `main`, `workflow_dispatch` | `quality` (matriz Node 20/22/24), `local-only`, `page-guard`, `extension` |
| `release-web.yml` | Tag `v*`, `workflow_dispatch` | `release` |
| `deploy-landing.yml` | Cambios en `landing/**`, `workflow_dispatch` | `deploy` |

Acciones de terceros usadas, **todas pinneadas a commit SHA**:

| Acción | SHA | Versión |
|---|---|---|
| `actions/checkout` | `08eba0b27e820071cde6df949e0beb9ba4906955` | v4.3.0 |
| `actions/setup-node` | `820762786026740c76f36085b0efc47a31fe5020` | v7.0.0 |
| `actions/upload-artifact` | `ea165f8d65b6e75b540449e92b4886f43607fa02` | v4.6.2 |
| `actions/configure-pages` | `983d7736d9b0ae728b81ab479565c72886d7745b` | v5.0.0 |
| `actions/upload-pages-artifact` | `56afc609e74202658d3ffba0e8f6dda462b719fa` | v3.0.1 |
| `actions/deploy-pages` | `d6db90164ac5ed86f2b6aed7e0febac5b3c0c03e` | v4.0.5 |

Pinnear a SHA en vez de a tag evita que un tag movido cambie lo que se ejecuta en
CI. Es el estándar de la casa y está documentado en
[`../CI_GITHUB.md`](../CI_GITHUB.md).

**`npm ci` no se usa**, deliberadamente: no hay lockfile que instalar y CI no
toca la red de npm.

### GitHub Pages

Publica `landing/` (2 HTML + 3 assets). No forma parte del producto ejecutable.
URL declarada en `package.json.homepage`:
<https://vladimiracunadev-create.github.io/rootcause-web-inspector/>

`Requiere validación:` este análisis no comprobó que la página esté publicada.

### GitHub Releases

Al empujar un tag `v*`, publica dos ZIP y `SHA256SUMS.txt`, previa verificación
de que el tag coincide con `package.json` **y** con `extension/manifest.json`.

`Requiere validación:` `git tag -l` no devuelve tags en el clon local.

### Herramientas externas opcionales

Solo para generar artefactos de documentación; ninguna es necesaria para
ejecutar el producto:

| Herramienta | Usada por | Si falta |
|---|---|---|
| Chromium (Chrome o Edge) | `make-screenshots.mjs`, `docs-to-pdf.mjs` | Los scripts avisan y salen |
| `mmdc` (mermaid-cli) | `docs-to-pdf.mjs` | Los diagramas se emiten como bloque de código con aviso |

---

← [08 · Flujo de datos](08-data-flow.md) · [Índice](README.md) · Siguiente → [10 · Configuración](10-configuration.md)
