# 05 · Referencia técnica

← [Índice](README.md)

Catálogo de símbolos del sistema. Todos los nombres son literales y rastreables
con `grep`.

> La especificación de negocio de las 16 reglas (qué mira cada una, con qué
> umbral y qué evidencia adjunta) es
> [`../HEURISTICAS.md`](../HEURISTICAS.md). Este documento cataloga las
> **firmas y contratos** del código.

## Índice

- [Variables de entorno](#variables-de-entorno)
- [Comandos](#comandos)
- [Endpoints de la API HTTP local](#endpoints-de-la-api-http-local)
- [Mensajes de la extensión](#mensajes-de-la-extensión)
- [Códigos y estados de error](#códigos-y-estados-de-error)
- [Tipos de datos](#tipos-de-datos)
- [Constantes por módulo](#constantes-por-módulo)
- [Catálogo de funciones](#catálogo-de-funciones)
- [Los 16 ids de hallazgo](#los-16-ids-de-hallazgo)
- [Las 8 señales de Browser Guard](#las-8-señales-de-browser-guard)
- [Archivos de configuración](#archivos-de-configuración)

---

## Variables de entorno

| Variable | Tipo | Obligatoria | Por defecto | Efecto | Definida en |
|---|---|---|---|---|---|
| `ROOTCAUSE_WEB_HOME` | ruta | No | `join(homedir(), '.rootcause-web')` | Redirige el directorio de datos locales | `server/paths.js` → `dataDir()` |

Es la **única** del producto. No hay variables con secretos porque no hay
secretos. Se usa en `test/server.test.js` y `test/history_store.test.js` para
apuntar a un directorio temporal.

`process.env` también se lee en `server/cli.js` de forma indirecta a través de
`process.platform` (para elegir cómo abrir el navegador) y en
`.github/workflows/release-web.yml` (`GITHUB_REF_NAME`, `RELEASE_VERSION`,
`GH_TOKEN`, `GITHUB_REPOSITORY`) — solo en CI.

## Comandos

### CLI del panel

```text
node server/cli.js [opciones]
```

| Flag | Alias | Argumento | Por defecto | Efecto | Código de salida |
|---|---|---|---|---|---|
| `--port` | `-p` | entero 1-65535 | `7317` | Puerto del panel | `2` si el valor es inválido |
| `--open` | — | — | `false` | Abre el navegador del sistema | — |
| `--no-demo` | — | — | `false` | Arranca sin snapshot de demostración | — |
| `--check` | — | — | `false` | Evalúa la demo, imprime y sale | `0` |
| `--help` | `-h` | — | — | Ayuda | `0` |
| `--version` | `-v` | — | — | Versión | `0` |
| *(desconocido)* | — | — | — | Error en `stderr` | `2` |

Otros códigos de salida: `1` si el puerto está en uso (`EADDRINUSE`).

### Scripts de npm

| Comando | Ejecuta |
|---|---|
| `npm start` | `node server/cli.js` |
| `npm run dev` | `node server/cli.js --open` |
| `npm test` | `node --test` |
| `npm run check` | `node scripts/check-syntax.mjs` |
| `npm run check:local-only` | `node scripts/check-local-only.mjs` |
| `npm run check:page-guard` | `node scripts/check-page-guard-privacy.mjs` |
| `npm run check:sync` | `node scripts/sync-page-guard.mjs --check` |
| `npm run sync:page-guard` | `node scripts/sync-page-guard.mjs` |
| `npm run fixtures` | `node scripts/serve-fixtures.mjs` |
| `npm run ci` | Las 4 puertas + `node --test` |

### Scripts directos

| Comando | Argumentos | Salida | Código de salida |
|---|---|---|---|
| `node scripts/check-syntax.mjs` | — | Nº de archivos revisados | `1` si hay problemas |
| `node scripts/check-local-only.mjs` | — | Lista de garantías comprobadas | `1` si el claim no se sostiene |
| `node scripts/check-page-guard-privacy.mjs` | — | Lista de garantías de privacidad | `1` si la frontera se cruza |
| `node scripts/sync-page-guard.mjs` | `[--check]` | Bytes escritos, o confirmación | `1` si está desincronizado |
| `node scripts/make-icons.mjs` | — | PNG escritos | `1` en error |
| `node scripts/make-screenshots.mjs` | `[--chrome <ruta>]` | Capturas escritas | `1` si falta Chromium o los servidores |
| `node scripts/serve-fixtures.mjs` | `[--port <n>]` | URL de los fixtures | `2` puerto inválido, `1` ocupado |
| `node scripts/docs-to-pdf.mjs` | `[--chrome <ruta>] [--only <patrón>] [--no-mermaid]` | PDF escritos | `1` en error |

## Endpoints de la API HTTP local

Base: `http://127.0.0.1:<puerto>` — por defecto `7317`.

Todas las rutas `/api/` exigen que pasen **las dos guardas**: `Host` de loopback
y `Origin` permitido (o ausente).

| Método | Ruta | Cuerpo | Respuesta OK | Errores | Efectos secundarios |
|---|---|---|---|---|---|
| `GET` | `/api/health` | — | `200 {product, version, hasSnapshot, source}` | — | Ninguno |
| `GET` | `/api/status` | — | `200 {empty:false, version, verdict, score, findings, snapshot, config}` o `200 {empty:true, version}` | — | Ninguno |
| `POST` | `/api/snapshot` | Snapshot JSON (máx. 12 MB) | `201 {verdict, score, findings}` | `400 invalid-json`, `413 payload-too-large` | **Muta el estado en memoria y escribe en `history.jsonl`** |
| `POST` | `/api/demo` | — | `200 {loaded:true, verdict}` | — | Muta el estado en memoria (no persiste) |
| `GET` | `/api/history` | — | `200 {entries: []}` | — | Ninguno |
| `DELETE` | `/api/history` | — | `200 {cleared:true}` | — | **Vacía `history.jsonl`** |
| `GET` | `/api/config` | — | `200 {…15 claves}` | — | Ninguno |
| `PUT` | `/api/config` | JSON de umbrales | `200 {…15 claves resueltas}` | `400 invalid-json` | **Escribe `config.json` y reevalúa la captura en memoria** |
| `GET` | `/api/export` | — | `200` JSON con `Content-Disposition: attachment` | `409 no-snapshot` | Ninguno |
| `OPTIONS` | `/api/*` | — | `204` con cabeceras CORS | `403` si el origen no está permitido | Ninguno |
| *(cualquiera)* | `/api/<otra>` | — | — | `404 {error:'not-found', path}` | Ninguno |

Parámetros de consulta:

| Ruta | Parámetro | Tipo | Por defecto | Efecto |
|---|---|---|---|---|
| `GET /api/history` | `limit` | entero | `0` | `0` o negativo = todas; `>0` = las N más recientes |

Rutas estáticas:

| Patrón | Se sirve desde | Comentario |
|---|---|---|
| `/` | `web/index.html` | — |
| `/<archivo>` | `web/` | — |
| `/core/<archivo>` | `core/` | Permite que el panel importe el **motor real** |

Detalle completo con ejemplos en
[09 · APIs e integraciones](09-apis-and-integrations.md).

## Mensajes de la extensión

Canal: `chrome.runtime.sendMessage`. Todos los manejadores están en
`extension/background.js`.

| `type` | Emisor | Carga | Respuesta |
|---|---|---|---|
| `capture` | popup | — | `{ok, verdict?, findings?, error?}` |
| `get-state` | popup | — | `{settings, lastCapture, lastError}` |
| `set-settings` | popup | `{patch}` | Ajustes resultantes |
| `page-guard/enabled` | content script | — | `{enabled: boolean}` |
| `page-guard/report` | content script | `{descriptor}` | `{enabled, accepted?, level?}` |
| `page-guard/state` | popup, `warning.js` | `{tabId?}` | `{settings, lastEvent, events, notificationsGranted}` |
| `page-guard/set` | popup | `{patch}` | Ajustes resultantes |
| `page-guard/trust` | popup | `{host}` | Ajustes resultantes |
| `page-guard/clear` | popup | — | `{cleared:true}` |
| *(desconocido)* | — | — | `{error:'unknown-message'}` |

Mensaje en sentido inverso (service worker → content script):

| `type` | Carga | Efecto |
|---|---|---|
| `page-guard/state` | `{enabled:false}` | El content script hace `teardown()` |

Valores posibles de `level` en la respuesta a `page-guard/report`:

| Valor | Significado |
|---|---|
| `'none'` | El candidato no superó el umbral |
| `'duplicate'` | Ya se avisó de este mismo candidato en esta pestaña |
| `'throttled'` | Se alcanzó el tope de 3 avisos por pestaña y minuto |
| `'warning'` / `'critical'` | Evento emitido y persistido |

## Códigos y estados de error

### HTTP

| Código | `error` | Cuándo | Dónde |
|---|---|---|---|
| `400` | `invalid-json` | El cuerpo no parsea como JSON | `readBody()` |
| `403` | `host-not-allowed` | Cabecera `Host` no es loopback | `handle()` |
| `403` | `origin-not-allowed` | `Origin` no es el panel ni una extensión | `handle()` |
| `403` | `path-traversal-blocked` | La ruta resuelta sale de la raíz servida | `serveStatic()` |
| `404` | `not-found` | Ruta de API desconocida | `handleApi()` |
| `404` | *(texto plano)* | Estático inexistente | `serveStatic()` |
| `405` | `method-not-allowed` | Método distinto de GET/HEAD en un estático | `handle()` |
| `409` | `no-snapshot` | `GET /api/export` sin captura cargada | `handleApi()` |
| `413` | `payload-too-large` | Cuerpo > `MAX_BODY_BYTES` (12 MB) | `readBody()` |
| `500` | `internal-error` | Excepción no controlada; incluye `detail` | `createServer()` |

### Motivos de superficie no disponible

Cadenas literales que aparecen en `surface.reason`:

| Motivo | Emisor | Significado |
|---|---|---|
| `not-collected` | `emptySnapshot()` | La superficie nunca se rellenó |
| `api-cookies-no-disponible` | `collectCookies()` | Sin `chrome.cookies` |
| `error-cookies: <msg>` | `collectCookies()` | La API lanzó |
| `depende-de-cookies` | `collectMailSessions()` | Las cookies no estaban disponibles |
| `api-management-no-disponible` | `collectExtensions()` | Sin `chrome.management` |
| `error-management: <msg>` | `collectExtensions()` | La API lanzó |
| `api-downloads-no-disponible` | `collectDownloads()` | Sin `chrome.downloads` |
| `error-downloads: <msg>` | `collectDownloads()` | La API lanzó |
| `api-contentsettings-no-disponible-en-este-navegador` | `collectSitePermissions()` | Navegador sin `chrome.contentSettings` |
| `error-contentsettings: <msg>` | `collectSitePermissions()` | La API lanzó |
| `api-scripting-no-disponible` | `collectStorage()` | Sin `chrome.scripting` o `chrome.tabs` |
| `error-storage: <msg>` | `collectStorage()` | La API lanzó |
| `browser-guard-desactivado-por-el-usuario` | `collectPageThreats()` | Estado por defecto |
| `no-disponible-en-esquema-<n>` | `normalizeSnapshot()` | Captura anterior a la existencia de la superficie |
| `solo-origenes-conocidos: …` | `collectSitePermissions()` | **Éxito con límite declarado** |
| `solo-pestanas-abiertas: …` | `collectStorage()` | **Éxito con límite declarado** |
| `solo-eventos-sospechosos: retencion N h, maximo M` | `collectPageThreats()` | **Éxito con límite declarado** |

> Los tres últimos van con `available: true`. Un `reason` no vacío no significa
> fallo: significa que el alcance de la lectura está declarado.

### Mensajes de error de la extensión

| Mensaje | Cuándo |
|---|---|
| `No se pudo leer la superficie del navegador: <msg>` | `captureSnapshot()` lanzó |
| `El panel respondio <status>` | El panel devolvió un código no 2xx |
| `El panel local no responde en 127.0.0.1:<puerto>. Arrancalo con "npm start".` | `fetch` falló — el caso habitual |

## Tipos de datos

### `Snapshot`

```javascript
{
  schema: number,        // 2
  version: string,       // '0.2.0'
  capturedAt: string,    // ISO 8601
  source: string,        // 'extension' | 'demo' | 'unknown'
  browser: Browser,
  cookies:         Surface<Cookie>,
  mailSessions:    Surface<MailSession>,
  extensions:      Surface<ExtensionItem>,
  downloads:       Surface<Download>,
  sitePermissions: Surface<SitePermission>,
  storage:         Surface<StorageOrigin>,
  pageThreats:     Surface<PageThreatEvent>
}
```

### `Surface<T>`

```javascript
{ available: boolean, reason: string, items: T[] }
```

Contrato clave del producto: `available:false` con `reason` **nunca** debe
confundirse con `available:true` con `items: []`.

### `Finding`

```javascript
{
  id: string,        // neutral al idioma
  severity: string,  // 'info' | 'warning' | 'critical'
  surface: string,   // superficie de origen
  subjects: string[],// dominios o nombres implicados
  evidence: object   // datos concretos que sostienen el hallazgo
}
```

Claves habituales de `evidence`: `count`, `detail[]`, `sample[]`, `top[]`,
`threshold*`, `maxScore`, `confidence`, `families[]`, `signals[]`.

### `Browser`

```javascript
{
  name: string, version: string, platform: string, language: string,
  cookiesEnabled: boolean|null,
  doNotTrack: boolean|null,
  thirdPartyCookies: 'allowed' | 'blocked' | 'unknown'
}
```

### `PageThreatEvent`

```javascript
{
  eventId: string, observedAt: string, kind: string,
  actualHost: string, claimedHosts: string[],   // máx. 5
  signals: string[], families: string[],
  score: number,        // 0-100, SIEMPRE recalculado
  confidence: 'low'|'medium'|'high',
  level: 'none'|'warning'|'critical',
  recommendation: 'do-not-enter-credentials',
  imitatedGroup: string|null, lookalikeReason: string|null,
  detector: number, geometry: object, counts: object
}
```

### `Evaluation` — salida de `evaluate()`

```javascript
{ verdict: string, score: number, findings: Finding[], snapshot: Snapshot, config: object }
```

### `ForensicExport`

```javascript
{
  product: 'rootcause-web-inspector', productVersion, schema,
  generatedAt, capturedAt, source,
  verdict, light, score, thresholds, browser,
  findings: [...], surfaces: {...},
  fingerprint: string,                       // SHA-256 hex
  fingerprintAlgorithm: 'sha256-canonical-json'
}
```

### `HistoryEntry`

```javascript
{ id, capturedAt, source, verdict, score, browser, findings: [...], surfaces: {...} }
```

Guarda **veredicto y hallazgos, no el snapshot crudo**: el historial sirve para
ver la evolución, no para acumular cada cookie de cada día.

## Constantes por módulo

### `core/models.js`

| Constante | Valor |
|---|---|
| `SCHEMA_VERSION` | `2` |
| `SCHEMA_VERSION_INITIAL` | `1` |
| `PRODUCT_VERSION` | `'0.2.0'` |
| `SEVERITY` | `{INFO:'info', WARNING:'warning', CRITICAL:'critical'}` |
| `VERDICT` | `{NORMAL:'normal', WARNING:'warning', CRITICAL:'critical'}` |
| `VERDICT_LIGHT` | `{normal:'🟢', warning:'🟡', critical:'🔴'}` |
| `SEVERITY_WEIGHT` *(interna)* | `{info:0, warning:10, critical:30}` |
| `SURFACES` | 7 claves, en orden de presentación |
| `SURFACES_SCHEMA_1` | Las 6 del esquema 1 |

### `core/config.js` — `DEFAULT_CONFIG` (15 claves)

| Clave | Valor | Unidad | Qué decide |
|---|---|---|---|
| `cookieLongLivedDays` | `400` | días | Cookie longeva |
| `cookieThirdPartyWarning` | `150` | cookies | `cookie-tracker` → advertencia |
| `cookieThirdPartyCritical` | `500` | cookies | `cookie-tracker` → crítico |
| `downloadWindowDays` | `30` | días | Ventana de observación de descargas |
| `downloadExecutableCritical` | `5` | archivos | `download-executable` → crítico |
| `extensionRiskWarning` | `40` | 0-100 | Extensión riesgosa |
| `extensionRiskCritical` | `70` | 0-100 | Extensión crítica |
| `storageHeavyMb` | `250` | MB | Origen que guarda mucho |
| `historyLimit` | `500` | capturas | Retención del historial |
| `pageGuardWarningScore` | `50` | 0-100 | Evento → advertencia |
| `pageGuardCriticalScore` | `80` | 0-100 | Evento → crítico |
| `pageGuardMinFamiliesWarning` | `2` | familias | Evidencia independiente mínima para advertir |
| `pageGuardMinFamiliesCritical` | `3` | familias | Evidencia independiente mínima para un crítico |
| `pageGuardRetentionHours` | `24` | horas | Caducidad de un evento |
| `pageGuardMaxEvents` | `100` | eventos | Tope de eventos conservados |

Solo se aceptan **números finitos y no negativos**; cualquier otra cosa se
descarta y se conserva el valor por defecto (`resolveConfig()`).

### `core/config.js` — `RISKY_EXTENSION_PERMISSIONS` (14 permisos)

| Permiso | Peso | | Permiso | Peso |
|---|---|---|---|---|
| `<all_urls>` | 30 | | `nativeMessaging` | 20 |
| `debugger` | 30 | | `history` | 15 |
| `proxy` | 25 | | `management` | 15 |
| `cookies` | 20 | | `downloads` | 10 |
| `webRequest` | 15 | | `clipboardRead` | 10 |
| `webRequestBlocking` | 15 | | `privacy` | 10 |
| `scripting` | 10 | | `tabs` | 5 |

El puntaje se **satura en 100**. Los patrones `*://*/*`, `http://*/*` y
`https://*/*` se tratan como `<all_urls>`.

### `core/page_guard_engine.js`

| Constante | Valor |
|---|---|
| `PAGE_GUARD_DETECTOR_VERSION` | `1` |
| `PAGE_GUARD_KINDS` | `{BROWSER_IN_BROWSER:'browser-in-browser-suspected', LOOKALIKE_DOMAIN:'phishing-lookalike-domain'}` |
| `PAGE_GUARD_RECOMMENDATION` | `'do-not-enter-credentials'` |
| `PAGE_GUARD_THRESHOLDS` | `{warning:50, critical:80, minFamiliesWarning:2, minFamiliesCritical:3}` |
| `PAGE_GUARD_LEVEL` | `{NONE:'none', WARNING:'warning', CRITICAL:'critical'}` |
| `PROTECTED_DOMAIN_GROUPS` | 7 grupos: `google`, `microsoft`, `apple`, `github`, `meta`, `amazon`, `paypal` |
| `PAGE_GUARD_TRUSTED_HOSTS` | 18 hosts de excepción (`github.io`, `googleusercontent.com`, …) |
| `PAGE_GUARD_DESCRIPTOR_KEYS` | 7: `candidateId`, `claimedHosts`, `counts`, `detector`, `features`, `geometry`, `observedAt` |
| `PAGE_GUARD_FEATURE_KEYS` | 12 rasgos booleanos |
| `PAGE_GUARD_COUNT_KEYS` | 2: `candidateNodes`, `sensitiveFields` |
| `PAGE_GUARD_GEOMETRY_KEYS` | 7: `height`, `left`, `top`, `viewportHeight`, `viewportWidth`, `width`, `zIndex` |

`PAGE_GUARD_LIMITS`:

| Límite | Valor |
|---|---|
| `maxClaimedHosts` | 5 |
| `maxHostLength` | 253 |
| `maxSignals` | 8 |
| `maxIdLength` | 64 |
| `maxCount` | 999 |
| `maxPixels` | 100 000 |
| `maxZIndex` | 2 147 483 647 |
| `maxEvents` | 100 |
| `maxHeaderTextChars` | **240** |

### `server/server.js`

| Constante | Valor |
|---|---|
| `MAX_BODY_BYTES` | `12 * 1024 * 1024` (12 MB) |
| `EXTENSION_ORIGIN` | `/^(chrome-extension\|moz-extension\|extension\|safari-web-extension):\/\/[a-z0-9-]+$/i` |
| `MIME` | 9 tipos: `.html`, `.css`, `.js`, `.mjs`, `.json`, `.svg`, `.png`, `.ico`, `.woff2` |

### `extension/background.js`

| Constante | Valor |
|---|---|
| `DEFAULTS.port` | `7317` |
| `DEFAULTS.autoCapture` | `true` |
| `DEFAULTS.intervalMinutes` | `30` |
| `DEFAULTS.downloadWindowDays` | `30` |
| `ALARM` | `'rootcause-auto-capture'` |
| `CAPTURE_DEBOUNCE_MS` | `4000` |

### `extension/page_guard_background.js`

| Constante | Valor |
|---|---|
| `PAGE_GUARD_DEFAULTS.pageGuardEnabled` | **`false`** |
| `PAGE_GUARD_DEFAULTS.pageGuardNotifications` | `false` |
| `PAGE_GUARD_DEFAULTS.pageGuardRetentionHours` | `24` |
| `STORAGE_EVENTS` | `'pageGuardEvents'` |
| `NATIVE_WINDOW_WINDOW_MS` | `8000` |
| `MAX_ALERTS_PER_TAB_PER_MINUTE` | `3` |

### `extension/page_guard_content.js` — `LIMITS`

| Límite | Valor | Para qué |
|---|---|---|
| `debounceMs` | 400 | Barrido normal |
| `fastDebounceMs` | 120 | Tras una acción de autenticación |
| `maxNodesPerPass` | 400 | Presupuesto de nodos |
| `maxCandidates` | 8 | Candidatos por pasada |
| `maxRootsQueued` | 60 | Raíces en cola |
| `maxReportsPerMinute` | 6 | Freno por frame |
| `maxReportsTotal` | 40 | Tras alcanzarlo, `teardown()` |
| `maxHeaderTextChars` | 240 | **Único texto que se lee** |
| `maxClaimedHosts` | 5 | Hosts extraídos |
| `headerMaxHeight` | 72 px | Altura máxima de barra de título |
| `minCandidateWidth` | 260 px | Filtro de candidato |
| `minCandidateHeight` | 160 px | Filtro de candidato |
| `authActionWindowMs` | 5000 | Ventana tras un clic de autenticación |

## Catálogo de funciones

Formato: **firma** · propósito · retorno · efectos · quién la llama · riesgo al
modificar.

### `core/rule_engine.js`

#### `evaluate(rawSnapshot, userConfig?)`

- **Propósito:** punto de entrada del motor. Normaliza, aplica las 9 funciones
  de regla, ordena y resume.
- **Parámetros:** `rawSnapshot: object` (crudo, de cualquier procedencia);
  `userConfig?: object`.
- **Retorna:** `{verdict, score, findings, snapshot, config}`.
- **Excepciones:** ninguna prevista. Un `rawSnapshot` no-objeto produce un
  snapshot vacío, no un error.
- **Efectos secundarios:** ninguno. Función pura.
- **Llamada por:** `server.js` (3 rutas), `cli.js` (`--check`),
  `rule_engine.test.js`, `demo_snapshot.test.js`, `snapshot_json.test.js`.
- **Llama a:** `normalizeSnapshot`, `resolveConfig`, las 9 reglas, `summarize`.
- **Riesgo al modificar:** **alto** — es el contrato de todo el sistema.

```javascript
import { evaluate } from './core/rule_engine.js';
import { demoSnapshot } from './core/demo_snapshot.js';

const result = evaluate(demoSnapshot());
console.error(result.verdict, result.score, result.findings.length);
// → critical 240 15
```

#### `extensionRiskScore(extension)`

- **Propósito:** puntaje 0-100 por permisos concedidos. Mide **capacidad**, no
  comportamiento.
- **Retorna:** `{score: number, matched: string[]}`.
- **Efectos:** ninguno.
- **Llamada por:** `ruleExtensions()`, `web/app.js` (`renderExtensions`), tests.
- **Riesgo:** medio — cambiar los pesos cambia el veredicto de mucha gente.

#### `cleanDomain(domain)` · `domainMatches(domain, suffix)` · `mailProviderFor(domain)` · `isTrackerDomain(domain)` · `fileExtension(filename)` · `isExecutableFile(filename)`

Utilidades puras sin efectos. `domainMatches` acepta el dominio o un
**subdominio**, nunca un sufijo casual: `notgithub.com` no coincide con
`github.com`. `fileExtension` funciona también en rutas Windows
(`C:\…\a.exe` → `exe`).

#### Funciones de regla — `ruleCookies`, `ruleMailSessions`, `ruleExtensions`, `ruleDownloads`, `ruleSitePermissions`, `ruleStorage`, `rulePageThreats`, `ruleBrowserSurface`, `ruleSurfaceAvailability`

Todas comparten firma `(snapshot, cfg, findings) → void` y todas **mutan
`findings`**: es el efecto secundario deliberado del patrón. Todas salen sin
tocar nada si su superficie no está disponible.

### `core/models.js`

| Función | Firma | Retorno | Notas |
|---|---|---|---|
| `compareSeverity` | `(a, b)` | `number` | Negativo, cero o positivo |
| `makeFinding` | `({id, severity, evidence?, subjects?, surface?})` | `Finding` | Sin validación: el llamador es interno |
| `summarize` | `(findings)` | `{verdict, score}` | Veredicto = máximo; puntaje = suma de pesos |
| `emptySnapshot` | `()` | `Snapshot` | Las 7 superficies con `available:false` |
| `normalizeSnapshot` | `(raw)` | `Snapshot` | **No confía en el emisor.** Superficie ausente = no disponible, no vacía |

`normalizeSnapshot` tiene una rama de compatibilidad que merece atención: si
falta `pageThreats` y el snapshot declara un esquema anterior al actual, el
motivo emitido es `no-disponible-en-esquema-<n>` y no `not-collected`. La
diferencia importa: uno dice *«no existía»* y el otro sugeriría *«falló el
colector»*.

### `core/page_guard_engine.js`

#### `evaluatePageGuard(input, options?)`

- **Propósito:** convertir un descriptor normalizado en un evento, o en nada.
- **Parámetros clave:** `input.actualHost` (lo pone el service worker desde
  `sender.tab.url`, **jamás** la página), `input.claimedHosts`,
  `input.features`, `input.noNativePopupObserved`; `options.thresholds`,
  `options.trustedHosts`.
- **Retorna:** evento, o `null` si no hay nada que decir.
- **Efectos:** ninguno. Determinista.
- **Llamada por:** `handlePageGuardReport()`, tests.
- **Riesgo:** **muy alto** — decide si se acusa a una página. Requiere regenerar
  la copia de la extensión tras cualquier cambio.

#### `scorePageGuardSignals(signals, thresholdOverrides?)`

- **Propósito:** puntaje, nivel y confianza **a partir de las señales y de nada
  más**. Es el motivo por el que ningún consumidor confía en el puntaje que le
  llega.
- **Retorna:** `{score, level, confidence, families, signals}`.
- **Llamada por:** `evaluatePageGuard`, `normalizePageThreatEvent`,
  `rulePageThreats`, `web/app.js` (`renderPageThreats`), tests.

#### `analyzeLookalikeHost(host, extraTrusted?)`

- **Propósito:** ¿el host **real** intenta pasar por un dominio protegido?
- **Retorna:** `{signal, group, reason, seen}` o `null`.
- **Nunca** marca un dominio protegido de verdad ni uno de sus subdominios.
- **Cuatro vías de detección**, en orden: homógrafo exacto del esqueleto,
  Punycode con mezcla de alfabetos, marca protegida usada como etiqueta,
  distancia tipográfica.
- `reason` posible: `punycode-homograph`, `confusable-homograph`,
  `mixed-script-brand`, `brand-label-reuse`, `brand-edit-distance`,
  `host-edit-distance`.

#### Otras funciones exportadas

| Función | Firma | Retorno | Nota |
|---|---|---|---|
| `normalizeHostname` | `(raw)` | `string` | `''` si no es plausible. Usa `URL` para IDN → Punycode |
| `hostMatches` | `(host, suffix)` | `boolean` | Igualdad o subdominio |
| `punycodeDecodeLabel` | `(label)` | `string \| null` | RFC 3492, sin dependencias |
| `hasPunycodeLabel` | `(host)` | `boolean` | ¿Alguna etiqueta `xn--`? |
| `toUnicodeHost` | `(host)` | `string` | Forma legible |
| `foldConfusables` | `(text)` | `string` | Esqueleto visual |
| `hasMixedScripts` | `(unicodeHost)` | `boolean` | **Por etiqueta**, no por host |
| `editDistance` | `(a, b, limit=3)` | `number` | Levenshtein acotada |
| `protectedGroupFor` | `(host)` | `object \| null` | — |
| `isTrustedHost` | `(host, extraTrusted=[])` | `boolean` | Lista local + del usuario |
| `isSameSite` | `(a, b)` | `boolean` | **No** usa «las dos últimas etiquetas» |
| `resolvePageGuardThresholds` | `(overrides)` | `object` | Descarta basura |
| `normalizeSignals` | `(signals)` | `string[]` | Solo conocidas, sin repetir, orden estable |
| `normalizePageThreatEvent` | `(raw, options?)` | `object \| null` | **Recalcula siempre el puntaje** |
| `normalizePageThreatEvents` | `(items, options?)` | `object[]` | Acota, deduplica, tope 100 |
| `dedupeKey` | `(event)` | `string` | **Ignora la hora a propósito** |
| `prunePageThreatEvents` | `(events, retentionHours, now?)` | `object[]` | `now` inyectable |

### `core/snapshot_json.js`

| Función | Retorno | Notas |
|---|---|---|
| `canonicalJson(value)` | `string` | Claves ordenadas en profundidad; **el orden de los arrays se respeta** |
| `sha256Hex(text)` | `Promise<string>` | `crypto.subtle` — mismo resultado en Node y en el navegador |
| `buildForensicExport(evaluation, meta?)` | `Promise<object>` | `meta.generatedAt` inyectable para tests deterministas |
| `summarizeSurfaces(snapshot)` | `object` | Recorre `SURFACES`, no una copia |
| `verifyForensicExport(document)` | `Promise<boolean>` | `false` si falta `fingerprint` |

### `server/*`

| Función | Archivo | Retorno | Efectos |
|---|---|---|---|
| `createServer(options?)` | `server.js` | `http.Server` | Crea estado en memoria; si `demo`, evalúa la demo |
| `hostIsLoopback(req)` | `server.js` | `boolean` | Ninguno |
| `originIsAllowed(req)` | `server.js` | `boolean` | Ninguno. **Sin `Origin` se acepta**: ya pasó el filtro de `Host` |
| `dataDir()` | `paths.js` | `string` | Ninguno |
| `ensureDataDir()` | `paths.js` | `string` | **Crea el directorio**; idempotente |
| `toHistoryEntry(evaluation)` | `history_store.js` | `object` | Ninguno |
| `appendHistory(entry, limit?)` | `history_store.js` | `Promise<void>` | **Escribe y recorta** el archivo |
| `readHistory(max?)` | `history_store.js` | `Promise<object[]>` | Ninguno. Descarta líneas corruptas |
| `clearHistory()` | `history_store.js` | `Promise<void>` | **Vacía** el archivo |
| `readConfig()` | `history_store.js` | `Promise<object>` | Ninguno. Cae a defaults si está corrupto |
| `writeConfig(userConfig)` | `history_store.js` | `Promise<object>` | **Escribe** `config.json` |

### `extension/*`

| Función | Archivo | Retorno | Efectos |
|---|---|---|---|
| `captureAndSend()` | `background.js` | `Promise<{ok, verdict?, findings?, error?}>` | **Red** (loopback), `chrome.storage.local`, badge |
| `getSettings()` / `setSettings(patch)` | `background.js` | `Promise<object>` | `setSettings` escribe y resincroniza la alarma |
| `captureSnapshot(options?)` | `collectors.js` | `Promise<Snapshot>` | Lee 6 APIs `chrome.*`; **inyecta `measureStorage` en cada pestaña** |
| `collect*()` | `collectors.js` | `Promise<Surface>` | Lectura; degradan con motivo |
| `validateDescriptor(raw)` | `page_guard_background.js` | `object \| null` | Ninguno |
| `handlePageGuardReport(msg, sender)` | `page_guard_background.js` | `Promise<object>` | **Persiste**, pinta badge, notifica |
| `collectPageThreats()` | `page_guard_background.js` | `Promise<Surface>` | Ninguno |
| `pageGuardState(tabId)` | `page_guard_background.js` | `Promise<object>` | Ninguno |
| `titleFor(event)` | `page_guard_background.js` | `string` | Ninguno. Dice **«posible»**, no «confirmado» |

## Los 16 ids de hallazgo

Ids neutrales al idioma. **Cambiar un texto en `core/strings/` nunca cambia un
export forense.**

| id | Superficie | Severidad | Escala a crítico cuando |
|---|---|---|---|
| `cookie-insecure` | `cookies` | warning → critical | La cookie sin `Secure` es de un proveedor de correo |
| `cookie-tracker` | `cookies` | info → warning → critical | Se superan `cookieThirdPartyWarning` / `Critical` |
| `cookie-longlived` | `cookies` | warning | — |
| `mail-session-open` | `mailSessions` | info | Nunca. Es contexto, no acusación |
| `mail-session-insecure` | `mailSessions` | **critical** | Siempre |
| `extension-risky` | `extensions` | warning → critical | El peor puntaje supera `extensionRiskCritical` |
| `extension-sideloaded` | `extensions` | warning → critical | Alguna sideloaded es además crítica por permisos |
| `download-executable` | `downloads` | warning → critical | Se alcanzan `downloadExecutableCritical` |
| `download-insecure-origin` | `downloads` | warning → critical | Algo de lo bajado por HTTP es ejecutable |
| `site-permission-dangerous` | `sitePermissions` | warning | — |
| `site-permission-notifications` | `sitePermissions` | info | — |
| `storage-heavy-origin` | `storage` | warning | — |
| `browser-surface-exposed` | `browser` | info → warning | `thirdPartyCookies === 'allowed'` |
| `browser-in-browser-suspected` | `pageThreats` | warning → critical | Algún evento del grupo alcanza nivel crítico |
| `phishing-lookalike-domain` | `pageThreats` | warning → critical | Ídem |
| `surface-unavailable` | `browser` | info | Nunca. Marca el diagnóstico como **parcial** |

## Las 8 señales de Browser Guard

| Señal | Peso | Familia | Cuenta como evidencia independiente |
|---|---|---|---|
| `punycode-lookalike` | **50** | `deceptive-hostname` | Sí |
| `claimed-host-mismatch` | **45** | `identity-mismatch` | Sí |
| `typosquat-lookalike` | 35 | `deceptive-hostname` | Sí |
| `sensitive-field-in-overlay` | 25 | `credential-capture` | Sí |
| `fake-address-bar` | 20 | `chrome-mimicry` | Sí |
| `window-chrome-controls` | 10 | `chrome-mimicry` | Sí |
| `centered-high-zindex-overlay` | 10 | `chrome-mimicry` | Sí |
| `no-native-popup-observed` | 5 | `window-correlation` | **No** — familia débil |

El puntaje se satura en 100. Además del puntaje, se exige un **mínimo de
familias independientes**: 2 para advertencia, 3 para crítico. Las tres señales
de `chrome-mimicry` cuentan como **una sola** familia: que una página dibuje una
ventana es *una* observación, no tres pruebas.

Excepción explícita: `punycode-lookalike` puede producir advertencia por sí sola
si alcanza el umbral de puntaje, aunque no haya una segunda familia.

Confianza:

| Confianza | Condición |
|---|---|
| `high` | 3 o más familias independientes, **o** el trío `fake-address-bar` + `claimed-host-mismatch` + `sensitive-field-in-overlay` |
| `medium` | 2 familias |
| `low` | 1 familia |

## Archivos de configuración

| Archivo | Formato | Quién lo escribe | Quién lo lee | Versionado |
|---|---|---|---|---|
| `package.json` | JSON | Persona | npm, CI, `release-web.yml` | Sí |
| `extension/manifest.json` | JSON | Persona | El navegador, `check-local-only.mjs`, `check-page-guard-privacy.mjs` | Sí |
| `~/.rootcause-web/config.json` | JSON | `writeConfig()` | `readConfig()` | **No** (`.gitignore`) |
| `.markdownlint-cli2.jsonc` | JSONC | Persona | markdownlint-cli2 | Sí |
| `.gitattributes` | texto | Persona | git | Sí |
| `.gitignore` | texto | Persona | git | Sí |
| `.claude/launch.json` | JSON | Persona | Entorno de desarrollo | Sí |
| `chrome.storage.local` | Clave-valor del navegador | La extensión | La extensión | No |

Detalle de cada clave en [10 · Configuración](10-configuration.md).

---

← [04 · Mapa del código](04-code-map.md) · [Índice](README.md) · Siguiente → [06 · Explicación profunda del código](06-deep-code-explanation.md)
