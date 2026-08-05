# Changelog

Todos los cambios notables de RootCause Web Inspector. El formato sigue
[Keep a Changelog](https://keepachangelog.com/es/1.1.0/) y el proyecto usa
[SemVer](https://semver.org/lang/es/). La versión actual es la fuente de verdad
en `package.json` y en `extension/manifest.json` — el workflow de release falla
si no coinciden con el tag.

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
- **Motor de reglas** en JavaScript puro con **12 familias**: `cookie-insecure`,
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
- **Panel de 10 secciones** con barra lateral estilo Windows 11, tema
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
