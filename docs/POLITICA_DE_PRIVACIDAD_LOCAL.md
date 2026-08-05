# Política de privacidad local

**RootCause Web Inspector no tiene servidores.** No hay cuenta, no hay registro,
no hay nube, no hay analítica, no hay crash reporting. No existe un lugar al que
mandar tus datos porque no existe ese lugar.

Este documento explica exactamente qué se toca y cómo puedes comprobarlo tú
mismo, sin creernos.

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

### 4 · Cero dependencias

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
