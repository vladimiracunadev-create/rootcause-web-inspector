# Manual de usuario

Qué hace cada pestaña del panel, en claro. Si es tu primera vez, empieza por
[`INSTALACION_EXTENSION.md`](INSTALACION_EXTENSION.md).

---

## Lo primero: el semáforo

| Color | Significa | Qué hacer |
|---|---|---|
| 🟢 **Normal** | Ninguna regla se activó con tus umbrales | Nada. Vuelve otro día |
| 🟡 **Advertencia** | Hay superficie de más, pero nada urgente | Revisa los hallazgos amarillos con calma |
| 🔴 **Crítico** | Algo merece atención hoy | Lee los hallazgos rojos y sigue su recomendación |

Debajo del semáforo hay una línea que dice si el diagnóstico fue **completo** o
**PARCIAL**. Un verde parcial es un verde con superficies que no se pudieron
leer — no es lo mismo, y por eso se dice.

El **puntaje** sirve para comparar dos capturas *del mismo equipo*. Comparar el
puntaje de tu equipo con el de otro no significa nada.

---

## 🚦 Resumen

- El semáforo con su recuento de críticos y advertencias.
- Seis tarjetas de métrica: cookies, sesiones de correo, extensiones activas,
  ejecutables descargados, permisos de sensor y orígenes con datos. Una tarjeta
  en `—` significa **superficie no disponible**, no cero.
- La lista de hallazgos, ordenada por severidad. Cada uno lleva:
  **qué pasa** · **la evidencia concreta** · **qué hacer** (💡).

## 🍪 Cookies

Todo lo que los sitios guardaron para reconocerte.

| Columna | Qué mirar |
|---|---|
| **Secure** | Un `no` en rojo significa que la cookie viaja también por HTTP plano |
| **HttpOnly** | Un `no` significa que cualquier script de la página puede leerla |
| **SameSite** | `no_restriction` es la configuración que permite el rastreo entre sitios |
| **Expira** | `sesión` desaparece al cerrar el navegador; un número alto te recuerda meses |
| **Tipo** | `rastreo` = dominio de publicidad o analítica conocido |

El filtro superior permite ver solo rastreadores, solo inseguras o solo
longevas. RootCause **no borra cookies**: te dice cuáles y por qué, y tú decides
desde la configuración del navegador.

## 📧 Correo

Los proveedores de correo con sesión viva en este navegador.

**RootCause no lee tu correo.** No ve remitentes, ni asuntos, ni mensajes, ni tu
dirección. Solo comprueba si existen cookies de sesión para el dominio del
proveedor. Eso es todo lo que afirma.

Lo que importa de esta pestaña: si el equipo se comparte, se presta o viaja
contigo, una sesión activa significa que **cualquiera con acceso físico entra a
tu correo sin contraseña**. Y el correo es donde llegan los enlaces de
recuperación de contraseña de todo lo demás.

La columna **Inseguras** en rojo es lo más grave que puede aparecer en el panel.

## 🧩 Extensiones

Cada extensión instalada, con un puntaje de riesgo de 0 a 100.

El puntaje mide **capacidad concedida, no comportamiento observado**. Una
extensión con permiso para leer todas las páginas y sus cookies *puede* leer la
sesión de tu banco aunque nunca lo haga. El puntaje dice cuánto podría hacer si
la comprometieran — que es el escenario realista, porque las extensiones
populares se compran y se venden.

La columna **Origen**: `tienda` es lo normal. `sideload` significa que la
instaló un programa externo. `development` que alguien la cargó a mano.

> RootCause aparece en esta lista con su propio puntaje. Pide permisos amplios
> porque ése es su trabajo. No se acusa a sí misma en el semáforo, y lo dice
> aquí en vez de borrarse del informe.

## ⬇️ Descargas

Lo que entró a tu equipo desde el navegador en los últimos 30 días.

- **Tipo `ejecutable`** en rojo: el archivo ejecuta código al abrirse. No dice
  que sea malo — dice que está ahí.
- **Transporte `http`** en rojo: se descargó sin cifrar y cualquiera en la ruta
  de red pudo alterarlo en tránsito.

Un ejecutable + HTTP es la combinación que merece que no lo ejecutes y lo
vuelvas a descargar por HTTPS.

## 🎛️ Permisos

Cámara, micrófono, ubicación y notificaciones concedidos de forma permanente a
páginas web. Un sitio con el permiso concedido puede usarlo cuando está abierto,
**sin volver a preguntar**.

Se revocan desde la configuración de sitios de tu navegador.

## 🗃️ Almacenamiento

Cuánto guarda cada sitio en tu disco. Solo se miden los **orígenes con pestaña
abierta**: no existe una API que liste el almacenamiento de todos los sitios.
Está dicho en la propia pestaña.

Ojo: borrar los datos de un origen también **cierra tu sesión** en él.

## 🌐 Navegador

Dos tablas:

- **Variables**: navegador, plataforma, idioma, Do Not Track y —lo importante—
  si las **cookies de terceros** están permitidas. Bloquearlas es el ajuste que
  más rastreo elimina con menos sitios rotos.
- **Cobertura de la captura**: qué superficies se leyeron y cuáles no, con el
  motivo. Aquí es donde un verde deja de parecer completo si no lo es.

## 📜 Historial

Las capturas guardadas en tu equipo (las últimas 500 por defecto). Sirven para
ver cómo evoluciona el estado, no para acumular cada cookie que tuviste: se
guarda el veredicto y los hallazgos, **nunca las cookies crudas**.

**🗑 Borrar historial** elimina la evidencia local de forma inmediata.

## ⚙️ Configuración

Los umbrales que deciden cada severidad. Están aquí para que puedas **ver contra
qué número se te está evaluando**, y cambiarlo si tu caso es distinto.

Al guardar, la captura actual se **reevalúa** con los umbrales nuevos: se ve el
efecto al momento.

## ℹ️ Acerca

Versión, filosofía, garantías verificables y enlaces a las otras ediciones de
RootCause.

---

## Exportar evidencia

El botón **📤 Exportar** descarga un informe forense JSON con:

- El veredicto, el puntaje y los umbrales aplicados.
- Todos los hallazgos con su **id neutral al idioma** (`cookie-insecure`,
  `download-executable`…), comparables entre equipos e idiomas.
- Un resumen de cobertura por superficie.
- Una **huella SHA-256** del contenido canónico: si alguien edita el archivo, la
  huella deja de cuadrar.

## Atajos de teclado

| Atajo | Acción |
|---|---|
| `Ctrl` + `1…9` | Saltar a las primeras nueve secciones |
| `F5` | Recargar el panel (comportamiento normal del navegador) |
