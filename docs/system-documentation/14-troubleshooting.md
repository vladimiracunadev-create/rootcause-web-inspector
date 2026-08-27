# 14 · Solución de problemas

← [Índice](README.md)

> La guía orientada a usuario está en
> [`../TROUBLESHOOTING.md`](../TROUBLESHOOTING.md). Este documento añade los
> problemas de desarrollo, CI y empaquetado, y para cada caso: síntoma, causa,
> diagnóstico, solución, archivos implicados y **riesgo de la solución**.

## Índice por área

- [Instalación y arranque](#instalación-y-arranque)
- [Extensión y conexión con el panel](#extensión-y-conexión-con-el-panel)
- [Datos y superficies](#datos-y-superficies)
- [Browser Guard](#browser-guard)
- [Configuración y umbrales](#configuración-y-umbrales)
- [Historial y persistencia](#historial-y-persistencia)
- [Export forense](#export-forense)
- [Tests y puertas de calidad](#tests-y-puertas-de-calidad)
- [CI y release](#ci-y-release)
- [Documentación y PDF](#documentación-y-pdf)
- [Comandos útiles de diagnóstico](#comandos-útiles-de-diagnóstico)

---

## Instalación y arranque

### El puerto ya está en uso

| | |
|---|---|
| **Síntoma** | `El puerto 7317 ya esta en uso.` y salida con código 1 |
| **Causa** | Otro proceso ocupa el puerto, a menudo otra instancia del propio panel |
| **Diagnóstico** | `netstat -ano \| findstr :7317` (Windows) o `lsof -i :7317` (Unix) |
| **Solución** | Usar otro puerto: `node server/cli.js --port 7318`, **y ajustarlo también en el popup de la extensión** |
| **Archivos** | [server/cli.js](../../server/cli.js) |
| **Riesgo** | Ninguno. Olvidar cambiarlo en el popup deja la extensión sin conexión |

### `SyntaxError` al arrancar

| | |
|---|---|
| **Síntoma** | `SyntaxError: Unexpected token` o errores con `import` |
| **Causa** | Node anterior a 20.11 |
| **Diagnóstico** | `node --version` |
| **Solución** | Actualizar Node |
| **Riesgo** | Ninguno |

### `Cannot find module` tras copiar archivos

| | |
|---|---|
| **Síntoma** | `Error: Cannot find module '../core/rule_engine.js'` |
| **Causa** | Se copió `server/` sin `core/`. El servidor importa el núcleo, y el panel se sirve desde `web/` |
| **Diagnóstico** | Comprobar que existen `core/`, `server/` y `web/` |
| **Solución** | Copiar las tres carpetas, o usar `rootcause-web-panel-<v>.zip` |
| **Riesgo** | Ninguno |

### `--port necesita un numero entre 1 y 65535`

| | |
|---|---|
| **Síntoma** | Ese mensaje y salida con código 2 |
| **Causa** | Valor no entero o fuera de rango |
| **Solución** | Corregir el argumento |
| **Archivos** | `parseArgs()` en [server/cli.js](../../server/cli.js) |

### El panel arranca pero el navegador no se abre con `--open`

| | |
|---|---|
| **Síntoma** | El panel escucha, pero no aparece ninguna ventana |
| **Causa** | No hay navegador por defecto, o el entorno es headless |
| **Diagnóstico** | Abrir la URL a mano |
| **Solución** | Ninguna necesaria: `openBrowser()` ignora el fallo **a propósito** — el panel sigue levantado y la URL ya se imprimió |
| **Riesgo** | Ninguno. No es un error |

---

## Extensión y conexión con el panel

### «El panel local no responde en 127.0.0.1:7317»

| | |
|---|---|
| **Síntoma** | Ese mensaje en el popup, badge en `?` gris |
| **Causa** | El panel no está arrancado, o está en otro puerto |
| **Diagnóstico** | `curl -s http://127.0.0.1:7317/api/health` |
| **Solución** | Arrancar el panel, o corregir **Puerto del panel local** en el popup |
| **Archivos** | `captureAndSend()` en [extension/background.js](../../extension/background.js) |
| **Riesgo** | Ninguno |

> Es el caso **habitual**, no un fallo. El mensaje del código lo dice: *«El caso
> habitual no es un fallo: es que el panel local no esta corriendo.»*

### «El panel respondio 403»

| | |
|---|---|
| **Síntoma** | `El panel respondio 403` |
| **Causa** | Una de las dos guardas rechazó la petición: `Host` no loopback, o `Origin` no permitido |
| **Diagnóstico** | Comprobar la respuesta: `{"error":"host-not-allowed"}` o `{"error":"origin-not-allowed"}` |
| **Solución** | Acceder por `127.0.0.1` o `localhost`, nunca por un dominio que resuelva ahí ni por una IP de red |
| **Archivos** | `hostIsLoopback()`, `originIsAllowed()` en [server/server.js](../../server/server.js) |
| **Riesgo** | **Alto si se «arregla» relajando las guardas.** Son la única barrera entre la evidencia y cualquier página web abierta. No tocar |

### «El panel respondio 413»

| | |
|---|---|
| **Síntoma** | `El panel respondio 413` |
| **Causa** | El snapshot superó los 12 MB |
| **Diagnóstico** | La respuesta trae `maxBytes` |
| **Solución** | Reducir la ventana de descargas en el popup; limpiar cookies si hay decenas de miles |
| **Archivos** | `MAX_BODY_BYTES` en [server/server.js](../../server/server.js) |
| **Riesgo** | Subir el tope permite que un emisor manipulado agote memoria. Cambiarlo con criterio |

### El badge no cambia de color

| | |
|---|---|
| **Síntoma** | El icono no muestra `OK`, `!` o `!!` |
| **Causa** | La API de acción no está disponible en esa pestaña |
| **Diagnóstico** | Abrir el popup: el semáforo se pinta igual |
| **Solución** | Ninguna. `paintBadge()` ignora el fallo a propósito |
| **Riesgo** | Ninguno |

### La extensión no aparece tras cargarla

| | |
|---|---|
| **Síntoma** | «Cargar descomprimida» falla o no lista nada |
| **Causa** | Se seleccionó la raíz del repositorio en vez de `extension/` |
| **Diagnóstico** | La carpeta elegida debe contener `manifest.json` |
| **Solución** | Seleccionar exactamente `extension/` |
| **Riesgo** | Ninguno |

### La auto-captura no se dispara

| | |
|---|---|
| **Síntoma** | El panel no recibe capturas nuevas |
| **Causa** | `autoCapture` desactivado, o el service worker dormido |
| **Diagnóstico** | En `chrome://extensions`, «Service worker» → inspeccionar |
| **Solución** | Activar la casilla en el popup, o pulsar *Capturar ahora* |
| **Archivos** | `syncAlarm()` en [extension/background.js](../../extension/background.js) |
| **Riesgo** | Un intervalo muy bajo captura constantemente y gasta batería |

---

## Datos y superficies

### El panel muestra «superficie no disponible»

| | |
|---|---|
| **Síntoma** | Una pestaña muestra ese aviso con un motivo |
| **Causa** | Depende del motivo: API ausente, error de la API, o Browser Guard apagado |
| **Diagnóstico** | Pestaña **Navegador** → tabla de cobertura, columna *Motivo* |
| **Solución** | Según el motivo. La tabla de motivos completa está en [05 · Referencia técnica](05-technical-reference.md#motivos-de-superficie-no-disponible) |
| **Riesgo** | Ninguno. **Esto es el producto funcionando correctamente**: declara lo que no pudo mirar en vez de fingir un cero |

### El diagnóstico sale marcado como PARCIAL

| | |
|---|---|
| **Síntoma** | *«diagnóstico PARCIAL: faltan superficies»* junto al semáforo |
| **Causa** | `ruleSurfaceAvailability()` detectó al menos una superficie no disponible |
| **Diagnóstico** | Hallazgo `surface-unavailable`, campo `evidence.detail` |
| **Solución** | Instalar o reactivar la extensión y volver a capturar |
| **Riesgo** | Ninguno. Es una función, no un fallo |

### Faltan sitios en «Permisos de sitio»

| | |
|---|---|
| **Síntoma** | Un sitio con la cámara concedida no aparece |
| **Causa** | **Límite del navegador**: `chrome.contentSettings` no permite *enumerar*, solo *preguntar por un origen* |
| **Diagnóstico** | El `reason` lo declara: `solo-origenes-conocidos: …` |
| **Solución** | Ninguna posible desde una extensión. Consultar `chrome://settings/content` |
| **Archivos** | `collectSitePermissions()` en [extension/collectors.js](../../extension/collectors.js) |
| **Riesgo** | Ninguno |

### Faltan orígenes en «Almacenamiento»

| | |
|---|---|
| **Síntoma** | Un sitio con mucho `localStorage` no aparece |
| **Causa** | Solo se mide donde hay una pestaña abierta |
| **Diagnóstico** | El `reason` lo declara: `solo-pestanas-abiertas: …` |
| **Solución** | Abrir el sitio y volver a capturar |
| **Riesgo** | Ninguno |

### `Do Not Track` o «Cookies de terceros» aparecen como `unknown`

| | |
|---|---|
| **Síntoma** | El valor es `unknown` en la pestaña Navegador |
| **Causa** | El permiso `privacy` **no está declarado** en el manifiesto |
| **Diagnóstico** | `collectBrowser()` deja `unknown` cuando `chrome.privacy` no está disponible |
| **Solución** | Ninguna, y es correcto: `ruleBrowserSurface()` **no emite hallazgo** con `unknown`. No se inventa nada |
| **Riesgo** | Añadir el permiso `privacy` amplía la superficie de permisos por poca ganancia |

### La demo no se va

| | |
|---|---|
| **Síntoma** | Banner de demostración permanente |
| **Causa** | El panel arrancó en modo demo y aún no llegó una captura real |
| **Solución** | Capturar desde la extensión, o arrancar con `--no-demo` |
| **Riesgo** | Ninguno. La demo **siempre** está marcada; nunca se confunde con datos reales |

---

## Browser Guard

### La pestaña «Páginas sospechosas» dice que no está disponible

| | |
|---|---|
| **Síntoma** | Aviso con motivo `browser-guard-desactivado-por-el-usuario` |
| **Causa** | Es el **estado por defecto** |
| **Solución** | Activarlo en el popup, con el consentimiento informado |
| **Riesgo** | Activarlo hace que la extensión analice la estructura de las páginas visitadas. Es la decisión que el consentimiento informado pone en manos del usuario |

### La captura es del esquema 1 y Browser Guard no aparece

| | |
|---|---|
| **Síntoma** | *«Esta captura usa el esquema 1 y Browser Guard llegó en el esquema 2…»* |
| **Causa** | Snapshot anterior a la existencia de la superficie |
| **Solución** | Capturar de nuevo con una extensión actualizada |
| **Riesgo** | Ninguno. **No es que no se detectara nada: es que todavía no se miraba** |

### Los fixtures no disparan nada

| | |
|---|---|
| **Síntoma** | `bitb-simulado.html` no genera aviso |
| **Causa** | Se abrió por `http://localhost:8099` o `http://127.0.0.1:8099`, que el manifiesto **excluye**; o por `file://`, donde el content script no se inyecta; o Browser Guard está apagado |
| **Diagnóstico** | Comprobar la URL y el estado de la protección |
| **Solución** | Abrir **`http://fixtures.localhost:8099/`** con la protección activada |
| **Archivos** | [scripts/serve-fixtures.mjs](../../scripts/serve-fixtures.mjs), `content_scripts` del manifiesto |
| **Riesgo** | Ninguno |

### `canvas-no-detectable.html` no dispara

| | |
|---|---|
| **Síntoma** | Ese fixture no genera aviso |
| **Causa** | **Es el comportamiento esperado.** Una ventana falsa pintada entera en `canvas` escapa al detector: si el dominio está pintado, no se puede leer |
| **Solución** | Ninguna. El fixture existe para documentar ese límite |
| **Riesgo** | Ninguno |

### Demasiados avisos en un dominio legítimo

| | |
|---|---|
| **Síntoma** | Falsos positivos repetidos |
| **Causa** | La estructura de ese sitio coincide con el patrón |
| **Diagnóstico** | Abrir *Evidencia* en el popup y ver qué señales se activaron |
| **Solución** | Botón *✓ Confiar* del popup |
| **Riesgo** | **Medio.** Silencia **todos** los avisos futuros sobre ese dominio y **borra los eventos previos**. No hay forma de quitarlo desde la interfaz |

### No llegan notificaciones del sistema

| | |
|---|---|
| **Síntoma** | El badge avisa, pero no hay notificación |
| **Causa** | El permiso `notifications` es **opcional** y no fue concedido |
| **Diagnóstico** | El popup muestra *«Sin permiso de notificaciones: el aviso sigue en el icono y en este popup»* |
| **Solución** | Activar la casilla y conceder el permiso |
| **Riesgo** | Ninguno. La detección funciona entera sin él |

### El popup no muestra el último evento

| | |
|---|---|
| **Síntoma** | «Sin eventos sospechosos en esta pestaña» habiendo habido uno |
| **Causa** | El service worker se durmió y perdió el mapa `lastByTab` en memoria |
| **Diagnóstico** | La lista completa de eventos sigue en `pageGuardState().events` |
| **Solución** | Ninguna: hay respaldo por dominio de la pestaña activa. Si el dominio cambió, el evento ya no aplica |
| **Archivos** | `pageGuardState()` en [extension/page_guard_background.js](../../extension/page_guard_background.js) |
| **Riesgo** | Ninguno. **Es deliberado**: persistir el mapa por pestaña convertiría el historial de amenazas en un historial de navegación |

---

## Configuración y umbrales

### Un umbral guardado no tiene efecto

| | |
|---|---|
| **Síntoma** | El valor vuelve al anterior o la regla no cambia |
| **Causa** | `resolveConfig()` descartó el valor: no es número finito ≥ 0, o la clave no existe en `DEFAULT_CONFIG` |
| **Diagnóstico** | `curl -s http://127.0.0.1:7317/api/config` y comparar |
| **Solución** | Usar un número entero no negativo |
| **Riesgo** | Ninguno. El descarte es la protección |

### El historial crece sin parar

| | |
|---|---|
| **Síntoma** | `history.jsonl` muy grande |
| **Causa** | `historyLimit` en `0` o negativo — **desactiva el recorte** |
| **Diagnóstico** | `GET /api/config` |
| **Solución** | Poner un límite finito; el recorte se aplicará en la siguiente captura |
| **Archivos** | `enforceLimit()` en [server/history_store.js](../../server/history_store.js) |
| **Riesgo** | **Bajar el límite borra capturas antiguas de forma irreversible** |

### Un umbral crítico por debajo del de advertencia

| | |
|---|---|
| **Síntoma** | El nivel de advertencia nunca aparece |
| **Causa** | Las reglas evalúan primero la condición de crítico |
| **Diagnóstico** | Comparar los pares `*Warning` / `*Critical` |
| **Solución** | Corregir a mano, o *Restaurar* |
| **Riesgo** | Ninguno. `Requiere validación:` no hay comprobación de coherencia |

---

## Historial y persistencia

### El historial aparece vacío

| | |
|---|---|
| **Síntoma** | «Todavía no hay capturas guardadas» |
| **Causa** | Aún no llegó ninguna captura real (`POST /api/demo` **no** persiste), o `ROOTCAUSE_WEB_HOME` cambió |
| **Diagnóstico** | `ls ~/.rootcause-web/` y `echo $ROOTCAUSE_WEB_HOME` |
| **Solución** | Capturar desde la extensión |
| **Riesgo** | Ninguno |

### `500 internal-error` al capturar

| | |
|---|---|
| **Síntoma** | `{"error":"internal-error","detail":"…"}` |
| **Causa probable** | `ensureDataDir()` no pudo crear el directorio (permisos, ruta inválida) |
| **Diagnóstico** | El `detail` de la respuesta trae el mensaje real |
| **Solución** | Corregir permisos o `ROOTCAUSE_WEB_HOME` |
| **Riesgo** | Ninguno |

### Faltan entradas del historial

| | |
|---|---|
| **Síntoma** | Menos entradas de las esperadas |
| **Causa** | Retención (`historyLimit`), o una línea corrupta descartada |
| **Diagnóstico** | `wc -l ~/.rootcause-web/history.jsonl` y comparar con las que devuelve la API |
| **Solución** | Ninguna: la línea corrupta es irrecuperable. **El resto del historial sigue siendo evidencia válida** |
| **Archivos** | `readHistory()` en [server/history_store.js](../../server/history_store.js) |
| **Riesgo** | Ninguno |

### `config.json` corrupto

| | |
|---|---|
| **Síntoma** | Los umbrales vuelven a los valores por defecto |
| **Causa** | El archivo no parsea |
| **Diagnóstico** | `node -e "JSON.parse(require('fs').readFileSync(process.env.HOME+'/.rootcause-web/config.json','utf8'))"` |
| **Solución** | Borrar el archivo y volver a guardar desde el panel |
| **Riesgo** | Ninguno. **El panel no se rompe**; hay un test que lo garantiza |

---

## Export forense

### `409 no-snapshot` al exportar

| | |
|---|---|
| **Síntoma** | Ese error, o el toast «No hay captura que exportar» |
| **Causa** | No hay evaluación en memoria (arranque con `--no-demo` sin captura, o reinicio del proceso) |
| **Solución** | Capturar, o cargar la demo |
| **Riesgo** | Ninguno |

### La huella no verifica

| | |
|---|---|
| **Síntoma** | `verifyForensicExport()` devuelve `false` |
| **Causa** | El documento se editó, o se reformateó (un formateador de JSON **no** cambia la huella, porque se recalcula sobre JSON canónico; pero cambiar un valor sí) |
| **Diagnóstico** | Comparar con el original |
| **Solución** | Volver a exportar |
| **Riesgo** | **La huella detecta ediciones, no las impide.** Quien edite el documento puede recalcular la huella: es integridad, no no-repudio |

---

## Tests y puertas de calidad

### `check-syntax.mjs` falla por `console.log`

| | |
|---|---|
| **Síntoma** | `quedo un console.log` |
| **Causa** | Resto de depuración |
| **Solución** | Quitarlo, o usar `process.stdout.write` si la salida es intencional |
| **Riesgo** | Ninguno |

### `check-syntax.mjs` falla por mezcla CRLF/LF

| | |
|---|---|
| **Síntoma** | `mezcla finales de linea CRLF y LF` |
| **Causa** | Un editor guardó con finales mixtos |
| **Diagnóstico** | `file <archivo>` o `git diff --stat` |
| **Solución** | Normalizar a LF. `.gitattributes` ya declara `* text=auto eol=lf` |
| **Riesgo** | Ninguno |

### `check-local-only.mjs` falla

| | |
|---|---|
| **Síntoma** | `El claim "solo local" NO se sostiene` |
| **Causas posibles** | Una dependencia declarada; un `fetch` a destino no loopback; una URL remota literal en un archivo **con sumidero de red**; un recurso remoto en HTML/CSS; `connect-src` abierto; bind a `0.0.0.0` |
| **Diagnóstico** | El script imprime archivo, línea y motivo |
| **Solución** | Revertir el cambio |
| **Riesgo** | **Máximo si se «arregla» relajando el script.** Es el claim central del producto |

### `check-page-guard-privacy.mjs` falla

| | |
|---|---|
| **Síntoma** | `La frontera de privacidad de Browser Guard NO se sostiene` |
| **Causas frecuentes** | Se añadió `.value`, `innerHTML`, un listener de teclado o pegado, `FormData`, un `fetch`; el descriptor divergió entre content script y motor; una lectura de `textContent` sin acotar |
| **Diagnóstico** | El script imprime archivo, línea y regla incumplida |
| **Solución** | Revertir. Si el cambio es necesario, **hay que justificar por qué la frontera debe moverse**, no relajar el script |
| **Riesgo** | **Máximo.** Es la garantía de privacidad de la única capa que mira dentro de las páginas |

### `sync-page-guard.mjs --check` falla

| | |
|---|---|
| **Síntoma** | `El motor de Browser Guard esta DESINCRONIZADO` |
| **Causa** | Se editó `extension/page_guard_engine.js` a mano, o se cambió la fuente sin regenerar |
| **Solución** | `node scripts/sync-page-guard.mjs` y commitear la copia |
| **Riesgo** | Si se edita la copia y no la fuente, **el panel y la advertencia del navegador se contradicen**. Por eso CI lo impide |

### Un test falla tras cambiar un umbral por defecto

| | |
|---|---|
| **Síntoma** | Fallan casos de `rule_engine.test.js` |
| **Causa** | Los tests construyen snapshots mínimos calibrados a los umbrales por defecto |
| **Solución** | Ajustar el test **solo si el cambio de umbral es intencional**, no para que pase |
| **Riesgo** | Ajustar tests para que pasen sin entender por qué fallaron es la forma más rápida de perder la red de seguridad |

---

## CI y release

### El job `page-guard` falla en `git diff --exit-code`

| | |
|---|---|
| **Causa** | La copia del motor no está sincronizada en el commit |
| **Solución** | Regenerar en local y commitear |
| **Riesgo** | Ninguno |

### El job `extension` falla en los iconos

| | |
|---|---|
| **Causa** | Los PNG versionados no coinciden con lo que produce `make-icons.mjs` |
| **Solución** | `node scripts/make-icons.mjs` y commitear |
| **Riesgo** | Ninguno |

### El release falla en «Coherencia de version»

| | |
|---|---|
| **Síntoma** | `El tag no coincide con package.json` o `…con extension/manifest.json` |
| **Causa** | Se creó el tag sin actualizar los dos archivos |
| **Solución** | Actualizar, commitear, borrar el tag y volver a crearlo |
| **Riesgo** | **Cuidado adicional:** `PRODUCT_VERSION` en `core/models.js` **no se comprueba** y puede quedar atrás. Revisarlo a mano |

### El job `local-only` falla en `npm ls`

| | |
|---|---|
| **Causa** | Existe `package-lock.json`, o hay dependencias instaladas |
| **Solución** | Borrar el lockfile; el repositorio es de cero dependencias por diseño |
| **Riesgo** | Ninguno |

---

## Documentación y PDF

### `docs-to-pdf.mjs` no encuentra Chromium

| | |
|---|---|
| **Síntoma** | `No encuentro un Chromium instalado.` |
| **Solución** | `node scripts/docs-to-pdf.mjs --chrome "<ruta al ejecutable>"` |
| **Riesgo** | Ninguno |

### Los diagramas salen como bloque de código

| | |
|---|---|
| **Síntoma** | Aviso *«Diagrama Mermaid no rasterizado en este build»* |
| **Causa** | `mmdc` no está instalado |
| **Solución** | `npm install -g @mermaid-js/mermaid-cli` y regenerar |
| **Riesgo** | Ninguno. **Se degrada, no se miente**: el código fuente del diagrama se conserva íntegro |

### Un PDF no refleja el Markdown

| | |
|---|---|
| **Síntoma** | El PDF está desactualizado |
| **Causa** | El script **no corre en CI**: hay que ejecutarlo a mano |
| **Solución** | `node scripts/docs-to-pdf.mjs` |
| **Riesgo** | Ninguno, pero es una fuente conocida de desincronización. Ver [15](15-risks-and-technical-debt.md) |

### Un diagrama sale muy pequeño

| | |
|---|---|
| **Síntoma** | El texto del diagrama apenas se lee |
| **Causa** | El diagrama es mucho más alto que ancho, y `fitSvgToPage()` lo escala para que quepa entero en una página |
| **Solución** | **Rediseñar el diagrama**, no el generador: reducir nodos o cambiar la dirección del flujo a `LR` |
| **Archivos** | `fitSvgToPage()` en [scripts/docs-to-pdf.mjs](../../scripts/docs-to-pdf.mjs) |
| **Riesgo** | Quitar el ajuste haría que los diagramas altos se partan entre dos páginas |

---

## Comandos útiles de diagnóstico

Estado del panel:

```bash
curl -s http://127.0.0.1:7317/api/health
```

Veredicto actual sin abrir el navegador:

```bash
node server/cli.js --check
```

Umbrales activos:

```bash
curl -s http://127.0.0.1:7317/api/config
```

Cuántas capturas hay guardadas:

```bash
curl -s "http://127.0.0.1:7317/api/history?limit=0"
```

Dónde viven los datos:

```bash
node -e "import('./server/paths.js').then(m => process.stdout.write(m.dataDir() + '\n'))"
```

Tamaño del historial:

```bash
wc -l ~/.rootcause-web/history.jsonl
```

Verificar que la última línea del historial es JSON válido:

```bash
tail -1 ~/.rootcause-web/history.jsonl | node -e "let s='';process.stdin.on('data',c=>s+=c).on('end',()=>{JSON.parse(s);process.stdout.write('OK\n')})"
```

Todas las puertas de calidad de una vez:

```bash
npm run ci
```

Réplica exacta del job `quality` de CI:

```bash
./scripts/ci-local.sh
```

Comprobar que el motor está sincronizado:

```bash
node scripts/sync-page-guard.mjs --check
```

Un solo archivo de tests, con más detalle:

```bash
node --test test/page_guard_engine.test.js
```

---

← [13 · Despliegue y operación](13-deployment-and-operations.md) · [Índice](README.md) · Siguiente → [15 · Riesgos y deuda técnica](15-risks-and-technical-debt.md)
