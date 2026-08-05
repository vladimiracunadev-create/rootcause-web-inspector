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
