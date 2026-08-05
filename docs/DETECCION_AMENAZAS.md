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
| Phishing de credenciales | ❌ | Fuera de alcance: no analiza contenido de páginas |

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
