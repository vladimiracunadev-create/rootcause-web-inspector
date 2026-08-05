# Operación día a día

Qué hacer con lo que el panel te dice — y, tan importante, qué **no** hacer.

---

## El ritmo razonable

No hace falta mirar esto todos los días. La captura automática cada 30 minutos
mantiene el historial vivo; el panel se consulta cuando hay un motivo:

| Situación | Qué mirar |
|---|---|
| Instalaste una extensión nueva | Pestaña **Extensiones**: qué puntaje trajo |
| Descargaste algo que no reconoces | Pestaña **Descargas**: origen y transporte |
| Usaste un equipo compartido o una red pública | Pestaña **Correo** y hallazgos rojos |
| Vas a prestar o vender el equipo | **Correo** + **Historial → Borrar** |
| El navegador va lento o raro | **Extensiones** y **Almacenamiento** |
| Revisión periódica | **Resumen**, una vez al mes |

---

## Ante un 🔴 crítico

Los cinco hallazgos que pueden ponerte en rojo, y qué hacer con cada uno:

### `mail-session-insecure`

El más grave del panel. Una sesión de correo con cookies sin `Secure`.

1. Cierra sesión en ese proveedor **desde el propio proveedor**, no borrando
   cookies a lo bruto.
2. Borra las cookies de ese dominio desde la configuración del navegador.
3. Vuelve a entrar por `https://`.
4. Activa la verificación en dos pasos si no la tenías.

### `cookie-insecure` (en un proveedor de correo)

Mismo tratamiento. Si es en otro sitio, la urgencia baja: evita iniciar sesión
ahí desde redes que no controles.

### `extension-risky` / `extension-sideloaded`

1. Abre `chrome://extensions`.
2. Empieza por las que **no reconozcas** o **ya no uses**. Desinstálalas: es
   gratis y reversible.
3. Para las que sí usas, la pregunta útil no es «¿confío en esta extensión?»
   sino **«¿confío en quien la tenga dentro de dos años?»** — las extensiones
   populares se compran y se venden, y los permisos van con ellas.

### `download-insecure-origin` con ejecutables

**No ejecutes ese archivo.** Bórralo, vuelve a descargarlo desde una URL
`https://`, y compara el hash si el proveedor lo publica.

### `download-executable`

Rojo solo cuando son cinco o más en 30 días, y normalmente serán instaladores
legítimos. Revisa la lista: si hay alguno que no recuerdas haber descargado,
ése es el que importa.

---

## Ante un 🟡 amarillo

Sin prisa. El amarillo es superficie de más, no un incidente.

Los dos ajustes que más amarillo eliminan de golpe:

1. **Bloquear cookies de terceros** en la configuración del navegador. Elimina
   la mayor parte de `cookie-tracker` y apaga `browser-surface-exposed`.
2. **Revocar permisos de sensor** de sitios que ya no usas
   (`chrome://settings/content`).

---

## Ante un 🟢 verde

Lee la línea pequeña debajo del veredicto. Si dice **«diagnóstico PARCIAL:
faltan superficies»**, ese verde no es completo: alguna superficie no se pudo
leer. Ve a la pestaña **Navegador → Cobertura de la captura** y mira cuál y por
qué.

Un verde parcial habitual: acabas de arrancar sin la extensión y estás viendo
un snapshot vacío.

---

## Lo que NO debes hacer

| No hagas | Por qué |
|---|---|
| Borrar todas las cookies por si acaso | Cierras la sesión en todo, incluido lo que sí querías. Borra por dominio |
| Desinstalar extensiones sin mirar cuáles | Vas a perder las que usas y a dejar las que no reconoces |
| Tratar el puntaje como una nota | Solo compara **tu equipo consigo mismo** entre capturas. Comparar con otro equipo no significa nada |
| Asumir que un `.exe` marcado es malware | La regla dice que está ahí y de dónde vino, no que sea malo |
| Confiar en un verde para todo | RootCause Web mira el navegador. El sistema es otra edición → [`CATALOGO_PRODUCTO.md`](CATALOGO_PRODUCTO.md) |

---

## Ajustar los umbrales

Si tu caso es distinto —una máquina de desarrollo con veinte extensiones, o un
equipo donde las descargas de instaladores son lo normal— cambia los umbrales
en **Configuración** en vez de acostumbrarte a ignorar el rojo.

Un semáforo que siempre está en rojo no es un semáforo: es ruido. Los umbrales
están expuestos precisamente para que puedas hacerlo tuyo.

Al guardar, la captura actual se reevalúa: ves el efecto al momento.

---

## Guardar evidencia de un momento concreto

**📤 Exportar** descarga un JSON forense con huella SHA-256. Útil cuando:

- vas a pedir ayuda a alguien y quieres mandar el estado, no capturas de
  pantalla;
- quieres dejar constancia de cómo estaba el equipo antes de tocar nada;
- necesitas comparar el mismo equipo antes y después de una limpieza.

La huella permite demostrar que el archivo no se editó después. Si alguien
cambia una sola letra, deja de cuadrar.
