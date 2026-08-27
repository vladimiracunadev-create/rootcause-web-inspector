# 16 · Glosario

← [Índice](README.md)

Términos que aparecen en el código, en la interfaz o en esta documentación.
Las definiciones están escritas para que las entienda alguien sin formación
técnica; donde hace falta precisión, se añade después.

---

## Términos del dominio de este producto

**Superficie (del navegador)**
Todo aquello que el navegador guarda, deja entrar o deja salir y que puede
observarse: cookies, extensiones, descargas, permisos concedidos a sitios,
almacenamiento local y páginas sospechosas. RootCause reconoce **siete**.
*En el código:* `SURFACES` en `core/models.js`.

**Snapshot (captura)**
La foto completa de todas las superficies en un instante. Es lo que la extensión
recoge y envía al panel. No es una copia de tus datos: es un inventario de sus
*características*.

**Hallazgo (*finding*)**
Cada cosa que el sistema encontró y considera digna de mención, con su gravedad,
la evidencia que la sostiene y una recomendación. No es una acusación: es una
observación con contexto.

**Veredicto**
El semáforo global: 🟢 normal, 🟡 advertencia o 🔴 crítico. **Es el máximo, no
el promedio**: un solo hallazgo crítico pone el semáforo en rojo aunque todo lo
demás esté bien.

**Puntaje (*score*)**
Un número acumulado que suma 0 por cada hallazgo informativo, 10 por cada
advertencia y 30 por cada crítico. Sirve para comparar **dos capturas del mismo
equipo** entre sí. **No** sirve para comparar equipos distintos: un navegador con
más sitios visitados tendrá más puntaje sin ser «peor».

**Diagnóstico parcial**
Un veredicto verde en el que alguna superficie **no se pudo leer**. El panel lo
marca explícitamente, porque un diagnóstico incompleto presentado como completo
es peor que no diagnosticar.

**Superficie no disponible**
Que el sistema **no pudo mirar** ahí, y dice por qué. Es distinto de «miré y no
había nada». La diferencia entre esas dos frases es el eje de honestidad de todo
el producto.

**Export forense**
Un archivo JSON que contiene el veredicto, los hallazgos, los umbrales usados y
una **huella digital** del propio contenido. Sirve para adjuntar evidencia a un
informe o a un ticket.

**Huella (*fingerprint*)**
Un código de 64 caracteres calculado a partir del contenido del export. Si
alguien cambia una coma del archivo, el código deja de cuadrar. **Detecta
ediciones; no impide que se hagan.**

**Umbral**
El número a partir del cual una regla se dispara. Por ejemplo: una cookie que
dura más de **400 días** se considera longeva. Los 15 umbrales son editables
desde el panel, para que el usuario pueda ver —y cambiar— contra qué número se
le está juzgando.

**Regla**
Una función que mira una superficie y decide si emite hallazgos. Hay **16
familias de regla**, agrupadas en 9 funciones.

**Motor de reglas (*rule engine*)**
La pieza que recibe un snapshot y devuelve el veredicto. No toca red, ni disco,
ni el navegador: entra un dato, sale una conclusión. Por eso se puede probar
entera sin navegador.

---

## RootCause Browser Guard

**Browser Guard**
La capacidad que detecta páginas que fingen ser una ventana del navegador.
**Viene desactivada** y requiere que el usuario la active tras leer qué analiza.

**Browser-in-the-Browser (BitB)**
Un engaño en el que una página web **dibuja dentro de sí misma** algo idéntico a
una ventana emergente del navegador —con su barra de direcciones y su candado—
para que escribas ahí tu contraseña. Como está dibujada, la dirección que muestra
es un dibujo: puede decir lo que quiera.

**Dominio real**
El sitio en el que estás de verdad, según el navegador. Lo obtiene el sistema de
la propia pestaña, **nunca de lo que la página afirma sobre sí misma**. Confiar
en el origen que una página declara sería confiar en el sospechoso.

**Dominio reclamado (*claimed host*)**
El dominio que la ventana dibujada dice representar. Si no coincide con el real,
eso es exactamente el patrón que se busca.

**Señal**
Una observación concreta sobre la forma de una página: *«hay una barra de
direcciones dibujada»*, *«hay un campo de contraseña dentro de esa ventana»*.
Hay **8**, cada una con un peso.

**Familia de evidencia**
El agrupamiento de las señales por *tipo de observación*. Existe para impedir que
muchas señales del mismo tipo se acumulen hasta parecer una prueba sólida: un
overlay centrado, con controles de ventana y con barra falsa es **una**
observación —la página dibuja una ventana—, no tres pruebas independientes. Hay
**5 familias**, y una de ellas no cuenta.

**Familia débil**
`window-correlation`, la única que **no cuenta** como evidencia independiente.
El motivo: una página puede abrir una ventana real para despistar, así que su
ausencia no puede sostener una acusación por sí sola.

**Confianza (*confidence*)**
Cuánta seguridad hay en la conclusión: baja, media o alta. Depende del número de
familias independientes, no del puntaje.

**Heurística**
Una regla aproximada basada en patrones, no una certeza. Browser Guard es
heurístico y lo declara siempre: dice *«posible»*, nunca *«confirmado»*, y
**puede equivocarse en los dos sentidos**.

**Falso positivo**
Avisar de algo que era inofensivo. La mitad de la suite de tests de Browser Guard
existe precisamente para prevenirlos: *un detector de phishing sin tests de falso
positivo es un generador de ruido con buena prensa*.

**Falso negativo**
No avisar de algo que sí era peligroso. El caso conocido y documentado: una
ventana falsa dibujada entera en un `canvas` —si el dominio está pintado, no se
puede leer—. Hay un fixture en el repositorio que lo demuestra.

**Dominio protegido**
Un proveedor de identidad de alto valor que los atacantes quieren suplantar:
Google, Microsoft, Apple, GitHub, Meta, Amazon, PayPal. Son **7 grupos**, y la
lista es local y revisable.

**Punycode**
La forma de escribir en ASCII un dominio que contiene letras no latinas. Por
ejemplo, `xn--ggle-55da.com` es la codificación de un dominio que en pantalla se
lee como *google.com* pero usa letras de otro alfabeto.

**Homógrafo**
Una letra de un alfabeto que **se dibuja igual** que otra de otro alfabeto. La
`о` cirílica y la `o` latina se ven idénticas; `gοοgle.com` con ómicron griega no
es `google.com`.

**Confusable / plegado de confusables**
Reducir un texto a «lo que el ojo ve»: convertir cirílico, griego y dígitos a su
equivalente latino, de modo que `gοοgle` y `paypa1` puedan compararse con
`google` y `paypal`.

**Typosquatting**
Registrar un dominio tipográficamente muy parecido a otro para aprovechar
errores al escribir o lecturas rápidas: `secure-paypal.net`, `gooogle.com`.

**Mezcla de alfabetos (*mixed scripts*)**
Cuando una **misma palabra** del dominio combina letras de dos alfabetos. Se
comprueba palabra a palabra a propósito: un dominio ruso legítimo como `сайт.рф`
es cirílico entero y no mezcla nada; lo sospechoso es `gοοgle`.

**Distancia de edición (Levenshtein)**
Cuántos cambios de una sola letra hacen falta para convertir una palabra en otra.
`goggle` está a distancia 1 de `google`.

**Overlay**
Una capa flotante que aparece encima del contenido de una página. Un banner de
cookies es un overlay; una ventana falsa también. Ser un overlay **no significa
nada por sí solo** — solo sirve para acotar dónde mirar.

**Descriptor**
El paquete reducido de datos que el observador de páginas envía al resto de la
extensión: **7 claves**, todas booleanos, números acotados o nombres de dominio.
Ni una línea de texto libre.

**Frontera de privacidad**
El límite de lo que Browser Guard puede mirar y enviar. No es una promesa
escrita: es un script (`check-page-guard-privacy.mjs`) que **impide publicar** una
versión que la cruce.

---

## Términos técnicos generales

**Loopback / `127.0.0.1` / `localhost`**
La dirección de red que significa «este mismo equipo». Un servidor que escucha
solo ahí **no es alcanzable desde otro ordenador**, ni siquiera desde el de al
lado.

**DNS rebinding**
Un ataque en el que una página web hace que su propio dominio apunte a
`127.0.0.1`, para poder hablarle a un servidor de tu equipo. Se corta exigiendo
que la cabecera `Host` de la petición sea de loopback: eso la página no lo puede
falsear.

**Cabecera `Host`**
El nombre del servidor al que el navegador cree estar hablando. Es la pieza que
sostiene la defensa anterior.

**Cabecera `Origin`**
De qué página viene una petición. RootCause solo acepta a su propio panel y a una
extensión de navegador.

**CORS**
El conjunto de reglas del navegador sobre qué páginas pueden hablar con qué
servidores.

**CSP (*Content Security Policy*)**
Una regla que el servidor le da al navegador diciendo qué puede cargar la página.
La del panel de RootCause empieza en `default-src 'none'`: **niega todo** y luego
abre lo mínimo. Convierte «no cargamos nada de fuera» en algo que hace cumplir el
navegador, no en una promesa del README.

**XSS (*cross-site scripting*)**
Un ataque en el que texto que viene de un tercero acaba ejecutándose como código
dentro de una página. Se evita pintando siempre con `textContent` en vez de
`innerHTML` — y este producto lo hace en las tres superficies de interfaz que
tiene.

**Path traversal**
Pedir un archivo con una ruta como `../../secreto` para salir de la carpeta
permitida. Se corta comparando la ruta ya resuelta contra la raíz permitida.

**Cookie**
Un dato que un sitio guarda en tu navegador para reconocerte después. RootCause
lee sus **características** (si exige HTTPS, cuánto dura, si es de rastreo) y
**nunca su valor** — el valor es la credencial.

**`Secure` (atributo de cookie)**
Marca que impide que una cookie viaje por conexiones sin cifrar. Una cookie de
sesión sin `Secure` puede leerse en una red no confiable.

**`HttpOnly`**
Marca que impide que el JavaScript de la página lea la cookie. Protege frente a
XSS.

**`SameSite`**
Marca que controla si la cookie se envía cuando llegas desde otro sitio.

**Cookie de terceros / de rastreo**
Cookie puesta por un dominio distinto del que estás visitando, normalmente de
publicidad o analítica. Cada una es un identificador que sobrevive entre sitios.

**Sesión de correo activa**
Que existe una cookie viva para el dominio de un proveedor de correo. Significa
que quien tenga acceso a ese equipo entra al correo **sin escribir la
contraseña**. RootCause **no lee el correo**: solo ve que la sesión existe.

**Extensión *sideloaded***
Extensión instalada fuera de la tienda del navegador: en modo desarrollador o por
un programa externo. No pasó revisión ni se actualiza por ese canal. Es el vector
clásico para colar una extensión espía.

**Permiso de sitio**
Autorización que le diste a una página web para usar la cámara, el micrófono, tu
ubicación o enviarte notificaciones.

**Puntaje de riesgo de una extensión**
Un número de 0 a 100 calculado a partir de los permisos que tiene concedidos.
**Mide capacidad, no comportamiento**: una extensión con permiso para leer todas
las páginas y sus cookies *podría* leer la sesión de tu banco aunque nunca lo
haga.

**MV3 (*Manifest V3*)**
La versión actual del formato de extensiones de Chrome. Impone, entre otras
cosas, que el código de fondo sea un *service worker* y que una extensión no
pueda importar archivos fuera de su propia carpeta — restricción que explica por
qué el motor de Browser Guard existe físicamente dos veces.

**Service worker**
El proceso de fondo de la extensión. Se **duerme** cuando no hace nada, y eso
explica por qué cierto estado en memoria se pierde y se recupera por otra vía.

**Content script**
Código de la extensión que se ejecuta **dentro** de una página web. El de
RootCause corre en *mundo aislado*.

**Mundo aislado (*isolated world*)**
Un espacio separado en el que el código de la extensión no ve las variables de la
página y la página no ve las suyas.

**`document_start`**
El momento más temprano en que un content script puede ejecutarse: antes de que
la página construya su contenido. Importa porque una ventana falsa puede aparecer
enseguida.

**Badge**
El pequeño distintivo de color sobre el icono de la extensión. Es donde aparece
el semáforo, y es una superficie que **la página atacante no controla** — por eso
el aviso vive ahí y no dentro de la página.

**JSON Lines (`.jsonl`)**
Un archivo de texto donde cada línea es un objeto JSON independiente. Permite
añadir sin reescribir el archivo entero y sobrevive a una línea corrupta.

**JSON canónico**
JSON con todas las claves ordenadas alfabéticamente, para que dos documentos con
el mismo contenido produzcan siempre exactamente el mismo texto —y por tanto la
misma huella—. Los **arrays no se ordenan**: su orden es información.

**SHA-256**
La función que produce la huella del export forense.

**Debounce**
Esperar un momento antes de reaccionar, para no reaccionar veinte veces cuando
algo cambia veinte veces seguidas.

**Deduplicación**
Reconocer que dos avisos son el mismo y emitir solo uno. En Browser Guard la
clave de deduplicación **ignora la hora a propósito**: una página que redibuja su
ventana veinte veces por minuto no puede generar veinte avisos.

**Retención**
Cuánto tiempo o cuántos elementos se conservan antes de descartar los más
antiguos.

**Normalización**
Limpiar y acotar un dato que viene de fuera antes de usarlo, para que ningún
emisor pueda romper el sistema —ni apagar un hallazgo— enviando basura.

**Fixture**
Un archivo de prueba preparado a mano para verificar un comportamiento concreto.

**Puerta de calidad**
Un script que **impide** publicar si algo no se cumple. Este repositorio tiene
tres, y comprueban cosas que en otros proyectos serían solo frases del README.

**Cero dependencias**
Que el proyecto no instala ninguna biblioteca de terceros. Lo que no se instala
no se puede comprometer, y una herramienta de seguridad que arrastra 300 paquetes
transitivos se contradice sola.

---

## Estados y valores literales

| Valor | Dónde aparece | Significa |
|---|---|---|
| `normal` / `warning` / `critical` | Veredicto | Verde / amarillo / rojo |
| `info` / `warning` / `critical` | Severidad de un hallazgo | Contexto / atención / urgente |
| `none` / `warning` / `critical` | Nivel de un evento de Guard | Por debajo del umbral / advertencia / crítico |
| `low` / `medium` / `high` | Confianza | Cuántas familias independientes lo sostienen |
| `extension` / `demo` / `unknown` | Origen de un snapshot | De la extensión / de ejemplo / no declarado |
| `normal` / `sideload` / `development` | Origen de una extensión | Tienda / instalada por fuera / modo desarrollador |
| `allow` / `block` / `ask` | Estado de un permiso de sitio | Concedido / denegado / pregunta cada vez |
| `allowed` / `blocked` / `unknown` | Cookies de terceros | Permitidas / restringidas / no se pudo saber |
| `available: false` | Cualquier superficie | **No se pudo mirar**, con su motivo |
| `isSelf: true` | Una extensión | Es el propio colector de RootCause |
| `do-not-enter-credentials` | Recomendación de Guard | No escribas contraseña, OTP ni datos de pago |

---

## Siglas

| Sigla | Significado |
|---|---|
| **API** | Interfaz por la que un programa pide algo a otro |
| **BitB** | *Browser-in-the-Browser* |
| **CDP** | *Chrome DevTools Protocol* — el canal por el que se controla Chrome desde un script |
| **CI / CD** | Integración y entrega continuas: las comprobaciones automáticas al subir código |
| **CORS** | *Cross-Origin Resource Sharing* |
| **CSP** | *Content Security Policy* |
| **CSRF** | *Cross-Site Request Forgery* |
| **DNT** | *Do Not Track* |
| **EDR** | *Endpoint Detection and Response* — antivirus corporativo avanzado |
| **ESM** | *ECMAScript Modules* — el sistema de módulos moderno de JavaScript |
| **IDN** | *Internationalized Domain Name* — dominio con letras no latinas |
| **MDM** | *Mobile Device Management* — gestión centralizada de equipos |
| **MIME** | El tipo declarado de un archivo |
| **MV3** | *Manifest V3* |
| **OTP** | *One-Time Password* — el código de un solo uso que llega por SMS o app |
| **RFC** | Documento de estándar de internet (RFC 3492 = Punycode; RFC 6761 = `*.localhost`) |
| **SemVer** | Versionado semántico: `MAYOR.MENOR.PARCHE` |
| **SHA-256** | Función de huella criptográfica |
| **TLS** | El cifrado detrás de HTTPS |
| **UTC** | Hora universal, sin huso horario |
| **XSS** | *Cross-Site Scripting* |

---

## Nombres propios del proyecto

| Nombre | Qué es |
|---|---|
| **RootCause** | La familia de productos |
| **RootCause Web Inspector** | Esta edición, para el navegador (JavaScript sobre Node) |
| **RootCause Windows Inspector** | La edición de escritorio (Rust) |
| **RootCause Mobile Inspector** | La edición móvil (Flutter) |
| **RootCause Browser Guard** | La capacidad de detección de ventanas falsas, desde la v0.2.0 |
| **Panel local** | La interfaz web servida en `127.0.0.1:7317` |
| **Extensión colectora** | La extensión de navegador que lee las superficies |
| *«Diagnóstico primero. Intervención después.»* | El lema del proyecto. Explica por qué el producto **avisa pero no bloquea** |

---

← [15 · Riesgos y deuda técnica](15-risks-and-technical-debt.md) · [Índice](README.md) · Siguiente → [17 · Resumen ejecutivo](17-executive-summary.md)
