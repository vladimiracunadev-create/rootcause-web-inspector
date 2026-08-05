# Estrategia de tests

```bash
node --test              # toda la suite
node --test test/rule_engine.test.js
```

Sin framework externo: `node:test` y `node:assert/strict`, nativos desde Node 18.
Coherente con la regla de cero dependencias
([`JAVASCRIPT_PARA_ROOTCAUSE.md`](JAVASCRIPT_PARA_ROOTCAUSE.md)).

---

## Qué se prueba y por qué

| Archivo | Cubre | Por qué importa |
|---|---|---|
| `test/rule_engine.test.js` | Las 12 familias de regla, umbrales, veredicto y puntaje | Es el corazón del producto: si una regla se rompe, el semáforo miente |
| `test/server.test.js` | API HTTP real + las cuatro guardas de seguridad | Las guardas son lo único entre tu evidencia y cualquier web abierta |
| `test/history_store.test.js` | Persistencia, retención, corrupción y configuración | El historial es evidencia; perderlo o no poder leerlo lo invalida |
| `test/snapshot_json.test.js` | JSON canónico, huella SHA-256 y detección de manipulación | Un export sin integridad verificable no es forense |
| `test/demo_snapshot.test.js` | Que la demo esté marcada como demo y ejercite las reglas | Un dato falso presentado como real sería el peor fallo posible |

### Regla de diseño de los tests

Cada test construye el snapshot **mínimo** que dispara una regla. Cuando falla,
el nombre del test ya dice qué se rompió — no hay que bisecar un fixture grande.

---

## Los tests que defienden decisiones, no código

Algunos existen porque protegen una **decisión de producto** que sería fácil
romper sin darse cuenta:

| Test | Decisión que protege |
|---|---|
| «una superficie ausente NO se trata como vacía» | Un snapshot manipulado no puede apagar reglas omitiendo datos |
| «mail-session-open es informativo» | Tener el correo abierto no es una falta; convertirlo en advertencia sería alarmismo |
| «las cookies de localhost no se juzgan» | Tu entorno de desarrollo no es una amenaza |
| «el propio colector queda fuera de la regla pero sigue en el snapshot» | RootCause no se borra de su propio informe |
| «un `thirdPartyCookies` desconocido no inventa un hallazgo» | No se afirma nada sobre un dato que no se tiene |
| «esta marcado como demo» | La demo nunca puede confundirse con datos reales |
| «rechaza un Host que no sea loopback» | La defensa contra DNS rebinding |

Ese último baja a `node:http` a propósito: `fetch` prohíbe tocar la cabecera
`Host`, así que probarlo con `fetch` habría dado un falso verde. Un atacante
tampoco usaría `fetch` — usaría exactamente lo que usa el test.

---

## Los tests del servidor son de integración real

`test/server.test.js` **levanta el servidor** en un puerto efímero (`listen(0)`)
y le habla por HTTP. Nada de mocks: las guardas de seguridad se prueban contra
el servidor de verdad, porque un mock que devuelve 403 no demuestra nada.

El directorio de datos se redirige con `ROOTCAUSE_WEB_HOME` a una carpeta
temporal: correr los tests **nunca** toca el historial real de quien los corre.

---

## Lo que NO está cubierto

Honestidad sobre la cobertura:

| Sin cobertura automática | Por qué | Cómo se verifica |
|---|---|---|
| `extension/collectors.js` | Necesita las APIs `chrome.*`, que no existen en Node | Prueba manual en Chrome real |
| `extension/background.js` | Service worker MV3 | Prueba manual: captura → panel |
| `web/app.js` | Requiere DOM | Prueba manual en el panel |

Cubrirlo exigiría un navegador headless — es decir, Puppeteer o Playwright, es
decir, **dependencias**. La decisión fue mantener el repositorio limpio y
declarar el hueco en vez de esconderlo. Un test end-to-end con navegador está
en [`ROADMAP.md`](ROADMAP.md), y su coste (una dependencia solo de CI, nunca de
runtime) se evaluará entonces.

Lo que sí protege ese hueco hoy: la lógica **decisoria** no vive en los
colectores. `collectors.js` solo traduce APIs del navegador a la forma del
snapshot; todo lo que decide una severidad está en `core/`, que sí está
probado.

---

## Las dos puertas de calidad

Además de los tests, dos scripts que corren en CI y localmente:

```bash
node scripts/check-syntax.mjs      # sintaxis, JSON, restos de depuración
node scripts/check-local-only.mjs  # el claim central del producto
```

`check-local-only.mjs` es el equivalente de este repositorio al
`check-no-internet.sh` de la edición Mobile: convierte «cero telemetría» de
promesa en hecho comprobado. Detalle en [`CI_GITHUB.md`](CI_GITHUB.md).

---

## Réplica local del CI

```bash
./scripts/ci-local.sh       # Linux / macOS
```

```powershell
.\scripts\ci-local.ps1      # Windows
```

Corren exactamente lo mismo que el job `quality`: versión de Node, las dos
puertas, los tests y el humo del CLI.
