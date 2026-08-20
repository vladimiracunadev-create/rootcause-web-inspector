# Heurísticas — especificación de las 16 familias de regla

Cada regla vive en `core/rule_engine.js`, cada umbral en `core/config.js` y cada
texto en `core/strings/`. Los **ids son neutrales al idioma**: un export forense
generado en español se compara con uno generado en inglés, y con los de las
ediciones Windows y Mobile.

> **Nota de corrección.** Hasta la v0.1.0 este documento se titulaba «las 12
> familias» mientras numeraba catorce. El número real hoy, contado sobre
> `core/strings/es.js`, es **16**: las catorce de siempre más las dos de
> RootCause Browser Guard. Un documento que no sabe cuántas reglas tiene no
> puede pedir que le crean las que describe.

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

## RootCause Browser Guard

Las dos reglas más nuevas, y las únicas que se apoyan en la **estructura de una
página** en vez de en una superficie que el navegador enumera. Merecen su propia
advertencia por delante:

> **Esto NO es detección universal de phishing.** Detecta un patrón concreto
> —una página que dibuja dentro de sí misma algo con forma de ventana del
> navegador— y un problema concreto de nombres de dominio. Un phishing bien
> hecho, en su propio dominio, con su propia página y sin ventana simulada,
> **no dispara nada**. Está escrito así en
> [`DETECCION_AMENAZAS.md`](DETECCION_AMENAZAS.md).

Todo el motor vive en `core/page_guard_engine.js`, que es **la fuente
canónica**; `extension/page_guard_engine.js` es una copia generada por
`scripts/sync-page-guard.mjs`, y CI comprueba que no divergen.

### Las señales y sus pesos

Los pesos están en **una sola tabla auditable** (`PAGE_GUARD_WEIGHTS`). Si una
señal no está ahí, vale cero: ningún archivo del producto puede sumar puntos por
su cuenta.

| Señal | Peso | Familia | Qué observa |
|---|---|---|---|
| `punycode-lookalike` | **50** | `deceptive-hostname` | El host REAL es Punycode u homógrafo de un dominio protegido |
| `claimed-host-mismatch` | **45** | `identity-mismatch` | El host que la ventana dice mostrar no es el host real de la pestaña |
| `typosquat-lookalike` | **35** | `deceptive-hostname` | El host REAL está tipográficamente cerca de un dominio protegido |
| `sensitive-field-in-overlay` | **25** | `credential-capture` | Contraseña, OTP o datos de pago **dentro** del mismo overlay |
| `fake-address-bar` | **20** | `chrome-mimicry` | Franja superior con forma de barra de direcciones y un hostname visible |
| `window-chrome-controls` | **10** | `chrome-mimicry` | Botones que imitan cerrar / minimizar / maximizar |
| `centered-high-zindex-overlay` | **10** | `chrome-mimicry` | Overlay centrado, con tamaño de popup y `z-index` alto |
| `no-native-popup-observed` | **5** | `window-correlation` | No se observó una ventana real correlacionada |

El puntaje es la suma y **se satura en 100**.

### Los umbrales

En `core/config.js`, editables desde la pestaña Configuración del panel:

| Umbral | Por defecto | Qué decide |
|---|---|---|
| `pageGuardWarningScore` | 50 | 0-49 → sin advertencia; 50-79 → `warning` |
| `pageGuardCriticalScore` | 80 | 80-100 → `critical` |
| `pageGuardMinFamiliesWarning` | 2 | Familias independientes mínimas para advertir |
| `pageGuardMinFamiliesCritical` | 3 | Familias independientes mínimas para un crítico |
| `pageGuardRetentionHours` | 24 | Cuánto vive un evento antes de caducar |
| `pageGuardMaxEvents` | 100 | Techo duro de eventos conservados |

### Por qué existen las «familias»

Porque sumar puntos es fácil y engañoso. Un overlay centrado **con** controles
**y con** barra falsa parecen tres pruebas, y son **una sola observación**: la
página dibuja una ventana. Agrupar las señales en familias impide que la
redundancia se disfrace de evidencia independiente.

- `chrome-mimicry` — la página dibuja una ventana.
- `identity-mismatch` — esa ventana afirma ser otro dominio.
- `credential-capture` — y pide una credencial dentro.
- `deceptive-hostname` — el dominio real de la pestaña engaña por sí mismo.
- `window-correlation` — **no cuenta nunca**. Ver más abajo.

### 15 · `browser-in-browser-suspected`

| | |
|---|---|
| **Dispara** | `claimed-host-mismatch` presente **y** al menos una señal de `chrome-mimicry` o `credential-capture` |
| **Severidad** | `warning` con ≥ 2 familias; **`critical`** con ≥ 3 familias y puntaje ≥ 80 |
| **Evidencia** | Dominio real, dominios reclamados (máx. 5), señales, familias, puntaje recalculado, confianza y versión del detector |

**El caso de máxima confianza**, tal cual está en el código:
`fake-address-bar` + `claimed-host-mismatch` + `sensitive-field-in-overlay`.
Barra falsa, dominio distinto y credencial dentro de la misma ventana. Ahí la
confianza sube a `high` y el nivel a `critical`.

Nótese la exigencia de `claimed-host-mismatch`: **Browser-in-the-Browser se
define por afirmar ser otro origen.** Sin esa afirmación, un modal muy dibujado
del mismo sitio no es un BitB, y RootCause no lo llama así.

### 16 · `phishing-lookalike-domain`

| | |
|---|---|
| **Dispara** | El host real de la pestaña activa `punycode-lookalike` o `typosquat-lookalike`, y no hay overlay que reclame otro dominio |
| **Severidad** | `warning` |
| **Evidencia** | Dominio real, grupo protegido imitado, señal, puntaje y confianza |

**Techo honesto:** un dominio parecido, por sí solo, **nunca llega a
`critical`** — es una sola familia de evidencia, y el crítico exige tres. Un
homógrafo Punycode puntúa 50 y advierte; un parecido tipográfico puntúa 35 y
**no advierte** hasta que se suma a otra cosa. Si ese mismo dominio además
dibuja una ventana falsa, el evento pasa a ser `browser-in-browser-suspected` y
los dos puntajes se acumulan.

### Restricciones contra falsos positivos

Cada una tiene su test en `test/page_guard_engine.test.js`:

| Situación | Qué hace RootCause | Por qué |
|---|---|---|
| `z-index` alto | **Nada** (10 puntos de 100) | Lo cumple cualquier banner de cookies |
| Formulario de contraseña normal | **Nada** | `sensitive-field-in-overlay` no existe fuera de un overlay |
| Banner de cookies | **Nada** | Sin barra, sin controles y sin dominio reclamado |
| Modal legítimo del mismo origen | **Nada** | Sin `claimed-host-mismatch` no hay BitB, por definición |
| No haber visto un popup real | **Nada por sí solo** | Ver la nota de abajo |
| Overlay ajeno sin campos sensibles | `warning`, nunca `critical` | Dos familias, no tres |
| Subdominio real de un dominio protegido | **Nada** | `accounts.google.com` *es* Google, no lo imita |
| Dominio en la lista de confianza | **Nada** | Excepciones locales + las que añada el usuario |

> **`no-native-popup-observed` nunca sostiene un hallazgo.** Una página puede
> abrir una ventana real solo para evadir la correlación — el fixture
> `popup-real.html` hace exactamente eso. Por eso vale 5 puntos y pertenece a
> una familia que no cuenta como evidencia independiente.

### Dominios protegidos y homógrafos

Lista **local, corta y revisable** en `PROTECTED_DOMAIN_GROUPS`: Google,
Microsoft, Apple, GitHub, Meta/Facebook, Amazon y PayPal. Se guardan
**hostnames, no URLs**.

Cada grupo declara dos cosas distintas a propósito:

- `hosts` — comparación **exacta y por subdominio**. Es el dominio de verdad.
- `brands` — etiquetas seguras para comparación **difusa**. Solo entran marcas
  que no son palabras comunes: `meta` está **fuera** deliberadamente, porque
  `meta.stackexchange.com` sería un falso positivo eterno.

El análisis va en cuatro pasos y se detiene en el primero que acierta:

1. **Homógrafo** — el «esqueleto» del host (Punycode decodificado y confusables
   plegados) *es* un dominio protegido. `xn--ggle-55da.com` → `gооgle.com` →
   `google.com`. También `paypa1.com`. → `punycode-lookalike`, 50 puntos.
2. **Punycode con mezcla de alfabetos** cerca de una marca protegida. → 50.
3. **Marca ajena reutilizada como etiqueta**: `secure-paypal.net`,
   `microsoft-login.com`, `accounts.google.com.evil.net`. → `typosquat-lookalike`, 35.
4. **Distancia tipográfica** ≤ 1 contra la marca (mínimo 6 caracteres) o ≤ 2
   contra el host protegido completo (mínimo 10 caracteres). → 35.

Detalles que importan:

- La conversión IDN la hace el propio `URL` del entorno, no una implementación
  casera. La **decodificación** de Punycode sí es propia (RFC 3492, cero
  dependencias) porque hace falta ver lo que el usuario ve: `xn--ggle-55da` no
  se parece a `google` en ASCII, y `gооgle` sí se parece a simple vista.
  Comparar en ASCII sería no comparar nada.
- **No se reimplementa la Public Suffix List**, y **no** se usa la regla
  simplista de «las dos últimas etiquetas» —que trataría `github.io` como un
  solo sitio y partiría mal `example.co.uk`—. Las comparaciones son contra
  grupos protegidos explícitos, y fuera de ellos por igualdad o subdominio.
- Hay una lista local de excepciones (`github.io`, `googleusercontent.com`,
  `amazonaws.com`…) más la que el usuario añade desde el popup.

### El core nunca confía en el puntaje que recibe

`normalizePageThreatEvent()` **recalcula** puntaje, confianza y nivel desde las
señales, siempre. Un evento que llegue con `score: 100` y una sola señal débil
sale con 35; uno que llegue con `score: 0` y tres familias sale como crítico.
Nadie infla ni apaga un hallazgo editando un número.

Además la normalización acota todo: máximo 100 eventos, 5 hostnames por evento,
solo señales conocidas, enteros dentro de rango, timestamps válidos y descarte
de toda propiedad desconocida.

---

## La regla que audita al propio diagnóstico

### 14 · `surface-unavailable`

| | |
|---|---|
| **Dispara** | Alguna de las **siete** superficies llega con `available: false` |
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
