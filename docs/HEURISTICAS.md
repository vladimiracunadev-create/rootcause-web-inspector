# Heurísticas — especificación de las 12 familias de regla

Cada regla vive en `core/rule_engine.js`, cada umbral en `core/config.js` y cada
texto en `core/strings/`. Los **ids son neutrales al idioma**: un export forense
generado en español se compara con uno generado en inglés, y con los de las
ediciones Windows y Mobile.

Severidades: `info` (0 puntos) · `warning` (10) · `critical` (30).
El veredicto global es el **máximo** de severidad; el puntaje es **acumulativo**
y sirve para comparar dos capturas del mismo equipo, no dos equipos distintos.

---

## Cookies

### 1 · `cookie-insecure`

| | |
|---|---|
| **Dispara** | Existe al menos una cookie con `Secure = false` |
| **Severidad** | `warning`, o **`critical`** si alguna pertenece a un proveedor de correo |
| **Umbral** | Ninguno: una sola basta |
| **Evidencia** | Cantidad, cuántas son de correo, muestra de 5 `dominio · nombre` |
| **Excluye** | `localhost`, `127.0.0.1`, `*.local` — tu entorno de desarrollo no se juzga |

Sin `Secure`, el navegador envía la cookie también por HTTP plano. En una red
que no controlas, eso es la sesión regalada.

### 2 · `cookie-tracker`

| | |
|---|---|
| **Dispara** | Cookies cuyo dominio está en `TRACKER_DOMAINS` |
| **Severidad** | `info` · `warning` ≥ `cookieThirdPartyWarning` (150) · `critical` ≥ `cookieThirdPartyCritical` (500) |
| **Evidencia** | Total, dominios distintos, top 5 con su recuento |

La lista de rastreadores es **corta y verificable** a propósito. No pretende
ser un bloqueador: sirve para **medir** cuánta superficie de rastreo persistente
hay, no para prometer que están todos.

### 3 · `cookie-longlived`

| | |
|---|---|
| **Dispara** | Cookies con caducidad > `cookieLongLivedDays` (400 días) |
| **Severidad** | `warning` |
| **Evidencia** | Cantidad, umbral aplicado, máximo en días, top 5 |

---

## Sesiones de correo

Una sesión se detecta por la **existencia de cookies vivas** para el dominio del
proveedor. RootCause no abre el correo, no consulta al proveedor y no ve un solo
mensaje.

### 4 · `mail-session-open`

| | |
|---|---|
| **Dispara** | Al menos un proveedor con sesión activa |
| **Severidad** | **`info` siempre** |
| **Evidencia** | Proveedores y número de cookies de cada uno |

Es `info` por decisión explícita: tener el correo abierto **no es una falta**.
Es contexto — y es lo primero que cambia si el equipo se comparte, se presta o
se pierde.

### 5 · `mail-session-insecure`

| | |
|---|---|
| **Dispara** | Un proveedor con sesión activa y ≥ 1 cookie sin `Secure` |
| **Severidad** | **`critical`** |
| **Evidencia** | Proveedor y número de cookies inseguras |

Es la única regla que salta directamente a crítico sin umbral. El correo es
donde llegan los enlaces de recuperación de contraseña **de todo lo demás**:
comprometerlo compromete el resto en cascada.

---

## Extensiones

### 6 · `extension-risky`

| | |
|---|---|
| **Dispara** | Una extensión activa con puntaje ≥ `extensionRiskWarning` (40) |
| **Severidad** | `warning`, o **`critical`** si el peor puntaje ≥ `extensionRiskCritical` (70) |
| **Evidencia** | Cantidad, peor puntaje, detalle `nombre — score/100 · permisos` |

El puntaje suma el peso de cada permiso peligroso y **se satura en 100**:

| Permiso | Peso | | Permiso | Peso |
|---|---|---|---|---|
| `<all_urls>` | 30 | | `management` | 15 |
| `debugger` | 30 | | `history` | 15 |
| `proxy` | 25 | | `clipboardRead` | 10 |
| `cookies` | 20 | | `downloads` | 10 |
| `nativeMessaging` | 20 | | `privacy` | 10 |
| `webRequest` | 15 | | `scripting` | 10 |
| `webRequestBlocking` | 15 | | `tabs` | 5 |

Los patrones `*://*/*`, `http://*/*` y `https://*/*` cuentan como `<all_urls>`.

Mide **capacidad concedida, no comportamiento observado**. Una extensión con
`<all_urls>` + `cookies` puede leer la sesión de tu banco aunque nunca lo haga.
El puntaje dice cuánto podría hacer si quisiera — o si la comprometieran, que es
el escenario realista.

Una extensión **desactivada** no cuenta: no puede hacer nada.

### 7 · `extension-sideloaded`

| | |
|---|---|
| **Dispara** | `installType` es `sideload` o `development` |
| **Severidad** | `warning`, o **`critical`** si además alguna es de riesgo crítico |
| **Evidencia** | Nombre y origen de instalación de cada una |

Instalar por fuera de la tienda es el vector clásico para colocar una extensión
espía sin que el usuario lo note.

---

## Descargas

Ventana de observación: `downloadWindowDays` (30 días).

### 8 · `download-executable`

| | |
|---|---|
| **Dispara** | Archivos con extensión ejecutable descargados en la ventana |
| **Severidad** | `warning`, o **`critical`** si son ≥ `downloadExecutableCritical` (5) |
| **Evidencia** | Cantidad, ventana, detalle `archivo ← origen` |

Extensiones consideradas ejecutables: `exe`, `msi`, `bat`, `cmd`, `com`, `scr`,
`ps1`, `vbs`, `js`, `jse`, `wsf`, `hta`, `jar`, `apk`, `dmg`, `pkg`, `deb`,
`rpm`, `appimage`, `sh`, `msix`, `lnk`, `reg`.

**No dice que sean maliciosos.** Dice que están ahí y de dónde vinieron — que es
literalmente la pregunta "qué puede entrar a mi equipo desde el navegador".

### 9 · `download-insecure-origin`

| | |
|---|---|
| **Dispara** | Descargas cuya URL final es `http://` (excluye loopback) |
| **Severidad** | `warning`, o **`critical`** si alguna es ejecutable |
| **Evidencia** | Cantidad, cuántas ejecutables, detalle `archivo ← origen` |

Un ejecutable bajado por HTTP pudo ser alterado en tránsito sin dejar rastro.

---

## Permisos de sitio

### 10 · `site-permission-dangerous`

| | |
|---|---|
| **Dispara** | Un origen con `camera`, `microphone` o `location` en estado `allow` |
| **Severidad** | `warning` |
| **Evidencia** | Cantidad y detalle `origen → permiso` |

Un permiso en estado `block` **no** cuenta: bloquear es lo correcto.

### 11 · `site-permission-notifications`

| | |
|---|---|
| **Dispara** | Un origen con `notifications` en `allow` |
| **Severidad** | `info` |

Separado del anterior a propósito: una notificación no es un sensor, pero
**parece del sistema operativo** aunque la lance una página cualquiera. Es un
canal habitual de publicidad y de phishing.

---

## Almacenamiento y navegador

### 12 · `storage-heavy-origin`

| | |
|---|---|
| **Dispara** | Un origen con ≥ `storageHeavyMb` (250 MB) |
| **Severidad** | `warning` |
| **Evidencia** | Cantidad, umbral, top 5 `origen — MB` |

### 13 · `browser-surface-exposed`

| | |
|---|---|
| **Dispara** | Cookies de terceros permitidas, DNT desactivado o cookies deshabilitadas |
| **Severidad** | `warning` si las cookies de terceros están permitidas; `info` si no |
| **Evidencia** | Navegador, plataforma y lista de ajustes |

Si `thirdPartyCookies` es `unknown` (el navegador no lo expone), **no se emite
nada**. Inventar un hallazgo sobre un dato que no se tiene es exactamente lo que
este producto no hace.

---

## La regla que audita al propio diagnóstico

### 14 · `surface-unavailable`

| | |
|---|---|
| **Dispara** | Alguna de las seis superficies llega con `available: false` |
| **Severidad** | `info` |
| **Evidencia** | Qué superficies faltan y el motivo declarado por cada una |

**Un diagnóstico parcial presentado como completo es peor que no
diagnosticar.** El panel marca el veredicto como *PARCIAL* cuando esta regla
está presente, y la pestaña Navegador muestra la cobertura superficie a
superficie.

Esta regla también es la defensa contra un snapshot manipulado:
`normalizeSnapshot()` trata toda superficie ausente como **no disponible**, no
como vacía. Nadie puede apagar reglas omitiendo datos.

---

## Excepción documentada: el propio colector

La extensión RootCause aparece en la lista de extensiones con su puntaje real
(pide `<all_urls>` y `cookies` — es literalmente su trabajo), pero queda **fuera
de la regla** `extension-risky`: acusarse a sí misma en cada captura convertiría
el semáforo en ruido permanente.

La fila sigue visible en la pestaña Extensiones. La decisión está aquí y en
[`LIMITACIONES.md`](LIMITACIONES.md), no escondida en el código.
