# Para reclutadores: qué demuestra este repositorio

Lectura de 5 minutos. Qué capacidades técnicas se ven aquí y **dónde mirarlas**.

---

## Resumen

**RootCause Web Inspector** es un sensor forense de la superficie del navegador:
cookies, sesiones de correo, extensiones, descargas, permisos de sitio y
variables del navegador. Un panel local en `127.0.0.1` y una extensión MV3, con
**cero dependencias** y **cero telemetría verificada en CI**.

Es la tercera edición de una familia: [Windows (Rust)](https://github.com/vladimiracunadev-create/rootcause-windows-inspector)
· [Mobile (Flutter)](https://github.com/vladimiracunadev-create/rootcause-mobile-inspector)
· Web (JavaScript).

| Métrica | Valor |
|---|---|
| Dependencias de runtime y desarrollo | **0** |
| Tests automatizados | **80**, con `node:test` nativo |
| Puertas de calidad en CI | 2 propias + matriz de 3 versiones de Node |
| Familias de regla | 12 + 1 que audita la propia cobertura |
| Documentos técnicos | 17 |

---

## Qué mirar, y por qué

### 1 · Diseño de seguridad, no seguridad decorativa

**[`server/server.js`](../server/server.js)** — El panel es un servidor HTTP en
localhost, y eso hecho sin cuidado es una puerta abierta: cualquier web que
abras puede intentar hablarle. Cuatro guardas, cada una contra un ataque
concreto:

| Guarda | Ataque que corta |
|---|---|
| Bind exclusivo a loopback | Acceso desde la red |
| Validación de la cabecera `Host` | **DNS rebinding** |
| Allowlist de `Origin` | Una web leyendo tu evidencia |
| Normalización estricta del snapshot | Un emisor que omite superficies para fingir un verde |

Las cuatro tienen test en **[`test/server.test.js`](../test/server.test.js)**,
contra el servidor real levantado en un puerto efímero. El test de DNS rebinding
baja a `node:http` porque `fetch` prohíbe tocar `Host` — con `fetch` habría dado
un falso verde.

### 2 · Un claim comprobado, no prometido

**[`scripts/check-local-only.mjs`](../scripts/check-local-only.mjs)** — «Cero
telemetría» no puede ser una frase del README. Este script tumba el build si
alguien introduce una dependencia, un `fetch` remoto, un CDN en el HTML o abre
la CSP de la extensión. Corre en cada push y en cada PR.

Es el equivalente al guardián del permiso `INTERNET` de la edición Mobile: el
mismo principio de ingeniería aplicado a una superficie distinta.

### 3 · Separación por nivel de privilegio

**[`docs/ARCHITECTURE.md`](ARCHITECTURE.md)** — Tres piezas con privilegios
distintos: la extensión (alto, acceso a `chrome.*`), el núcleo (ninguno, JS
puro) y el panel (medio, escribe en disco).

Consecuencia práctica: el motor de reglas se prueba **entero** sin navegador y
sin extensión, y el panel del navegador importa **el mismo archivo** que usa el
servidor (`/core/rule_engine.js`) — sin bundler y sin posibilidad de que front y
back se desincronicen.

### 4 · Decisiones de producto argumentadas y documentadas

- **[`JAVASCRIPT_PARA_ROOTCAUSE.md`](JAVASCRIPT_PARA_ROOTCAUSE.md)** — por qué
  JS plano y no TypeScript, React o Electron, con lo que cuesta esa decisión.
- **[`DETECCION_AMENAZAS.md`](DETECCION_AMENAZAS.md)** — mapa amenaza por
  amenaza con sus ❌ publicados, incluida la renuncia deliberada a inspeccionar
  el tráfico: *«una herramienta de seguridad que necesita leer todo tu tráfico
  es un objetivo más valioso que la amenaza de la que protege»*.
- **[`LIMITACIONES.md`](LIMITACIONES.md)** — incluye los límites **del propio
  producto**, como que hoy no hay token entre extensión y panel.

### 5 · Honestidad convertida en código

La regla `surface-unavailable` es la que mejor resume el criterio del proyecto:
si alguna superficie no se pudo leer, el veredicto se marca como **PARCIAL**.
Un diagnóstico incompleto presentado como completo es peor que no diagnosticar.

Y la excepción que lo confirma: RootCause **aparece en su propia lista de
extensiones** con su puntaje real. Queda fuera de la regla para no generar ruido
permanente, y esa excepción está documentada en tres sitios en vez de escondida.

### 6 · CI de grado profesional

**[`.github/workflows/ci.yml`](../.github/workflows/ci.yml)** — actions
pinneadas a **commit SHA** (un tag es móvil y reapuntable: vector real de
cadena de suministro), permisos mínimos, timeouts explícitos, matriz de Node
20/22/24, y una comprobación de que los iconos PNG versionados **coinciden con
su generador** — para que no haya un binario en el repositorio que nadie sepa de
dónde salió.

### 7 · Detalles que rara vez se ven

- **Codificador PNG propio** con `node:zlib`
  ([`scripts/make-icons.mjs`](../scripts/make-icons.mjs)): CRC32, chunks IHDR/
  IDAT/IEND y antialias por supermuestreo. Porque `sharp` habría sido una
  dependencia.
- **JSON canónico + huella SHA-256** con Web Crypto, el mismo código en Node y
  en el navegador ([`core/snapshot_json.js`](../core/snapshot_json.js)).
- **Cero `innerHTML`** con datos del snapshot en el panel: un dominio de cookie
  es texto de un tercero, y una herramienta de seguridad que se auto-inyecta un
  XSS pintando su propia evidencia sería un chiste.

---

## Capacidades demostradas

| Área | Evidencia |
|---|---|
| Seguridad aplicada | Modelo de amenaza del canal local, DNS rebinding, CSP, cadena de suministro |
| APIs de navegador | Extensión MV3, service worker, `cookies`/`management`/`downloads`/`contentSettings` |
| Backend | Servidor HTTP con biblioteca estándar, enrutado, estáticos, persistencia |
| Frontend | Panel de 12 secciones sin framework ni bundler, tema claro/oscuro, accesible |
| Testing | 160 tests, integración real sobre HTTP, tests que protegen decisiones de producto |
| DevOps | 3 workflows, pinneo a SHA, matriz de versiones, release verificado |
| Documentación técnica | 21 documentos en español, con los límites publicados |
| Detección heurística | Browser-in-the-Browser y homógrafos Punycode, con familias de evidencia independientes para acotar el falso positivo |
| Privacidad como puerta de build | `check-page-guard-privacy.mjs`: la frontera de lo que se lee, comprobada en CI en vez de prometida |
| Criterio de producto | Alcance definido por lo que la evidencia sostiene, no por lo que suena bien |

---

## Por dónde empezar a leer

1. [`README.md`](../README.md) — 3 minutos
2. [`core/rule_engine.js`](../core/rule_engine.js) — el corazón, con sus 16 reglas
3. [`server/server.js`](../server/server.js) — las guardas de seguridad
4. [`docs/DETECCION_AMENAZAS.md`](DETECCION_AMENAZAS.md) — el criterio del proyecto

---

**Vladimir Acuña** · [@vladimiracunadev-create](https://github.com/vladimiracunadev-create)
