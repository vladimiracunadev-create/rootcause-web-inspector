# Estrategia de tests

```bash
node --test                                  # toda la suite: 160 tests
node --test test/rule_engine.test.js
node --test test/page_guard_engine.test.js     # motor de Browser Guard: 55 tests
node --test test/page_guard_background.test.js # service worker: 23 tests
```

Sin framework externo: `node:test` y `node:assert/strict`, nativos desde Node 18.
Coherente con la regla de cero dependencias
([`JAVASCRIPT_PARA_ROOTCAUSE.md`](JAVASCRIPT_PARA_ROOTCAUSE.md)).

---

## Qué se prueba y por qué

| Archivo | Cubre | Por qué importa |
|---|---|---|
| `test/rule_engine.test.js` | Las 16 familias de regla, umbrales, veredicto y puntaje | Es el corazón del producto: si una regla se rompe, el semáforo miente |
| `test/server.test.js` | API HTTP real + las cuatro guardas de seguridad | Las guardas son lo único entre tu evidencia y cualquier web abierta |
| `test/history_store.test.js` | Persistencia, retención, corrupción y configuración | El historial es evidencia; perderlo o no poder leerlo lo invalida |
| `test/snapshot_json.test.js` | JSON canónico, huella SHA-256 y detección de manipulación | Un export sin integridad verificable no es forense |
| `test/demo_snapshot.test.js` | Que la demo esté marcada como demo y ejercite las reglas | Un dato falso presentado como real sería el peor fallo posible |
| `test/page_guard_engine.test.js` | El motor de Browser Guard: los 18 casos de la especificación, homógrafos, normalización estricta y sincronía de la copia | Es la única capa que mira dentro de una página: la mitad de sus tests prueban lo que **no** hace |
| `test/page_guard_background.test.js` | La correlación en el service worker, contra un `chrome.*` simulado | Es la capa que decide el dominio real y qué se persiste; sin navegador no se probaría nunca |

### Los 18 casos de Browser Guard

Se corresponden uno a uno con la especificación, y están numerados en el propio
archivo para que se puedan cotejar sin leer código:

| # | Caso | Resultado esperado |
|---|---|---|
| 1 | BitB crítico: página ajena, barra falsa de Google y contraseña | `critical`, 100/100, confianza alta, 3 familias |
| 2 | Modal de login legítimo del mismo origen | **Sin evento** |
| 3 | Banner de cookies con `z-index` alto | **Sin evento** |
| 4 | Overlay visual sin campos sensibles | `warning`, nunca `critical` |
| 5 | Formulario de contraseña normal | **Sin evento** |
| 6 | Dominio Punycode parecido a uno protegido | `warning`, 50/100 |
| 7 | Dominio tipográficamente parecido, no idéntico | 35/100 → **no advierte** |
| 8 | Subdominio legítimo de un dominio protegido | **Sin evento** |
| 9 | La falta de popup real, por sí sola | **Sin evento** |
| 10 | Evento con campos adicionales (HTML, captura, valor escrito, URL) | Se **descartan** |
| 11 | Arreglos y cadenas excesivos | Quedan **acotados** |
| 12 | Snapshot del esquema 1 | Sigue funcionando |
| 13 | Snapshot del esquema 2 sin `pageThreats` | Diagnóstico **PARCIAL** explícito |
| 14 | Evento limpio | **No se persiste** |
| 15 | Eventos duplicados | **Un** aviso, no cincuenta |
| 16 | Puntaje recibido manipulado | El core lo **recalcula** |
| 17 | Evento crítico | Veredicto crítico y evidencia completa |
| 18 | Export forense | Evidencia mínima, **cero** contenido de página |

---

## Fixtures manuales

`test/fixtures/page-guard/` contiene cinco páginas para probar Browser Guard en
un Chromium real. **Ninguna envía datos y ninguna acepta credenciales**: todos
los campos de contraseña son de solo lectura, y cada una lleva un aviso visible
de que es una simulación.

```bash
node scripts/serve-fixtures.mjs
# abre http://fixtures.localhost:8099/
```

![Fixture BitB: una ventana falsa con barra de direcciones que dice accounts.google.com, dibujada dentro de una página local](img/fixture-bitb.png)

La barra de arriba está **dibujada dentro de la página**: no se puede arrastrar
fuera de ella, y el candado que muestra no significa nada.

Se sirven desde `fixtures.localhost` a propósito: el content script **excluye**
`127.0.0.1` y `localhost` —donde vive el panel—, así que en esos orígenes no se
analizaría nada. Chromium resuelve cualquier `*.localhost` a loopback, así que
el tráfico sigue sin salir del equipo.

| Fixture | Qué prueba | Esperado |
|---|---|---|
| `bitb-simulado.html` | Browser-in-the-Browser completo | 🔴 crítico |
| `popup-vacio.html` | La ventana real que abre `popup-real.html` | — |
| `modal-legitimo.html` | Falso positivo: modal del mismo origen | 🟢 sin hallazgo |
| `banner-cookies.html` | Falso positivo: `z-index` máximo | 🟢 sin hallazgo |
| `popup-real.html` | Evasión: abre una ventana real con `window.open` | 🟡 el evento se emite igual |
| `canvas-no-detectable.html` | **Límite documentado**: BitB pintado en canvas | ⚪ no detectable, y así debe ser |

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
| «un modal legítimo del mismo origen no es BitB» | Browser-in-the-Browser se define por afirmar ser **otro** origen |
| «la falta de popup real no genera hallazgo» | Una página puede abrir una ventana real solo para evadir la correlación |
| «el core recalcula el puntaje» | Nadie infla ni apaga un hallazgo editando un número |
| «el export no contiene contenido de página» | La frontera de privacidad de Browser Guard, comprobada sobre el artefacto final |
| «la copia del motor coincide con su fuente» | El panel y la advertencia del navegador no pueden contradecirse |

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

## Las tres puertas de calidad

Además de los tests, tres scripts que corren en CI y localmente:

```bash
node scripts/check-syntax.mjs             # sintaxis, JSON, restos de depuración
node scripts/check-local-only.mjs         # el claim central del producto
node scripts/check-page-guard-privacy.mjs # la frontera de lo que Browser Guard lee
```

Más una cuarta comprobación que no es una puerta de estilo sino de coherencia:

```bash
node scripts/sync-page-guard.mjs --check  # core/ y extension/ no pueden divergir
```

`check-local-only.mjs` es el equivalente de este repositorio al
`check-no-internet.sh` de la edición Mobile: convierte «cero telemetría» de
promesa en hecho comprobado.

`check-page-guard-privacy.mjs` hace lo mismo con la frontera de privacidad de
Browser Guard: si alguien añade lectura de campos, HTML crudo, capturas o un
listener de teclado, el build cae. Detalle en [`CI_GITHUB.md`](CI_GITHUB.md).

---

## Réplica local del CI

```bash
./scripts/ci-local.sh       # Linux / macOS
```

```powershell
.\scripts\ci-local.ps1      # Windows
```

Corren exactamente lo mismo que el job `quality`: versión de Node, las tres
puertas, la sincronía del motor de Browser Guard, los tests y el humo del CLI.
