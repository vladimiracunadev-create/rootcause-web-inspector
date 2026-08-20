# Por qué JavaScript sin dependencias

La edición Windows es **Rust**. La Mobile es **Flutter**. Ésta es **JavaScript
plano sobre Node**, con cero dependencias. No es incoherencia: es la misma regla
aplicada a un problema distinto — *el lenguaje lo dicta la superficie a
observar*.

---

## La restricción que decide todo

Para leer cookies, extensiones, descargas y permisos de sitio hay **una sola
vía**: una extensión de navegador. Y una extensión de navegador se escribe en
JavaScript. No hay alternativa; ni Rust, ni Go, ni Python entran ahí.

Con esa mitad del producto fijada en JavaScript, la pregunta real es: **¿en qué
se escribe la otra mitad?**

| Opción | Qué implicaba | Por qué no |
|---|---|---|
| Rust (como Windows) | Un binario para el panel local | Dos lenguajes, dos toolchains, y el motor de reglas duplicado o accesible solo por FFI |
| Python | Panel en FastAPI/Flask | Segunda toolchain + dependencias; el usuario tendría que instalar Python **y** tener el navegador |
| Electron | App de escritorio con UI propia | 150 MB de Chromium empaquetado… para inspeccionar el Chromium que ya tienes abierto |
| **Node + JS plano** | Un solo lenguaje de punta a punta | ✅ |

El factor decisivo: **el motor de reglas se comparte literalmente**. El mismo
`core/rule_engine.js` lo importa el servidor y lo importa el panel del
navegador. Sin FFI, sin puente, sin duplicar la tabla de hallazgos. En Rust o
Python eso habría sido dos implementaciones de las mismas 16 reglas — y dos
implementaciones divergen siempre.

---

## Por qué cero dependencias

No es minimalismo estético. Es coherencia con lo que el propio producto mide.

RootCause le dice al usuario: *«esta extensión tiene permiso para leer todas tus
páginas; si la comprometen, el atacante hereda ese permiso»*. Un producto que
dice eso y arrastra 300 paquetes npm transitivos —cada uno con su mantenedor,
su cuenta y su pipeline de publicación— se está contradiciendo en voz alta.

Los ataques de cadena de suministro en npm (`event-stream`, `ua-parser-js`,
`node-ipc`) no son hipotéticos. **Lo que no se instala no se puede
comprometer.**

Lo que se pierde y cómo se cubre:

| Se renuncia a | Se cubre con |
|---|---|
| Express / Fastify | `node:http` — el enrutado del panel son 9 rutas de API |
| ESLint / Prettier | `scripts/check-syntax.mjs` (`node --check` + reglas de estilo mínimas) |
| Jest / Vitest | `node:test` — nativo desde Node 18, 160 tests corriendo |
| React / Vue | DOM directo. El panel son 12 pestañas, no una SPA |
| Webpack / Vite | Módulos ES nativos servidos tal cual. No hay build |
| SQLite | JSON Lines — apéndice al final, legible con cualquier editor |
| `sharp` para los iconos | `scripts/make-icons.mjs`: codificador PNG con `node:zlib` |

`npm ci` no existe en el CI de este repositorio, y hay un job que **falla el
build** si alguien introduce una dependencia:
`scripts/check-local-only.mjs` + una comprobación independiente con `npm ls`.

---

## Por qué JavaScript y no TypeScript

TypeScript exigiría un paso de compilación, y un paso de compilación exige
`typescript` como dependencia — rompiendo la regla anterior por comodidad de
tipos.

Lo que se hace en su lugar:

- **JSDoc con `@typedef`** en `core/models.js`: los editores dan autocompletado
  y comprobación de tipos sin compilar nada.
- **Normalización defensiva en el borde**: `normalizeSnapshot()` no confía en
  ningún emisor. Los tipos de TypeScript se borran en runtime; esta validación
  no. Para datos que llegan por HTTP desde una extensión, la validación en
  runtime es lo que de verdad protege — TypeScript habría dado una falsa
  sensación de seguridad sobre un `JSON.parse()`.

Si el proyecto creciera hasta necesitar tipos de verdad, la vía natural es el
*type stripping* nativo de Node (sin dependencias) — está en el roadmap.

---

## Lo que este stack sí cuesta

Honestidad hacia el otro lado:

- **El panel local requiere Node instalado.** La edición Windows entrega un
  binario que no requiere nada. Aquí hace falta `node --version` ≥ 20.
- **Sin framework, la UI se escribe a mano.** `web/app.js` tiene funciones de
  render explícitas donde React habría dado reactividad gratis. A cambio: no
  hay build, no hay `node_modules`, y el panel se lee entero de una sentada.
- **Sin linter externo**, el estilo depende de la disciplina y de un script
  propio. `check-syntax.mjs` atrapa lo que rompe (sintaxis, JSON corrupto,
  `console.log` olvidados), no lo que es cuestión de gusto.

Los tres costes se aceptaron a cambio de un producto que **se audita
completo en una tarde** — que es exactamente lo que uno quiere poder decir de
una herramienta con permiso para leer sus cookies.
