# 06 · Explicación profunda del código

← [Índice](README.md)

Cómo funciona el código por dentro, módulo a módulo y flujo a flujo. Las
funciones triviales se despachan en una línea; las que contienen decisiones se
explican bloque a bloque.

## Índice

1. [`core/models.js` — el contrato](#1--coremodelsjs--el-contrato)
2. [`core/config.js` — los umbrales](#2--coreconfigjs--los-umbrales)
3. [`core/rule_engine.js` — el motor](#3--corerule_enginejs--el-motor)
4. [`core/page_guard_engine.js` — Browser Guard](#4--corepage_guard_enginejs--browser-guard)
5. [`core/snapshot_json.js` — el export forense](#5--coresnapshot_jsonjs--el-export-forense)
6. [`server/server.js` — las cuatro guardas](#6--serverserverjs--las-cuatro-guardas)
7. [`server/history_store.js` — el historial](#7--serverhistory_storejs--el-historial)
8. [`extension/collectors.js` — la lectura](#8--extensioncollectorsjs--la-lectura)
9. [`extension/page_guard_content.js` — la observación](#9--extensionpage_guard_contentjs--la-observación)
10. [`extension/page_guard_background.js` — la correlación](#10--extensionpage_guard_backgroundjs--la-correlación)
11. [`web/app.js` — la presentación](#11--webappjs--la-presentación)
12. [Los tres scripts de puerta](#12--los-tres-scripts-de-puerta)

---

## 1 · `core/models.js` — el contrato

**Objetivo.** Definir la forma de un `Snapshot` y de un `Finding`, y garantizar
que nada de fuera entre con una forma que el motor no espere.

**Entrada / salida.** Entra un objeto arbitrario (`raw`); sale un `Snapshot`
completo con las 7 superficies declaradas.

### `summarize(findings)` — cómo se decide el semáforo

```javascript
for (const f of findings) {
  score += SEVERITY_WEIGHT[f.severity] ?? 0;
  if (f.severity === SEVERITY.CRITICAL) verdict = VERDICT.CRITICAL;
  else if (f.severity === SEVERITY.WARNING && verdict !== VERDICT.CRITICAL) {
    verdict = VERDICT.WARNING;
  }
}
```

Dos reglas de negocio en cuatro líneas:

- **El veredicto es el máximo, no la media.** La condición
  `verdict !== VERDICT.CRITICAL` en la rama de `WARNING` es lo que impide que un
  crítico ya establecido se degrade después. Un solo crítico manda.
- **El puntaje es acumulativo** (`info` 0, `warning` 10, `critical` 30). El JSDoc
  advierte de su alcance real: sirve para comparar dos capturas *del mismo
  equipo*, no para comparar equipos distintos. Un navegador con 300 cookies de
  rastreo no es «peor» que otro con 5 por tener más puntaje: tiene más
  superficie.

### `normalizeSnapshot(raw)` — la frontera de confianza

Este es el bloque más importante del archivo. Se recorre `SURFACES` y, para cada
una:

```javascript
if (!incoming || !Array.isArray(incoming.items)) {
  if (surface === 'pageThreats' && out.schema < SCHEMA_VERSION) {
    out[surface] = { available:false, reason:`no-disponible-en-esquema-${out.schema}`, items:[] };
  }
  continue;
}
```

**Camino 1 — la superficie no vino.** Se hace `continue`, dejando el valor de
`emptySnapshot()`, que es `available:false`. Es la decisión crítica del archivo:
**una superficie ausente no se trata como vacía**. Si se tratara como vacía, un
snapshot manipulado podría *apagar hallazgos* simplemente omitiendo superficies.
Hay un test que lo blinda: *«una superficie ausente NO se trata como vacia:
normalizar no puede apagar reglas»*.

**Camino 1b — la compatibilidad honesta.** El `if` anidado atiende un caso
concreto: una captura del esquema 1 no *omitió* `pageThreats`, es que esa
superficie **no existía todavía**. El motivo declarado lo dice con esas palabras
en vez de dejar un `not-collected` que sugeriría un fallo del colector.

**Camino 2 — la superficie vino.**

```javascript
out[surface] = {
  available: incoming.available === true,
  reason: typeof incoming.reason === 'string' ? incoming.reason.slice(0, 200) : '',
  items: strict ? strict(incoming.items) : incoming.items,
};
```

Tres decisiones: `available` exige **`=== true`** (un `"true"` de cadena no
cuela); `reason` se **trunca a 200 caracteres** (nadie mete un ensayo en el
motivo); y las superficies con normalización propia —hoy solo `pageThreats`—
pasan por ella.

**Caso límite conocido y aceptado:** para las seis superficies sin normalizador
estricto, `items` se acepta **tal cual**. Cada regla valida lo que necesita con
`Number()`, `String()` y comparaciones estrictas, de modo que un elemento basura
no rompe el motor, pero tampoco se filtra en la frontera. Registrado en
[15 · Riesgos](15-risks-and-technical-debt.md) como observación de bajo impacto.

---

## 2 · `core/config.js` — los umbrales

**Objetivo.** Que todo número que decide una severidad viva en un solo sitio, y
que el usuario pueda ver contra qué se le está acusando de algo.

### `resolveConfig(userConfig)`

```javascript
for (const key of Object.keys(DEFAULT_CONFIG)) {
  const value = userConfig[key];
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
    out[key] = value;
  }
}
```

El bucle recorre **las claves de `DEFAULT_CONFIG`, no las del usuario**. La
consecuencia es doble y deliberada:

- Una clave desconocida enviada por el usuario **se descarta sin ruido**: no se
  puede inyectar configuración nueva.
- Un valor no numérico, infinito, `NaN` o negativo **no sustituye al default**.

Efecto secundario útil: añadir una clave a `DEFAULT_CONFIG` la expone
automáticamente en la API y en el panel, sin tocar nada más. `renderConfig()`
itera sobre las claves que llegan de `GET /api/config`.

### La reexportación

`config.js` importa seis tablas de `page_guard_engine.js` y las reexporta. No es
un rodeo estético: da al resto del sistema **un único punto de entrada** a la
configuración, sin que nadie tenga que saber en qué archivo vive cada tabla. La
fuente sigue siendo `page_guard_engine.js`, y así está comentado.

---

## 3 · `core/rule_engine.js` — el motor

**Objetivo.** Convertir un snapshot en un veredicto con hallazgos.
**Entrada:** snapshot crudo + configuración opcional. **Salida:**
`{verdict, score, findings, snapshot, config}`. **Sin acceso a red, disco ni
`chrome.*`.**

### `evaluate()` — el flujo completo

```javascript
const snapshot = normalizeSnapshot(rawSnapshot);
const cfg = resolveConfig(userConfig);
const findings = [];
for (const rule of RULES) rule(snapshot, cfg, findings);
findings.sort((a, b) => severityRank(b.severity) - severityRank(a.severity));
const { verdict, score } = summarize(findings);
return { verdict, score, findings, snapshot, config: cfg };
```

Siete líneas. El patrón es **pipeline de reglas**: `RULES` es un array de
funciones y añadir una regla es añadir una función, sin tocar el evaluador.

Detalle del `sort`: se ordena por severidad **descendente**, y `Array.sort` de
JavaScript es estable desde ES2019, así que dentro de cada severidad se conserva
el orden de `RULES` — es decir, el orden de superficie. El panel y el CLI
dependen de eso para presentar primero lo grave.

Nota sobre el retorno: se devuelve también `snapshot` y `config`. No es
redundancia: el export forense necesita saber **contra qué umbrales** se juzgó,
porque un hallazgo sin su umbral no es interpretable dentro de un año.

### `ruleCookies()` — tres hallazgos y una exclusión

**Precondición.** `if (!surface.available) return;` — una superficie que no se
pudo leer no produce hallazgos. Es el patrón de las nueve reglas.

**Primera decisión, antes de juzgar nada:**

```javascript
const items = surface.items.filter((c) => !isLocalDomain(c.domain));
```

`localhost`, `127.0.0.1`, `::1`, `*.local` y `*.localhost` quedan fuera. Son el
entorno de desarrollo del propio usuario, y acusarlos convertiría el semáforo en
ruido permanente para cualquiera que programe.

**Hallazgo 1 — `cookie-insecure`.** Se filtran las cookies con
`c.secure === false`. La comparación es **estricta contra `false`**, no
`!c.secure`: un `undefined` (dato que no vino) no se cuenta como inseguro.

La severidad escala:

```javascript
severity: onMail.length > 0 ? SEVERITY.CRITICAL : SEVERITY.WARNING,
```

Regla de negocio: una cookie sin `Secure` en un sitio cualquiera es una
advertencia; en un proveedor de correo es un crítico, porque el correo es donde
llegan los enlaces de recuperación de contraseña de todo lo demás.

**Hallazgo 2 — `cookie-tracker`.** Severidad en tres tramos por umbral. Empieza
en `INFO`: tener cookies de rastreo es lo normal, y marcarlo como advertencia
desde la primera pondría a todo el mundo en amarillo permanente. La evidencia
incluye `thresholdWarning` y `thresholdCritical` para que el usuario vea el
número contra el que se le juzga.

**Hallazgo 3 — `cookie-longlived`.** `Number(c.expiresDays) > cfg.cookieLongLivedDays`.
La conversión con `Number()` protege de un `expiresDays` que llegue como cadena;
un valor no numérico da `NaN` y `NaN > 400` es `false`, así que no genera falso
positivo. La muestra se ordena de mayor a menor caducidad antes de recortar a 5:
lo que se enseña es lo peor, no lo primero.

### `ruleExtensions()` — capacidad, no comportamiento

```javascript
const enabled = surface.items.filter((e) => e.enabled !== false && e.isSelf !== true);
```

Dos exclusiones con motivos distintos:

- **Desactivadas** (`enabled !== false`): una extensión apagada no puede hacer
  nada. Nótese que se usa `!== false`, no `=== true`: si el dato no vino, se
  asume activa. Preferir el falso positivo al silencio.
- **La propia RootCause** (`isSelf !== true`): el colector **sí aparece** en el
  snapshot y **sí se muestra** en la pestaña Extensiones con su puntaje real; lo
  que queda fuera es la *regla*. Acusarse a sí misma en cada captura convertiría
  el semáforo en ruido permanente. La decisión está documentada en
  [`../LIMITACIONES.md`](../LIMITACIONES.md), no escondida.

`extensionRiskScore()` mide **capacidad concedida**:

```javascript
const key = perm === '*://*/*' || perm === 'http://*/*' || perm === 'https://*/*'
  ? '<all_urls>' : perm;
```

Normaliza los patrones equivalentes a `<all_urls>` antes de buscar el peso.
Sin esto, una extensión que pide `*://*/*` en vez de `<all_urls>` puntuaría 0 y
tendría exactamente la misma capacidad.

El puntaje se satura: `Math.min(100, score)`. Y `matched` se deduplica con
`[...new Set(matched)]` para que la evidencia no repita `<all_urls>` tres veces.

### `ruleDownloads()` — el caso límite que decide preferir el ruido

```javascript
const recent = surface.items.filter((d) => {
  const t = Date.parse(d.startTime ?? '');
  return Number.isNaN(t) ? true : t >= cutoff;
});
```

Una descarga con fecha ilegible **se conserva** (`? true`). Es una decisión
consciente: un ejecutable sin fecha válida sigue estando en el disco, y
descartarlo por no poder fecharlo sería silenciar la evidencia por un detalle de
formato.

`download-insecure-origin` escala a crítico si alguno de los archivos bajados
por HTTP es ejecutable. El razonamiento: un PDF alterado en tránsito es un
problema; un `.msi` alterado en tránsito es *el* problema.

### `rulePageThreats()` — por qué el core no confía en la extensión

```javascript
const scored = surface.items
  .map((event) => ({ event, ...scorePageGuardSignals(event.signals, thresholds) }))
  .filter((e) => e.level !== PAGE_GUARD_LEVEL.NONE);
```

El puntaje que viene en el evento **se ignora**: se recalcula desde las señales.
Recalcular es barato y determinista, y deja sin efecto cualquier número inflado
por un emisor manipulado. Hay dos tests que cubren las dos direcciones del
ataque: *«el core lo recalcula desde las señales y lo corrige a la baja»* y
*«tambien lo corrige al alza: nadie apaga un hallazgo mandando un cero»*.

Después se agrupa por tipo y se toma el peor de cada grupo:

```javascript
const worst = group.reduce((a, b) => (b.score > a.score ? b : a));
const critical = group.some((e) => e.level === PAGE_GUARD_LEVEL.CRITICAL);
```

La evidencia agregada incluye `detection: 'heuristica'` de forma explícita. El
producto dice *«posible»*, no *«confirmado»*, y lo dice también en la estructura
de datos, no solo en el texto.

### `ruleSurfaceAvailability()` — la regla que sostiene la honestidad

```javascript
const missing = SURFACES.filter((s) => !snapshot[s]?.available);
if (missing.length === 0) return;
```

Severidad `INFO`: no ensucia el veredicto. Pero el panel la usa como bandera:

```javascript
const partial = findings.some((f) => f.id === 'surface-unavailable');
```

y escribe *«diagnóstico PARCIAL: faltan superficies»* junto al semáforo. Es la
regla que impide que un verde incompleto se lea como un verde completo. Un
diagnóstico parcial presentado como completo es peor que no diagnosticar.

---

## 4 · `core/page_guard_engine.js` — Browser Guard

El módulo más grande y el más delicado. **No importa nada**, a propósito: tiene
que poder copiarse tal cual dentro de la extensión.

### El problema que resuelve

Un ataque **Browser-in-the-Browser** dibuja, *dentro* de una página, algo que
parece una ventana emergente del navegador: con su barra de direcciones, su
candado y sus botones de cerrar. Como está dibujada, la dirección que muestra es
un dibujo y puede decir lo que quiera. El usuario ve `accounts.google.com` y
escribe su contraseña en una página que no es de Google.

No se puede detectar con una lista de sitios maliciosos, porque cada campaña usa
un dominio nuevo. Se detecta por **forma**.

### El sistema de señales, pesos y familias

Ocho señales, cada una con un peso, y —esto es lo importante— cada una
perteneciente a una **familia de evidencia**:

```javascript
export const PAGE_GUARD_FAMILIES = Object.freeze({
  'fake-address-bar': 'chrome-mimicry',
  'window-chrome-controls': 'chrome-mimicry',
  'centered-high-zindex-overlay': 'chrome-mimicry',
  'claimed-host-mismatch': 'identity-mismatch',
  'sensitive-field-in-overlay': 'credential-capture',
  'punycode-lookalike': 'deceptive-hostname',
  'typosquat-lookalike': 'deceptive-hostname',
  'no-native-popup-observed': 'window-correlation',
});
```

Las familias existen para **una sola cosa**: impedir que muchas señales del
*mismo tipo de observación* se acumulen hasta parecer una conclusión sólida. Un
overlay centrado, con controles de ventana y con barra falsa es **una**
observación —la página dibuja una ventana—, no tres pruebas independientes. Por
eso las tres viven en `chrome-mimicry` y cuentan como una.

Y `window-correlation` está en `WEAK_FAMILIES`: **no cuenta**. El motivo está
escrito en el código: una página puede abrir una ventana real para evadir la
correlación, así que su ausencia jamás puede sostener un hallazgo por sí sola.

### `scorePageGuardSignals()` — línea a línea

```javascript
const th = resolvePageGuardThresholds(thresholdOverrides);
const active = normalizeSignals(signals);
```

Primero se acotan los umbrales y se filtran las señales: `normalizeSignals()`
solo deja pasar señales de `PAGE_GUARD_SIGNALS`, sin repetir y en orden estable.
Una señal inventada vale cero porque ni siquiera entra.

```javascript
for (const signal of active) {
  score += PAGE_GUARD_WEIGHTS[signal] ?? 0;
  const family = PAGE_GUARD_FAMILIES[signal];
  if (family && !WEAK_FAMILIES.includes(family)) families.add(family);
}
score = Math.min(100, score);
```

Se suma peso y se acumula familia en un `Set` —de ahí la deduplicación
automática—, saltando las familias débiles.

```javascript
if (score >= th.critical && independent >= th.minFamiliesCritical) level = CRITICAL;
else if (score >= th.warning && independent >= th.minFamiliesWarning) level = WARNING;
else if (score >= th.warning && active.includes('punycode-lookalike')) level = WARNING;
```

**Doble condición: puntaje Y familias.** Un puntaje alto conseguido con señales
de una sola familia no basta. La tercera rama es la excepción explícita: un
dominio Punycode homógrafo de un proveedor protegido vale 50 puntos por sí solo
y **es** evidencia suficiente para advertir, aunque no haya una segunda familia.
No hay ambigüedad posible en `xn--ggle-55da.com`.

```javascript
const maxConfidence =
  active.includes('fake-address-bar') &&
  active.includes('claimed-host-mismatch') &&
  active.includes('sensitive-field-in-overlay');
```

El caso de máxima confianza, escrito tal cual: la ventana dibuja una barra, dice
ser otro dominio y pide una credencial dentro de sí misma. Eso es un
Browser-in-the-Browser de manual.

### `evaluatePageGuard()` — el orden de las señales importa

```javascript
const barLike = features.titleBarLike === true && features.hostTextInHeader === true;
if (barLike) signals.push('fake-address-bar');
if (features.windowControls === true) signals.push('window-chrome-controls');
if (features.fixedOrAbsolute && features.highZIndex && features.centered && features.popupLikeSize) {
  signals.push('centered-high-zindex-overlay');
}

const overlayLike = signals.length > 0;
```

`overlayLike` es la **puerta**. Todo lo que viene después depende de ella:

```javascript
const foreignClaims = claimedHosts.filter((h) => !isSameSite(h, actualHost));
if (overlayLike && foreignClaims.length > 0) signals.push('claimed-host-mismatch');

const sensitive = features.passwordField || features.otpField || features.paymentField;
if (overlayLike && sensitive) signals.push('sensitive-field-in-overlay');
```

**Un formulario de contraseña normal no es un hallazgo.** La señal
`sensitive-field-in-overlay` solo existe *dentro* de un overlay que ya imita una
ventana. Sin overlay no se emite, por mucha contraseña que haya en la página.
Hay dos tests que lo blindan: *«sin overlay que imite una ventana, un campo de
contraseña no genera nada»* y *«la señal de campo sensible no existe fuera de un
overlay»*.

Y la decisión del tipo de evento:

```javascript
let kind = null;
if (scored.signals.includes('claimed-host-mismatch')) kind = BROWSER_IN_BROWSER;
else if (lookalike) kind = LOOKALIKE_DOMAIN;
if (!kind) return null;
```

**Browser-in-the-Browser exige que la ventana AFIRME ser otro dominio.** Esa es
su definición. Sin esa afirmación, un modal legítimo del mismo origen —por muy
dibujado que esté— no es un BitB y no se le llama así. El fixture
`modal-legitimo.html` existe para comprobarlo a mano.

### `analyzeLookalikeHost()` — cuatro vías, en orden de certeza

```javascript
if (protectedGroupFor(h)) return null;
if (isTrustedHost(h, extraTrusted)) return null;
```

Antes de nada, dos salidas: un dominio protegido **es** el sitio, no una
imitación; y la lista de excepciones locales protege casos como `github.io`,
donde cualquier `mi-proyecto.github.io` llevaría la etiqueta `github` y sería un
falso positivo permanente.

**Vía 1 — homógrafo exacto.** El «esqueleto» del host, tras plegar confusables,
*es* un dominio protegido:

```javascript
if (folded === target || folded.endsWith(`.${target}`)) { … }
```

`foldConfusables()` reduce cirílico, griego, latino extendido y dígitos a su
forma latina: `gοοgle` (con ómicron griega) y `paypa1` acaban ambos en su
esqueleto visible. Es la única forma honesta de comparar: en ASCII
`xn--ggle-55da.com` no se parece a `google.com`, pero lo que el usuario ve sí.

**Vía 2 — Punycode con mezcla de alfabetos** cerca de una marca protegida.
`hasMixedScripts()` se comprueba **etiqueta a etiqueta**, no sobre el host
entero, y ese detalle evita un falso positivo grande: un dominio ruso legítimo
como `сайт.рф` es cirílico entero y no mezcla nada. Lo sospechoso es `gοοgle`.

**Vía 3 — marca ajena como etiqueta.** Aquí entra `wordsOf()`, que parte también
por guion:

```javascript
function wordsOf(host) {
  return labelsOf(host).flatMap((label) => label.split('-')).filter(Boolean);
}
```

El comentario del código explica por qué: `secure-paypal.net` no tiene ninguna
etiqueta igual a `paypal`, y sin embargo es exactamente el patrón que se busca.
El guion es el separador barato con el que se pega una marca ajena a un dominio
propio.

Y la condición `brand.length >= 5` evita que marcas cortas disparen de más.

**Vía 4 — distancia tipográfica**, con dos guardas de longitud:

```javascript
if (brand.length < 6) continue;
if (foldedWords.some((word) => word.length >= 5 && editDistance(word, brand, 1) === 1))
```

Solo marcas de 6 caracteres o más, solo palabras de 5 o más, y distancia
**exactamente 1**. El comentario lo justifica: *«a distancia 1 de una palabra
corta esta media internet»*. Contra el host completo se admite distancia 1 o 2,
pero solo para hosts protegidos de 10 caracteres o más.

Hay un test que fija el límite exacto: *«goggle.com puntua menos que un
homografo y NO llega a advertencia»*.

### `isSameSite()` — por qué no se usa la regla fácil

```javascript
if (x === y || hostMatches(x, y) || hostMatches(y, x)) return true;
const gx = protectedGroupFor(x);
const gy = protectedGroupFor(y);
return Boolean(gx && gy && gx.id === gy.id);
```

**No** se reimplementa la Public Suffix List, y **no** se usa la regla simplista
de «las dos últimas etiquetas». Esa regla trataría `github.io` como un solo
sitio (haciendo hermanos a `a.github.io` y `b.github.io`, que no lo son) y
trataría `example.co.uk` como dos dominios distintos de `www.example.co.uk`. En
su lugar: igualdad, subdominio, o pertenencia al mismo grupo protegido explícito.
Hay un test dedicado: *«isSameSite no usa la regla simplista de las dos ultimas
etiquetas»*.

### `dedupeKey()` — el detalle que evita la tormenta

```javascript
return [event.kind, event.actualHost, claimedHosts.join(','), signals.join(',')].join('|');
```

**No incluye la hora, a propósito.** Una página que redibuja su overlay veinte
veces por minuto no puede convertir eso en veinte avisos. Hay un test que lo
declara: *«cincuenta repeticiones del mismo overlay dan UN evento y UN
hallazgo»*.

### `normalizePageThreatEvent()` — la frontera del dato persistido

Lo que llega aquí pudo pasar por disco, por un export editado a mano o por un
emisor manipulado. Se acota todo:

| Campo | Tratamiento |
|---|---|
| `kind` | Debe estar en `KNOWN_KINDS`; si no, se descarta el evento entero |
| `observedAt` | Cadena de ≤ 40 caracteres que `Date.parse` acepte; si no, se descarta |
| `actualHost` | `normalizeHostname()`; si da `''`, se descarta |
| `signals` | Solo las conocidas |
| `score`, `confidence`, `level`, `families` | **Recalculados**, nunca leídos del origen |
| `claimedHosts` | Se toman hasta 20 (5×4), se normalizan, y se recortan a 5 |
| `imitatedGroup` | Debe corresponder a un grupo existente; si no, `null` |
| `detector`, `geometry`, `counts` | `clampInt` a rangos duros |

Y en `normalizePageThreatEvents()`, tres topes más: se leen como máximo 400
entradas (100×4), se deduplica por `dedupeKey` y se corta a 100.

---

## 5 · `core/snapshot_json.js` — el export forense

**Objetivo.** Que un export sirva dentro de un año, en otro equipo y en otro
idioma, y que cualquier edición posterior sea detectable.

### `canonicalJson()` — por qué el orden importa

```javascript
function sortDeep(value) {
  if (Array.isArray(value)) return value.map(sortDeep);
  if (value && typeof value === 'object') {
    const out = {};
    for (const key of Object.keys(value).sort()) out[key] = sortDeep(value[key]);
    return out;
  }
  return value;
}
```

Sin esto, dos exports con el mismo contenido pero distinto orden de claves darían
huellas distintas, y la huella dejaría de significar nada.

Detalle importante: **los arrays se recorren pero no se ordenan**. El orden de un
array *es* información —los hallazgos vienen ordenados por severidad, la muestra
de cookies va de mayor a menor caducidad— y ordenarlos alfabéticamente
destruiría ese dato. Hay un test que lo fija: *«ordena tambien en profundidad y
respeta el orden de los arrays»*.

### `buildForensicExport()` — qué entra en el cuerpo

El cuerpo incluye `thresholds: evaluation.config`. Es la pieza que hace
interpretable el documento a futuro: un hallazgo `cookie-tracker` con severidad
`warning` no significa nada si no se sabe que el umbral estaba en 150.

También incluye `surfaces: summarizeSurfaces(snapshot)`, que recorre `SURFACES`
—no una lista copiada— de modo que añadir una superficie al modelo la mete en el
export sin que nadie tenga que acordarse.

La huella se calcula **sobre el cuerpo sin la huella**, y `verifyForensicExport()`
hace la operación inversa desestructurando:

```javascript
const { fingerprint, fingerprintAlgorithm, ...body } = document;
const recomputed = await sha256Hex(canonicalJson(body));
```

Se excluye también `fingerprintAlgorithm`, porque se añade junto con la huella y
no formaba parte del cuerpo firmado.

---

## 6 · `server/server.js` — las cuatro guardas

**Objetivo.** Servir el panel y la API sin que ninguna página web del navegador
pueda tocar la evidencia.

### El orden de las guardas en `handle()`

```javascript
if (!hostIsLoopback(req)) return sendJson(res, 403, {error:'host-not-allowed', …});
if (req.method === 'OPTIONS') return handlePreflight(req, res);
if (path.startsWith('/api/')) {
  if (!originIsAllowed(req)) return sendJson(res, 403, {error:'origin-not-allowed', …});
  applyCors(req, res);
  return handleApi(req, res, ctx, path, url);
}
if (req.method !== 'GET' && req.method !== 'HEAD') return sendJson(res, 405, …);
return serveStatic(res, path);
```

El orden **no es intercambiable**. `Host` va primero porque es la única cabecera
que el navegador no deja falsear a una página, y por tanto la única defensa real
contra DNS rebinding.

### `hostIsLoopback()` — el ataque que corta

```javascript
const hostname = String(raw).replace(/:\d+$/, '').replace(/^\[|\]$/g, '').toLowerCase();
return hostname === '127.0.0.1' || hostname === 'localhost' || hostname === '::1';
```

**DNS rebinding**, explicado: una página web maliciosa puede hacer que su propio
dominio resuelva a `127.0.0.1`, de modo que un `fetch` desde esa página llegue a
tu servidor local saltándose la política de mismo origen. Lo que **no** puede es
cambiar la cabecera `Host` que el navegador envía: seguirá diciendo
`malicioso.example`. Exigir un `Host` de loopback corta el ataque de raíz.

Los dos `replace` atienden el puerto (`localhost:7317`) y la forma IPv6 con
corchetes (`[::1]`). Dos tests lo cubren: *«rechaza un Host que no sea loopback
(defensa contra DNS rebinding)»* y *«un Host loopback con puerto sigue siendo
valido»*.

### `originIsAllowed()` — y por qué acepta la ausencia

```javascript
const origin = req.headers?.origin;
if (origin) { … } else return true;
```

Una petición **sin `Origin`** se acepta. Puede parecer un agujero y no lo es: ya
pasó el filtro de `Host`, así que solo es alcanzable desde el propio equipo, y
los emisores legítimos sin `Origin` son reales (`curl`, y la propia extensión en
algunos navegadores). Una página web **siempre** envía `Origin` en una petición
cross-origin, así que la guarda cubre el caso que importa.

El patrón `EXTENSION_ORIGIN` acepta cuatro esquemas —`chrome-extension`,
`moz-extension`, `extension`, `safari-web-extension`— y **solo** el esquema más
un id alfanumérico. Un `chrome-extension://algo/../..` no pasa el ancla `$`.

### `serveStatic()` — el bloqueo de *path traversal*

```javascript
const target = resolve(join(mapped.root, normalize(mapped.rel)));
if (target !== mapped.root && !target.startsWith(mapped.root + sep)) {
  return sendJson(res, 403, { error: 'path-traversal-blocked' });
}
```

Se **resuelve** la ruta y se compara la ruta absoluta resultante con la raíz
permitida. La comparación usa `mapped.root + sep` en vez de solo `mapped.root`,
lo cual evita el fallo clásico de que `/repo/web-secreto` pase por empezar igual
que `/repo/web`. Test dedicado: *«bloquea el path traversal al servir
estaticos»*.

### El mapeo dual y por qué existe

```javascript
const mapped = path.startsWith('/core/')
  ? { root: join(REPO_ROOT, 'core'), rel: path.slice('/core/'.length) }
  : { root: WEB_ROOT, rel: path === '/' ? 'index.html' : path.slice(1) };
```

Servir `core/` bajo `/core/` es lo que permite que el panel importe el **mismo**
motor de reglas y la **misma** tabla de textos que usa el servidor. Sin esto
habría que duplicar la tabla de 16 hallazgos en JavaScript de cliente, y ese
duplicado un día se desincronizaría. Hay un test que lo comprueba: *«el panel
importa el mismo motor de reglas que el servidor»*.

### `readBody()` — el tope duro

```javascript
for await (const chunk of req) {
  size += chunk.length;
  if (size > MAX_BODY_BYTES) {
    sendJson(res, 413, { error:'payload-too-large', maxBytes: MAX_BODY_BYTES });
    req.destroy();
    return undefined;
  }
  chunks.push(chunk);
}
```

Se cuenta **mientras** se lee y se destruye la conexión al pasarse: no se
acumulan 12 MB para descubrir después que sobraban. Devolver `undefined` es el
contrato con el llamador —ya se respondió el error, solo hay que salir—, y por
eso las rutas hacen `if (body === undefined) return;`.

### `securityHeaders()` — la CSP que convierte una promesa en regla

```javascript
'Content-Security-Policy':
  "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; " +
  "connect-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
```

`default-src 'none'` niega todo por defecto y se abre lo mínimo. El panel no
carga nada de fuera —sin CDN, sin fuentes remotas, sin analítica— y la CSP
convierte eso en una regla que hace cumplir el navegador, no en una promesa del
README. `form-action 'none'` y `base-uri 'none'` cierran dos vectores de
exfiltración clásicos.

Todas las respuestas llevan además `Cache-Control: no-store`. Una herramienta
forense que sirviera evidencia cacheada mostraría un estado que ya no es el
actual.

---

## 7 · `server/history_store.js` — el historial

**Objetivo.** Guardar la evolución del estado sin acumular indefinidamente cada
cookie que el usuario tuvo.

### Por qué JSON Lines y no SQLite

Está escrito en la cabecera del archivo: sin dependencias nativas, apendable sin
reescribir el archivo, y legible con cualquier editor si un día hay que auditar
la evidencia a mano.

### `readHistory()` — la línea corrupta

```javascript
try {
  entries.push(JSON.parse(trimmed));
} catch {
  // Linea corrupta: se ignora deliberadamente.
}
```

Un corte de energía a media escritura deja una línea truncada. Descartarla en vez
de lanzar significa que **el resto del historial sigue siendo evidencia válida**.
Test: *«una linea corrupta se descarta y el resto sigue siendo legible»*.

Después, `entries.reverse()`: de la captura más reciente a la más antigua, que es
el orden en que interesa leer un historial.

### `enforceLimit()` — la única reescritura completa

```javascript
const lines = raw.split('\n').filter((l) => l.trim());
if (lines.length <= limit) return;
await writeFile(historyFile(), `${lines.slice(-limit).join('\n')}\n`, 'utf8');
```

Se conservan las **últimas** `limit` líneas, que son las más recientes porque el
archivo se escribe por *append*. La salida temprana evita reescribir el archivo
en cada captura mientras no se alcance el límite.

`Requiere validación:` esta reescritura no es atómica (no hay
*write-to-temp + rename*). Un corte de energía durante el recorte podría dejar el
archivo a medias. El impacto es acotado —`readHistory()` sobrevive a líneas
corruptas— pero está registrado en [15 · Riesgos](15-risks-and-technical-debt.md).

### `toHistoryEntry()` — lo que NO se guarda

Se guardan veredicto, puntaje, hallazgos y resumen de superficies. **No se guarda
el snapshot crudo.** El historial sirve para ver cómo evoluciona el estado, no
para acumular indefinidamente cada cookie de cada día. Test:
*«toHistoryEntry guarda veredicto y hallazgos, no el snapshot crudo»*.

---

## 8 · `extension/collectors.js` — la lectura

**Objetivo.** Concentrar **todo** el acceso a `chrome.*` en un solo archivo, para
que la superficie de permisos que se usa de verdad se lea de un vistazo.

Todos los colectores devuelven `{available, reason, items}` y todos degradan con
motivo.

### `collectCookies()` — la línea que define el producto

```javascript
items: cookies.map((c) => ({
  domain: clean(c.domain), name: c.name, path: c.path,
  secure: Boolean(c.secure), httpOnly: Boolean(c.httpOnly),
  sameSite: c.sameSite ?? 'unspecified', session: Boolean(c.session),
  expiresDays: c.session || !c.expirationDate ? 0
    : Math.max(0, (c.expirationDate * 1000 - now) / DAY_MS),
}))
```

**`c.value` no aparece.** Se guardan los atributos de seguridad y nunca el valor.
El valor de una cookie de sesión *es* la credencial que un atacante querría;
recogerlo convertiría esta herramienta en el problema que dice diagnosticar.

`expiresDays` se calcula en días desde ahora, con `Math.max(0, …)` para que una
cookie ya caducada no dé un número negativo.

### `collectMailSessions()` — la afirmación acotada

```javascript
export function collectMailSessions(cookiesSurface) {
  if (!cookiesSurface.available) return unavailable('depende-de-cookies');
  …
}
```

Es la única superficie **derivada**: no llama a ninguna API, se calcula desde las
cookies ya recogidas. No abre pestañas, no consulta al proveedor y no ve un solo
mensaje. Si hay cookies vivas para el dominio del proveedor, hay sesión. Eso es
**todo** lo que se afirma.

### `collectSitePermissions()` — el límite dicho sin adornos

```javascript
for (const origin of origins.slice(0, 120)) {
  for (const permission of SITE_PERMISSIONS) {
    …
    const result = await api.get({ primaryUrl: origin });
    if (result?.setting && result.setting !== 'ask') {
      items.push({ origin, permission, state: result.setting });
    }
  }
}
```

`chrome.contentSettings` **no permite enumerar** los sitios que tienen un
permiso: solo permite *preguntar por un origen concreto*. Así que se pregunta por
los orígenes conocidos —cookies más pestañas abiertas—, con tope de 120.

La consecuencia se declara en el propio `reason`, con `available: true`:

```javascript
reason: 'solo-origenes-conocidos: el navegador no permite enumerar permisos concedidos',
```

Un sitio del que no quede ningún rastro no aparecerá aquí aunque tenga la cámara
concedida. Eso está dicho, no escondido.

### `collectStorage()` y `measureStorage()`

`measureStorage` se **inyecta en cada pestaña** con `chrome.scripting.executeScript`.
Es la única inyección de código del producto en páginas ajenas fuera de Browser
Guard, y lo que hace es cuenta pura:

```javascript
function measureStorage() {
  const out = { bytes: 0, localStorageKeys: 0, indexedDbCount: 0 };
  try { out.localStorageKeys = localStorage.length; } catch { }
  return navigator.storage?.estimate
    ? navigator.storage.estimate().then((e) => ({ ...out, bytes: e.usage ?? 0 }))
    : out;
}
```

`localStorage.length` es el **número** de claves. No se lee ni una clave, ni un
valor. El `try/catch` cubre los sitios que bloquean el almacenamiento.

### `captureSnapshot()` — la única concurrencia del producto

```javascript
const cookies = await collectCookies();
const origins = await knownOrigins(cookies);

const [extensions, downloads, sitePermissions, storage, browser, pageThreats] =
  await Promise.all([ … ]);
```

Las cookies van **primero y en serie** porque `knownOrigins()` las necesita. Las
seis restantes no dependen entre sí y van en paralelo.

---

## 9 · `extension/page_guard_content.js` — la observación

El archivo con el riesgo más alto del proyecto: es el único código que se ejecuta
**dentro de páginas ajenas**.

### La frontera, declarada en el propio archivo

La cabecera enumera qué mira y qué no mira nunca. Y el script
`check-page-guard-privacy.mjs` comprueba esa frontera en CI, **eliminando los
comentarios antes de analizar** — sin ese paso, la cabecera que enumera lo
prohibido (`.value`, `innerHTML`…) rompería la regla que documenta.

### `start()` — preguntar antes de mirar

```javascript
try {
  const reply = await chrome.runtime.sendMessage({ type: 'page-guard/enabled' });
  enabled = reply?.enabled === true;
} catch {
  return;
}
if (!enabled) return;
```

Lo **primero** que hace el script es preguntar. Si la respuesta es `false`, ese
frame no instala un solo observador. La privacidad no depende de filtrar después:
depende de no mirar.

Y si el service worker no responde, se sale también. El comentario lo justifica:
*«el silencio es el comportamiento correcto, no un fallo que haya que compensar
mirando»*.

### `collectCandidates()` — el generador que evita duplicar el DOM

```javascript
function* withSelf(root) {
  yield root;
  yield* root.querySelectorAll('*');
}
```

Un generador, no un array. El comentario explica el porqué: en el primer barrido
`root` es `documentElement`, y copiar el DOM entero a un array para luego
descartar casi todo por presupuesto sería exactamente lo que este detector
promete no hacer — pesar en la página.

El presupuesto se descuenta por nodo con `if (budget-- <= 0) return out;`.

### El filtro de tres condiciones

```javascript
if (!isFloating(element)) continue;
const rect = element.getBoundingClientRect();
if (rect.width < LIMITS.minCandidateWidth || rect.height < LIMITS.minCandidateHeight) continue;
```

Flotante (`fixed`/`absolute`, visible, `z-index ≥ 100`) y de al menos 260×160 px.
El comentario avisa: **ninguna de estas condiciones significa nada por sí sola**
—un banner de cookies las cumple—. Solo sirven para acotar dónde mirar. El
fixture `banner-cookies.html` existe para comprobar que efectivamente no dispara
nada.

### `extractHosts()` — la única lectura de texto de todo el detector

```javascript
const sample = String(header.textContent ?? '').slice(0, LIMITS.maxHeaderTextChars);
const hosts = [];
for (const match of sample.matchAll(HOST_RE)) {
  const host = match[0].toLowerCase().replace(/\.+$/, '');
  if (host.length < 4 || host.length > 253) continue;
  if (!hosts.includes(host)) hosts.push(host);
  if (hosts.length >= LIMITS.maxClaimedHosts) break;
}
return hosts;
```

Acotada por los cuatro lados: como máximo 240 caracteres, solo de la franja
superior, solo para sacar hostnames, y **el texto original muere al salir de esta
función**. No se guarda, no se envía y no aparece en ningún snapshot ni export.

El script de privacidad verifica exactamente esto: que toda lectura de
`.textContent` esté seguida de `.slice(0, LIMITS.maxHeaderTextChars)`, y que
ningún `sendMessage` lleve `textContent`.

### `hasWindowControls()` — tres formas de reconocer un marco de ventana

```javascript
if (header.querySelectorAll(WINDOW_CONTROL_SELECTOR).length >= 2) return true;
```

**Dos o más**, no uno. Un solo botón de cerrar lo tiene cualquier modal.

```javascript
let hits = 0;
for (const ch of glyphs) if (CONTROL_GLYPHS.test(ch)) hits += 1;
if (hits >= 2) return true;
```

Glifos típicos (`×`, `–`, `□`…): también dos o más.

```javascript
if (box.width >= 8 && box.width <= 18 && Math.abs(box.width - box.height) <= 3) dots += 1;
return dots >= 3;
```

Y el estilo macOS: tres círculos pequeños en fila.

### `pick()` — el filtro final

```javascript
function pick(source, keys) {
  const out = {};
  for (const key of keys) if (key in source) out[key] = source[key];
  return out;
}
```

Solo las claves declaradas salen del frame. El script de privacidad comprueba que
`describe()` termine literalmente en `return pick(descriptor, DESCRIPTOR_KEYS)` —
sin eso, la lista sería decorativa.

### `candidateIdFor()` — huella de lo observado, no de la página

```javascript
let hash = 0x811c9dc5;
for (let i = 0; i < shape.length; i += 1) {
  hash ^= shape.charCodeAt(i);
  hash = Math.imul(hash, 0x01000193) >>> 0;
}
return `pg-${hash.toString(36)}`;
```

FNV-1a de 32 bits sobre la *forma* observada (rasgos activos, hosts declarados,
dimensiones redondeadas a 20 px). Barato, estable, suficiente para deduplicar. No
identifica la página ni al usuario: identifica **lo observado**, y muere con la
pestaña.

---

## 10 · `extension/page_guard_background.js` — la correlación

**Objetivo.** Poner lo que la página no puede falsear.

### El dato que no viene del mensaje

```javascript
const actualHost = normalizeHostname(hostOf(sender.tab.url));
if (!actualHost) return { enabled: true, accepted: false };
```

`sender.tab.url` lo pone **el navegador**, no la página. Confiar en el origen que
una página afirma sobre sí misma sería confiar en el sospechoso. Test:
*«la pagina NO puede declarar su propio origen»*.

Antes, dos comprobaciones de procedencia:

```javascript
if (sender?.id && sender.id !== chrome.runtime.id) return { enabled: false };
if (!sender?.tab || !Number.isInteger(sender.tab.id)) return { enabled: false };
```

Solo content scripts de **esta** extensión, y solo desde una pestaña real. Dos
tests: *«un `sender.id` ajeno se rechaza»* y *«un mensaje sin `sender.tab` se
rechaza»*.

### `nativePopupObservedFor()` — la señal débil, bien tratada

```javascript
return memory.nativeWindows.some((w) => w.openerTabId === null || w.openerTabId === tabId);
```

Se prefiere equivocarse hacia **«sí hubo popup real»**, es decir, hacia **no
acusar**. Si cualquier ventana real se creó en los últimos 8 segundos, cuenta. Es
coherente con que la señal valga 5 puntos y pertenezca a una familia que no
cuenta como evidencia independiente.

### El doble freno

```javascript
const key = dedupeKey(event);
const seen = memory.seenByTab.get(tabId) ?? new Set();
if (seen.has(key)) return { …, level: 'duplicate' };
```

Primero deduplicación por pestaña y forma. Después, freno de tormenta:

```javascript
const alerts = (memory.alertsByTab.get(tabId) ?? []).filter((t) => now - t < 60_000);
if (alerts.length >= MAX_ALERTS_PER_TAB_PER_MINUTE) { …; return { …, level: 'throttled' }; }
```

Ventana deslizante de 60 segundos, máximo 3 avisos por pestaña. Nadie recibe una
tormenta.

### `collectPageThreats()` — el cero que no se comete

```javascript
if (!settings.pageGuardEnabled) {
  return { available: false, reason: 'browser-guard-desactivado-por-el-usuario', items: [] };
}
```

Con la protección apagada **no** se devuelve una lista vacía: se dice que no está
disponible y por qué. Un cero que en realidad significa «no miré» es la mentira
que este producto no comete. Test: *«la superficie llega NO disponible con su
motivo, no como cero limpio»*.

### `titleFor()` — el texto del aviso

Dice **«Posible ventana falsa»**, no «ventana falsa detectada». Y cierra con
*«Deteccion heuristica — abre el popup de RootCause para ver la evidencia»*. Hay
un test que lo blinda por si alguien endurece el lenguaje: *«dice "posible" y
recomienda no escribir credenciales»*.

### Por qué el aviso no se dibuja en la página

Comentado explícitamente en el archivo: *«la advertencia NUNCA se dibuja dentro
del DOM de la pagina atacante: esa pagina controla su propio DOM y podria taparla,
imitarla o borrarla»*. Por eso el aviso vive en el badge, el popup y
`warning.html`, tres superficies que la página no controla.

---

## 11 · `web/app.js` — la presentación

**Objetivo.** Pintar la evidencia sin framework, sin bundler y **sin `innerHTML`**.

### `el()` — el helper que hace imposible el XSS

```javascript
function el(tag, { cls, text, attrs, children } = {}) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined && text !== null) node.textContent = String(text);
  …
}
```

`textContent`, nunca `innerHTML`. Todo el panel se construye con este helper. Un
dominio de cookie es texto controlado por un tercero; una herramienta de
seguridad que se auto-inyectara un XSS pintando su propia evidencia sería un
chiste. La misma regla aplica en `popup.js` y `warning.js`.

### `renderPageThreats()` — el panel tampoco confía

```javascript
const scored = scorePageGuardSignals(event.signals, thresholds);
```

El panel **recalcula** el puntaje con el mismo motor que usa la extensión. Si
alguien edita un snapshot a mano y pone `score: 100`, la tabla enseña el puntaje
de verdad. Es la tercera vez que el mismo dato se recalcula en el sistema
—extensión, core, panel— y las tres veces es deliberado.

La rama de superficie no disponible distingue dos casos distintos:

```javascript
schema < SCHEMA_VERSION
  ? `Esta captura usa el esquema ${schema} y Browser Guard llegó en el esquema ${SCHEMA_VERSION}. No es que no se detectara nada: es que todavía no se miraba.`
  : `Motivo: ${surface.reason}. Activa «Protección contra páginas falsas»…`
```

Un snapshot del esquema 1 no *falló*: es que esta superficie no existía. Decirlo
es la diferencia entre un diagnóstico parcial y uno mentiroso.

### `renderVerdict()` — la marca de diagnóstico parcial

```javascript
const partial = findings.some((f) => f.id === 'surface-unavailable');
$('verdict-sub').textContent =
  `${criticals} crítico(s) · ${warnings} advertencia(s)` +
  (partial ? ' · diagnóstico PARCIAL: faltan superficies' : ' · todas las superficies leídas');
```

Aquí se cierra el círculo que abre `ruleSurfaceAvailability()`: un verde con
superficies faltantes queda explícitamente marcado como verde **parcial**.

### `renderConfig()` — la configuración se genera sola

```javascript
for (const [key, value] of Object.entries(state.config)) {
  const [label, hint] = CONFIG_LABELS[key] ?? [key, ''];
  …
}
```

Se itera sobre lo que llega de la API, no sobre una lista fija. Añadir un umbral
a `DEFAULT_CONFIG` lo hace aparecer en el panel; lo único que falta es su
etiqueta en `CONFIG_LABELS`, y sin ella degrada mostrando la clave cruda.

---

## 12 · Los tres scripts de puerta

### `check-syntax.mjs` — por qué `--check` y no `import()`

```javascript
await run(process.execPath, ['--check', file]);
```

`node --check` **parsea sin ejecutar**. La diferencia importa: los archivos de la
extensión hablan con `chrome.*`, que no existe en Node, y `cli.js` arrancaría un
servidor. Validar ejecutando sería peor que no validar.

La detección de `debugger` merece nota:

```javascript
if (/^\s*debugger\s*;?\s*$/.test(line)) …
```

Solo la **sentencia** en su propia línea. La palabra también es un permiso
legítimo de extensión (`chrome.debugger`) y aparece en la propia tabla de pesos:
buscarla suelta daría falsos positivos eternos.

### `check-local-only.mjs` — el claim, en cinco frentes

El mecanismo más interesante es el filtro por sumidero:

```javascript
if (!NETWORK_SINK.test(source)) return;
for (const match of source.matchAll(URL_LITERAL)) { … }
```

La auditoría de URLs literales **solo se aplica a archivos que contienen un
sumidero de red**. Un archivo sin `fetch`/`WebSocket`/`sendBeacon` no puede
exfiltrar nada por muchas cadenas con forma de URL que guarde — y
`demo_snapshot.js` está lleno de `https://…example.com` que son **datos**, no
destinos. El comentario lo dice: *«auditar todo por igual daria ruido y el ruido
mata las puertas»*.

### `check-page-guard-privacy.mjs` — la eliminación de comentarios

```javascript
function stripComments(source) { … }
```

Un tokenizador pequeño que respeta cadenas y plantillas. Es **necesario de
verdad**: la cabecera del content script enumera lo prohibido para que quien la
lea sepa dónde está la línea. Sin este paso, el documento que explica la regla
rompería la regla.

Y la comprobación cruzada que sostiene todo:

```javascript
const declared = stringArrayLiteral(content.code, 'DESCRIPTOR_KEYS');
const canonical = frozenStringArray(engine.code, 'PAGE_GUARD_DESCRIPTOR_KEYS');
…
if (a !== b) failures.push('la lista de claves del descriptor DIVERGE…');
```

Las dos listas —la del content script y la del motor— tienen que coincidir. Y
ninguna clave puede tener forma de texto libre (`text`, `html`, `title`,
`value`, `content`…).

---

← [05 · Referencia técnica](05-technical-reference.md) · [Índice](README.md) · Siguiente → [07 · Base de datos](07-database.md)
