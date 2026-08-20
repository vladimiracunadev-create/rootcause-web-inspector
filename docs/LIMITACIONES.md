# Limitaciones honestas

Un sensor de navegador solo puede prometer lo que las APIs del navegador
permiten observar. Este documento existe para que nadie descubra un límite por
sorpresa después de confiar en un verde.

---

## 1 · Lo que RootCause Web Inspector NO es

- **No es un antivirus ni un EDR.** No elimina nada, no bloquea nada, no
  desinstala extensiones ni borra cookies. Diagnostica y te dice dónde mirar.
- **No lee tu correo.** Detecta que existe una sesión por sus cookies. No ve
  remitentes, ni asuntos, ni mensajes, ni tu dirección de correo.
- **No inspecciona tu tráfico.** No hay proxy, no hay MITM, no hay lectura de
  peticiones. Ver [`DETECCION_AMENAZAS.md`](DETECCION_AMENAZAS.md).
- **No lee el valor de tus cookies.** Solo sus atributos de seguridad. Es una
  renuncia deliberada: el valor *es* la credencial.
- **No es un detector de phishing.** Desde la v0.2.0 detecta **variantes
  concretas** de suplantación —ventanas falsas del navegador y dominios
  construidos para confundirse con un proveedor conocido—, no el phishing como
  categoría.

> **Corrección respecto a la v0.1.0.** Este documento decía que RootCause "no
> lee las páginas". Desde que existe Browser Guard eso ya no es exacto: sí
> analiza **estructura** de páginas, con consentimiento y con una frontera que
> CI comprueba. La afirmación corregida y verificable está en
> [`POLITICA_DE_PRIVACIDAD_LOCAL.md`](POLITICA_DE_PRIVACIDAD_LOCAL.md).

---

## 2 · Límites impuestos por el navegador

### Permisos de sitio: no se pueden enumerar

`chrome.contentSettings` permite **preguntar** por un origen concreto, no
**listar** los orígenes que tienen un permiso concedido. RootCause pregunta por
los orígenes que ya conoce (los de tus cookies + los de tus pestañas abiertas).

> **Consecuencia real:** un sitio que te concedió la cámara y del que no queda
> ninguna cookie **no aparecerá** en la pestaña Permisos. La pestaña declara
> este límite en su propio campo `reason`.

### Almacenamiento: solo lo que está abierto

No existe API que liste el almacenamiento de todos los orígenes. `navigator.
storage.estimate()` funciona **dentro** de un origen, así que RootCause solo
puede medir los orígenes con pestaña abierta, inyectando una medición que
únicamente cuenta bytes y claves.

Las páginas protegidas (`chrome://`, la Web Store) no admiten inyección: se
omiten en silencio.

### Cookies particionadas y CHIPS

Chrome está migrando a cookies particionadas por sitio de primera parte. La API
las devuelve, pero RootCause **no distingue todavía** una cookie particionada de
una global. El recuento de rastreo puede sobreestimar en un navegador moderno
con particionado activo. Está en [`ROADMAP.md`](ROADMAP.md).

### Cookies de terceros: a veces `unknown`

Saber si están permitidas requiere el permiso `privacy`, que RootCause **no
pide** (ampliaría su superficie sin necesidad). Si el navegador no lo expone, el
valor queda en `unknown` y la regla `browser-surface-exposed` **no se emite**.
No se inventa un hallazgo sobre un dato que no se tiene.

### Browser Guard solo ve lo que el DOM expone

El detector es **estructural**. De ahí salen sus límites, y ninguno se va a
arreglar con más heurística:

- **Una ventana falsa pintada en `canvas` o en una imagen escapa.** Sin nodos
  del DOM que inspeccionar y sin `textContent` del que extraer un hostname, no
  hay evidencia que sostener. Leerlo exigiría rasterizar y aplicar OCR — es
  decir, mirar el contenido visual de tus páginas. **Esa línea no se cruza.**
  Hay un fixture que lo demuestra: `test/fixtures/page-guard/canvas-no-detectable.html`.
- **Un phishing sin ventana simulada no se detecta.** Una página de inicio de
  sesión falsa, en su propio dominio, sin overlay ni barra dibujada, no tiene
  nada estructural que la delate.
- **La lista de dominios protegidos es corta.** Siete grupos. Lo que no está en
  ella, no se compara — y eso se dice aquí en vez de fingir cobertura.
- **Las páginas internas del navegador quedan fuera.** `chrome://`, la Web
  Store, `view-source:`: el navegador no permite inyectar ahí, y hace bien.
- **El panel local también queda fuera**, a propósito: el manifiesto excluye
  `127.0.0.1` y `localhost`. RootCause no se analiza a sí mismo.
- **No hay reputación, ni antigüedad de dominio, ni campañas conocidas.** Todo
  eso exige red saliente, y la renuncia a la red es anterior a esta función.
- **Es heurística: se equivoca en los dos sentidos.** Puede marcar un modal
  elaborado que sea legítimo, y puede no ver un BitB construido con cuidado
  para no parecerlo. Por eso el veredicto dice *posible*, la evidencia va
  entera, y hay un botón para marcar un dominio como confiable.
- **No bloquea nada.** No impide enviar un formulario, no cierra pestañas y no
  modifica la página. La pausa preventiva antes de enviar una credencial está
  evaluada como **trabajo futuro** en [`ROADMAP.md`](ROADMAP.md) y **no está
  activa** en esta entrega: intervenir automáticamente sobre una detección
  heurística rompería la regla de la casa.

### Browser Guard cuesta trabajo en la página

Observar el DOM no es gratis. El detector se limita solo: debounce de 400 ms,
como mucho 400 nodos y 8 candidatos por barrido, 6 avisos por minuto y 40 por
pestaña, y se detiene cuando la pestaña está oculta. La contrapartida honesta:
**un overlay que aparezca y desaparezca muy rápido, o más allá de esos topes,
puede no llegar a inspeccionarse.**

### Firefox y Safari

La extensión está escrita para navegadores **Chromium** (Chrome, Edge, Brave,
Opera, Vivaldi). Firefox implementa MV3 con un modelo de service worker distinto
y sin `chrome.contentSettings`; Safari exige empaquetado con Xcode y cuenta de
Apple Developer. Soporte previsto en [`ROADMAP.md`](ROADMAP.md).

---

## 3 · Límites del enfoque

### Capacidad no es comportamiento

El puntaje de una extensión mide **lo que podría hacer**, no lo que hace. Una
extensión con puntaje 100 puede ser completamente legítima; una con puntaje 20
puede estar haciendo algo indebido dentro de sus permisos. El puntaje ordena
por dónde empezar a mirar, no acusa.

Es la misma distinción que la edición Mobile hace entre *superficie declarada* y
*comportamiento observado*. Aquí, hoy, **solo hay superficie declarada**. La
capa de comportamiento (comparar cada origen consigo mismo a lo largo del
historial) está en el roadmap.

### La lista de rastreadores es corta

`TRACKER_DOMAINS` tiene ~25 dominios. Un bloqueador serio maneja decenas de
miles. Esta lista sirve para **medir orden de magnitud**, no para prometer
cobertura. Un rastreador que no esté en la lista no se cuenta — y se dice aquí
en vez de fingir exhaustividad.

### Detectar una sesión de correo no es identificar la cuenta

Si tienes dos cuentas de Gmail abiertas, RootCause ve **un** proveedor con
cookies, no dos cuentas. Distinguirlas requeriría leer contenido, que es
exactamente lo que no se hace.

### Una descarga marcada no es una amenaza

`download-executable` señala que un ejecutable entró por el navegador. La
inmensa mayoría serán instaladores legítimos. La regla existe para que sepas
**qué hay y de dónde vino**, no para acusar a un archivo.

---

## 4 · Límites de seguridad del propio producto

### No hay token entre la extensión y el panel

Las guardas actuales (bind a loopback, validación de `Host`, allowlist de
`Origin`) impiden que **una página web** hable con el panel. Lo que **no**
impiden es que **otro programa local** con tus permisos de usuario le hable.

Un token compartido resolvería esto y está en el roadmap. Se dice aquí porque
un límite conocido y escrito vale más que una garantía implícita.

### El panel no está autenticado

Cualquiera con sesión abierta en tu equipo puede abrir `http://127.0.0.1:7317` y
ver tu evidencia. Es el mismo modelo de amenaza que tu propio navegador: si
alguien tiene tu sesión de usuario, ya tenía tus cookies.

### La extensión se carga sin empaquetar

Aún no está en la Chrome Web Store, así que no recibe actualizaciones
automáticas ni revisión de la tienda. La contrapartida: **puedes leer todo el
código antes de cargarla**, que es más de lo que ofrece cualquier extensión
publicada.

Además, esto hace que RootCause aparezca en su propia lista con
`installType: development` — el mismo hallazgo `extension-sideloaded` que le
señalaría a cualquier otra.

---

## 5 · La excepción que se aplica a sí misma

La extensión RootCause queda **fuera de la regla** `extension-risky` (aparece en
la tabla con su puntaje real, pero no dispara el hallazgo). Acusarse a sí misma
en cada captura convertiría el semáforo en ruido permanente.

Es una excepción, está documentada, y su fila sigue visible. La alternativa
—borrarse del informe— sería inaceptable en una herramienta que audita a las
demás.
