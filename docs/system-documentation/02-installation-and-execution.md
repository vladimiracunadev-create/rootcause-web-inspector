# 02 · Instalación y ejecución

← [Índice](README.md)

Guía completa y verificable. Todos los comandos se ejecutan **desde la raíz del
repositorio** salvo indicación contraria.

> Para la guía orientada a usuario final, con capturas paso a paso de la carga
> de la extensión, la fuente canónica sigue siendo
> [`../INSTALACION_EXTENSION.md`](../INSTALACION_EXTENSION.md). Este documento
> cubre además el entorno de desarrollo, las pruebas y el diagnóstico.

## Requisitos previos

### Para usar el producto

| Requisito | Versión | Cómo se comprueba | Obligatorio |
|---|---|---|---|
| **Node.js** | ≥ 20.11.0 (declarado en `engines.node`) | `node --version` | Sí — para el panel |
| **Navegador Chromium** | Chrome/Edge ≥ 114 (`minimum_chrome_version`) | `chrome://version` | Solo para la extensión |
| Espacio en disco | Unos pocos MB | — | Sí |
| Conexión a internet | **No se necesita** para ejecutar | — | No |

El panel funciona **sin la extensión**, con el snapshot de demostración. La
extensión es lo que aporta datos reales.

### Para desarrollar

| Requisito | Uso | Obligatorio |
|---|---|---|
| Node.js ≥ 20.11 | Todo | Sí |
| `git` | Clonar y las puertas `git diff --exit-code` de CI | Sí |
| Chromium instalado | Solo para `scripts/make-screenshots.mjs` | No |
| `zip` / `sha256sum` | Solo para replicar el empaquetado de CI | No |
| npm | **No hace falta `npm install`**: cero dependencias | No |

Lista extendida en [`../REQUIREMENTS.md`](../REQUIREMENTS.md).

## Instalación

No hay instalación de dependencias. Ese es el punto:

```bash
git clone https://github.com/vladimiracunadev-create/rootcause-web-inspector.git
```

```bash
cd rootcause-web-inspector
```

Verificación inmediata de que el clon está sano:

```bash
node scripts/check-syntax.mjs
```

Salida esperada (verificada en este análisis):

```text
  ✔ 37 archivo(s) revisados: sintaxis correcta, sin restos de depuracion.
```

> **No ejecutes `npm install`.** No hay nada que instalar y no existe
> `package-lock.json`. Si algún día aparece un `node_modules/` con contenido, el
> job `local-only` de CI falla a propósito.

### Alternativa: instalar desde un release

Si existe un release publicado, contiene dos ZIP independientes:

| Artefacto | Contenido | Uso |
|---|---|---|
| `rootcause-web-panel-<versión>.zip` | `core/`, `server/`, `web/`, `scripts/`, `package.json`, `README.md`, `LICENSE`, `SECURITY.md` | Descomprimir y `node server/cli.js` |
| `rootcause-web-extension-<versión>.zip` | La carpeta `extension/` completa | Descomprimir y cargar sin empaquetar |
| `SHA256SUMS.txt` | Hashes de integridad | Verificar antes de usar |

`Requiere validación:` `git tag -l` no devuelve ningún tag en el clon local, de
modo que este análisis no puede confirmar que exista un release publicado. El
workflow que lo produciría (`.github/workflows/release-web.yml`) sí existe y es
correcto.

## Variables de entorno

Solo hay **una** variable de entorno en todo el producto:

| Variable | Efecto | Valor por defecto | Definida en |
|---|---|---|---|
| `ROOTCAUSE_WEB_HOME` | Redirige el directorio de datos locales | `~/.rootcause-web` (`homedir()`) | `server/paths.js` → `dataDir()` |

Se usa para dos cosas legítimas:

1. **Pruebas.** `test/server.test.js` y `test/history_store.test.js` la apuntan a
   un directorio temporal para no tocar el historial real de quien ejecuta los
   tests.
2. **Perfiles de usuario en red**, donde `HOME` no es un buen sitio para datos.

```bash
ROOTCAUSE_WEB_HOME=/ruta/a/mis-datos node server/cli.js
```

En PowerShell:

```powershell
$env:ROOTCAUSE_WEB_HOME = 'C:\ruta\a\mis-datos'; node server/cli.js
```

**No hay ninguna variable de entorno con secretos**, porque no hay secretos: no
hay cuentas, ni tokens, ni claves de API. Ver
[10 · Configuración](10-configuration.md).

## Configuración inicial

Ninguna es obligatoria. El sistema arranca con valores por defecto sensatos y
crea lo que necesita:

| Elemento | Cuándo se crea | Quién lo crea |
|---|---|---|
| `~/.rootcause-web/` | En el primer `POST /api/snapshot` o `PUT /api/config` | `ensureDataDir()` en `server/paths.js` |
| `~/.rootcause-web/history.jsonl` | Al persistir la primera captura | `appendHistory()` |
| `~/.rootcause-web/config.json` | Solo si el usuario guarda umbrales en el panel | `writeConfig()` |

Si `config.json` no existe, se usan los 15 valores de `DEFAULT_CONFIG`. Si está
corrupto, `readConfig()` cae a los defaults **sin romper el panel** — hay un
test que lo garantiza: *«un config.json corrupto no rompe el panel: cae a los
defaults»*.

## Base de datos

**No hay motor de base de datos.** La persistencia es en archivos planos y está
documentada en [07 · Base de datos](07-database.md). No hay que crear esquemas,
ejecutar migraciones ni restaurar backups para arrancar.

## Ejecución en desarrollo

### Arrancar el panel

```bash
node server/cli.js
```

Equivalente vía npm:

```bash
npm start
```

Salida esperada:

```text
  RootCause Web Inspector v0.2.0
  Panel local:  http://127.0.0.1:7317/
  Datos:        C:\Users\<usuario>\.rootcause-web
  Modo:         demostracion (datos de ejemplo)

  Escuchando solo en loopback. Ctrl+C para detener.
```

Abre <http://127.0.0.1:7317>.

### Opciones del CLI

| Opción | Efecto |
|---|---|
| `-p`, `--port <n>` | Puerto del panel (1-65535). Por defecto `7317` |
| `--open` | Abre el navegador del sistema al arrancar |
| `--no-demo` | Arranca vacío, esperando la captura de la extensión |
| `--check` | Evalúa el snapshot de demostración, imprime el resultado y **sale sin levantar servidor** |
| `-h`, `--help` | Ayuda |
| `-v`, `--version` | Versión del producto |

Combinaciones útiles:

```bash
node server/cli.js --open --port 8080
```

```bash
npm run dev
```

(`dev` es `node server/cli.js --open`.)

> **El host no es configurable a propósito.** Está fijado a `127.0.0.1` en
> `server/cli.js` (`const HOST = '127.0.0.1'`). Publicar este panel en `0.0.0.0`
> sería publicar la evidencia del navegador en la red local. El script
> `check-local-only.mjs` falla si alguien introduce un bind a `0.0.0.0` o `::`.

### Cargar la extensión colectora

1. Abre `chrome://extensions` (o `edge://extensions`).
2. Activa **Modo de desarrollador**.
3. **Cargar descomprimida** → selecciona la carpeta `extension/` del repositorio.
4. Fija el icono en la barra y ábrelo.
5. Comprueba que **Puerto del panel local** coincide con el puerto en que
   arrancaste el panel (por defecto `7317`).
6. Pulsa **↻ Capturar ahora**.

El semáforo del popup y el badge del icono se pintan con el veredicto; el panel
ya muestra datos reales.

### Activar Browser Guard (opcional)

Viene **desactivado**. En el popup:

1. Despliega **«Qué analiza y qué nunca lee»** — el consentimiento informado se
   abre solo mientras la protección está apagada.
2. Marca **Activar Browser Guard**. Aparece una confirmación explícita.
3. Opcionalmente, activa las notificaciones del sistema (permiso **opcional**:
   si lo niegas, la detección sigue avisando por badge y por popup).

### Probar Browser Guard sin visitar sitios reales

El repositorio incluye siete fixtures HTML y un servidor para servirlos:

```bash
node scripts/serve-fixtures.mjs
```

Abre **`http://fixtures.localhost:8099/`** — y no `http://localhost:8099/`.
El motivo está escrito en la cabecera del propio script y es importante:

- El content script solo se inyecta en `http://` y `https://`, nunca en
  `file://`.
- El manifiesto **excluye** `127.0.0.1` y `localhost`, que es donde vive el
  panel: RootCause no se analiza a sí mismo.
- Chromium resuelve cualquier `*.localhost` a loopback (RFC 6761), así que el
  tráfico no sale del equipo pero el host **no** es `localhost` a secas.

| Fixture | Qué demuestra |
|---|---|
| `bitb-simulado.html` | Un Browser-in-the-Browser que **sí** se detecta |
| `modal-legitimo.html` | Un modal de login normal que **no** debe disparar nada |
| `banner-cookies.html` | Un banner flotante que **no** debe disparar nada |
| `canvas-no-detectable.html` | Una ventana falsa pintada en `canvas` que **escapa** al detector, a propósito |
| `popup-real.html` | Un `window.open` real, para ejercitar la correlación de ventana |
| `popup-vacio.html` | Ventana real vacía |
| `index.html` | Índice de los fixtures |

> Son **simulaciones**: no envían datos y no aceptan credenciales.

## Ejecución en producción

No hay «producción» en el sentido habitual: no hay servidor desplegado ni
servicio que administrar. «Producción» es *el equipo del usuario final*, y la
ejecución es idéntica a la de desarrollo:

```bash
node server/cli.js --open
```

Recomendaciones para uso cotidiano:

| Recomendación | Motivo |
|---|---|
| Arrancar con `--no-demo` si ya usas la extensión | Evita ver el banner de demostración |
| No exponer el puerto con un túnel ni un proxy | Publicaría tu evidencia; si aun así hace falta, es una decisión que hay que asumir explícitamente |
| Revisar `~/.rootcause-web/` antes de compartir el equipo | Contiene dominios y nombres de archivo reales |
| Usar *Exportar* para adjuntar evidencia | El documento lleva huella SHA-256 verificable |

## Compilación

**No hay paso de compilación.** No hay bundler, no hay transpilación, no hay
minificación. El código que se lee es el que se ejecuta. Lo único que se
*genera* son tres artefactos, y los tres se versionan **y se verifican en CI**:

| Artefacto generado | Generador | Verificación en CI |
|---|---|---|
| `extension/page_guard_engine.js` | `node scripts/sync-page-guard.mjs` | `git diff --exit-code` tras regenerar |
| `extension/icons/*.png` | `node scripts/make-icons.mjs` | `git diff --exit-code` tras regenerar |
| `docs/img/*.png` | `node scripts/make-screenshots.mjs` | No corre en CI (necesita Chromium) |

Regenerar todo:

```bash
node scripts/sync-page-guard.mjs && node scripts/make-icons.mjs
```

> **Nunca edites `extension/page_guard_engine.js` a mano.** Es una copia
> generada de `core/page_guard_engine.js`. La copia existe porque una extensión
> MV3 no puede importar módulos fuera de su propia raíz. Si la editas, CI cae.

## Ejecución de pruebas

```bash
node --test
```

Salida verificada durante este análisis:

```text
ℹ tests 160
ℹ suites 48
ℹ pass 160
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
```

Un solo archivo:

```bash
node --test test/rule_engine.test.js
```

Con filtro por nombre de test:

```bash
node --test --test-name-pattern="lookalike"
```

## Las tres puertas de calidad

Además de los tests, el repositorio tiene tres verificaciones propias. Ninguna
necesita dependencias:

```bash
node scripts/check-syntax.mjs
```

Comprueba que todo `.js`/`.mjs` parsea (con `node --check`, que **parsea sin
ejecutar**), que ningún JSON está corrupto, que nadie dejó un `console.log` o un
`debugger`, y que ningún archivo mezcla CRLF con LF.

```bash
node scripts/check-local-only.mjs
```

Comprueba el claim central en cinco frentes: cero dependencias declaradas,
ninguna llamada de red fuera de loopback, ningún recurso remoto en HTML o CSS,
`connect-src` de la extensión limitado a loopback, y ningún bind a `0.0.0.0`.

```bash
node scripts/check-page-guard-privacy.mjs
```

Comprueba la frontera de privacidad de Browser Guard: sin `.value`, sin HTML
crudo, sin capturas ni rasterizado de canvas, sin listeners de teclado o pegado,
sin `FormData`, sin `webRequest`, sin `eval`, sin ningún sumidero de red, y con
el descriptor filtrado por una lista de claves que coincide con la del motor.

```bash
node scripts/sync-page-guard.mjs --check
```

Comprueba que la copia del motor en la extensión es idéntica a su fuente.

### Todo de una vez

```bash
npm run ci
```

O el equivalente que replica exactamente el job `quality` de GitHub Actions,
incluido el humo del CLI:

```bash
./scripts/ci-local.sh
```

En Windows:

```powershell
.\scripts\ci-local.ps1
```

Salida final esperada: `CI local: TODO VERDE`.

## Referencia rápida de scripts de npm

| Script | Comando real | Para qué |
|---|---|---|
| `npm start` | `node server/cli.js` | Arranca el panel |
| `npm run dev` | `node server/cli.js --open` | Arranca y abre el navegador |
| `npm test` | `node --test` | Suite completa |
| `npm run check` | `node scripts/check-syntax.mjs` | Puerta 1 |
| `npm run check:local-only` | `node scripts/check-local-only.mjs` | Puerta 2 |
| `npm run check:page-guard` | `node scripts/check-page-guard-privacy.mjs` | Puerta 3 |
| `npm run check:sync` | `node scripts/sync-page-guard.mjs --check` | Motor sincronizado |
| `npm run sync:page-guard` | `node scripts/sync-page-guard.mjs` | Regenera la copia del motor |
| `npm run fixtures` | `node scripts/serve-fixtures.mjs` | Servidor de fixtures |
| `npm run ci` | Encadena las cuatro puertas + tests | CI local |

> `scripts/docs-to-pdf.mjs` no tiene alias en `package.json`; se invoca
> directamente. Ver [13](13-deployment-and-operations.md#generación-de-los-pdf-de-la-documentación).

## Errores frecuentes durante la instalación

| Síntoma | Causa | Solución |
|---|---|---|
| `El puerto 7317 ya esta en uso.` | Otro proceso ocupa el puerto (a menudo otra instancia del propio panel) | El propio mensaje lo dice: `node server/cli.js --port 7318` |
| `--port necesita un numero entre 1 y 65535` | Valor de puerto no válido | Corrige el argumento; el CLI sale con código 2 |
| `Argumento desconocido: …` | Errata en un flag | `node server/cli.js --help` |
| El popup dice *«El panel local no responde en 127.0.0.1:7317»* | El panel no está arrancado, o está en otro puerto | Arranca el panel, o ajusta el puerto en el popup |
| El panel muestra el banner de demostración | Arrancó en modo demo y aún no llegó una captura | Pulsa *Capturar ahora* en la extensión, o arranca con `--no-demo` |
| La pestaña *Páginas sospechosas* dice «superficie no disponible» | Browser Guard está desactivado (es el estado por defecto) | Actívalo en el popup con consentimiento informado |
| Los fixtures no disparan nada en `http://localhost:8099` | El manifiesto excluye `localhost` y `127.0.0.1` | Usa `http://fixtures.localhost:8099/` |
| `SyntaxError: Unexpected token` al arrancar | Node < 20 | `node --version`; actualiza |
| CI falla en *«El motor copiado coincide con su fuente»* | Se editó `extension/page_guard_engine.js` a mano | `node scripts/sync-page-guard.mjs` y commitea la copia regenerada |
| `Error: Cannot find module` tras copiar solo `server/` | El servidor importa `core/` | Copia también `core/` y `web/`, o usa el ZIP del panel |

Guía extendida de diagnóstico en
[14 · Solución de problemas](14-troubleshooting.md) y en
[`../TROUBLESHOOTING.md`](../TROUBLESHOOTING.md).

## Desinstalación y borrado de datos

```bash
rm -rf ~/.rootcause-web
```

En PowerShell:

```powershell
Remove-Item -Recurse -Force "$env:USERPROFILE\.rootcause-web"
```

Eso borra **toda** la evidencia local: historial y configuración. La extensión se
quita desde `chrome://extensions`, lo que elimina también su
`chrome.storage.local` (ajustes y eventos de Browser Guard). El repositorio se
borra como cualquier carpeta.

---

← [01 · Descripción general](01-system-overview.md) · [Índice](README.md) · Siguiente → [03 · Arquitectura](03-architecture.md)
