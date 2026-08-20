# Política de privacidad local

**RootCause Web Inspector no tiene servidores.** No hay cuenta, no hay registro,
no hay nube, no hay analítica, no hay crash reporting. No existe un lugar al que
mandar tus datos porque no existe ese lugar.

Este documento explica exactamente qué se toca y cómo puedes comprobarlo tú
mismo, sin creernos.

---

## Corrección importante desde la v0.2.0

Hasta la v0.1.0 este producto afirmaba, en varios sitios, que **no lee las
páginas**. Con la llegada de RootCause Browser Guard esa frase dejó de ser
exacta, y una afirmación absoluta que ya no es cierta es peor que no haber
afirmado nada. Así que se corrige, y la nueva afirmación es la verificable:

> **RootCause Browser Guard analiza localmente geometría, atributos
> estructurales, tipos de campo y posibles nombres de dominio visibles. Nunca
> recoge valores introducidos por el usuario, texto libre, HTML completo,
> imágenes, capturas de pantalla ni contenido de correo. Solo conserva evidencia
> mínima cuando existe un evento sospechoso.**

Tres precisiones más, porque el diablo está justo ahí:

1. **Browser Guard viene desactivado.** Requiere activación informada del
   usuario desde el popup, que explica qué se analiza y qué no se lee **antes**
   de dejar activarlo. Con la protección apagada, el content script **no
   instala ningún observador y no mira el DOM**.
2. **Sí se examina texto, y así de acotado.** El detector puede leer el
   `textContent` de la franja superior de una ventana candidata —como mucho
   **240 caracteres**— y **exclusivamente para extraer nombres de host**. El
   texto original se descarta en la misma función: no se envía al service
   worker, no se persiste y no aparece en ningún snapshot ni export.
3. **Nunca se lee `.value`.** Ni de un `input`, ni de un `textarea`, ni de un
   elemento editable. Lo que se mira es el **tipo** del campo
   (`type="password"`, `autocomplete="one-time-code"`, `cc-number`), jamás su
   contenido.

Todo esto no es una promesa: lo comprueba
[`scripts/check-page-guard-privacy.mjs`](../scripts/check-page-guard-privacy.mjs)
en cada push, en cada PR y en cada release. Ver la sección 5 más abajo.

---

## Qué datos se leen

| Dato | Se lee | **No** se lee |
|---|---|---|
| Cookies | Dominio, nombre, `Secure`, `HttpOnly`, `SameSite`, caducidad | **El valor de la cookie** |
| Sesiones de correo | Que existen cookies vivas para el dominio del proveedor | Mensajes, remitentes, asuntos, tu dirección |
| Extensiones | Nombre, versión, estado, origen y permisos declarados | Lo que hace la extensión, su código, sus datos |
| Descargas | Nombre de archivo, URL de origen, tamaño, fecha | El contenido del archivo |
| Permisos de sitio | Origen y estado de cámara/micrófono/ubicación/notificaciones | Nada más |
| Almacenamiento | Bytes usados y número de claves, por origen abierto | El contenido de `localStorage` o IndexedDB |
| Navegador | Nombre, versión, plataforma, idioma, DNT, cookies de terceros | Historial de navegación, marcadores, contraseñas |
| **Páginas** (Browser Guard, opt-in) | Geometría de ventanas flotantes, atributos estructurales, *tipos* de campo y hostnames visibles en la franja superior de una ventana sospechosa | **Lo que escribes**, texto libre, HTML, imágenes, capturas, el DOM completo, el contenido de tu correo |

**El valor de las cookies nunca se recoge.** Es la renuncia más importante del
producto: el valor de una cookie de sesión *es* la credencial. Un informe
forense que lo incluyera sería un botín esperando a que alguien lo copie.

Verificable en `extension/collectors.js`, función `collectCookies()`.

---

## Dónde van los datos

A un único sitio: `http://127.0.0.1:<puerto>/api/snapshot`, es decir, un
proceso Node corriendo en tu propio equipo.

De ahí a dos archivos, en tu carpeta de usuario:

```text
~/.rootcause-web/history.jsonl   ← una captura por línea (veredicto + hallazgos)
~/.rootcause-web/config.json     ← tus umbrales
```

En Windows: `%USERPROFILE%\.rootcause-web\`.

El historial **no guarda las cookies crudas**: guarda el veredicto, el puntaje y
los hallazgos con su evidencia resumida. Sirve para ver cómo evoluciona el
estado, no para acumular todo lo que tuviste.

### Qué guarda Browser Guard, exactamente

En `chrome.storage.local` de la extensión, y **solo** cuando un evento supera el
umbral de advertencia. Una navegación normal **no deja ningún rastro**.

| Se guarda | No se guarda |
|---|---|
| `eventId` efímero | Identificadores permanentes de pestaña |
| `observedAt` (fecha y hora) | La URL completa |
| `kind` (`browser-in-browser-suspected` / `phishing-lookalike-domain`) | Rutas, query strings ni fragmentos |
| `actualHost` — solo el **hostname** | Títulos de página |
| `claimedHosts` — máximo **cinco** hostnames | Texto libre de ninguna clase |
| Señales normalizadas | Valores de formulario |
| Puntaje recalculable y confianza | HTML, capturas ni imágenes |
| Versión del detector | Páginas normales visitadas |

Límites duros: **máximo 100 eventos**, **retención de 24 horas** por defecto,
deduplicación por dominio + tipo de evento + señales. Se borra entero desde el
popup («🗑 Borrar») y desaparece solo al caducar.

**No existe un historial general de navegación.** Este producto no lo tiene, no
lo construye y no lo quiere.

---

## Cómo comprobarlo sin confiar en nadie

### 1 · La extensión no puede hablar con nadie más

`extension/manifest.json` declara:

```json
"content_security_policy": {
  "extension_pages": "script-src 'self'; object-src 'none'; connect-src http://127.0.0.1:* http://localhost:*"
}
```

Aunque alguien colara un `fetch` a un servidor remoto en el código, **el
navegador lo bloquearía**. No depende de que el código sea honesto.

### 2 · CI tumba el build si eso cambiara

`scripts/check-local-only.mjs` corre en cada push y en cada PR, y verifica:

- cero dependencias declaradas (runtime y desarrollo);
- ninguna llamada de red fuera de loopback;
- ningún recurso remoto en el HTML/CSS del panel ni de la extensión;
- que la CSP de la extensión siga limitada a loopback;
- que el servidor no escuche en `0.0.0.0`.

```bash
node scripts/check-local-only.mjs
```

Cualquiera puede correrlo. Y si alguien abre esa puerta en un PR futuro, el
build cae antes de fusionarse.

### 3 · El panel no carga nada de fuera

Cada respuesta del servidor lleva:

```text
Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self';
  img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none';
  frame-ancestors 'none'
```

Sin CDNs, sin fuentes de Google, sin analytics. Todo lo que se muestra viene de
tu propio disco.

### 4 · La frontera de Browser Guard es ejecutable

[`scripts/check-page-guard-privacy.mjs`](../scripts/check-page-guard-privacy.mjs)
corre en cada push, en cada PR y en cada release, y **tumba el build** si algún
archivo de Browser Guard incorpora:

- `.value` sobre inputs, textareas o elementos editables;
- `innerHTML`, `outerHTML`, `insertAdjacentHTML` o `document.write`;
- captura de pestaña o de pantalla, `getDisplayMedia`, `MediaRecorder`;
- rasterizado de canvas (`toDataURL`, `getImageData`, `toBlob`) — la puerta de
  atrás del OCR;
- listeners de teclado, pegado, `input` o `change`;
- `FormData`;
- `webRequest` o `declarativeNetRequest`;
- `eval` o `new Function`;
- **cualquier** sumidero de red, ni siquiera loopback;
- un descriptor con claves nuevas, o con claves con forma de texto libre.

Además comprueba que la lista de claves que salen de la página **coincide** con
la declarada en el motor, que la lectura de `textContent` está **acotada** al
límite declarado, y que el manifiesto mantiene el content script en mundo
aislado y `notifications` como permiso **opcional**.

```bash
node scripts/check-page-guard-privacy.mjs
```

### 5 · Cero dependencias

`package.json` no declara ninguna. No hay `node_modules`, no hay
`package-lock.json`, y CI falla si aparecen. Lo que no se instala no puede
exfiltrar nada.

---

## Quién puede ver tu evidencia

- **Tú**, abriendo el panel.
- Cualquiera con **tu sesión de usuario** en el equipo. Es el mismo modelo de
  amenaza que tu navegador: quien tenga tu sesión ya tenía tus cookies.
- **Nadie más.** Ni por la red local (el panel escucha solo en loopback), ni por
  internet, ni por una página web abierta (allowlist de `Origin` + validación de
  `Host`).

Límite conocido y escrito: **otro programa local** con tus permisos de usuario
podría hablarle al panel. Un token compartido lo cierra y está en
[`ROADMAP.md`](ROADMAP.md) v0.2.0.

---

## Borrar todo

Desde el popup de la extensión: **🛡️ Protección contra páginas falsas → 🗑
Borrar** elimina el historial de Browser Guard. Desactivar el interruptor
además **desinstala los observadores** de todas las páginas.

Desde el panel: pestaña **Historial → 🗑 Borrar historial**.

O directamente:

```bash
rm -rf ~/.rootcause-web
```

```powershell
Remove-Item -Recurse -Force "$env:USERPROFILE\.rootcause-web"
```

Luego quita la extensión desde `chrome://extensions` y borra el repositorio. No
queda nada en ningún otro sitio, porque no hay ningún otro sitio.

---

## Los exports son tuyos

El botón **Exportar** genera un JSON forense **en tu disco**, donde tú digas.
Contiene dominios de tus cookies y nombres de tus archivos descargados:
compártelo solo con quien quieras que los vea.

El `.gitignore` del repositorio excluye `*.forense.json`, `*.snapshot.json` y
`.rootcause-web/` por si alguna vez trabajas dentro de la carpeta del proyecto.
