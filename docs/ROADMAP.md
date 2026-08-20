# Roadmap

Versión actual: **v0.2.0** — fuente de verdad en `package.json` y
`extension/manifest.json` (el release falla si no coinciden).

> **Nota de honestidad.** En la v0.1.0 este documento anunciaba el token
> extensión-panel, CHIPS y el diff entre capturas bajo el epígrafe «v0.2.0».
> **Nada de eso se ha implementado todavía.** La v0.2.0 salió por otro camino
> —RootCause Browser Guard—, así que esos tres puntos se reordenan hacia abajo
> en lugar de darse por hechos. Un roadmap que marca como completado lo que no
> existe es publicidad, no planificación.

---

## v0.1.0 — Base honesta

- Panel local en `127.0.0.1` con `node:http`, cero dependencias.
- Extensión MV3 con seis colectores: cookies, sesiones de correo, extensiones,
  descargas, permisos de sitio y almacenamiento.
- Motor de reglas con **14 familias** (incluida `surface-unavailable`, la regla
  que audita la propia cobertura del diagnóstico).
- Panel de 11 secciones, tema claro/oscuro, umbrales editables.
- Historial local en JSON Lines y export forense con huella SHA-256.
- Cuatro guardas de seguridad del canal local, todas con test.
- **80 tests** y dos puertas de calidad en CI.
- Landing en GitHub Pages.

---

## v0.2.0 — RootCause Browser Guard *(actual)*

Detección local y en tiempo real de páginas que simulan una ventana real del
navegador, y de dominios construidos para confundirse con un proveedor de
identidad conocido.

- **Content script estructural** en mundo aislado, `document_start`, con
  consentimiento informado y presupuesto de trabajo acotado.
- **Correlación en el service worker**: dominio real desde `sender.tab.url`,
  validación estricta del esquema, correlación con ventanas y pestañas reales,
  deduplicación por pestaña y freno de tormenta de avisos.
- **Motor puro compartido** (`core/page_guard_engine.js`) con fuente canónica
  única y copia generada verificada en CI.
- **Dos reglas nuevas**: `browser-in-browser-suspected` y
  `phishing-lookalike-domain` — 16 familias en total.
- **Homógrafos y Punycode** con decodificación propia RFC 3492 y plegado de
  confusables, contra una lista local de siete proveedores protegidos.
- **Superficie `pageThreats`** y `SCHEMA_VERSION` 2, con lectura compatible de
  los snapshots del esquema 1.
- **Advertencia fuera de la página atacante**: badge por pestaña, título del
  icono, popup, página interna de evidencia y notificaciones como permiso
  **opcional**.
- **Tercera puerta de calidad**: `scripts/check-page-guard-privacy.mjs`.
- **160 tests** (78 nuevos) y cinco fixtures manuales.
- **`ALCANCE_BROWSER_GUARD.md`**: el alcance en una página, con árbol de
  decisión, y capturas del panel generadas desde código.

---

## v0.2.1 — Cerrar el canal local

El límite más incómodo que hoy tiene el producto, atacado de frente. **Pendiente.**

- **Token compartido entre extensión y panel**: se genera al primer arranque, se
  muestra en la consola y se pega en el popup. Cierra el hueco descrito en
  [`LIMITACIONES.md`](LIMITACIONES.md) §4 — hoy otro programa local con tus
  permisos podría hablarle al panel.

## v0.2.2 — Deuda de cobertura

**Pendiente.** Dos puntos que se anunciaron antes de tiempo y siguen sin hacer.

- **Cookies particionadas (CHIPS)**: distinguirlas de las globales para que el
  recuento de rastreo no sobreestime en navegadores modernos.
- **Diff entre capturas**: qué cookie, extensión o permiso apareció desde la
  última vez. Es el `persistence-change` de la edición Windows, aplicado al
  navegador.

## v0.2.3 — Browser Guard, segunda vuelta

**Pendiente.** Lo que la v0.2.0 dejó deliberadamente fuera.

- **Pausa preventiva antes de enviar una credencial** dentro de una ventana
  marcada como sospechosa. Está **evaluado y no activado** a propósito:
  intervenir automáticamente sobre una detección heurística rompería
  *diagnóstico primero, intervención después*. Si entra, será opt-in explícito,
  reversible en un clic y nunca por defecto.
- **Ampliar la lista de proveedores protegidos** manteniéndola corta, local y
  revisable — con una prueba que impida que crezca sin criterio.
- **Señales de estilo computado** (sombras, bordes y tipografías que imitan el
  marco del sistema) como refuerzo de `chrome-mimicry`, nunca como familia
  nueva.
- **Panel: filtro y línea de tiempo** de eventos de Browser Guard.

## v0.3.0 — De la superficie al comportamiento

Hoy RootCause Web mide **superficie declarada** (qué permisos tiene una
extensión, qué cookies existen). La edición Mobile ya dio el salto a
**comportamiento observado**; aquí toca lo mismo.

- **Baseline por origen**: cada sitio comparado **consigo mismo** a lo largo del
  historial. Un origen que siempre guardó 2 MB y hoy guarda 700 no viola ningún
  umbral global — se delata contra su propio hábito.
- **Extensión que cambia de permisos**: una actualización que añade `cookies` o
  `<all_urls>` a algo que no los pedía. Es la señal de la extensión vendida.
- **Correlación temporal**: qué se instaló en la ventana en que el navegador
  empezó a comportarse distinto. Con la misma honestidad que la edición Mobile:
  *coincidir en el tiempo no es causar*.

## v0.4.0 — Alcance de navegadores

- **Firefox**: MV3 con service worker distinto y sin `chrome.contentSettings`.
  Los colectores afectados degradarán declarando el motivo, no fingiendo cero.
- **Safari**: requiere empaquetado con Xcode y cuenta Apple Developer. Se
  evaluará entonces, como la edición Mobile hizo con iOS.
- **Publicación en la Chrome Web Store**, con la revisión y las actualizaciones
  automáticas que hoy no hay.

## v0.5.0 — Evidencia e idiomas

- **Cadena de hashes en el historial** (cada entrada sella la anterior), como la
  edición Mobile: detecta la manipulación de una captura intermedia, no solo la
  del export.
- **Informe forense en PDF**, generado sin dependencias.
- **Panel multiidioma**: `core/strings/` ya tiene español e inglés y los ids son
  neutrales; falta el selector y el resto de idiomas de la familia.
- **Modos de visualización** (Simple / Normal / Avanzado), como en Mobile.

---

## Fuera de alcance, por decisión

No están "pendientes": están **descartados**, y conviene decirlo.

| Qué | Por qué no |
|---|---|
| **Inspección del tráfico de red** (`webRequest`) | Detectaría exfiltración en vivo, y convertiría a RootCause en la herramienta con más acceso a tu vida digital del equipo. Una herramienta de seguridad que necesita leer todo tu tráfico es un objetivo más valioso que la amenaza de la que protege |
| **Leer el valor de las cookies** | El valor *es* la credencial. Recogerlo convertiría el informe forense en un botín |
| **Leer el contenido del correo** | Se detecta la sesión, no lo que hay dentro. Esa línea no se cruza |
| **Borrar cookies o desinstalar extensiones** | *Diagnóstico primero, intervención después.* El panel te dice qué y por qué; la acción la ejecutas tú, donde el navegador ya la ofrece |
| **Cualquier envío fuera de `127.0.0.1`** | Es el claim central del producto, y lo verifica CI en cada build |
| **Listas de reputación, Safe Browsing, VirusTotal o APIs de IA** | Todas exigen mandar a un tercero lo que estás visitando. Browser Guard decide **en local o no decide** |
| **OCR o rasterizado de páginas** para leer barras falsas pintadas | Sería mirar el contenido visual de todo lo que abres. El límite se publica en [`LIMITACIONES.md`](LIMITACIONES.md) en vez de cruzarse |
| **Bloquear formularios o navegaciones automáticamente** | *Diagnóstico primero, intervención después.* Una heurística que se equivoca y además bloquea es peor que no tenerla |

---

## Cómo se decide qué entra

El criterio es el de toda la familia RootCause: **una función entra cuando
puede sostener su propia evidencia.** Si una regla no puede explicar por qué
se activó con datos concretos, no entra — por útil que suene.

Ver también:
[`DETECCION_AMENAZAS.md`](DETECCION_AMENAZAS.md) ·
[`LIMITACIONES.md`](LIMITACIONES.md) ·
[`CATALOGO_PRODUCTO.md`](CATALOGO_PRODUCTO.md)
