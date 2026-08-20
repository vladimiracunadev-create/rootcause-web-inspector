# Qué detecta RootCause Web Inspector frente a cada amenaza (hoy)

Mapa honesto, familia por familia. Tres estados posibles:

- ✅ **Detecta** — hay una regla concreta con evidencia.
- 🟡 **Indicio** — aporta señal parcial; no confirma ni descarta.
- ❌ **Fuera de alcance** — el navegador no lo permite, o es trabajo de otra
  herramienta (incluidas las otras ediciones de RootCause).

La premisa es la misma de toda la familia: **cualquier distorsión anómala de la
superficie del navegador puede ser el primer indicio de que algo ocurre.**

---

## Robo de sesión y secuestro de cuentas

| Amenaza | Estado | Qué hace RootCause |
|---|---|---|
| Cookie de sesión sin `Secure` interceptable en red abierta | ✅ | `cookie-insecure`, crítico si es de un proveedor de correo |
| Sesión de correo comprometible (la llave del resto de cuentas) | ✅ | `mail-session-insecure` — el único crítico sin umbral |
| Sesión olvidada abierta en equipo compartido o prestado | ✅ | `mail-session-open` (informativo, con recomendación de cierre) |
| Robo de cookies por script en la página (XSS) | 🟡 | Ve qué cookies **no** son `HttpOnly` (las expuestas a scripts); no detecta el XSS |
| Cookie robada y reutilizada desde otra máquina | ❌ | Requiere telemetría del lado del servicio |
| Phishing de credenciales, en general | ❌ | Sigue fuera de alcance. Ver la sección de Browser Guard más abajo: se detectan **variantes concretas**, no el phishing como categoría |

## Extensiones maliciosas

| Amenaza | Estado | Qué hace RootCause |
|---|---|---|
| Extensión con capacidad de leer todas las páginas y cookies | ✅ | `extension-risky` con puntaje 0-100 por permisos |
| Extensión instalada por un programa externo sin que lo notes | ✅ | `extension-sideloaded` (`installType: sideload`) |
| Extensión cargada a mano en modo desarrollador | ✅ | `extension-sideloaded` (`installType: development`) |
| Extensión legítima **comprada** y convertida en maliciosa por el nuevo dueño | 🟡 | Ve la capacidad que tendría el nuevo dueño; no ve el cambio de propiedad |
| Extensión que exfiltra datos ahora mismo | ❌ | Requiere inspección de tráfico — renuncia deliberada, ver abajo |

> El caso de la extensión comprada es el más realista y el peor: una extensión
> con 500.000 usuarios cambia de manos, y los permisos que ya le diste pasan
> intactos al nuevo dueño. RootCause no puede ver la venta, pero sí puede
> decirte **cuánto se llevaría** quien la compre.

## Lo que entra al equipo desde el navegador

| Amenaza | Estado | Qué hace RootCause |
|---|---|---|
| Descarga de ejecutable (instalador troyanizado, dropper) | ✅ | `download-executable` con origen y fecha |
| Descarga alterada en tránsito por HTTP sin cifrar | ✅ | `download-insecure-origin`, crítico si es ejecutable |
| Script de PowerShell / `.hta` / `.lnk` descargado | ✅ | Incluidos en la lista de extensiones ejecutables |
| ¿Ese `.exe` concreto **es** malware? | ❌ | No hay análisis de firma ni sandbox. Eso es tu antivirus |
| Qué hizo el ejecutable **después** de abrirse | ❌ | Eso es [RootCause Windows Inspector](https://github.com/vladimiracunadev-create/rootcause-windows-inspector) |

Aquí está la costura natural con la edición Windows: **el navegador ve qué
entró; el inspector de Windows ve qué pasó después.** Ninguna de las dos finge
cubrir a la otra.

## Rastreo, perfilado y privacidad

| Amenaza | Estado | Qué hace RootCause |
|---|---|---|
| Cookies de rastreo persistentes entre sitios | ✅ | `cookie-tracker` con recuento y top de dominios |
| Identificadores que sobreviven meses | ✅ | `cookie-longlived` (> 400 días por defecto) |
| Cookies de terceros permitidas a nivel de navegador | ✅ | `browser-surface-exposed` |
| Fingerprinting de canvas / audio / fuentes | ❌ | No observable desde una extensión sin instrumentar cada página |
| Rastreo por parámetros de URL o píxeles de seguimiento | ❌ | Requiere inspección de tráfico |

## Espionaje mediante permisos de sitio

| Amenaza | Estado | Qué hace RootCause |
|---|---|---|
| Sitio con cámara o micrófono concedidos de forma permanente | ✅ | `site-permission-dangerous` |
| Sitio con ubicación concedida | ✅ | `site-permission-dangerous` |
| Notificaciones abusivas o de phishing | ✅ | `site-permission-notifications` (informativo) |
| Sitio con la cámara **activa ahora mismo** | ❌ | El navegador ya lo indica con su propio icono; RootCause no duplica eso |
| Permiso concedido a un sitio del que no queda rastro | ❌ | El navegador no permite enumerar → [`LIMITACIONES.md`](LIMITACIONES.md) |

## Páginas que simulan una ventana del navegador — RootCause Browser Guard

Esta es la capacidad nueva de la v0.2.0, y la que más fácil sería vender de más.
Así que primero lo que **no** es:

> **RootCause Browser Guard no es detección universal de phishing.** No consulta
> ninguna lista de reputación, no sabe si un dominio es nuevo, no ve campañas y
> no puntúa la "confianza" de un sitio. Detecta **estructuras concretas** y
> **nombres de dominio concretos**, y nada más.

📐 **Si solo vas a leer una cosa sobre esto**, que sea
[`ALCANCE_BROWSER_GUARD.md`](ALCANCE_BROWSER_GUARD.md): el alcance completo en
una página, con el árbol de decisión y ocho casos concretos.

### ✅ Detectado heurísticamente

| Variante | Qué la delata |
|---|---|
| **Browser-in-the-Browser** con señales combinadas | Un overlay que dibuja barra de direcciones + afirma otro dominio + pide credencial. Es `browser-in-browser-suspected`, y el crítico exige **tres familias de evidencia independientes** |
| Barra de direcciones falsa dibujada dentro de la página | La franja superior tiene forma de barra y contiene un hostname visible |
| Diferencia entre el dominio que la ventana afirma y el real de la pestaña | El dominio real lo pone el service worker desde `sender.tab.url`; la página no puede falsearlo |
| Contraseña, OTP o datos de pago **dentro** de esa ventana simulada | Por el **tipo** del campo (`type=password`, `autocomplete="one-time-code"`, `cc-*`), nunca por su contenido |
| Controles que imitan cerrar / minimizar / maximizar | Atributos, clases y glifos del marco de ventana |

### ✅ Detectado localmente, sin red

| Variante | Qué la delata |
|---|---|
| Dominio **homógrafo** de un proveedor protegido | Punycode decodificado + confusables plegados: `xn--ggle-55da.com` → `gооgle.com` → `google.com` |
| Dominio con **mezcla de alfabetos** dentro de una misma etiqueta | Latino + cirílico o griego mezclados donde no toca |
| Dominio con **Punycode** cerca de una marca protegida | `xn--…` más distancia tipográfica corta contra la marca |
| **Marca ajena reutilizada** como etiqueta | `secure-paypal.net`, `microsoft-login.com`, `accounts.google.com.evil.net` |
| Dominio **tipográficamente parecido** a uno protegido | `goggle.com`, `githube.com`, `paypa1.com` |

### 🟡 Solo genera indicio

| Situación | Por qué no basta |
|---|---|
| No haberse observado un popup real del navegador | Una página puede abrir una ventana real **solo** para evadir la correlación. Vale 5 puntos y su familia **no cuenta** como evidencia independiente |
| Un `canvas` o una imagen ocupando la franja de la supuesta barra | Dice "esto está pintado, no puedo leerlo". No acusa a nadie |
| Un overlay ajeno sin campos sensibles | Llega a `warning`, nunca a `critical` |
| Un dominio tipográficamente parecido, a secas | 35 puntos de 100: no alcanza el umbral de advertencia por sí solo |

### ❌ Fuera de alcance

| Qué | Por qué |
|---|---|
| **Phishing genérico sin señales observables** | Un sitio de phishing en su propio dominio, con su propia página y sin ventana simulada, no tiene nada estructural que lo delate. RootCause **no lo detecta** |
| **BitB dibujado entero en `canvas` o en una imagen** | Sin nodos del DOM que inspeccionar, no hay estructura que evaluar. Leer ese dominio exigiría rasterizar y aplicar OCR — es decir, mirar el contenido visual de tus páginas. Esa línea no se cruza. Fixture demostrativo: `test/fixtures/page-guard/canvas-no-detectable.html` |
| **Páginas internas del navegador** (`chrome://`, la Web Store, `view-source:`) | El navegador no permite inyectar content scripts ahí, y está bien que no lo permita |
| **Sitios donde la extensión no tiene permiso de inyección** | Sin inyección no hay observación. Se dice, no se finge un cero |
| **Reputación global, antigüedad del dominio, campañas nuevas** | Todo eso exige consultar un servicio externo. RootCause **no hace ni una petición saliente**, y esa renuncia es anterior a esta funcionalidad |
| **Un proveedor de identidad que no esté en la lista protegida** | La lista es corta, local y revisable a propósito. Lo que no está, no se compara |
| **Cualquier intervención** | No se bloquean formularios, no se cierran pestañas, no se modifica la página. *Diagnóstico primero, intervención después* |

### Lo que hace que estas detecciones sean creíbles

- El **dominio real nunca lo declara la página**: lo pone el service worker
  desde `sender.tab.url`. Confiar en el origen que una página declara sobre sí
  misma sería confiar en el sospechoso.
- El **puntaje se recalcula** en el core desde las señales. Un snapshot editado
  a mano no puede inflar ni apagar un hallazgo.
- La **advertencia no se dibuja dentro de la página atacante**: vive en el
  badge, el popup, la notificación opcional y la página interna `warning.html`.
  Pedirle al atacante que aloje el aviso que le acusa no tendría sentido.
- Las restricciones contra falsos positivos tienen **test propio**, y el
  repositorio incluye fixtures de casos legítimos que **no** deben disparar
  nada.

---

## Amenazas contra el propio equipo

| Amenaza | Estado | Dónde se cubre |
|---|---|---|
| Malware residente, persistencia, servicios secuestrados | ❌ | [RootCause Windows Inspector](https://github.com/vladimiracunadev-create/rootcause-windows-inspector) |
| Apps móviles con permisos peligrosos, stalkerware | ❌ | [RootCause Mobile Inspector](https://github.com/vladimiracunadev-create/rootcause-mobile-inspector) |
| Cryptojacking en una pestaña | 🟡 | La edición Windows lo ve como CPU sostenido del proceso del navegador |
| Equipos desconocidos en tu red local | ❌ | Edición Windows, pestaña Red |

---

## La renuncia deliberada: no se inspecciona el tráfico

Una extensión con `webRequest` podría ver cada petición que hace tu navegador.
Eso detectaría exfiltración en vivo — y convertiría a RootCause en la
herramienta con más acceso a tu vida digital de todo tu equipo.

**No se hace, y no se hará.** Una herramienta de seguridad que necesita leer
todo tu tráfico para protegerte es un objetivo mucho más valioso que la amenaza
de la que te protege. La edición Mobile tomó exactamente la misma decisión con
el permiso `INTERNET`.

La consecuencia se acepta y se escribe: las filas ❌ que dicen "requiere
inspección de tráfico" seguirán siendo ❌.

---

## Cómo leer este documento

Si buscas una casilla ✅ para dormir tranquilo, no es este el documento. Lo que
ofrece RootCause es distinto: **saber exactamente qué se está mirando y qué
no**, para que la confianza que le des sea proporcionada.

Un producto de seguridad que no publica sus ❌ te está pidiendo fe.
