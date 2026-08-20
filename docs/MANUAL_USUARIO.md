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

![Pestaña Resumen: semáforo, métricas por superficie y hallazgos](img/panel-resumen.png)

- El semáforo con su recuento de críticos y advertencias.
- Siete tarjetas de métrica: cookies, sesiones de correo, extensiones activas,
  ejecutables descargados, permisos de sensor, orígenes con datos y páginas
  sospechosas. Una tarjeta en `—` significa **superficie no disponible**, no
  cero.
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

## 🛡️ Páginas sospechosas

Los eventos de **RootCause Browser Guard**: páginas que dibujaron dentro de sí
mismas algo con forma de ventana del navegador, y dominios construidos para
confundirse con un proveedor de identidad conocido.

![Pestaña Páginas sospechosas, con un evento crítico y otro de advertencia](img/panel-paginas-sospechosas.png)

Esta pestaña solo tiene datos si **activaste la protección** en el popup de la
extensión. Si no, dirá que la superficie no está disponible y por qué — no un
cero que parezca "todo limpio".

| Columna | Qué mirar |
|---|---|
| **Dominio real** | El dominio **de verdad** de la pestaña. Lo pone la extensión desde la propia pestaña, no la página |
| **Dominio reclamado** | Lo que esa ventana decía mostrar. Si no coincide con el real, ahí está el engaño |
| **Tipo de detección** | Ventana falsa (`browser-in-browser-suspected`) o dominio parecido (`phishing-lookalike-domain`) |
| **Puntaje** | 0-100. Lo **recalcula el panel** desde las señales, no se acepta el que envíe la extensión |
| **Nivel · confianza** | Advertencia o crítico, y cuánta evidencia independiente lo sostiene |
| **Señales** | Qué se observó, en claro |

### Qué hacer si aparece algo aquí

**No escribas tu contraseña, tu código de un solo uso ni datos de pago en esa
ventana.** Si de verdad necesitas entrar a ese servicio, abre una pestaña nueva
y escribe tú la dirección. Comprueba el dominio en la barra **real** del
navegador — la de arriba del todo, la que no está dentro de la página.

Una ventana falsa no se puede arrastrar fuera de la página que la dibuja. Ese es
el truco para reconocerla a ojo: intenta moverla hacia el escritorio. Si no
sale, no es una ventana.

### Y qué NO significa

Es una **detección heurística y estructural**. No consulta ninguna lista de
reputación, no hace ninguna petición saliente y **no afirma que el sitio sea
malicioso**: afirma que esa ventana tiene la forma de una ventana falsa. Puede
equivocarse en los dos sentidos.

Si conoces el sitio y sabes que es legítimo, el popup tiene **✓ Confiar** para
marcar ese dominio y dejar de recibir avisos suyos.

**No es detección universal de phishing.** Un sitio de phishing en su propio
dominio, sin ventana simulada, no dispara nada. El alcance completo, con árbol
de decisión y ocho casos concretos, está en
[`ALCANCE_BROWSER_GUARD.md`](ALCANCE_BROWSER_GUARD.md).

## 🌐 Navegador

Dos tablas:

- **Variables**: navegador, plataforma, idioma, Do Not Track y —lo importante—
  si las **cookies de terceros** están permitidas. Bloquearlas es el ajuste que
  más rastreo elimina con menos sitios rotos.
- **Cobertura de la captura**: qué superficies se leyeron y cuáles no, con el
  motivo. Aquí es donde un verde deja de parecer completo si no lo es.

![Pestaña Navegador con la tabla de cobertura: qué superficie se leyó y cuál no](img/panel-navegador-cobertura.png)

  Si abres una captura antigua (esquema 1, de la v0.1.0), `pageThreats` aparece
  como no disponible con el motivo `no-disponible-en-esquema-1`: no es que no se
  detectara nada, es que entonces todavía no se miraba.

## 📜 Historial

Las capturas guardadas en tu equipo (las últimas 500 por defecto). Sirven para
ver cómo evoluciona el estado, no para acumular cada cookie que tuviste: se
guarda el veredicto y los hallazgos, **nunca las cookies crudas**.

**🗑 Borrar historial** elimina la evidencia local de forma inmediata.

## ⚙️ Configuración

Los umbrales que deciden cada severidad. Están aquí para que puedas **ver contra
qué número se te está evaluando**, y cambiarlo si tu caso es distinto.

![Pestaña Configuración con los umbrales editables, incluidos los seis de Browser Guard](img/panel-configuracion.png)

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
| `Ctrl` + `1…9` | Saltar a las primeras nueve secciones (Resumen … Navegador) |
| `F5` | Recargar el panel (comportamiento normal del navegador) |
