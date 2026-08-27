# 15 · Riesgos y deuda técnica

← [Índice](README.md)

> **Este documento es informativo.** Ningún hallazgo se ha corregido
> automáticamente. Cada uno lleva su evidencia, su ubicación exacta y una
> recomendación; la decisión de actuar es del equipo del proyecto.

## Cómo leer las clasificaciones

| Severidad | Criterio |
|---|---|
| 🔴 Alta | Compromete una garantía del producto, o produce pérdida de datos |
| 🟠 Media | Degrada la calidad, la mantenibilidad o la confianza; sin pérdida de datos |
| 🟡 Baja | Detalle de acabado, o carencia con mitigación ya presente |
| ⚪ Observación | No es un defecto: es una decisión consciente que conviene dejar por escrito |

**Prioridad** = severidad × probabilidad × facilidad de corrección.

## Resumen

| Severidad | Cantidad |
|---|---|
| 🔴 Alta | **0** |
| 🟠 Media | 6 |
| 🟡 Baja | 9 |
| ⚪ Observación | 5 |
| **Total** | **20** |

**Valoración general.** La deuda técnica de este repositorio es **baja y de
acabado, no estructural.** No hay código legado, ni duplicación no controlada,
ni acoplamiento excesivo, ni dependencias obsoletas (no hay ninguna). Los
hallazgos son de dos tipos: cobertura de test que falta en la capa de la
extensión, y detalles de robustez operativa. Ninguno compromete el claim central
del producto, que además está verificado en CI.

---

## Hallazgos de severidad media

### M-1 · `extension/collectors.js` no tiene ni un solo test

| Campo | Valor |
|---|---|
| **Severidad** | 🟠 Media |
| **Impacto** | Alto — es el módulo con **más privilegio** del producto |
| **Probabilidad de causar un fallo** | Media |
| **Evidencia** | `find test -name "*collector*"` no devuelve nada. Ningún test importa `extension/collectors.js` |
| **Ubicación** | `extension/collectors.js` (357 líneas, 10 funciones) |
| **Categoría** | Falta de pruebas |

Es el único archivo del proyecto que accede a `chrome.cookies`,
`chrome.management`, `chrome.downloads`, `chrome.contentSettings` y
`chrome.scripting`. Contiene además la garantía más importante del producto: que
**el valor de las cookies nunca se recoge**. Hoy esa garantía la sostiene la
revisión humana, no una prueba.

**Recomendación.** Añadir `test/collectors.test.js` reutilizando el patrón de
simulación de `chrome.*` que ya existe en `test/page_guard_background.test.js`.
Los tres casos que más valen:

1. Que ningún colector emita una clave `value` en un elemento de `cookies`.
2. Que cada colector degrade a `{available:false, reason:'api-…'}` cuando la API
   no existe, y a `error-…` cuando lanza.
3. Que `captureSnapshot()` produzca un snapshot que `normalizeSnapshot()` acepte
   con las 7 superficies disponibles.

**Prioridad: 1.**

### M-2 · `core/strings/en.js` no lo importa nadie

| Campo | Valor |
|---|---|
| **Severidad** | 🟠 Media |
| **Impacto** | Medio — 195 líneas mantenidas que no se ejecutan nunca |
| **Probabilidad de divergir** | **Alta** |
| **Evidencia** | `grep -rn "strings/en" --include=*.js --include=*.mjs --include=*.html .` no devuelve ninguna coincidencia fuera del propio archivo |
| **Ubicación** | `core/strings/en.js` |
| **Categoría** | Código sin uso |

`server/cli.js` y `web/app.js` importan `strings/es.js` con la ruta escrita a
mano. No hay mecanismo de selección de idioma, ni detección de locale, ni
parámetro de configuración. La traducción inglesa está completa y es correcta,
pero **no hay forma de llegar a ella**, y al no ejecutarse nunca ni tener test,
se quedará atrás en cuanto cambie un texto en español.

**Recomendación.** Una de estas tres, en orden de preferencia:

1. Conectarla: seleccionar el módulo de textos según `navigator.language` en el
   panel y según una variable de entorno en el CLI.
2. Si no se va a usar todavía, **añadir un test de paridad** que compruebe que
   `en.js` y `es.js` exportan exactamente las mismas claves de `FINDINGS`,
   `UI` y `PAGE_GUARD`.
3. Retirarla hasta que se decida internacionalizar.

**Prioridad: 2.**

### M-3 · `PRODUCT_VERSION` no se verifica contra el tag en el release

| Campo | Valor |
|---|---|
| **Severidad** | 🟠 Media |
| **Impacto** | Medio — un export forense podría declarar una versión de producto equivocada |
| **Probabilidad** | Media — es el tipo de olvido que ocurre |
| **Evidencia** | `release-web.yml` comprueba `package.json` y `extension/manifest.json`, pero no `core/models.js` |
| **Ubicación** | `core/models.js`, línea de `export const PRODUCT_VERSION = '0.2.0'` |
| **Categoría** | Riesgo de coherencia |

El workflow es riguroso con dos de los tres marcadores de versión y deja el
tercero fuera. `PRODUCT_VERSION` es precisamente el que acaba dentro del
documento forense (`productVersion`), es decir, el que importa a largo plazo.

**Recomendación.** Añadir un tercer `test` al paso *«Coherencia de version»*:

```bash
MOD=$(node -p "(await import('./core/models.js')).PRODUCT_VERSION" --input-type=module)
test "$TAG" = "$MOD" || (echo "El tag no coincide con core/models.js" && exit 1)
```

O, mejor, hacer que `PRODUCT_VERSION` se lea de `package.json` para eliminar el
tercer marcador. **Prioridad: 3.**

### M-4 · Los PDF de la documentación no se verifican en CI

| Campo | Valor |
|---|---|
| **Severidad** | 🟠 Media |
| **Impacto** | Medio — un PDF puede quedar desincronizado de su Markdown sin que nada lo detecte |
| **Probabilidad** | **Alta** |
| **Evidencia** | `scripts/docs-to-pdf.mjs` no aparece en ningún workflow. Necesita Chromium, que `ubuntu-latest` no trae por defecto |
| **Ubicación** | `.github/workflows/ci.yml` |
| **Categoría** | Riesgo de coherencia |

El repositorio ya resuelve este problema exacto para otros dos artefactos
generados —el motor de Browser Guard y los iconos— con el patrón *regenerar y
`git diff --exit-code`*. Los PDF quedan fuera de esa red.

**Recomendación.** Dos opciones:

1. Añadir un job opcional (`continue-on-error` o disparado a mano) que instale
   Chromium, regenere y compare. Un PDF no es byte a byte reproducible (lleva
   fecha de generación), así que la comparación tendría que ser sobre el **HTML
   intermedio**, no sobre el PDF.
2. Más simple y suficiente: un job que compruebe que **existe un PDF por cada
   `.md`** y que ninguno es más antiguo que su fuente.

**Prioridad: 4.**

### M-5 · La reescritura del historial no es atómica

| Campo | Valor |
|---|---|
| **Severidad** | 🟠 Media |
| **Impacto** | Bajo-medio — pérdida parcial de evidencia |
| **Probabilidad** | Baja |
| **Evidencia** | `enforceLimit()` hace `writeFile()` directamente sobre `history.jsonl`, sin escribir a temporal y renombrar |
| **Ubicación** | `server/history_store.js` → `enforceLimit()` |
| **Categoría** | Robustez |

Un corte de energía o un `kill -9` durante el recorte puede dejar el archivo a
medias. La mitigación ya existe y funciona: `readHistory()` descarta las líneas
que no parsean, así que el resto del historial sobrevive. Pero se perderían las
capturas que quedasen sin escribir.

**Recomendación.** Escribir a `history.jsonl.tmp` y hacer `rename()`, que en la
mayoría de sistemas de archivos es atómico. Son cuatro líneas.

**Prioridad: 5.**

### M-6 · `originIsAllowed()` acepta cualquier id de extensión

| Campo | Valor |
|---|---|
| **Severidad** | 🟠 Media |
| **Impacto** | Bajo — falsearía el propio diagnóstico del usuario, no exfiltraría nada |
| **Probabilidad** | Baja |
| **Evidencia** | `EXTENSION_ORIGIN = /^(chrome-extension\|…):\/\/[a-z0-9-]+$/i` acepta cualquier id |
| **Ubicación** | `server/server.js` |
| **Categoría** | Seguridad |

Otra extensión instalada en el navegador podría enviar un snapshot falso al
panel. El impacto es acotado: una extensión con esos permisos ya tiene problemas
mayores, y no obtiene nada que no pudiera leer de `~/.rootcause-web/`
directamente.

Es **la misma limitación** que el proyecto ya declara públicamente en su landing
y en su política de privacidad: *«Hoy no hay token entre la extensión y el panel:
otro programa local con tus permisos podría hablarle.»* Está en el roadmap.

**Recomendación.** Un token compartido generado al arrancar el panel y pegado en
el popup cerraría los dos casos —el de la extensión ajena y el del proceso
local— a la vez. **Prioridad: 6.**

---

## Hallazgos de severidad baja

### B-1 · `downloadWindowDays` existe en dos sitios independientes

| Campo | Valor |
|---|---|
| **Severidad** | 🟡 Baja |
| **Evidencia** | `DEFAULT_CONFIG.downloadWindowDays` (core, por defecto 30) y `DEFAULTS.downloadWindowDays` (extensión, por defecto 30) |
| **Ubicación** | `core/config.js`, `extension/background.js` |

Ambos valen 30 por defecto, así que hoy coinciden. Pero son configurables por
separado: si el de la extensión baja a 7 y el del core sigue en 30, la regla
mirará una ventana de 30 días que el colector solo llenó con 7.

**Recomendación.** Que el snapshot declare la ventana con la que se recogió, y
que la regla use ese valor en vez del suyo. **Prioridad: 7.**

### B-2 · No hay comprobación de coherencia entre umbrales

| Campo | Valor |
|---|---|
| **Severidad** | 🟡 Baja |
| **Evidencia** | `resolveConfig()` valida tipo y signo, no relaciones |
| **Ubicación** | `core/config.js` |

Se puede guardar `cookieThirdPartyCritical: 10` con `cookieThirdPartyWarning:
150`. Las reglas evalúan primero la condición de crítico, así que el umbral de
advertencia queda inalcanzable. Sin impacto de seguridad; es usabilidad.

**Recomendación.** Validar los pares y, si están invertidos, o bien corregirlos,
o bien devolver un aviso en la respuesta de `PUT /api/config`. **Prioridad: 8.**

### B-3 · `historyLimit: 0` desactiva el recorte de forma silenciosa

| Campo | Valor |
|---|---|
| **Severidad** | 🟡 Baja |
| **Evidencia** | `if (!Number.isFinite(limit) \|\| limit <= 0) return;` en `enforceLimit()` |
| **Ubicación** | `server/history_store.js` |

Es la única clave cuyo valor cero tiene un significado especial, y no es obvio
desde la interfaz: el panel lo presenta como *«Capturas en el historial»*, y un
usuario que ponga 0 esperaría «no guardar ninguna», no «guardar todas para
siempre».

**Recomendación.** Documentarlo en la etiqueta de `CONFIG_LABELS`, o tratar el 0
como «sin historial». **Prioridad: 9.**

### B-4 · No hay bloqueo de archivo para instancias concurrentes

| Campo | Valor |
|---|---|
| **Severidad** | 🟡 Baja |
| **Probabilidad** | Baja |
| **Ubicación** | `server/history_store.js`, `server/paths.js` |

Dos paneles con el mismo `ROOTCAUSE_WEB_HOME` escriben en el mismo
`history.jsonl` sin coordinación. En la práctica cada instancia hace *append* de
líneas completas y las capturas son esporádicas, así que la interferencia es
improbable — salvo si una recorta mientras la otra escribe.

**Recomendación.** Un archivo de bloqueo, o simplemente avisar al arrancar si ya
hay un panel escuchando. **Prioridad: 12.**

### B-5 · El camino de `413` no tiene test

| Campo | Valor |
|---|---|
| **Severidad** | 🟡 Baja |
| **Evidencia** | `test/server.test.js` cubre `400 invalid-json` pero no `413` |
| **Ubicación** | `test/server.test.js` |

Es el único camino de error del servidor sin prueba, y contiene un
`req.destroy()` que conviene verificar que no deja la conexión colgada.

**Prioridad: 10.**

### B-6 · Las seis superficies sin normalizador estricto aceptan `items` tal cual

| Campo | Valor |
|---|---|
| **Severidad** | 🟡 Baja |
| **Evidencia** | `STRICT_SURFACES` solo contiene `pageThreats` |
| **Ubicación** | `core/models.js` → `normalizeSnapshot()` |

Para `cookies`, `mailSessions`, `extensions`, `downloads`, `sitePermissions` y
`storage`, los elementos entran sin filtrar. En la práctica cada regla valida lo
que necesita con `Number()`, `String()` y comparaciones estrictas, así que un
elemento basura no rompe el motor. Pero el filtrado no ocurre en la frontera,
que es donde el resto del sistema sí lo hace.

**Recomendación.** No urgente. Si alguna vez se acepta un snapshot de origen
menos controlado, normalizar las seis. **Prioridad: 14.**

### B-7 · `web/app.js` no tiene tests

| Campo | Valor |
|---|---|
| **Severidad** | 🟡 Baja |
| **Impacto** | Medio — 855 líneas, incluida la regla anti-XSS del panel |
| **Ubicación** | `web/app.js` |

La regla *«nada se pinta con `innerHTML` a partir de datos del snapshot»* es hoy
una convención sostenida por el helper `el()` y por la CSP. Un test que
comprobara que `el()` nunca interpreta HTML la convertiría en garantía, igual que
`check-page-guard-privacy.mjs` hizo con la frontera de Browser Guard.

**Recomendación.** Un test en `node:test` sobre `el()` con un DOM mínimo, o una
regla estática en `check-syntax.mjs` que prohíba `innerHTML` en `web/`.
**Prioridad: 11.**

### B-8 · `server/cli.js` no tiene tests directos

| Campo | Valor |
|---|---|
| **Severidad** | 🟡 Baja |
| **Evidencia** | Cubierto solo por el humo de CI |
| **Ubicación** | `server/cli.js` → `parseArgs()` |

`parseArgs()` es pura y trivial de probar: puerto inválido, argumento
desconocido, códigos de salida. Hoy no está exportada, lo que es el único
obstáculo.

**Prioridad: 13.**

### B-9 · No hay linter ni formateador

| Campo | Valor |
|---|---|
| **Severidad** | 🟡 Baja |
| **Ubicación** | Todo el repositorio |

`check-syntax.mjs` cubre lo que rompe un build o deja basura, pero no variables
sin usar, complejidad ciclomática, promesas sin `await` o `catch` vacíos sin
justificar.

**Es una compensación consciente**, no un descuido: añadir ESLint rompería el
claim de cero dependencias, que está verificado en CI y es un argumento central
del producto. El estilo del código es además notablemente consistente sin
formateador.

**Recomendación.** Mantener la decisión. Si algún día pesa, ejecutar el linter
fuera del repositorio (en un job de CI que instale y descarte) en vez de
declararlo como dependencia. **Prioridad: 15.**

---

## Observaciones — decisiones conscientes que conviene registrar

### O-1 · El motor de Browser Guard existe físicamente dos veces

`core/page_guard_engine.js` (1003 líneas) y `extension/page_guard_engine.js`
(1018 líneas, con 15 de cabecera generada).

**No es duplicación descontrolada.** Es la respuesta a una restricción dura de
MV3 —una extensión no puede importar módulos fuera de su raíz— y está gestionada
con tres capas: un script generador, una cabecera que avisa de que no se edite, y
una comprobación en CI con `git diff --exit-code`. Además hay dos tests que
comparan ambos archivos.

Es el ejemplo de cómo se debe gestionar una duplicación inevitable.

### O-2 · El permiso `privacy` no se declara, y `thirdPartyCookies` queda en `unknown`

`collectBrowser()` intenta leer `chrome.privacy.websites.thirdPartyCookiesAllowed`
dentro de un `try/catch`, pero el manifiesto **no declara** el permiso `privacy`.
En la práctica el valor será `'unknown'` casi siempre.

Y eso es correcto: `ruleBrowserSurface()` no emite hallazgo con `'unknown'`, así
que no se inventa nada. La alternativa —pedir un permiso más— iría contra el
principio de mínimo privilegio por poca ganancia.

**Merece quedar escrito** para que nadie lo «arregle» añadiendo el permiso sin
entender la decisión.

### O-3 · No hay entornos, ni `NODE_ENV`, ni *feature flags*

Coherente con un producto que solo se ejecuta en el equipo del usuario. La única
bandera es `pageGuardEnabled`, y vive en el almacenamiento del usuario, no en
configuración.

### O-4 · La huella del export es integridad, no no-repudio

`fingerprint` detecta ediciones pero no demuestra autoría: quien edite el
documento puede recalcular la huella. El código es honesto al respecto
(`fingerprintAlgorithm: 'sha256-canonical-json'`, sin pretender ser una firma).

**Si el producto llegara a usarse en un contexto legal**, haría falta una firma
asimétrica. Hoy no lo pretende. `Requiere validación` si ese caso de uso aparece.

### O-5 · Cuatro listas del producto envejecen con el tiempo

| Lista | Elementos | Dónde |
|---|---|---|
| `TRACKER_DOMAINS` | 25 | `core/config.js` |
| `MAIL_PROVIDERS` | 8 | `core/config.js` |
| `PROTECTED_DOMAIN_GROUPS` | 7 | `core/page_guard_engine.js` |
| `PAGE_GUARD_TRUSTED_HOSTS` | 18 | `core/page_guard_engine.js` |

Las cuatro son deliberadamente cortas y verificables —el propio código lo dice de
`TRACKER_DOMAINS`: *«Lista deliberadamente corta y verificable. No pretende ser
un bloqueador»*— pero no hay cadencia de revisión definida.

`No documentado en el repositorio.` **Recomendación:** dejar escrita una revisión
periódica en `RELEASE_CHECKLIST.md`.

---

## Lo que NO se encontró

Vale la pena decir explícitamente qué problemas habituales **no** tiene este
repositorio, porque su ausencia es tan informativa como los hallazgos:

| Problema habitual | Estado |
|---|---|
| Dependencias obsoletas o vulnerables | **No aplica** — cero dependencias, verificado en CI por dos vías |
| Código legado o comentado | **No encontrado** |
| Duplicación no controlada | **No encontrada** — la única duplicación está generada y verificada |
| Acoplamiento excesivo | **No encontrado** — el núcleo no importa nada de fuera de `core/` y no hay ciclos |
| Funciones excesivamente complejas | **No encontrado** — la más larga es `evaluatePageGuard()`, y está estructurada en bloques comentados |
| `catch` vacíos sin justificar | **No encontrado** — todos llevan comentario explicando por qué se ignora |
| Secretos en el código o en el historial | **No encontrados** — dos búsquedas ejecutadas, ver [10](10-configuration.md#secretos-detectados) |
| Falta de validación de entradas | **No encontrada** — hay normalización defensiva en las cinco fronteras |
| Documentación ausente | **No aplica** — 21 documentos previos, cabecera explicativa en todos los archivos de código |
| `TODO` / `FIXME` sin resolver | **No encontrados** en el código de producto |
| Problemas de rendimiento evidentes | **No encontrados** — el content script tiene presupuesto explícito de trabajo |

---

## Decisiones que requieren validación humana

Lista de cosas que este análisis **no puede decidir** y que necesitan a alguien
con contexto de producto:

| # | Decisión | Por qué necesita a una persona |
|---|---|---|
| 1 | ¿Se conecta `en.js` o se retira? | Depende de si hay intención de internacionalizar |
| 2 | ¿Se implementa el token compartido extensión ↔ panel? | Cambia la experiencia de instalación; hay que decidir el compromiso |
| 3 | ¿Se cifra el historial en reposo? | Depende del perfil de amenaza real de los usuarios |
| 4 | ¿Se firma el export criptográficamente? | Solo si se pretende uso en contexto legal |
| 5 | ¿Con qué cadencia se revisan las cuatro listas? | Es una decisión de mantenimiento |
| 6 | ¿Se soporta Firefox y Safari oficialmente? | El código lo contempla parcialmente; nadie lo ha probado |
| 7 | ¿Se automatiza la generación de PDF en CI? | Depende de cuánto cambie esta documentación |

---

## Lo que este análisis no pudo verificar

| # | Elemento | Motivo |
|---|---|---|
| 1 | Comportamiento en Firefox y Safari | No se ejecutó en esos motores |
| 2 | Tasa de falsos positivos de Browser Guard en la web real | Requiere navegación prolongada |
| 3 | Estado de los workflows en GitHub Actions | No se consultó la API de GitHub |
| 4 | Existencia de releases publicados | `git tag -l` sin resultados en el clon local |
| 5 | Publicación de la landing en GitHub Pages | Se auditó el workflow, no el resultado |
| 6 | Cobertura de línea de la suite | Sin herramienta configurada |
| 7 | Comportamiento en Node 20 y 22 | Solo se ejecutó en Node v24.11.1 |
| 8 | Escaneo de secretos con firma de entropía | Solo se ejecutaron búsquedas por patrón |

---

## Plan sugerido, en orden

| Orden | Hallazgo | Esfuerzo | Ganancia |
|---|---|---|---|
| 1 | **M-1** · Tests de `collectors.js` | Medio | Blinda la garantía central del producto |
| 2 | **M-2** · Decidir el futuro de `en.js` | Bajo | Elimina 195 líneas de deuda silenciosa |
| 3 | **M-3** · Verificar `PRODUCT_VERSION` en el release | Muy bajo | Cierra el tercer marcador de versión |
| 4 | **M-4** · Verificar los PDF en CI | Bajo | Cierra la última brecha de artefactos generados |
| 5 | **M-5** · Escritura atómica del historial | Muy bajo | Robustez ante cortes |
| 6 | **M-6** · Token compartido | Medio-alto | Cierra la limitación conocida y declarada |
| 7-15 | Los hallazgos 🟡 | Bajo cada uno | Acabado |

---

← [14 · Solución de problemas](14-troubleshooting.md) · [Índice](README.md) · Siguiente → [16 · Glosario](16-glossary.md)
