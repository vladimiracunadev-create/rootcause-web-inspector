# Changelog

Todos los cambios notables de RootCause Web Inspector. El formato sigue
[Keep a Changelog](https://keepachangelog.com/es/1.1.0/) y el proyecto usa
[SemVer](https://semver.org/lang/es/). La versión actual es la fuente de verdad
en `package.json` y en `extension/manifest.json` — el workflow de release falla
si no coinciden con el tag.

## [0.2.0] - 2026-08-20 — RootCause Browser Guard

Detección **local y en tiempo real** de páginas que simulan una ventana real del
navegador (*Browser-in-the-Browser*) y de dominios construidos para confundirse
con un proveedor de identidad conocido. Todo en el equipo del usuario, sin una
sola petición saliente y sin lista de reputación de nadie.

> **No es detección universal de phishing.** Detecta variantes concretas.
> Lo que detecta, lo que solo indica y lo que queda fuera está enumerado en
> [`docs/DETECCION_AMENAZAS.md`](docs/DETECCION_AMENAZAS.md).

### Added

- **`core/page_guard_engine.js`** — motor puro y determinista de Browser Guard:
  señales, pesos, familias de evidencia, dominios protegidos, decodificación
  Punycode (RFC 3492, sin dependencias), plegado de confusables y normalización
  estricta. Es la **fuente canónica**; `extension/page_guard_engine.js` es una
  copia **generada** por `scripts/sync-page-guard.mjs` y CI comprueba con
  `git diff --exit-code` que no divergen.
- **`extension/page_guard_content.js`** — content script estructural en mundo
  aislado, `document_start`, con `MutationObserver`, debounce y topes de trabajo
  por pestaña. Pregunta al service worker **antes** de mirar nada: con la
  protección desactivada no instala ningún observador.
- **`extension/page_guard_background.js`** — correlación en el service worker:
  dominio real desde `sender.tab.url`, validación estricta del esquema recibido,
  correlación con `tabs.onCreated` / `onUpdated` / `onRemoved` y
  `windows.onCreated`, deduplicación por pestaña y freno de tormenta de avisos.
- **Dos reglas nuevas**, con ids neutrales al idioma:
  `browser-in-browser-suspected` y `phishing-lookalike-domain`. El motor pasa de
  14 a **16 familias**.
- **Superficie `pageThreats`** y **`SCHEMA_VERSION` 2**, con normalización
  particularmente estricta: máximo 100 eventos, 5 hostnames por evento, solo
  señales conocidas, enteros acotados, timestamps válidos y descarte de toda
  propiedad desconocida.
- **Consentimiento informado** en el popup: interruptor de protección, estado,
  notificaciones opcionales, último evento de la pestaña, acceso a la evidencia,
  marcar un dominio como confiable y borrar el historial de Browser Guard.
- **Página interna de evidencia** (`extension/warning.html`), fuera del alcance
  de la página analizada. Todo se pinta con `textContent`.
- **Permiso opcional `notifications`.** Si no se concede, la detección sigue
  avisando por badge y por popup.
- **Sección «🛡️ Páginas sospechosas»** en el panel, integrada en conteos,
  resumen, cobertura, export forense, demo y navegación.
- **`scripts/check-page-guard-privacy.mjs`** — tercera puerta de calidad. Falla
  si algún archivo de Browser Guard usa `.value`, HTML crudo, capturas de
  pantalla o de pestaña, rasterizado de canvas, listeners de teclado/pegado/
  entrada, `FormData`, `webRequest`, `eval` o cualquier sumidero de red; y
  comprueba que el descriptor que sale de la página se filtre por una lista de
  claves declarada que coincide con la del motor.
- **`scripts/sync-page-guard.mjs`** — sincroniza el motor `core/ → extension/`,
  con `--check` para CI.
- **`scripts/serve-fixtures.mjs`** y **cinco fixtures manuales** en
  `test/fixtures/page-guard/`: BitB simulado, modal legítimo, banner de cookies,
  popup real con `window.open` y un caso en `canvas` documentado como **no
  detectable**. Ninguno envía datos ni acepta credenciales.
- **`test/page_guard_engine.test.js`** — 55 tests con los 18 casos de la
  especificación.
- **`test/page_guard_background.test.js`** — 23 tests de la correlación en el
  service worker, contra un `chrome.*` simulado: consentimiento, dominio real
  desde la pestaña, validación estricta, deduplicación y persistencia mínima.
- La suite pasa de 80 a **160 tests**.
- **Job `page-guard`** en `ci.yml`, y las dos comprobaciones nuevas en
  `release-web.yml`.
- **`docs/ALCANCE_BROWSER_GUARD.md`** — el alcance completo en una sola página,
  con árbol de decisión, ocho casos concretos y lo que queda fuera con su
  motivo. Nace de una pregunta directa: el alcance estaba repartido en cuatro
  documentos y eso no es documentarlo, es esconderlo a plena vista.
- **`scripts/make-screenshots.mjs`** y `docs/img/` — capturas del panel
  generadas desde código con un Chromium headless por DevTools Protocol, cero
  dependencias. Se versionan pero se regeneran, igual que los iconos PNG.

### Changed

- **La frontera de privacidad se declara de nuevo, y se corrige.** Hasta la
  v0.1.0 el producto afirmaba que «no lee las páginas». Con Browser Guard eso
  dejó de ser exacto. La afirmación nueva y verificable: *analiza localmente
  geometría, atributos estructurales, tipos de campo y posibles nombres de
  dominio visibles; nunca recoge valores introducidos por el usuario, texto
  libre, HTML completo, imágenes, capturas de pantalla ni contenido de correo;
  solo conserva evidencia mínima cuando existe un evento sospechoso.*
- `SCHEMA_VERSION` 1 → 2, manteniendo **lectura compatible** de los snapshots
  del esquema 1: `pageThreats` llega marcada como `no-disponible-en-esquema-1`
  en vez de romper el panel o fingir un cero limpio.
- `summarizeSurfaces()` y la tabla de cobertura del panel recorren `SURFACES` en
  vez de una lista copiada, para que añadir una superficie no deje datos
  obsoletos detrás.
- El service worker delega la lógica nueva en módulos propios en vez de crecer
  como archivo monolítico.

### Fixed

- **El recuento de familias de regla era incorrecto desde la v0.1.0.** El
  repositorio decía «12 familias» mientras `HEURISTICAS.md` numeraba catorce y
  `core/strings/es.js` declaraba catorce ids. Corregido en todos los documentos
  al número real: **16** tras esta versión, **14** en la entrada de la v0.1.0.
- **El roadmap daba por planificados para «v0.2.0» el token extensión-panel,
  CHIPS y el diff entre capturas.** Nada de eso se ha implementado. Se
  reorganiza honestamente en `v0.2.1`, `v0.2.2` y `v0.2.3` en vez de darse por
  hecho.
- **La entrada de la v0.1.0 decía «Panel de 10 secciones» y el roadmap decía 11.**
  Eran 11: el dato del changelog estaba mal el día que se escribió. Corregido
  ahí, y declarado aquí en vez de reescribir la historia en silencio.
- **Marcadores de estado que se habían quedado atrás** tras esta versión:
  `RECLUTADORES.md` (tests y documentos), `JAVASCRIPT_PARA_ROOTCAUSE.md` (tests,
  pestañas y rutas de la API) y `TESTING.md` («las dos puertas de calidad»,
  cuando ya son tres). Las referencias históricas de changelog y roadmap se
  conservan intactas.

## [0.1.0] - 2026-08-04 — Base honesta

Primera versión de la tercera edición de la familia RootCause. Las ediciones
[Windows](https://github.com/vladimiracunadev-create/rootcause-windows-inspector)
(Rust) y [Mobile](https://github.com/vladimiracunadev-create/rootcause-mobile-inspector)
(Flutter) miran el sistema y el dispositivo. Ésta mira **el navegador**: lo que
guarda, lo que deja entrar y lo que deja salir.

### Added

- **Panel local** en `http://127.0.0.1:7317`, servido con `node:http` y **cero
  dependencias**. Arranca con un snapshot de demostración marcado como tal, para
  que el producto se pueda evaluar entero antes de instalar nada.
- **Extensión MV3** con seis colectores: cookies, sesiones de correo,
  extensiones instaladas, descargas, permisos de sitio y almacenamiento. Todo el
  acceso a `chrome.*` vive en un único archivo auditable
  (`extension/collectors.js`).
- **Motor de reglas** en JavaScript puro con **14 familias**: `cookie-insecure`,
  `cookie-tracker`, `cookie-longlived`, `mail-session-open`,
  `mail-session-insecure`, `extension-risky`, `extension-sideloaded`,
  `download-executable`, `download-insecure-origin`,
  `site-permission-dangerous`, `site-permission-notifications`,
  `storage-heavy-origin` y `browser-surface-exposed`.
- **`surface-unavailable`**: la regla que audita al propio diagnóstico. Si
  alguna superficie no se pudo leer, el veredicto se marca como **PARCIAL**. Un
  diagnóstico incompleto presentado como completo es peor que no diagnosticar.
- **Cuatro guardas del canal local**, todas con test de integración contra el
  servidor real: bind exclusivo a loopback, validación de la cabecera `Host`
  (DNS rebinding), allowlist de `Origin` y normalización estricta del snapshot
  —que trata toda superficie ausente como *no disponible*, no como vacía, para
  que nadie pueda apagar reglas omitiendo datos.
- **`scripts/check-local-only.mjs`**: el claim «cero telemetría» convertido en
  puerta de CI. Falla el build si aparece una dependencia, un `fetch` fuera de
  loopback, un recurso remoto en el HTML, una CSP de extensión abierta o un bind
  a `0.0.0.0`. Es el equivalente del `check-no-internet.sh` de la edición Mobile
  para esta superficie.
- **Panel de 11 secciones** con barra lateral estilo Windows 11, tema
  claro/oscuro, filtros de cookies, umbrales editables y atajos `Ctrl`+`1…9`.
  Sin framework y sin bundler: el panel importa el **mismo** `core/` que usa el
  servidor, así que front y back no pueden desincronizarse.
- **Historial local** en JSON Lines (500 capturas) con retención, tolerancia a
  líneas corruptas y borrado explícito. Guarda veredicto y hallazgos, **nunca
  las cookies crudas**.
- **Export forense** con JSON canónico y **huella SHA-256** que detecta
  cualquier edición posterior. Ids de hallazgo neutrales al idioma, comparables
  entre equipos, entre idiomas y con las ediciones Windows y Mobile.
- **80 tests** con `node:test` nativo, incluidos los que protegen decisiones de
  producto y no solo código: que la demo esté marcada como demo, que las cookies
  de `localhost` no se juzguen, que un `thirdPartyCookies` desconocido no invente
  un hallazgo, y que el propio colector siga apareciendo en el snapshot aunque
  quede fuera de la regla.
- **`scripts/make-icons.mjs`**: codificador PNG completo con `node:zlib` (CRC32,
  chunks IHDR/IDAT/IEND, antialias por supermuestreo). Los iconos se versionan
  porque Chrome no acepta SVG, pero se generan desde código — y CI verifica que
  coinciden con su generador, para que no haya un binario que nadie sepa de
  dónde salió.
- **CI** con matriz de Node 20/22/24, actions pinneadas a commit SHA, permisos
  mínimos y humo real del panel por HTTP. Release por tag con verificación de
  coherencia de versión (tag = `package.json` = `manifest.json`).
- **17 documentos** en español, incluidos los que publican lo que el producto
  **no** hace: `DETECCION_AMENAZAS.md` y `LIMITACIONES.md`.
- Landing en GitHub Pages con el mismo sistema de diseño de las ediciones
  hermanas.

### Decisiones documentadas

- **El valor de las cookies nunca se recoge.** Solo sus atributos de seguridad.
  El valor *es* la credencial: recogerlo convertiría el informe forense en un
  botín esperando a que alguien lo copie.
- **No se inspecciona el tráfico de red.** Una extensión con `webRequest`
  detectaría exfiltración en vivo, y convertiría a RootCause en la herramienta
  con más acceso a tu vida digital de todo el equipo. La misma renuncia que la
  edición Mobile hizo con el permiso `INTERNET`.
- **Cero dependencias**, de runtime y de desarrollo. Una herramienta que te
  advierte sobre extensiones con permisos amplios no puede arrastrar 300
  paquetes npm transitivos sin contradecirse.
- **RootCause aparece en su propia lista de extensiones** con su puntaje real
  (pide `<all_urls>` y `cookies` — es su trabajo). Queda fuera de la regla
  `extension-risky` para no convertir el semáforo en ruido permanente, y esa
  excepción está documentada en tres sitios en vez de escondida.
- **`mail-session-open` es informativo**, no una advertencia: tener el correo
  abierto no es una falta. Lo que sí es crítico es que esa sesión tenga cookies
  sin `Secure` (`mail-session-insecure`), porque el correo es donde llegan los
  enlaces de recuperación de contraseña de todo lo demás.

### Límites conocidos de esta versión

- No hay token entre la extensión y el panel: otro programa local con tus
  permisos podría hablarle. → `ROADMAP.md` v0.2.0
- `chrome.contentSettings` no permite enumerar los sitios con un permiso
  concedido; solo se pregunta por los orígenes conocidos.
- El almacenamiento solo se mide en orígenes con pestaña abierta.
- Solo navegadores Chromium. Firefox y Safari → `ROADMAP.md` v0.4.0.
- La extensión se carga sin empaquetar: sin revisión de tienda ni
  actualizaciones automáticas.

[0.1.0]: https://github.com/vladimiracunadev-create/rootcause-web-inspector/releases/tag/v0.1.0
