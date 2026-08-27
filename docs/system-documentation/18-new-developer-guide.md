# 18 · Guía para un nuevo desarrollador

← [Índice](README.md)

Cómo incorporarse a este repositorio sin romper nada y entendiendo por qué las
cosas son como son.

---

## Antes de nada: la idea que hay que entender

Si te llevas **una sola idea** de esta guía, que sea esta:

> **Este producto distingue siempre entre «miré y no había nada» y «no pude
> mirar», y nunca presenta lo segundo como lo primero.**

Todo lo demás —el contrato `{available, reason, items}`, la regla
`surface-unavailable`, el aviso de «diagnóstico PARCIAL», el motivo declarado
cuando Browser Guard está apagado— es esa idea aplicada. Cuando dudes sobre cómo
resolver algo, la respuesta suele ser *«di la verdad sobre lo que sabes y sobre
lo que no»*.

La segunda idea, en la misma línea: **las promesas se comprueban, no se
prometen.** «Cero telemetría» y «Browser Guard nunca lee lo que escribes» no son
frases del README: son scripts que tumban el build. Si tu cambio hace fallar una
puerta de calidad, la respuesta correcta casi nunca es relajar el script.

---

## Día 1 — leer, sin tocar nada

### Itinerario de lectura, en orden

| # | Qué leer | Cuánto | Qué sacas |
|---|---|---|---|
| 1 | [`../../README.md`](../../README.md) | 15 min | Qué es el producto y qué no es |
| 2 | [01 · Descripción general](01-system-overview.md) | 20 min | El problema, los actores, el flujo |
| 3 | [`../ALCANCE_BROWSER_GUARD.md`](../ALCANCE_BROWSER_GUARD.md) | 15 min | Qué detecta y **qué no**. Léelo antes de tocar Browser Guard |
| 4 | [03 · Arquitectura](03-architecture.md) | 30 min | Capas, dependencias, patrones |
| 5 | `core/models.js` | 20 min | **El contrato.** Todo lo demás depende de este archivo |
| 6 | `core/rule_engine.js` → `evaluate()` | 20 min | Cómo se convierte un snapshot en veredicto |
| 7 | [`../LIMITACIONES.md`](../LIMITACIONES.md) | 15 min | Lo que un navegador no deja observar |
| 8 | [16 · Glosario](16-glossary.md) | consulta | Cuando un término no te suene |

**No sigas leyendo código hasta terminar el punto 5.** `core/models.js` define la
forma de un snapshot y de un hallazgo, y sin tenerla en la cabeza el resto del
código parece arbitrario.

### Prepara el entorno (5 minutos, en serio)

```bash
git clone https://github.com/vladimiracunadev-create/rootcause-web-inspector.git
```

```bash
cd rootcause-web-inspector
```

**No ejecutes `npm install`.** No hay nada que instalar y no existe lockfile. Si
algún día aparece un `node_modules/` con contenido, CI falla a propósito.

Comprueba que el clon está sano:

```bash
node --version
```

Necesitas ≥ 20.11.

```bash
npm run ci
```

Debe terminar todo en verde: 37 archivos revisados, las tres puertas de calidad y
160 tests.

### Arranca el producto y míralo

```bash
node server/cli.js --open
```

El panel abre en `http://127.0.0.1:7317` con datos de demostración **marcados
como tales**. Recorre las 11 pestañas antes de leer más código: entender qué se
muestra hace que el código de `web/app.js` se lea solo.

Y mira el veredicto desde la consola, sin navegador:

```bash
node server/cli.js --check
```

---

## Día 2 — seguir un flujo completo de punta a punta

Este es el ejercicio que más rendimiento da. Sigue **un solo dato** desde que
nace hasta que se muestra.

**Elige `cookie-insecure`.** Es la regla más simple que escala de severidad.

| Paso | Archivo | Qué buscar |
|---|---|---|
| 1 · Se lee | `extension/collectors.js` → `collectCookies()` | Fíjate en que `c.value` **no aparece**. Ese es el producto |
| 2 · Se envía | `extension/background.js` → `captureAndSend()` | El único destino de red, escrito una sola vez en `panelUrl()` |
| 3 · Entra | `server/server.js` → `handle()` | Las cuatro guardas, y **por qué su orden importa** |
| 4 · Se normaliza | `core/models.js` → `normalizeSnapshot()` | Una superficie ausente **no** es una superficie vacía |
| 5 · Se evalúa | `core/rule_engine.js` → `ruleCookies()` | El escalado a crítico si la cookie es de un proveedor de correo |
| 6 · Se resume | `core/models.js` → `summarize()` | El veredicto es el **máximo**, no la media |
| 7 · Se persiste | `server/history_store.js` → `toHistoryEntry()` | Lo que **no** se guarda: el snapshot crudo |
| 8 · Se muestra | `web/app.js` → `renderFindings()` | Todo con `textContent`, nunca `innerHTML` |
| 9 · Se traduce | `core/strings/es.js` → `FINDINGS['cookie-insecure']` | El id es neutral al idioma; el texto vive aquí |

Y comprueba lo que acabas de leer:

```bash
node --test test/rule_engine.test.js --test-name-pattern="cookie-insecure"
```

**Repite el ejercicio con `browser-in-browser-suspected`** cuando quieras
entender Browser Guard. El recorrido está detallado en
[06 · Explicación profunda](06-deep-code-explanation.md).

---

## Cómo está organizado el repositorio

| Carpeta | Qué es | Regla mental |
|---|---|---|
| `core/` | El núcleo puro | **Nunca** debe tocar red, disco ni `chrome.*` |
| `server/` | El panel local | Aquí van las guardas y la persistencia, **no** las reglas de negocio |
| `extension/` | La extensión MV3 | Máximo privilegio. Todo `chrome.*` de colecta vive en `collectors.js` |
| `web/` | El panel en el navegador | **Nunca** `innerHTML` con datos del snapshot |
| `scripts/` | Puertas de calidad y generadores | No forman parte del producto |
| `test/` | 160 tests + 7 fixtures manuales | — |
| `docs/` | Documentación | 21 documentos previos + esta carpeta |

Diagrama y detalle en [04 · Mapa del código](04-code-map.md).

---

## Dónde añadir cosas

### Añadir una regla nueva

1. Escribe la función en `core/rule_engine.js` con la firma
   `(snapshot, cfg, findings) => void`. Sal temprano si la superficie no está
   disponible.
2. Añádela al array `RULES`. **Eso es todo lo que toca el evaluador**: no hay que
   modificar `evaluate()`.
3. Si necesita un umbral, añádelo a `DEFAULT_CONFIG` en `core/config.js`. Aparece
   automáticamente en la API y en el panel.
4. Añade su etiqueta a `CONFIG_LABELS` en `web/app.js`.
5. Añade el texto a `core/strings/es.js` (y a `en.js` si sigue existiendo).
6. Escribe el test en `test/rule_engine.test.js` — **incluido al menos un caso
   que NO debe disparar**.

### Añadir una superficie nueva

Toca más piezas. En orden:

1. Sube `SCHEMA_VERSION` en `core/models.js`.
2. Añade la clave a `SURFACES` y a `emptySnapshot()`.
3. Añade la rama de compatibilidad en `normalizeSnapshot()`, siguiendo el patrón
   de `pageThreats`: una captura antigua **no falló**, es que la superficie no
   existía.
4. Escribe el colector en `extension/collectors.js`, devolviendo
   `{available, reason, items}`.
5. Añádelo al `Promise.all` de `captureSnapshot()`.
6. Añade la sección al panel: `web/index.html` y una función `renderX()` en
   `web/app.js`.
7. Añade la etiqueta a `UI.surfaces` en `core/strings/`.
8. Actualiza `demoSnapshot()` para que la demo la ejercite.

> `summarizeSurfaces()` y el helper `baseSnapshot()` de los tests recorren
> `SURFACES`, así que se enteran solos. Eso es deliberado.

### Añadir una señal a Browser Guard

**Léete [`../ALCANCE_BROWSER_GUARD.md`](../ALCANCE_BROWSER_GUARD.md) primero.**

1. Añádela a `PAGE_GUARD_WEIGHTS` **y** a `PAGE_GUARD_FAMILIES` en
   `core/page_guard_engine.js`. Hay un test que falla si le falta una de las dos.
2. Piensa a qué **familia** pertenece. Si observa lo mismo que otra señal
   existente, va en su familia: no se inventa una familia nueva para inflar la
   evidencia independiente.
3. Emítela en `evaluatePageGuard()`.
4. Añade su descripción a `PAGE_GUARD.signals` en `core/strings/es.js` y a
   `SIGNAL_LABEL` en `extension/warning.js`.
5. **Regenera la copia del motor:**

   ```bash
   node scripts/sync-page-guard.mjs
   ```

6. Escribe tests: uno que dispare y **uno que no**.

### Añadir un endpoint

En `handleApi()` de `server/server.js`, siguiendo el patrón de `if` por ruta.
Añade su test de integración en `test/server.test.js`.

---

## Qué requiere especial cuidado

Ordenado por riesgo, de mayor a menor:

| Archivo | Riesgo | Por qué |
|---|---|---|
| `extension/page_guard_content.js` | **Máximo** | Es el único código que corre dentro de páginas ajenas. Cualquier cambio pasa por `check-page-guard-privacy.mjs` |
| `core/page_guard_engine.js` | **Muy alto** | Decide si se acusa a una página. Y hay que **regenerar la copia** |
| `server/server.js` | **Muy alto** | Las guardas son la única barrera entre la evidencia y cualquier página web |
| `extension/collectors.js` | Alto | Máximo privilegio, y **sin tests**. Ten mucho cuidado |
| `core/models.js` | Alto | Cambiar el contrato rompe las cuatro piezas a la vez |
| `core/rule_engine.js` | Alto | Un umbral movido cambia el veredicto de todo el mundo |
| `core/config.js` | Medio | Los pesos de permisos afectan a muchas capturas |
| `web/app.js` | Medio | La regla anti-XSS es hoy una convención, no un test |
| `extension/page_guard_engine.js` | — | **No lo edites nunca.** Es generado |

---

## Convenciones que hay que respetar

### De código

| Convención | Detalle |
|---|---|
| **Cero dependencias** | No añadas ninguna. Ni de desarrollo. CI lo verifica por dos vías |
| **ESM** | `import`/`export`. `"type": "module"` |
| Comillas simples, punto y coma, 2 espacios | Sin formateador; consistencia por convención |
| **Cabecera de bloque en cada archivo** | Qué es, por qué existe y qué decisiones contiene |
| Separadores `// ── Sección ──` | Para navegar archivos largos |
| **Ningún `catch` vacío sin comentario** | Siempre se explica por qué se ignora la excepción. Se cumple en todo el repositorio |
| `process.stdout.write`, no `console.log` | `check-syntax.mjs` falla con `console.log` |
| **Finales de línea LF** | `.gitattributes` lo normaliza; el script lo verifica |
| Ids de hallazgo neutrales al idioma | `cookie-insecure`, nunca `cookie-insegura` |
| **`textContent`, jamás `innerHTML`** | En `web/app.js`, `popup.js` y `warning.js` |

### De comentarios

Esta es la convención más característica del repositorio y conviene imitarla:
**los comentarios explican el *por qué*, no el *qué*.** Compara:

```javascript
// ✗ No: repite lo que dice el código
// Filtra las cookies locales
const items = surface.items.filter((c) => !isLocalDomain(c.domain));

// ✓ Sí: explica la decisión y su consecuencia
/** Origenes locales: no se juzgan (son tus propios servidores de desarrollo). */
```

Y cuando una decisión tiene una alternativa evidente que se descartó, se dice por
qué se descartó. Ejemplo real, de `history_store.js`:

> Formato: JSON Lines (una captura por linea). Elegido a proposito frente a
> SQLite: sin dependencias nativas, apendable sin reescribir el archivo, y
> legible con cualquier editor si un dia hay que auditar la evidencia a mano.

### De tests

| Convención | Detalle |
|---|---|
| **Nombres que describen la decisión** | *«las cookies de localhost no se juzgan»*, no *«test filter»* |
| **Prueba también lo que NO debe pasar** | La mitad de la suite de Browser Guard son casos de falso positivo |
| Snapshot mínimo por test | Para que al fallar se sepa exactamente qué se rompió |
| Inyecta el reloj | `demoSnapshot(now)`, `prunePageThreatEvents(…, now)` — nunca *mocks* de `Date` |
| `node:test` y `node:assert/strict` | Sin framework externo |

---

## Antes de cada commit

```bash
npm run ci
```

Antes de un push, la réplica exacta de CI:

```bash
./scripts/ci-local.sh
```

En Windows:

```powershell
.\scripts\ci-local.ps1
```

Y si tocaste el motor de Browser Guard o los iconos, regenera **y commitea** el
resultado:

```bash
node scripts/sync-page-guard.mjs && node scripts/make-icons.mjs
```

---

## Los tres errores que comete todo el mundo la primera semana

1. **Editar `extension/page_guard_engine.js`.** Es una copia generada. Edita
   `core/page_guard_engine.js` y regenera. CI lo detecta y no es negociable.

2. **Probar los fixtures en `http://localhost:8099`.** El manifiesto excluye
   `localhost` y `127.0.0.1` a propósito —RootCause no se analiza a sí misma—.
   Usa **`http://fixtures.localhost:8099/`**.

3. **Relajar una puerta de calidad para que pase el build.** Si
   `check-page-guard-privacy.mjs` falla, tu cambio cruzó la frontera de
   privacidad. Eso es información, no un obstáculo. La pregunta correcta es
   *«¿por qué necesito cruzarla?»*, no *«cómo silencio el script?»*.

---

## Primeras tareas apropiadas para alguien junior

Ordenadas por dificultad. Todas son **hallazgos reales** de
[15 · Riesgos y deuda técnica](15-risks-and-technical-debt.md), no ejercicios
inventados.

### Nivel 1 — para entender el repositorio (medio día cada una)

| # | Tarea | Qué aprendes | Referencia |
|---|---|---|---|
| 1 | Test del camino `413` en `POST /api/snapshot` | Los tests de integración HTTP reales | B-5 |
| 2 | Exportar `parseArgs()` de `cli.js` y probarla | Cómo se prueban funciones puras | B-8 |
| 3 | Documentar `historyLimit: 0` en `CONFIG_LABELS` | Que un comportamiento no obvio hay que decirlo | B-3 |

### Nivel 2 — cambios reales (1-2 días cada una)

| # | Tarea | Qué aprendes | Referencia |
|---|---|---|---|
| 4 | Test de paridad de claves entre `es.js` y `en.js` | Los tests de invariante estructural | M-2 |
| 5 | Escritura atómica en `enforceLimit()` (temporal + `rename`) | Robustez de E/S | M-5 |
| 6 | Verificar `PRODUCT_VERSION` en `release-web.yml` | Cómo funciona el proceso de publicación | M-3 |
| 7 | Validar coherencia entre pares de umbrales | Las fronteras de validación | B-2 |

### Nivel 3 — con acompañamiento (varios días)

| # | Tarea | Por qué necesita ayuda | Referencia |
|---|---|---|---|
| 8 | **Tests de `collectors.js` con `chrome.*` simulado** | Es la tarea de más valor del repositorio, y toca el módulo con más privilegio. El patrón ya existe en `page_guard_background.test.js` | M-1 |
| 9 | Test de que `el()` nunca interpreta HTML | Requiere decidir cómo simular el DOM sin dependencias | B-7 |
| 10 | Job de CI que verifique los PDF | Requiere entender qué se puede comparar de un PDF y qué no | M-4 |

**No empieces por Browser Guard.** Es el subsistema más delicado y conviene
tener el resto del repositorio en la cabeza antes de tocarlo.

---

## Itinerario sugerido de las dos primeras semanas

| Día | Objetivo |
|---|---|
| **1** | Leer los 8 documentos del itinerario. Arrancar el panel. Recorrer las 11 pestañas |
| **2** | Seguir el flujo completo de `cookie-insecure`, archivo por archivo |
| **3** | Instalar la extensión, capturar datos reales, comparar con la demo |
| **4** | Leer `server/server.js` entero y `test/server.test.js`. Entender las cuatro guardas |
| **5** | **Tarea 1 o 2** (nivel 1). Primer PR |
| **6-7** | Leer `core/page_guard_engine.js`. Levantar los fixtures y probarlos a mano en Chromium |
| **8** | Leer `extension/page_guard_content.js` y `check-page-guard-privacy.mjs` en paralelo — el script explica el archivo |
| **9-10** | **Tarea 4, 5 o 6** (nivel 2) |
| **11-14** | **Tarea 8** (tests de `collectors.js`) con acompañamiento |

Al terminar deberías poder responder, sin mirar:

- ¿Por qué el motor de Browser Guard existe dos veces?
- ¿Por qué `originIsAllowed()` acepta una petición sin `Origin`?
- ¿Por qué una superficie ausente no se trata como vacía?
- ¿Por qué la advertencia de una ventana falsa no se dibuja dentro de la página?
- ¿Por qué el core recalcula el puntaje que le manda la extensión?

Si puedes, ya entiendes el producto.

---

## Dónde preguntar

| Duda | Dónde mirar primero |
|---|---|
| «¿Qué hace esta regla exactamente?» | [`../HEURISTICAS.md`](../HEURISTICAS.md) |
| «¿Detecta X?» | [`../DETECCION_AMENAZAS.md`](../DETECCION_AMENAZAS.md) y [`../ALCANCE_BROWSER_GUARD.md`](../ALCANCE_BROWSER_GUARD.md) |
| «¿Por qué no se puede leer Y?» | [`../LIMITACIONES.md`](../LIMITACIONES.md) |
| «¿Por qué JavaScript y no TypeScript?» | [`../JAVASCRIPT_PARA_ROOTCAUSE.md`](../JAVASCRIPT_PARA_ROOTCAUSE.md) |
| «¿Cómo se publica una versión?» | [`../RELEASE_CHECKLIST.md`](../RELEASE_CHECKLIST.md) y [13](13-deployment-and-operations.md) |
| «Me falla algo» | [14 · Solución de problemas](14-troubleshooting.md) |
| «¿Qué significa este término?» | [16 · Glosario](16-glossary.md) |
| «¿Qué función hace qué?» | [05 · Referencia técnica](05-technical-reference.md) |

---

← [17 · Resumen ejecutivo](17-executive-summary.md) · [Índice](README.md) · Siguiente → [19 · Matriz de trazabilidad](19-traceability-matrix.md)
