# 12 · Pruebas y calidad

← [Índice](README.md)

> La estrategia narrada por el propio proyecto está en
> [`../TESTING.md`](../TESTING.md). Este documento añade el análisis de
> cobertura observable y la propuesta priorizada de lo que falta.

## Estado verificado

Ejecutado durante este análisis, en Node v24.11.1:

```bash
node --test
```

```text
ℹ tests 160
ℹ suites 48
ℹ pass 160
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 6398.5275
```

Las cuatro puertas de calidad, también verificadas:

| Comando | Resultado |
|---|---|
| `node scripts/check-syntax.mjs` | `✔ 37 archivo(s) revisados: sintaxis correcta, sin restos de depuracion.` |
| `node scripts/check-local-only.mjs` | `✔ Solo local, comprobado` (5 garantías) |
| `node scripts/check-page-guard-privacy.mjs` | `✔ Frontera de privacidad de Browser Guard, comprobada` (8 garantías) |
| `node scripts/sync-page-guard.mjs --check` | `✔ Motor de Browser Guard sincronizado (core → extension).` |
| `node server/cli.js --check` | `🔴 Veredicto: Critico · puntaje 240` · 15 hallazgos |

## Tipos de prueba presentes

| Tipo | Presente | Dónde |
|---|---|---|
| **Unitarias** | Sí | `rule_engine`, `page_guard_engine`, `snapshot_json`, `demo_snapshot` |
| **Integración (HTTP real)** | Sí | `server.test.js` levanta el servidor en un puerto efímero y le habla por HTTP |
| **Integración (E/S de disco)** | Sí | `history_store.test.js` usa un directorio temporal real |
| **Con simulación de plataforma** | Sí | `page_guard_background.test.js` simula `chrome.*` |
| **De propiedad / invariante** | Sí | Sincronía de la copia del motor, canonicidad del JSON, cobertura de señales |
| **Manuales guiadas** | Sí | 7 fixtures HTML con servidor propio |
| **De regresión visual** | No | — |
| **End-to-end con navegador real** | **No** | Los fixtures lo suplen a mano |
| **De carga / rendimiento** | No | — |
| **De mutación** | No | — |

## Cobertura por módulo

**No hay herramienta de cobertura configurada**, así que no hay porcentaje de
línea. `No documentado en el repositorio.` Lo que sigue es cobertura observable:
qué módulos tienen tests que ejercitan sus caminos.

| Módulo | Archivo de test | Cobertura observable | Valoración |
|---|---|---|---|
| `core/rule_engine.js` | `rule_engine.test.js` (33) | Las 16 familias, escalado de severidad, umbrales, utilidades de dominio | **Alta** |
| `core/page_guard_engine.js` | `page_guard_engine.test.js` (55) | Detección, falsos positivos, Punycode, confusables, normalización, límites | **Muy alta** |
| `core/models.js` | Indirecta desde 4 archivos | `normalizeSnapshot`, `summarize`, esquema 1 vs 2 | **Alta** |
| `core/config.js` | Indirecta | `resolveConfig` vía `PUT /api/config` y umbrales de reglas | **Media-alta** |
| `core/snapshot_json.js` | `snapshot_json.test.js` (10) | Canonicidad, huella, verificación, resumen de superficies | **Alta** |
| `core/demo_snapshot.js` | `demo_snapshot.test.js` (9) | Marcado como demo, superficies, determinismo | **Alta** |
| `core/strings/es.js` | Indirecta | `findingText` vía CLI y panel | **Baja** |
| `core/strings/en.js` | **Ninguna** | — | **Nula** |
| `server/server.js` | `server.test.js` (20) | 8 rutas, 4 guardas, traversal, cabeceras | **Alta** |
| `server/history_store.js` | `history_store.test.js` (10) | Retención, corrupción, config inválida | **Alta** |
| `server/paths.js` | Indirecta | `ROOTCAUSE_WEB_HOME` en dos suites | **Media** |
| `server/cli.js` | **Ninguna directa** | Humo en CI: `--check` y arranque real | **Baja** |
| `extension/page_guard_background.js` | `page_guard_background.test.js` (23) | Estado apagado, dominio real, privacidad de lo persistido, emisor ajeno | **Alta** |
| `extension/page_guard_content.js` | **Ninguna** | Cubierto por `check-page-guard-privacy.mjs` (estático) y 7 fixtures (manual) | **Baja en test automático** |
| `extension/collectors.js` | **Ninguna** | — | **Nula** |
| `extension/background.js` | **Ninguna** | — | **Nula** |
| `extension/popup.js` | **Ninguna** | — | **Nula** |
| `extension/warning.js` | **Ninguna** | Cubierto por el script de privacidad | **Nula** |
| `web/app.js` | **Ninguna** | Un test comprueba que el panel importa el motor real | **Nula** |
| `scripts/*.mjs` | **Ninguna** | Se ejecutan ellos mismos en CI | **Indirecta** |

## Qué prueba cada archivo

### `test/rule_engine.test.js` — 33 casos

Utilidades de dominio (6), puntaje de extensiones (3), y luego una o dos por
familia de regla. Casos destacables por lo que **niegan**:

- *«las cookies de localhost no se juzgan: son tu propio entorno de desarrollo»*
- *«una extension desactivada no cuenta: no puede hacer nada»*
- *«el propio colector queda fuera de la regla pero sigue en el snapshot»*
- *«una descarga fuera de la ventana de observacion no cuenta»*
- *«un `thirdPartyCookies` desconocido no inventa un hallazgo»*
- *«una superficie ausente NO se trata como vacia: normalizar no puede apagar reglas»*

El helper `baseSnapshot()` recorre `SURFACES` en vez de una lista copiada, con un
comentario que explica el porqué: cuando el modelo gane una superficie, el helper
la incluirá solo y los tests no mentirán diciendo que el snapshot estaba
completo.

### `test/page_guard_engine.test.js` — 55 casos

El archivo más grande. Su cabecera declara la estrategia:

> La mitad de esta suite prueba lo que el detector NO hace. Un detector de
> phishing sin tests de falso positivo es un generador de ruido con buena prensa.

Y se cumple. Casos de falso positivo:

| Caso | Qué garantiza |
|---|---|
| *«flotar por encima de todo no es un hallazgo»* | Un banner de cookies no dispara |
| *«no se considera BitB: sin dominio ajeno reclamado no hay suplantacion»* | Un modal legítimo no dispara |
| *«tampoco cuando el modal reclama un subdominio del mismo sitio»* | Subdominios propios no disparan |
| *«sin overlay que imite una ventana, un campo de contraseña no genera nada»* | Un login normal no dispara |
| *«goggle.com puntua menos que un homografo y NO llega a advertencia»* | Fija el límite de la distancia tipográfica |
| *«no marca dominios normales que solo se parecen de lejos»* | — |
| *«accounts.google.com es el sitio de verdad, no una imitacion»* | El propio proveedor no se acusa |
| *«las excepciones locales protegen a github.io de su propia marca»* | — |

Y tres tests de **invariante estructural**, poco habituales y muy valiosos:

- *«la copia de la extension contiene la fuente sin una sola diferencia»* — lee
  ambos archivos del disco y compara.
- *«la lista de dominios protegidos es la MISMA en las dos»*.
- *«cada señal conocida tiene peso y familia declarados»* — impide añadir una
  señal a medias.

### `test/page_guard_background.test.js` — 23 casos

Simula `chrome.*` con lo mínimo que el módulo usa. Su cabecera es honesta sobre
el alcance: *«un mock del navegador no demuestra que Chrome se comporte asi, pero
si demuestra que NUESTRA logica hace lo que dice»*.

Los cuatro tests de privacidad son la joya de la suite. Usan deliberadamente una
URL con partes sensibles —`https://…/entrar?usuario=vlad#token`— y luego afirman
que **nada de eso** aparece en lo persistido:

```javascript
for (const forbidden of ['/entrar', 'usuario=vlad', '#token', 'vlad']) { … }
```

Y *«descarta rasgos desconocidos y todo lo que huela a contenido»* envía
`{passwordField:true, inventado:true, pageHtml:'<form>…</form>'}` y comprueba que
solo sobrevive el rasgo conocido.

### `test/server.test.js` — 20 casos

Integración real: levanta el servidor en un puerto efímero (`listen(0, …)`) y le
habla por HTTP. El directorio de datos se redirige a un temporal.

Su cabecera justifica por qué no usa mocks: *«las guardas de seguridad (Host y
Origin) son la unica barrera entre tu evidencia y cualquier pagina web abierta en
el navegador — merecen probarse contra el servidor de verdad»*.

Cubre las 8 rutas, las 4 guardas, el preflight, el *path traversal* y las
cabeceras. Y una comprobación de arquitectura: *«el panel importa el mismo motor
de reglas que el servidor»*.

### `test/history_store.test.js` — 10 casos

Dos propiedades no negociables según su cabecera: una línea corrupta no puede
tumbar el panel, y la retención tiene que recortar de verdad.

Detalle técnico interesante: el módulo se importa **dentro de cada test**, para
que lea el `ROOTCAUSE_WEB_HOME` actual de ese caso.

### `test/snapshot_json.test.js` — 10 casos

Incluye un vector conocido: *«sha256Hex devuelve el digest conocido de la cadena
vacia»*. Es lo que convierte al resto de tests de huella en verificables contra
el estándar, no solo consigo mismos.

### `test/demo_snapshot.test.js` — 9 casos

El más importante es *«esta marcado como demo: nunca puede confundirse con datos
reales»*. Si la demo dejara de estar marcada, sería un dato falso presentado como
real — el único fallo verdaderamente grave que puede tener.

Y *«da un veredicto critico: un panel de demostracion en verde no enseña nada»*.

## Fixtures manuales

`test/fixtures/page-guard/`, servidos con `node scripts/serve-fixtures.mjs` en
`http://fixtures.localhost:8099/`.

| Fixture | Debe | Prueba |
|---|---|---|
| `bitb-simulado.html` | **Disparar** | Verdadero positivo |
| `modal-legitimo.html` | **No disparar** | Falso positivo |
| `banner-cookies.html` | **No disparar** | Falso positivo |
| `popup-real.html` | Correlacionar con ventana real | Señal débil |
| `popup-vacio.html` | Correlacionar | Señal débil |
| `canvas-no-detectable.html` | **No disparar** | **Límite declarado del producto** |
| `index.html` | — | Índice |

> **`canvas-no-detectable.html` merece un párrafo.** Es un fixture que demuestra
> que el producto **falla** en un caso concreto: una ventana falsa dibujada
> entera en un `canvas` escapa al detector, porque si el dominio está pintado no
> se puede leer. Incluir en el repositorio la prueba de tu propio límite es una
> práctica poco común y vale la pena señalarla.

Son **simulaciones**: no envían datos y no aceptan credenciales.

## Herramientas de análisis estático

**No hay ESLint, Prettier ni TypeScript.** En su lugar,
`scripts/check-syntax.mjs`, escrito a propósito para el repositorio:

| Comprobación | Cómo |
|---|---|
| Todo `.js`/`.mjs` parsea | `node --check` — **parsea sin ejecutar** |
| Ningún JSON corrupto | `JSON.parse` con eliminación de comentarios de línea para `.jsonc` |
| Sin `console.log` olvidado | Regex por línea, saltando comentarios |
| Sin sentencia `debugger` | Regex de línea completa — no la palabra suelta, que es un permiso legítimo |
| Sin mezcla CRLF/LF | Recuento de ambos |

`Requiere validación:` un linter completo detectaría cosas que este script no
(variables sin usar, complejidad, promesas sin `await`). La decisión de no
usarlo es coherente con el claim de cero dependencias, y está registrada como
compensación consciente en [15 · Riesgos](15-risks-and-technical-debt.md).

## Formato de código

**No hay formateador automático.** El estilo se mantiene por convención y es
notablemente consistente: comillas simples, punto y coma, indentación de 2
espacios, cabecera de bloque en cada archivo y separadores `// ── … ──`.

`.gitattributes` normaliza los finales de línea a LF, con un motivo concreto
escrito en el propio archivo: *«`scripts/ci-local.sh` y los workflows corren en
Linux, y un CRLF en un shebang rompe el script con un error que no dice nada
util»*.

`.markdownlint-cli2.jsonc` configura el linter de Markdown (que **no** está
instalado en este entorno y **no** corre en CI).

## Integración continua

`.github/workflows/ci.yml`, 4 jobs, en `push` y `pull_request` a `main`.

| Job | Qué corre | Matriz |
|---|---|---|
| `quality` | `check-syntax` · `node --test` · humo de Browser Guard aislado · `cli --check` · **humo HTTP real** | Node **20, 22, 24** |
| `local-only` | `check-local-only.mjs` + `npm ls --all --json` vacío | Node 22 |
| `page-guard` | `check-page-guard-privacy.mjs` + regenerar el motor y `git diff --exit-code` | Node 22 |
| `extension` | Regenerar iconos y `git diff --exit-code` + empaquetar ZIP + `sha256sum` | Node 22 |

Robustez de los workflows: acciones pinneadas a SHA, `permissions: contents:
read`, `concurrency` con cancelación, `timeout-minutes` explícito en todos los
jobs.

El humo HTTP del job `quality` es más completo de lo habitual: arranca el panel
en el puerto 7399, espera hasta 15 s en un bucle, comprueba `/api/health` y que
la portada contenga el nombre del producto, y mata el proceso.

**Réplica local:**

```bash
./scripts/ci-local.sh
```

```powershell
.\scripts\ci-local.ps1
```

## Criterios de aceptación

Derivados de `release-web.yml`, que exige **antes de empaquetar**:

1. `check-syntax.mjs` en verde.
2. `check-local-only.mjs` en verde.
3. `check-page-guard-privacy.mjs` en verde.
4. `sync-page-guard.mjs --check` en verde.
5. `node --test` en verde.
6. **Coherencia de versión**: tag = `package.json` = `extension/manifest.json`.
7. Iconos regenerados sin diferencias.
8. Motor regenerado sin diferencias.

Un tag no puede publicar un artefacto que no pasó el claim «solo local» ni la
frontera de privacidad.

## Casos límite bien cubiertos

| Caso límite | Test |
|---|---|
| Snapshot vacío o no-objeto | *«un snapshot sin superficies emite surface-unavailable»* |
| Superficie ausente vs. vacía | *«normalizar no puede apagar reglas»* |
| Captura del esquema 1 | *«declara que pageThreats no existia en ese esquema»* |
| Línea corrupta en el historial | *«se descarta y el resto sigue siendo legible»* |
| `config.json` corrupto | *«no rompe el panel: cae a los defaults»* |
| Hostname absurdamente largo | *«se descarta en vez de truncarse a medias»* |
| Puntaje inflado por el emisor | *«el core lo recalcula y lo corrige a la baja»* |
| Puntaje a cero por el emisor | *«tambien lo corrige al alza»* |
| 50 repeticiones del mismo overlay | *«dan UN evento y UN hallazgo»* |
| 100 eventos | *«cien eventos distintos son el techo duro»* |
| Extensión desactivada | *«no cuenta: no puede hacer nada»* |
| Descarga sin fecha válida | Se conserva (decisión de diseño) |

## Casos límite NO cubiertos

| Caso | Riesgo | Prioridad |
|---|---|---|
| Cuerpo HTTP > 12 MB | Camino de `413` sin test | Media |
| Dos capturas concurrentes | Intercalado en `history.jsonl` | Baja |
| Dos instancias con el mismo `ROOTCAUSE_WEB_HOME` | Interferencia | Baja |
| `historyLimit: 0` | Desactiva el recorte silenciosamente | Media |
| Umbrales incoherentes (crítico < advertencia) | Umbral inalcanzable | Baja |
| `ROOTCAUSE_WEB_HOME` sin permisos | `500` sin mensaje claro | Baja |
| Snapshot con `items` de tipo basura | Las reglas lo toleran, no está probado | Media |
| Colector con API que lanza | Camino de `unavailable(error-…)` sin test | Media |
| `intervalMinutes` extremo | — | Baja |

## Propuesta priorizada de pruebas faltantes

### Prioridad alta

| # | Qué probar | Por qué | Esfuerzo |
|---|---|---|---|
| 1 | **`extension/collectors.js` con `chrome.*` simulado** | Es el módulo con más privilegio del producto y **no tiene un solo test**. El patrón de simulación ya existe en `page_guard_background.test.js` — se puede reutilizar | Medio |
| 2 | **Que ningún colector recoja el valor de una cookie** | Es la promesa central del producto y hoy solo la sostiene la revisión humana. Un test de invariante lo blindaría como ya se blindan la frontera de Guard y la sincronía del motor | Bajo |
| 3 | **`captureSnapshot()` produce un snapshot que pasa `normalizeSnapshot()` sin perder superficies** | Cierra el círculo entre el productor y el consumidor del contrato | Bajo |

### Prioridad media

| # | Qué probar | Por qué | Esfuerzo |
|---|---|---|---|
| 4 | Camino de `413` en `POST /api/snapshot` | Único camino de error del servidor sin test | Bajo |
| 5 | Colectores que degradan: API ausente y API que lanza | Es el patrón de honestidad del producto | Bajo |
| 6 | `parseArgs()` de `cli.js` | Puerto inválido, argumento desconocido, códigos de salida | Bajo |
| 7 | `historyLimit: 0` y valores extremos | Comportamiento no obvio | Bajo |
| 8 | `web/app.js`: que `el()` nunca produzca HTML interpretado | La regla anti-XSS del panel es hoy una convención | Medio |

### Prioridad baja

| # | Qué probar | Por qué | Esfuerzo |
|---|---|---|---|
| 9 | `core/strings/en.js` completo respecto a `es.js` | Impediría que la traducción se quede atrás **si se decide usarla** | Bajo |
| 10 | E2E con navegador real sobre los fixtures | Automatizaría lo que hoy es manual. `make-screenshots.mjs` ya tiene la plomería de CDP | Alto |
| 11 | Cobertura de línea con `node --experimental-test-coverage` | Daría un número donde hoy hay una valoración | Bajo |
| 12 | Rendimiento del content script en páginas pesadas | El presupuesto existe; medirlo sería confirmarlo | Medio |

## Lo que este análisis no pudo verificar

| # | Elemento | Motivo |
|---|---|---|
| 1 | Estado de los workflows en GitHub Actions | No se consultó la API de GitHub |
| 2 | Comportamiento en Node 20 y 22 | Solo se ejecutó en Node v24.11.1 |
| 3 | Comportamiento en un Chromium real | No se cargó la extensión durante este análisis |
| 4 | Comportamiento en Firefox y Safari | Ídem |
| 5 | Tasa de falsos positivos en la web real | Requiere navegación prolongada |
| 6 | Porcentaje de cobertura de línea | Sin herramienta configurada |

---

← [11 · Seguridad](11-security.md) · [Índice](README.md) · Siguiente → [13 · Despliegue y operación](13-deployment-and-operations.md)
