# 04 · Mapa completo del código

← [Índice](README.md)

Inventario jerárquico de todo el repositorio. Para cada elemento: ubicación,
responsabilidad, dependencias, quién lo usa, en qué flujo participa, importancia
y estado aparente.

**Leyenda del estado aparente:**

| Estado | Significado |
|---|---|
| 🟢 Activo | Se ejecuta en el flujo normal del producto |
| 🔵 Herramienta | Desarrollo o CI; no se empaqueta en el producto |
| 🟣 Generado | Se versiona pero se produce desde código; no editar a mano |
| 🟡 Sin uso | Existe y es correcto, pero nadie lo importa |
| ⚪ Datos | Fixtures, ejemplos, recursos |

## Árbol de directorios

```text
rootcause-web-inspector/
├── .claude/                    configuración local del entorno de desarrollo
│   └── launch.json             perfil de arranque del panel (puerto 7317)
├── .github/workflows/          3 workflows de CI/CD
│   ├── ci.yml                  4 jobs: quality · local-only · page-guard · extension
│   ├── deploy-landing.yml      publica landing/ en GitHub Pages
│   └── release-web.yml         empaqueta y publica un release al hacer tag v*
├── core/                       ⭐ NÚCLEO PURO — sin red, disco ni chrome.*
│   ├── config.js               umbrales, listas y resolución de configuración
│   ├── demo_snapshot.js        snapshot de demostración marcado como tal
│   ├── models.js               contrato de datos: Snapshot y Finding
│   ├── page_guard_engine.js    ⭐ FUENTE CANÓNICA del motor Browser Guard
│   ├── rule_engine.js          ⭐ las 16 familias de regla
│   ├── snapshot_json.js        export forense canónico con huella SHA-256
│   └── strings/
│       ├── es.js               textos en español (el único que se usa)
│       └── en.js               textos en inglés (sin importadores)
├── docs/                       documentación previa (21 .md) + capturas
│   ├── img/                    5 PNG generados por make-screenshots.mjs
│   └── system-documentation/   ESTA carpeta
├── extension/                  extensión Chrome MV3 — máximo privilegio
│   ├── manifest.json           MV3, 8 permisos + 1 opcional, CSP restrictiva
│   ├── background.js           service worker: captura, envía, badge, alarmas
│   ├── collectors.js           ÚNICO archivo que toca chrome.* para colectar
│   ├── page_guard_background.js  correlación, dominio real, persistencia
│   ├── page_guard_content.js   content script estructural, mundo aislado
│   ├── page_guard_engine.js    COPIA GENERADA de core/page_guard_engine.js
│   ├── popup.html/.js          interfaz del popup
│   ├── warning.html/.js        página interna de evidencia
│   ├── popup.css / warning.css estilos
│   └── icons/                  3 PNG generados por make-icons.mjs
├── landing/                    página de producto (GitHub Pages)
│   ├── index.html
│   ├── privacidad.html
│   └── assets/
├── scripts/                    herramientas de desarrollo y puertas de calidad
│   ├── check-syntax.mjs          puerta 1: sintaxis, JSON, restos de depuración
│   ├── check-local-only.mjs      puerta 2: cero deps, cero red saliente
│   ├── check-page-guard-privacy.mjs  puerta 3: frontera de privacidad
│   ├── sync-page-guard.mjs       genera y verifica la copia del motor
│   ├── make-icons.mjs            genera los PNG de la extensión
│   ├── make-screenshots.mjs      genera las capturas de la documentación
│   ├── serve-fixtures.mjs        servidor de fixtures de Browser Guard
│   ├── docs-to-pdf.mjs           genera los PDF de esta documentación
│   └── ci-local.sh / .ps1        réplica local del job `quality`
├── server/                     panel local — Node, cero dependencias
│   ├── cli.js                  punto de entrada ejecutable (`bin`)
│   ├── server.js               HTTP + las 4 guardas de seguridad
│   ├── history_store.js        historial JSON Lines y configuración
│   └── paths.js                rutas de datos locales
├── test/                       160 tests con node:test
│   ├── *.test.js               6 archivos de prueba
│   └── fixtures/page-guard/    7 fixtures HTML + CSS para prueba manual
├── web/                        panel en el navegador — sin framework
│   ├── index.html              11 secciones
│   ├── app.js                  render completo, todo con textContent
│   ├── styles.css
│   └── assets/favicon.svg
├── CHANGELOG.md · LICENSE · README.md · SECURITY.md · package.json
└── .gitattributes · .gitignore · .markdownlint-cli2.jsonc
```

---

## `core/` — el núcleo puro

Responsabilidad de la carpeta: **convertir un snapshot en un veredicto**. Sin
red, sin disco, sin `chrome.*`, sin reloj propio salvo el que se le inyecta.

### `core/models.js` — 247 líneas · 🟢 Activo · **Importancia: crítica**

| Aspecto | Detalle |
|---|---|
| Responsabilidad | Define la **forma** de un Snapshot y de un Finding. Es el contrato entre las tres piezas |
| Depende de | `core/page_guard_engine.js` (para `normalizePageThreatEvents`) |
| Lo usan | `rule_engine.js`, `snapshot_json.js`, `server/server.js`, `server/cli.js`, `web/app.js`, 4 archivos de test |
| Flujo | Primer paso de `evaluate()`: `normalizeSnapshot()` |
| Riesgo al modificar | **Alto.** Cambiar la forma del snapshot rompe extensión, servidor, panel y export a la vez |

Símbolos exportados:

| Símbolo | Tipo | Responsabilidad |
|---|---|---|
| `SCHEMA_VERSION` | `const` = 2 | Versión del esquema de snapshot |
| `SCHEMA_VERSION_INITIAL` | `const` = 1 | Primer esquema; permite explicar capturas antiguas en vez de romperlas |
| `PRODUCT_VERSION` | `const` = `'0.2.0'` | Versión del producto (fuente de verdad: `package.json`) |
| `SEVERITY` | `const` congelado | `info` · `warning` · `critical` |
| `VERDICT` | `const` congelado | `normal` · `warning` · `critical` |
| `VERDICT_LIGHT` | `const` congelado | Emoji del semáforo por veredicto |
| `SURFACES` | `const` congelado | Las 7 superficies, en orden de presentación |
| `SURFACES_SCHEMA_1` | `const` congelado | Las 6 del esquema 1 |
| `compareSeverity(a,b)` | función | Comparador de severidades |
| `makeFinding(spec)` | función | Fábrica de hallazgo con forma canónica |
| `summarize(findings)` | función | Veredicto (máximo) y puntaje (acumulativo) |
| `emptySnapshot()` | función | Snapshot vacío con las 7 superficies declaradas |
| `normalizeSnapshot(raw)` | función | Normalización defensiva de un snapshot externo |

### `core/config.js` — 201 líneas · 🟢 Activo · **Importancia: alta**

| Aspecto | Detalle |
|---|---|
| Responsabilidad | Todo umbral que decide una severidad. Y ser el **único punto de entrada** a la configuración |
| Depende de | `core/page_guard_engine.js` (importa y reexporta sus tablas) |
| Lo usan | `rule_engine.js`, `server/history_store.js`, tests |
| Riesgo al modificar | Medio. Añadir una clave a `DEFAULT_CONFIG` la expone automáticamente en el panel |

| Símbolo | Tipo | Contenido |
|---|---|---|
| `DEFAULT_CONFIG` | `const` congelado | **15 umbrales** configurables por el usuario |
| `MAIL_PROVIDERS` | `const` congelado | **8 proveedores** de correo web con sus dominios |
| `TRACKER_DOMAINS` | `const` congelado | **25 sufijos** de rastreo conocidos |
| `RISKY_EXTENSION_PERMISSIONS` | `const` congelado | **14 permisos** con su peso (0-100) |
| `DANGEROUS_SITE_PERMISSIONS` | `const` congelado | 4: cámara, micrófono, ubicación, notificaciones |
| `EXECUTABLE_EXTENSIONS` | `const` congelado | **23 extensiones** de archivo que ejecutan código |
| `resolveConfig(userConfig)` | función | Funde con los defaults, descartando basura |
| `pageGuardThresholdsFrom(cfg)` | función | Traduce la config del usuario a umbrales del motor |
| *(reexportados)* | — | `PAGE_GUARD_WEIGHTS`, `PAGE_GUARD_FAMILIES`, `PAGE_GUARD_THRESHOLDS`, `PAGE_GUARD_LIMITS`, `PROTECTED_DOMAIN_GROUPS`, `PAGE_GUARD_TRUSTED_HOSTS` |

### `core/rule_engine.js` — 642 líneas · 🟢 Activo · **Importancia: crítica**

| Aspecto | Detalle |
|---|---|
| Responsabilidad | Las **16 familias de regla** y el evaluador que las recorre |
| Depende de | `models.js`, `config.js`, `page_guard_engine.js` |
| Lo usan | `server/server.js`, `server/cli.js`, `web/app.js` (parcialmente), tests |
| Flujo | Corazón de `POST /api/snapshot`, `POST /api/demo` y `--check` |
| Riesgo al modificar | **Alto.** Un umbral movido cambia el veredicto de todo el mundo |

Utilidades de dominio exportadas (también las usa el panel):

| Función | Responsabilidad |
|---|---|
| `cleanDomain(domain)` | Quita el punto inicial de un dominio de cookie |
| `domainMatches(domain, suffix)` | Igualdad o subdominio, no sufijo casual |
| `mailProviderFor(domain)` | Proveedor de correo al que pertenece un dominio |
| `isTrackerDomain(domain)` | Pertenencia a `TRACKER_DOMAINS` |
| `fileExtension(filename)` | Extensión real, también en rutas Windows |
| `isExecutableFile(filename)` | ¿Ejecuta código al abrirse? |
| `extensionRiskScore(extension)` | Puntaje 0-100 por permisos + lista de coincidencias |
| `evaluate(rawSnapshot, userConfig)` | **Punto de entrada del motor** |

Funciones de regla (internas, invocadas por `RULES[]`):

| Función | Hallazgos que emite | Superficie |
|---|---|---|
| `ruleCookies` | `cookie-insecure`, `cookie-tracker`, `cookie-longlived` | `cookies` |
| `ruleMailSessions` | `mail-session-open`, `mail-session-insecure` | `mailSessions` |
| `ruleExtensions` | `extension-risky`, `extension-sideloaded` | `extensions` |
| `ruleDownloads` | `download-executable`, `download-insecure-origin` | `downloads` |
| `ruleSitePermissions` | `site-permission-dangerous`, `site-permission-notifications` | `sitePermissions` |
| `ruleStorage` | `storage-heavy-origin` | `storage` |
| `rulePageThreats` | `browser-in-browser-suspected`, `phishing-lookalike-domain` | `pageThreats` |
| `ruleBrowserSurface` | `browser-surface-exposed` | `browser` |
| `ruleSurfaceAvailability` | `surface-unavailable` | `browser` |

Helpers internos no exportados: `severityRank`, `countBy`, `topKeys`,
`baseName`, `hostOf`, `originOf`, `mb`, `isLocalDomain`.

### `core/page_guard_engine.js` — 1003 líneas · 🟢 Activo · **Importancia: crítica**

El módulo más grande del proyecto y el más delicado: es el que decide si acusar
a una página.

| Aspecto | Detalle |
|---|---|
| Responsabilidad | Señales, pesos, familias, dominios protegidos, Punycode, confusables, puntaje y normalización estricta |
| Depende de | **Nada.** No importa ni un módulo, a propósito |
| Lo usan | `config.js`, `models.js`, `rule_engine.js`, `web/app.js`, y su copia en `extension/` |
| Riesgo al modificar | **Muy alto.** Y además hay que regenerar la copia: `node scripts/sync-page-guard.mjs` |

Bloques funcionales del archivo, en orden:

| Bloque | Símbolos principales |
|---|---|
| Identidad del detector | `PAGE_GUARD_DETECTOR_VERSION`, `PAGE_GUARD_KINDS`, `PAGE_GUARD_RECOMMENDATION` |
| Señales y pesos | `PAGE_GUARD_WEIGHTS` (8 señales), `PAGE_GUARD_FAMILIES` (5 familias), `PAGE_GUARD_SIGNALS` |
| Umbrales y niveles | `PAGE_GUARD_THRESHOLDS`, `PAGE_GUARD_LEVEL` |
| Dominios protegidos | `PROTECTED_DOMAIN_GROUPS` (7 grupos), `PAGE_GUARD_TRUSTED_HOSTS` (18 hosts) |
| Frontera de privacidad | `PAGE_GUARD_DESCRIPTOR_KEYS` (7), `PAGE_GUARD_FEATURE_KEYS` (12), `PAGE_GUARD_COUNT_KEYS` (2), `PAGE_GUARD_GEOMETRY_KEYS` (7), `PAGE_GUARD_LIMITS` |
| Hostnames | `normalizeHostname`, `hostMatches`, `labelsOf`, `wordsOf` |
| Punycode (RFC 3492) | `punycodeDecodeLabel`, `hasPunycodeLabel`, `toUnicodeHost`, `punyAdapt`, `punyDigit` |
| Confusables | `foldConfusables`, `hasMixedScripts`, `editDistance`, `scriptsOf` |
| Análisis de dominio | `protectedGroupFor`, `isTrustedHost`, `isSameSite`, `analyzeLookalikeHost` |
| Puntaje | `resolvePageGuardThresholds`, `normalizeSignals`, `scorePageGuardSignals` |
| Evaluación | `evaluatePageGuard` |
| Normalización estricta | `normalizePageThreatEvent`, `normalizePageThreatEvents`, `dedupeKey`, `prunePageThreatEvents` |

### `core/snapshot_json.js` — 112 líneas · 🟢 Activo · **Importancia: alta**

| Aspecto | Detalle |
|---|---|
| Responsabilidad | Documento forense: JSON canónico + huella SHA-256 verificable |
| Depende de | `models.js` |
| Lo usan | `server/server.js` (`GET /api/export`), `server/history_store.js`, tests |
| Riesgo al modificar | Alto: cambiar el orden o el contenido del cuerpo invalida las huellas ya emitidas |

| Función | Responsabilidad |
|---|---|
| `canonicalJson(value)` | Serializa con todas las claves ordenadas alfabéticamente, en profundidad |
| `sha256Hex(text)` | Digest hexadecimal vía `crypto.subtle` |
| `buildForensicExport(evaluation, meta)` | Construye el documento con `fingerprint` incluido |
| `summarizeSurfaces(snapshot)` | Recuento por superficie con `available` y `reason` |
| `verifyForensicExport(document)` | Recalcula la huella y compara |

### `core/demo_snapshot.js` — 206 líneas · ⚪ Datos · **Importancia: media**

| Aspecto | Detalle |
|---|---|
| Responsabilidad | Snapshot de ejemplo que ejercita las reglas, **siempre marcado `source: 'demo'`** |
| Depende de | Nada |
| Lo usan | `server/server.js`, `server/cli.js`, tests |
| Riesgo al modificar | Bajo, con una excepción: si dejara de estar marcado como demo sería un dato falso presentado como real. Hay un test que lo blinda |

`demoSnapshot(now = Date.now())` acepta el instante como parámetro para que las
descargas caigan siempre dentro de la ventana de observación y el resultado sea
reproducible cualquier día.

### `core/strings/es.js` — 197 líneas · 🟢 Activo

| Aspecto | Detalle |
|---|---|
| Responsabilidad | Traduce los ids neutrales al idioma. **Cambiar un texto aquí nunca cambia un export forense** |
| Lo usan | `server/cli.js`, `web/app.js` |
| Exporta | `LOCALE`, `UI`, `PAGE_GUARD`, `FINDINGS` (16 entradas), `findingText(id)` |

### `core/strings/en.js` — 195 líneas · 🟡 **Sin uso**

Existe, es correcto y está completo, pero **ningún archivo lo importa**.
Verificado: `grep -rn "strings/en" --include=*.js .` no devuelve resultados fuera
del propio archivo. No hay mecanismo de selección de idioma. Registrado como
hallazgo en [15 · Riesgos y deuda técnica](15-risks-and-technical-debt.md).

---

## `server/` — panel local

### `server/paths.js` — 43 líneas · 🟢 Activo

| Aspecto | Detalle |
|---|---|
| Responsabilidad | Dónde viven los datos locales. **Fuera del repositorio**, para que un `git add .` distraído no publique la evidencia de nadie |
| Depende de | `node:os`, `node:path`, `node:url`, `node:fs` |
| Lo usan | `server/server.js`, `server/history_store.js` |
| Exporta | `REPO_ROOT`, `WEB_ROOT`, `dataDir()`, `historyFile()`, `configFile()`, `ensureDataDir()` |

### `server/history_store.js` — 112 líneas · 🟢 Activo

| Aspecto | Detalle |
|---|---|
| Responsabilidad | Historial en JSON Lines y configuración del usuario |
| Depende de | `node:fs/promises`, `node:fs`, `paths.js`, `core/config.js`, `core/snapshot_json.js` |
| Lo usa | `server/server.js` |
| Riesgo al modificar | Medio: `enforceLimit()` reescribe el archivo completo |
| Exporta | `toHistoryEntry`, `appendHistory`, `readHistory`, `clearHistory`, `readConfig`, `writeConfig` |

### `server/server.js` — 399 líneas · 🟢 Activo · **Importancia: crítica**

| Aspecto | Detalle |
|---|---|
| Responsabilidad | Servidor HTTP, 8 rutas de API, estáticos y las **4 guardas de seguridad** |
| Depende de | `node:http`, `node:fs/promises`, `node:path`, `core/rule_engine.js`, `core/demo_snapshot.js`, `core/snapshot_json.js`, `core/models.js`, `paths.js`, `history_store.js` |
| Lo usan | `server/cli.js`, `test/server.test.js` |
| Riesgo al modificar | **Muy alto**: es la única barrera entre la evidencia y cualquier página web abierta |

| Símbolo | Visibilidad | Responsabilidad |
|---|---|---|
| `createServer(options)` | export | Crea el servidor con estado en memoria |
| `hostIsLoopback(req)` | export | Defensa contra DNS rebinding |
| `originIsAllowed(req)` | export | Allowlist de origen |
| `handle` | interno | Enrutado y orden de guardas |
| `handleApi` | interno | Las 8 rutas de `/api/` |
| `serveStatic` | interno | `web/` en la raíz, `core/` bajo `/core/`, con bloqueo de *path traversal* |
| `applyCors`, `handlePreflight`, `securityHeaders` | internos | Cabeceras |
| `sendJson`, `readBody` | internos | Utilidades de respuesta y de cuerpo con tope de 12 MB |
| `MIME`, `MAX_BODY_BYTES`, `EXTENSION_ORIGIN` | constantes | Tabla MIME, 12 MB, patrón de origen de extensión |

### `server/cli.js` — 147 líneas · 🟢 Activo

| Aspecto | Detalle |
|---|---|
| Responsabilidad | Punto de entrada ejecutable (`bin.rootcause-web`). Parseo de argumentos, arranque, señales |
| Depende de | `node:child_process`, `server.js`, `core/rule_engine.js`, `core/demo_snapshot.js`, `core/models.js`, `core/strings/es.js` |
| Riesgo al modificar | Medio. `const HOST = '127.0.0.1'` **no debe hacerse configurable** |
| Funciones internas | `parseArgs`, `printHelp`, `printEvaluation`, `openBrowser` |

---

## `extension/` — extensión MV3

### `extension/manifest.json` · 🟢 Activo · **Importancia: crítica**

| Sección | Valor | Comentario |
|---|---|---|
| `manifest_version` | 3 | Service worker, no *background page* |
| `minimum_chrome_version` | `114` | Chromium moderno |
| `permissions` | `cookies`, `management`, `downloads`, `storage`, `contentSettings`, `tabs`, `scripting`, `alarms` | 8. **No** pide `webRequest`, `proxy` ni `debugger` |
| `optional_permissions` | `notifications` | Opcional a propósito: mejora el aviso, no lo habilita |
| `host_permissions` | `http://127.0.0.1/*`, `http://localhost/*`, `<all_urls>` | `<all_urls>` es necesario para el content script y para medir almacenamiento |
| `content_scripts` | `page_guard_content.js`, `document_start`, `all_frames`, mundo `ISOLATED` | Excluye `127.0.0.1` y `localhost` |
| `content_security_policy` | `connect-src http://127.0.0.1:* http://localhost:*` | **El navegador impide físicamente cualquier otro destino** |

### `extension/background.js` — 208 líneas · 🟢 Activo

| Aspecto | Detalle |
|---|---|
| Responsabilidad | Service worker: captura, envío al panel, badge, alarmas y enrutado de mensajes del popup |
| Depende de | `collectors.js`, `page_guard_background.js`, `page_guard_engine.js` |
| Riesgo al modificar | Alto: contiene el **único destino de red del producto**, escrito una sola vez en `panelUrl()` |
| Símbolos | `DEFAULTS`, `ALARM`, `getSettings`, `setSettings`, `panelUrl`, `captureAndSend`, `fail`, `paintBadge`, `syncAlarm`, `scheduleCapture` |

Mensajes que atiende: `capture`, `get-state`, `set-settings`,
`page-guard/enabled`, `page-guard/report`, `page-guard/state`, `page-guard/set`,
`page-guard/trust`, `page-guard/clear`.

### `extension/collectors.js` — 357 líneas · 🟢 Activo · **Importancia: crítica**

| Aspecto | Detalle |
|---|---|
| Responsabilidad | **Único lugar del proyecto que toca `chrome.*` para colectar.** Así la superficie de permisos usada de verdad se lee en un solo archivo |
| Depende de | `page_guard_background.js` (`collectPageThreats`) |
| Lo usa | `background.js` |
| Riesgo al modificar | Alto: aquí se decide qué se recoge y qué no. El valor de las cookies **nunca** se recoge |

| Función | Superficie | Límite honesto declarado |
|---|---|---|
| `collectCookies()` | `cookies` | Solo atributos, nunca el valor |
| `collectMailSessions(cookiesSurface)` | `mailSessions` | Derivada de cookies; no abre pestañas ni ve un mensaje |
| `collectExtensions()` | `extensions` | Se incluye a sí misma con `isSelf` |
| `collectDownloads(windowDays)` | `downloads` | Máximo 300 resultados |
| `collectSitePermissions(origins)` | `sitePermissions` | `solo-origenes-conocidos`: el navegador no permite enumerar |
| `collectStorage()` | `storage` | `solo-pestanas-abiertas` |
| `collectBrowser()` | `browser` | `thirdPartyCookies` queda en `unknown` sin permiso `privacy` |
| `knownOrigins(cookiesSurface)` | — | Cookies + pestañas abiertas |
| `captureSnapshot(options)` | todas | Ensambla el snapshot completo |
| `measureStorage()` | — | Se **inyecta en la página**; solo cuenta, no lee claves |

### `extension/page_guard_background.js` — 516 líneas · 🟢 Activo · **Importancia: crítica**

| Aspecto | Detalle |
|---|---|
| Responsabilidad | Poner lo que la página no puede falsear: dominio real, correlación de ventanas, validación estricta, estado por pestaña |
| Depende de | `page_guard_engine.js` |
| Lo usan | `background.js`, `collectors.js`, `test/page_guard_background.test.js` |
| Riesgo al modificar | **Muy alto.** Aquí vive la garantía de que la página no declara su propio origen |

| Símbolo | Responsabilidad |
|---|---|
| `PAGE_GUARD_DEFAULTS` | Ajustes; `pageGuardEnabled` arranca en `false` |
| `getPageGuardSettings` / `setPageGuardSettings` | Lectura y escritura validadas |
| `trustHost(host)` | Añade un dominio a la lista local de confianza y borra sus eventos |
| `syncPageGuardListeners(settings)` | Interruptor real de la observación; simétrico e idempotente |
| `validateDescriptor(raw)` | Descarta toda clave desconocida y acota longitudes |
| `handlePageGuardReport(message, sender)` | Flujo completo de un aviso |
| `readEvents` / `clearEvents` / `persistEvent` / `removeEventsForHost` | Persistencia mínima |
| `collectPageThreats()` | Superficie `pageThreats` del snapshot |
| `paintTabBadge` / `clearBadge` / `titleFor` / `maybeNotify` | Superficies de aviso, todas fuera de la página |
| `pageGuardState(tabId)` | Estado para el popup y `warning.html` |
| `memory` | Estado en memoria. **Nada indexado por pestaña se persiste** |

### `extension/page_guard_content.js` — 569 líneas · 🟢 Activo · **Importancia: crítica**

| Aspecto | Detalle |
|---|---|
| Responsabilidad | Observar **estructura** del DOM y emitir un descriptor sin una línea de texto libre |
| Depende de | Nada. **No es un módulo ES a propósito**: `content_scripts` de MV3 no acepta `import` |
| Riesgo al modificar | **Máximo del proyecto.** Es el único código que se ejecuta dentro de páginas ajenas. `check-page-guard-privacy.mjs` tumba el build si cruza la frontera |

Estructura interna (todo dentro de una IIFE):

| Bloque | Elementos |
|---|---|
| Frontera declarada | `DESCRIPTOR_KEYS` (debe coincidir con la del motor) |
| Presupuesto | `LIMITS` — 13 topes de trabajo |
| Selectores | `AUTH_ACTION_SELECTOR`, `WINDOW_CONTROL_SELECTOR`, `CONTROL_GLYPHS`, `PASSWORD_SELECTOR`, `OTP_SELECTOR`, `PAYMENT_SELECTOR`, `HOST_RE` |
| Ciclo de vida | `start`, `install`, `teardown`, `listenForStateChanges` |
| Disparadores | `onPossibleAuthAction`, `onVisibilityChange`, `onMutations`, `schedule` |
| Barrido | `scan`, `collectCandidates`, `withSelf`, `isFloating`, `zIndexOf` |
| Descriptor | `describe`, `pick`, `isCentered`, `isPopupSized`, `findHeaderStrip`, `extractHosts`, `hasWindowControls`, `headerIsPainted`, `countSensitiveFields`, `candidateIdFor` |
| Envío | `report` |

### `extension/page_guard_engine.js` — 1018 líneas · 🟣 **Generado**

Copia exacta de `core/page_guard_engine.js` con una cabecera de 15 líneas que
avisa de que no debe editarse. Producida por `scripts/sync-page-guard.mjs`,
verificada en CI con `git diff --exit-code`.

### `extension/popup.js` — 206 líneas · 🟢 Activo

| Aspecto | Detalle |
|---|---|
| Responsabilidad | Interfaz del popup. **No colecta ni envía nada por su cuenta**: le pide al service worker que lo haga |
| Riesgo al modificar | Medio. Regla dura: todo dato observado se pinta con `textContent` |
| Funciones | `send`, `paint`, `activeTabId`, `paintGuard`, `refreshGuard`, `refresh` |

### `extension/warning.js` — 106 líneas · 🟢 Activo

Página interna de evidencia. Existe **porque la página sospechosa no puede tocar
nada de aquí**: dibujar la advertencia dentro del DOM de la página atacante sería
pedirle al atacante que aloje el aviso que le acusa.

### `extension/icons/*.png` · 🟣 Generado

Tres PNG (16, 48, 128) producidos por `scripts/make-icons.mjs` con un codificador
PNG escrito sobre `node:zlib`. CI regenera y compara.

---

## `web/` — panel en el navegador

### `web/index.html` · 🟢 Activo

**11 secciones**, todas con id `panel-<nombre>`: `resumen`, `cookies`, `correo`,
`extensiones`, `descargas`, `permisos`, `almacenamiento`, `paginas`, `navegador`,
`historial`, `configuracion`. Más `panel-acerca` como destino de navegación.

### `web/app.js` — 855 líneas · 🟢 Activo · **Importancia: alta**

| Aspecto | Detalle |
|---|---|
| Responsabilidad | Pintar la evidencia. Sin framework y sin bundler |
| Depende de | `/core/strings/es.js`, `/core/rule_engine.js`, `/core/models.js`, `/core/page_guard_engine.js` — **los módulos reales, servidos por el propio servidor** |
| Riesgo al modificar | Medio-alto. **Regla dura: nada se pinta con `innerHTML` a partir de datos del snapshot** |

| Grupo | Funciones |
|---|---|
| Helpers de DOM | `el`, `clear`, `$`, `table`, `pill`, `bar`, `toast`, `fmtDate`, `fmtBytes`, `unavailable`, `originOf` |
| Datos | `api`, `load` |
| Render | `render`, `renderVerdict`, `renderCounts`, `renderMetrics`, `renderFindings`, `renderCookies`, `renderMail`, `renderExtensions`, `renderDownloads`, `renderPermissions`, `renderStorage`, `renderPageThreats`, `renderBrowser`, `renderHistory`, `renderConfig` |
| Navegación | `showPanel`, `wire` |
| Constantes | `state`, `CONFIG_LABELS` (15 etiquetas) |

---

## `scripts/` — herramientas y puertas de calidad

| Script | Tipo | Responsabilidad | Corre en CI |
|---|---|---|---|
| `check-syntax.mjs` (104 l.) | 🔵 Puerta 1 | Sintaxis, JSON, `console.log`/`debugger`, finales de línea | Sí, job `quality` |
| `check-local-only.mjs` (195 l.) | 🔵 Puerta 2 | Cero deps, cero red saliente, sin recursos remotos, CSP, sin bind público | Sí, job `local-only` |
| `check-page-guard-privacy.mjs` (305 l.) | 🔵 Puerta 3 | 11 reglas de frontera de privacidad | Sí, job `page-guard` |
| `sync-page-guard.mjs` (82 l.) | 🔵 Generador | Regenera la copia del motor; `--check` para CI | Sí, job `page-guard` |
| `make-icons.mjs` (145 l.) | 🔵 Generador | PNG de la extensión desde código | Sí, job `extension` |
| `make-screenshots.mjs` (236 l.) | 🔵 Generador | Capturas de `docs/img/` vía DevTools Protocol | No: necesita Chromium |
| `serve-fixtures.mjs` (103 l.) | 🔵 Desarrollo | Sirve los fixtures en `fixtures.localhost` | No |
| `docs-to-pdf.mjs` | 🔵 Generador | PDF de esta documentación vía Chromium + `mmdc` | No: necesita Chromium |
| `ci-local.sh` / `.ps1` | 🔵 Desarrollo | Réplica local del job `quality` | No |

---

## `test/` — 160 tests, 48 suites

| Archivo | Líneas | Qué cubre | Nº de casos |
|---|---|---|---|
| `page_guard_engine.test.js` | 766 | Motor de Browser Guard: detección, falsos positivos, normalización, sincronía de la copia | 55 |
| `page_guard_background.test.js` | 381 | Correlación en el service worker, con `chrome.*` simulado | 23 |
| `rule_engine.test.js` | 337 | Las 16 familias y las utilidades de dominio | 33 |
| `server.test.js` | 248 | Integración HTTP real: rutas, guardas, *path traversal*, cabeceras | 20 |
| `history_store.test.js` | 127 | Retención, línea corrupta, configuración inválida | 10 |
| `snapshot_json.test.js` | 97 | JSON canónico y huella | 10 |
| `demo_snapshot.test.js` | 72 | La demo está marcada como demo y ejercita las reglas | 9 |

Fixtures manuales en `test/fixtures/page-guard/` (7 HTML + `_fixture.css`), ⚪
Datos. Se sirven con `node scripts/serve-fixtures.mjs`.

---

## `landing/` y `.github/`

| Elemento | Tipo | Responsabilidad |
|---|---|---|
| `landing/index.html`, `privacidad.html`, `assets/` | 🔵 | Página de producto publicada en GitHub Pages. No forma parte del producto ejecutable |
| `.github/workflows/ci.yml` | 🔵 | 4 jobs; matriz Node 20/22/24 |
| `.github/workflows/release-web.yml` | 🔵 | Release al hacer tag `v*`, con coherencia de versión verificada |
| `.github/workflows/deploy-landing.yml` | 🔵 | Publica la landing |
| `.claude/launch.json` | 🔵 | Perfil de arranque del panel para el entorno de desarrollo |

---

## Resumen del inventario

| Categoría | Archivos | Líneas de código aprox. |
|---|---|---|
| Núcleo (`core/`) | 8 | ~2 600 |
| Servidor (`server/`) | 4 | ~700 |
| Extensión (`extension/`) | 15 (11 de código) | ~3 000 |
| Panel (`web/`) | 4 | ~900 + CSS |
| Scripts | 10 | ~1 500 |
| Tests | 8 (+7 fixtures) | ~2 000 |

Elementos **sin uso detectado**: `core/strings/en.js`.
Elementos **duplicados a propósito y verificados**: `extension/page_guard_engine.js`.
Elementos **experimentales**: ninguno detectado.
Elementos **legados**: ninguno detectado — el repositorio tiene 4 commits.

---

← [03 · Arquitectura](03-architecture.md) · [Índice](README.md) · Siguiente → [05 · Referencia técnica](05-technical-reference.md)
