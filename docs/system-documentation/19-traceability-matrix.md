# 19 · Matriz de trazabilidad

← [Índice](README.md)

Permite seguir cualquier funcionalidad desde la interfaz hasta su persistencia y
sus pruebas, y en sentido contrario.

**Leyenda del estado de validación:**

| Estado | Significa |
|---|---|
| ✅ Verificado | Tiene test automático que se ejecutó en verde durante este análisis |
| 🟡 Parcial | Cubierto por test indirecto, por una puerta de calidad estática o por fixture manual |
| 🔴 Sin cubrir | No hay verificación automática |

---

## Matriz principal — las 16 familias de regla

| Funcionalidad | Regla de negocio | Interfaz / endpoint | Módulo | Función | Persistencia | Prueba | Documentado en | Estado |
|---|---|---|---|---|---|---|---|---|
| Cookies sin `Secure` | Advertencia; **crítico** si la cookie es de un proveedor de correo | Pestaña *Cookies* · `GET /api/status` | `core/rule_engine.js` | `ruleCookies()` → `cookie-insecure` | `history.jsonl` → `findings[]` | `rule_engine.test.js` (2 casos) | [05](05-technical-reference.md), [`../HEURISTICAS.md`](../HEURISTICAS.md) | ✅ |
| Cookies de rastreo | `info` → `warning` ≥150 → `critical` ≥500 | Pestaña *Cookies*, filtro «rastreo» | `core/rule_engine.js` | `ruleCookies()` → `cookie-tracker` | Ídem | `rule_engine.test.js` (1) | [05](05-technical-reference.md) | ✅ |
| Cookies longevas | Advertencia si duran > 400 días | Pestaña *Cookies*, filtro «longeva» | `core/rule_engine.js` | `ruleCookies()` → `cookie-longlived` | Ídem | `rule_engine.test.js` (1) | [05](05-technical-reference.md) | ✅ |
| Sesión de correo abierta | **Informativo**: es contexto, no una falta | Pestaña *Correo* | `core/rule_engine.js` | `ruleMailSessions()` → `mail-session-open` | Ídem | `rule_engine.test.js` (2) | [05](05-technical-reference.md) | ✅ |
| Sesión de correo insegura | **Crítico siempre** | Pestaña *Correo* | `core/rule_engine.js` | `ruleMailSessions()` → `mail-session-insecure` | Ídem | `rule_engine.test.js` (1) | [05](05-technical-reference.md) | ✅ |
| Extensión con capacidad amplia | Mide **capacidad**, no comportamiento. Crítico ≥70/100 | Pestaña *Extensiones* | `core/rule_engine.js` | `ruleExtensions()` → `extension-risky` | Ídem | `rule_engine.test.js` (3) | [05](05-technical-reference.md) | ✅ |
| Extensión fuera de tienda | Advertencia; crítico si además es riesgosa | Pestaña *Extensiones* | `core/rule_engine.js` | `ruleExtensions()` → `extension-sideloaded` | Ídem | `rule_engine.test.js` (1) | [05](05-technical-reference.md) | ✅ |
| Ejecutable descargado | Advertencia; crítico a partir de 5 | Pestaña *Descargas* | `core/rule_engine.js` | `ruleDownloads()` → `download-executable` | Ídem | `rule_engine.test.js` (2) | [05](05-technical-reference.md) | ✅ |
| Descarga por HTTP | Advertencia; **crítico si es ejecutable** | Pestaña *Descargas* | `core/rule_engine.js` | `ruleDownloads()` → `download-insecure-origin` | Ídem | `rule_engine.test.js` (1) | [05](05-technical-reference.md) | ✅ |
| Sensores concedidos | Advertencia (cámara, micrófono, ubicación) | Pestaña *Permisos* | `core/rule_engine.js` | `ruleSitePermissions()` → `site-permission-dangerous` | Ídem | `rule_engine.test.js` (1) | [05](05-technical-reference.md) | ✅ |
| Notificaciones concedidas | Informativo, separado de los sensores | Pestaña *Permisos* | `core/rule_engine.js` | `ruleSitePermissions()` → `site-permission-notifications` | Ídem | `rule_engine.test.js` (1) | [05](05-technical-reference.md) | ✅ |
| Origen que guarda mucho | Advertencia ≥250 MB | Pestaña *Almacenamiento* | `core/rule_engine.js` | `ruleStorage()` → `storage-heavy-origin` | Ídem | `rule_engine.test.js` (1) | [05](05-technical-reference.md) | ✅ |
| Configuración expuesta del navegador | Advertencia si las cookies de terceros están permitidas | Pestaña *Navegador* | `core/rule_engine.js` | `ruleBrowserSurface()` → `browser-surface-exposed` | Ídem | `rule_engine.test.js` (2) | [05](05-technical-reference.md) | ✅ |
| **Ventana falsa del navegador** | Exige que la ventana **afirme** ser otro dominio | Pestaña *Páginas sospechosas* · popup · `warning.html` | `core/page_guard_engine.js` + `core/rule_engine.js` | `evaluatePageGuard()` → `rulePageThreats()` → `browser-in-browser-suspected` | `chrome.storage.local` (24 h) + `history.jsonl` | `page_guard_engine.test.js` (15+), `page_guard_background.test.js` (5), fixture `bitb-simulado.html` | [06](06-deep-code-explanation.md), [`../ALCANCE_BROWSER_GUARD.md`](../ALCANCE_BROWSER_GUARD.md) | ✅ |
| **Dominio parecido a uno protegido** | 4 vías: homógrafo, Punycode con mezcla, marca reusada, distancia tipográfica | Ídem | `core/page_guard_engine.js` | `analyzeLookalikeHost()` → `phishing-lookalike-domain` | Ídem | `page_guard_engine.test.js` (10+) | [06](06-deep-code-explanation.md) | ✅ |
| **Diagnóstico parcial** | Informativo; marca el veredicto como PARCIAL | Subtítulo del semáforo · pestaña *Navegador* | `core/rule_engine.js` | `ruleSurfaceAvailability()` → `surface-unavailable` | Ídem | `rule_engine.test.js` (2), `demo_snapshot.test.js` (1) | [06](06-deep-code-explanation.md) | ✅ |

---

## Matriz de superficies — de la API del navegador al panel

| Superficie | API de origen | Colector | Normalización | Regla que la consume | Sección del panel | Prueba del colector | Estado |
|---|---|---|---|---|---|---|---|
| `cookies` | `chrome.cookies.getAll` | `collectCookies()` | Genérica | `ruleCookies` | *Cookies* | 🔴 **ninguna** | 🔴 |
| `mailSessions` | *(derivada de cookies)* | `collectMailSessions()` | Genérica | `ruleMailSessions` | *Correo* | 🔴 ninguna | 🔴 |
| `extensions` | `chrome.management.getAll` | `collectExtensions()` | Genérica | `ruleExtensions` | *Extensiones* | 🔴 ninguna | 🔴 |
| `downloads` | `chrome.downloads.search` | `collectDownloads()` | Genérica | `ruleDownloads` | *Descargas* | 🔴 ninguna | 🔴 |
| `sitePermissions` | `chrome.contentSettings` | `collectSitePermissions()` | Genérica | `ruleSitePermissions` | *Permisos* | 🔴 ninguna | 🔴 |
| `storage` | `navigator.storage` inyectado | `collectStorage()` | Genérica | `ruleStorage` | *Almacenamiento* | 🔴 ninguna | 🔴 |
| `pageThreats` | `chrome.storage.local` | `collectPageThreats()` | **Estricta** (`normalizePageThreatEvents`) | `rulePageThreats` | *Páginas sospechosas* | ✅ `page_guard_background.test.js` (2) | ✅ |
| `browser` | `navigator`, `userAgentData` | `collectBrowser()` | Fusión con base | `ruleBrowserSurface` | *Navegador* | 🔴 ninguna | 🔴 |

> **El bloque rojo de esta tabla es el hallazgo M-1** de
> [15 · Riesgos](15-risks-and-technical-debt.md): siete de los ocho colectores no
> tienen prueba automática, y viven en el módulo con más privilegio del producto.

---

## Matriz de garantías — las promesas del producto y qué las sostiene

Esta es la tabla que más importa para una auditoría: cada promesa pública del
producto, y el mecanismo concreto que la hace cierta.

| Garantía | Mecanismo | Verificación | Estado |
|---|---|---|---|
| **Cero dependencias** | `package.json` con `{}` en los cuatro campos | `check-local-only.mjs` + `npm ls --all --json` en CI | ✅ |
| **Cero red saliente** | Un solo `fetch` a loopback, escrito en `panelUrl()` | `check-local-only.mjs` (5 frentes) | ✅ |
| **CSP impide otro destino** | `connect-src http://127.0.0.1:* http://localhost:*` | `checkExtensionCsp()` | ✅ |
| **El panel solo escucha en loopback** | `const HOST = '127.0.0.1'` no configurable | `checkServerBinding()` + test | ✅ |
| **Defensa contra DNS rebinding** | `hostIsLoopback()` | `server.test.js` (2) | ✅ |
| **Ninguna página web usa la API** | `originIsAllowed()` | `server.test.js` (4) | ✅ |
| **Sin recursos remotos en la interfaz** | Sin CDN ni fuentes externas | `checkHtml()` + CSP `default-src 'none'` | ✅ |
| **El valor de las cookies nunca se recoge** | `c.value` no aparece en `collectCookies()` | 🔴 **solo revisión humana** | 🔴 |
| **Browser Guard nunca lee `.value`** | — | `check-page-guard-privacy.mjs` regla 1 | ✅ |
| **Sin HTML crudo en Browser Guard** | — | Regla 2 | ✅ |
| **Sin capturas de pantalla ni OCR** | — | Regla 3 | ✅ |
| **Sin listeners de teclado ni pegado** | — | Regla 4 | ✅ |
| **Sin `FormData`** | — | Regla 5 | ✅ |
| **Sin `webRequest`** | — | Regla 6 + comprobación del manifiesto | ✅ |
| **Sin `eval`** | — | Regla 7 | ✅ |
| **Browser Guard no abre destinos de red** | — | Regla 8 | ✅ |
| **El descriptor se filtra por lista declarada** | `pick(descriptor, DESCRIPTOR_KEYS)` | Regla 9 (comprueba las dos listas y el `return`) | ✅ |
| **Ninguna clave con forma de texto libre** | — | Regla 10 | ✅ |
| **Content script en mundo aislado, `document_start`** | Manifiesto | Regla 11 | ✅ |
| **RootCause no se analiza a sí misma** | `exclude_matches` con loopback | Regla 11 | ✅ |
| **`notifications` es permiso opcional** | Manifiesto | Regla 11 | ✅ |
| **Lectura de texto acotada a 240 caracteres** | `slice(0, LIMITS.maxHeaderTextChars)` | Regla verificada en todas las lecturas de `textContent` | ✅ |
| **La página nunca declara su propio origen** | `actualHost` ← `sender.tab.url` | `page_guard_background.test.js` (1) | ✅ |
| **No se persiste ruta, query ni fragmento** | — | `page_guard_background.test.js` (1) | ✅ |
| **No se persiste ningún id de pestaña** | — | `page_guard_background.test.js` (1) | ✅ |
| **Solo esta extensión puede reportar** | `sender.id === chrome.runtime.id` | `page_guard_background.test.js` (2) | ✅ |
| **Browser Guard desactivado por defecto** | `pageGuardEnabled: false` | `page_guard_background.test.js` (1) | ✅ |
| **Apagado, no se instala ningún observador** | Pregunta antes de mirar | `page_guard_background.test.js` (1) | ✅ |
| **Superficie apagada ≠ lista vacía** | `reason: 'browser-guard-desactivado…'` | `page_guard_background.test.js` (1) | ✅ |
| **Superficie ausente ≠ superficie vacía** | `normalizeSnapshot()` | `rule_engine.test.js` (1) | ✅ |
| **El puntaje se recalcula, no se confía** | `scorePageGuardSignals()` en 3 capas | `page_guard_engine.test.js` (3) | ✅ |
| **El motor de la extensión no diverge** | `sync-page-guard.mjs` | `--check` en CI + `page_guard_engine.test.js` (2) | ✅ |
| **Los iconos son reproducibles** | `make-icons.mjs` | `git diff --exit-code` en CI | ✅ |
| **La huella detecta ediciones** | SHA-256 sobre JSON canónico | `snapshot_json.test.js` (3) | ✅ |
| **La demo nunca se confunde con datos reales** | `source: 'demo'` + banner | `demo_snapshot.test.js` (1) | ✅ |
| **Sin `path traversal`** | Comparación de ruta resuelta | `server.test.js` (1) | ✅ |
| **Toda respuesta lleva CSP y `nosniff`** | `securityHeaders()` | `server.test.js` (1) | ✅ |
| **El panel usa el motor real, no una copia** | Servido bajo `/core/` | `server.test.js` (1) | ✅ |
| **Nada se pinta con `innerHTML`** | Helper `el()` | 🔴 **solo convención + CSP** | 🟡 |
| **Una línea corrupta no tumba el panel** | `try/catch` por línea | `history_store.test.js` (1) | ✅ |
| **Un `config.json` corrupto no rompe nada** | Fallback a defaults | `history_store.test.js` (1) | ✅ |
| **El historial no guarda el snapshot crudo** | `toHistoryEntry()` | `history_store.test.js` (1) | ✅ |
| **La versión del tag coincide con los manifiestos** | Paso de coherencia | `release-web.yml` (2 de 3 marcadores) | 🟡 |

**Resumen:** 39 garantías con verificación automática, 2 parciales, 2 sin
cubrir. Las dos sin cubrir están registradas como M-1 y B-7 en
[15 · Riesgos](15-risks-and-technical-debt.md).

---

## Matriz de endpoints

| Endpoint | Función | Guarda | Persistencia | Prueba | Estado |
|---|---|---|---|---|---|
| `GET /api/health` | `handleApi()` | Host + Origin | — | `server.test.js` + humo de CI | ✅ |
| `GET /api/status` | `handleApi()` | Host + Origin | — | `server.test.js` | ✅ |
| `POST /api/snapshot` | `handleApi()` → `evaluate()` | Host + Origin + 12 MB + JSON | **Escribe `history.jsonl`** | `server.test.js` (2) | ✅ |
| `POST /api/demo` | `handleApi()` | Host + Origin | — | `server.test.js` | ✅ |
| `GET /api/history` | `readHistory()` | Host + Origin | Lee | `server.test.js` | ✅ |
| `DELETE /api/history` | `clearHistory()` | Host + Origin | **Vacía** | `server.test.js` | ✅ |
| `GET /api/config` | `readConfig()` | Host + Origin | Lee | `server.test.js` | ✅ |
| `PUT /api/config` | `writeConfig()` + reevalúa | Host + Origin + JSON | **Escribe `config.json`** | `server.test.js` (2) | ✅ |
| `GET /api/export` | `buildForensicExport()` | Host + Origin | — | `server.test.js` | ✅ |
| `OPTIONS /api/*` | `handlePreflight()` | Origin | — | `server.test.js` | ✅ |
| `GET /` y estáticos | `serveStatic()` | Host + método + traversal | — | `server.test.js` (3) | ✅ |
| `GET /core/*` | `serveStatic()` | Ídem | — | `server.test.js` | ✅ |
| **Camino `413`** | `readBody()` | — | — | 🔴 **ninguna** | 🔴 |

---

## Matriz de mensajes de la extensión

| Mensaje | Emisor | Manejador | Efecto | Prueba | Estado |
|---|---|---|---|---|---|
| `capture` | popup | `captureAndSend()` | Red + storage + badge | 🔴 ninguna | 🔴 |
| `get-state` | popup | `getSettings()` | — | 🔴 ninguna | 🔴 |
| `set-settings` | popup | `setSettings()` | Storage + alarma | 🔴 ninguna | 🔴 |
| `page-guard/enabled` | content script | `getPageGuardSettings()` | — | ✅ `page_guard_background.test.js` | ✅ |
| `page-guard/report` | content script | `handlePageGuardReport()` | Persiste + badge + notifica | ✅ (10+ casos) | ✅ |
| `page-guard/state` | popup, `warning.js` | `pageGuardState()` | — | ✅ | ✅ |
| `page-guard/set` | popup | `setPageGuardSettings()` | Storage + listeners | ✅ (2) | ✅ |
| `page-guard/trust` | popup | `trustHost()` | Storage + **borra eventos** | ✅ (2) | ✅ |
| `page-guard/clear` | popup | `clearEvents()` | **Vacía eventos** | ✅ (1) | ✅ |

---

## Matriz de configuración

| Clave | Consume | Interfaz | Persistencia | Prueba | Estado |
|---|---|---|---|---|---|
| `cookieLongLivedDays` | `ruleCookies` | *Configuración* + filtro de cookies | `config.json` | ✅ | ✅ |
| `cookieThirdPartyWarning` / `Critical` | `ruleCookies` | *Configuración* | Ídem | ✅ | ✅ |
| `downloadWindowDays` | `ruleDownloads` | *Configuración* | Ídem | ✅ | ✅ |
| `downloadExecutableCritical` | `ruleDownloads` | *Configuración* | Ídem | ✅ | ✅ |
| `extensionRiskWarning` / `Critical` | `ruleExtensions` | *Configuración* + tabla | Ídem | ✅ | ✅ |
| `storageHeavyMb` | `ruleStorage` | *Configuración* | Ídem | ✅ | ✅ |
| `historyLimit` | `appendHistory` | *Configuración* | Ídem | ✅ `history_store.test.js` | ✅ |
| `pageGuardWarningScore` / `CriticalScore` | `rulePageThreats` + panel | *Configuración* | Ídem | ✅ `page_guard_engine.test.js` | ✅ |
| `pageGuardMinFamiliesWarning` / `Critical` | Ídem | *Configuración* | Ídem | ✅ | ✅ |
| `pageGuardRetentionHours` | `prunePageThreatEvents` | *Configuración* + popup | Ídem + `chrome.storage.local` | ✅ | ✅ |
| `pageGuardMaxEvents` | `persistEvent` | *Configuración* | Ídem | ✅ | ✅ |
| `ROOTCAUSE_WEB_HOME` | `dataDir()` | Entorno | — | ✅ (usada en 2 suites) | ✅ |

---

## Trazabilidad inversa — de un archivo a lo que depende de él

| Si cambias… | Se ven afectados | Comprobación obligatoria |
|---|---|---|
| `core/models.js` | Motor, servidor, panel, export, historial, tests | `npm run ci` |
| `core/config.js` | Motor, panel, historial | `npm run ci` |
| `core/rule_engine.js` | Servidor, CLI, panel | `node --test test/rule_engine.test.js` |
| `core/page_guard_engine.js` | Config, modelos, motor, panel **y la copia de la extensión** | `node scripts/sync-page-guard.mjs` + `npm run ci` |
| `core/strings/es.js` | CLI, panel | `npm run ci` |
| `server/server.js` | CLI, panel, extensión | `node --test test/server.test.js` |
| `server/paths.js` | Historial, servidor | `node --test test/history_store.test.js` |
| `extension/manifest.json` | La extensión entera | `node scripts/check-page-guard-privacy.mjs` + `check-local-only.mjs` |
| `extension/collectors.js` | El snapshot completo | 🔴 **sin red de seguridad automática** |
| `extension/page_guard_content.js` | Todo Browser Guard | `node scripts/check-page-guard-privacy.mjs` |
| `web/app.js` | Solo el panel | Revisión manual |
| `package.json` | Release | Paso de coherencia de versión |

---

## Cobertura de la matriz

| Dimensión | Elementos | Con verificación automática | Cobertura |
|---|---|---|---|
| Familias de regla | 16 | 16 | **100 %** |
| Endpoints HTTP | 12 + 1 camino de error | 12 | **92 %** |
| Mensajes de la extensión | 9 | 6 | **67 %** |
| Superficies (colector) | 8 | 1 | **13 %** |
| Claves de configuración | 15 + 1 variable | 16 | **100 %** |
| Garantías del producto | 43 | 39 ✅ + 2 🟡 | **91 % / 95 %** |

**Los dos huecos reales están identificados y priorizados:** los colectores
(M-1) y el `innerHTML` del panel (B-7), ambos en
[15 · Riesgos y deuda técnica](15-risks-and-technical-debt.md).

---

← [18 · Guía para un nuevo desarrollador](18-new-developer-guide.md) · [Índice](README.md)
