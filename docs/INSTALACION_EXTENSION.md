# Instalación paso a paso

Dos piezas: el **panel local** (Node) y la **extensión colectora** (navegador).
El panel funciona solo, con datos de demostración. La extensión es la que trae
tu estado real.

---

## 1 · El panel local

### Requisitos

- **Node.js ≥ 20.11.0** — `node --version` para comprobarlo.
- Nada más. Este repositorio tiene **cero dependencias**: no hay `npm install`.

### Arrancar

```bash
git clone https://github.com/vladimiracunadev-create/rootcause-web-inspector.git
cd rootcause-web-inspector
node server/cli.js --open
```

Se abre <http://127.0.0.1:7317> con el snapshot de demostración cargado, marcado
con un aviso amarillo permanente. Eso no es tu navegador: es un ejemplo para que
el panel se pueda evaluar antes de instalar nada.

| Opción | Qué hace |
|---|---|
| `--port 8080` | Cambia el puerto (por defecto 7317) |
| `--open` | Abre el navegador al arrancar |
| `--no-demo` | Arranca vacío, esperando la primera captura de la extensión |
| `--check` | Evalúa la demo en la consola y sale (sin levantar servidor) |

> El **host no es configurable** a propósito. Publicar este panel en `0.0.0.0`
> sería publicar la evidencia de tu navegador en la red local.

---

## 2 · La extensión colectora

Todavía no está en la Chrome Web Store. Se carga **sin empaquetar**, que es
además la forma de instalarla pudiendo leer el código antes.

### Chrome / Edge / Brave / Opera

1. Abre `chrome://extensions` (en Edge: `edge://extensions`).
2. Activa **Modo de desarrollador** (arriba a la derecha).
3. **Cargar descomprimida** → selecciona la carpeta `extension/` del repositorio.
4. Aparece **RootCause Web Inspector — colector** con su icono de diana.

### Firefox

Firefox soporta MV3 con diferencias en el service worker. La extensión está
pensada para navegadores Chromium; el soporte de Firefox está en
[`ROADMAP.md`](ROADMAP.md). Ver [`LIMITACIONES.md`](LIMITACIONES.md).

---

## 3 · Primera captura

1. Con el panel corriendo, pulsa el icono de RootCause en la barra del
   navegador.
2. Comprueba que el **puerto** del popup coincide con el del panel (7317 por
   defecto).
3. Pulsa **↻ Capturar ahora**.
4. El icono se pinta con el semáforo: verde `OK`, amarillo `!`, rojo `!!`.
5. Vuelve al panel y pulsa **↻ Actualizar** — el aviso de demostración
   desaparece y verás tu estado real.

---

## 4 · Activar RootCause Browser Guard (opcional)

Browser Guard detecta páginas que dibujan dentro de sí mismas algo con forma de
ventana del navegador, y dominios construidos para confundirse con un proveedor
de identidad conocido.

**Viene desactivado.** Es la única capacidad del producto que analiza la
estructura de las páginas que visitas, así que exige que tú la enciendas
sabiendo qué hace.

1. Abre el popup de RootCause.
2. Despliega **«Qué analiza y qué nunca lee»** y léelo. Con la protección
   apagada el desplegable se abre solo, a propósito.
3. Marca **Activar Browser Guard**. Aparece una confirmación que resume la
   frontera de privacidad; hay que aceptarla.
4. Recarga las pestañas que ya estuvieran abiertas — el detector se instala en
   `document_start`, así que solo actúa en cargas nuevas.

### Qué pasa al activarlo

| Con Browser Guard **apagado** | Con Browser Guard **encendido** |
|---|---|
| El content script sale sin instalar nada | Instala un `MutationObserver` con debounce y topes de trabajo |
| No se observan `tabs` ni `windows` | Se observan, solo para correlacionar ventanas reales |
| `pageThreats` llega al panel como **no disponible**, con ese motivo | `pageThreats` llega con los eventos que superaron el umbral |
| No se guarda ningún evento | Máximo 100 eventos, 24 h de retención |

### Notificaciones (permiso opcional)

La casilla **«Avisar también con notificaciones del sistema»** pide el permiso
`notifications` en ese momento, no antes. **Si lo niegas, la detección sigue
funcionando igual**: el aviso aparece en el badge del icono, en el título del
icono y en el popup. El permiso mejora el aviso, no lo habilita.

### Probarlo sin esperar a un ataque

```bash
node scripts/serve-fixtures.mjs
# abre http://fixtures.localhost:8099/
```

Cinco páginas de simulación —ninguna envía datos ni acepta credenciales— con el
resultado esperado escrito en cada una. Detalle en
[`TESTING.md`](TESTING.md).

> **No es detección universal de phishing.** Lo que detecta, lo que solo indica
> y lo que queda fuera está en
> [`DETECCION_AMENAZAS.md`](DETECCION_AMENAZAS.md).

---

### Captura automática

Activada por defecto cada **30 minutos**. Se cambia desde el popup. Si el panel
no está corriendo, la captura falla silenciosamente y el popup lo dice — no se
pierde nada y no se reintenta contra ningún otro destino.

---

## Los permisos que pide la extensión, y por qué

Se piden amplios porque **leer la superficie del navegador es literalmente el
trabajo del producto**. Lo que compensa esa amplitud es que la extensión no
tiene ningún destino remoto posible.

| Permiso | Para qué | Sin él |
|---|---|---|
| `cookies` + `<all_urls>` | Leer los **atributos** de las cookies | Sin pestaña Cookies ni detección de sesiones de correo |
| `management` | Listar extensiones instaladas y sus permisos | Sin auditoría de extensiones |
| `downloads` | Ver qué entró al equipo por el navegador | Sin pestaña Descargas |
| `contentSettings` | Consultar permisos de cámara / micrófono / ubicación | Sin pestaña Permisos |
| `tabs` + `scripting` | Medir el almacenamiento de las pestañas abiertas | Sin pestaña Almacenamiento |
| `storage` | Guardar tus ajustes de la extensión | Se perderían al cerrar |
| `alarms` | Captura automática periódica | Solo captura manual |
| `notifications` (**opcional**) | Notificación del sistema ante un evento de Browser Guard | La detección sigue avisando por badge y popup |

### El content script de Browser Guard

Se declara en el manifiesto para `http://*/*` y `https://*/*`, en
`document_start`, en **mundo aislado** y con `127.0.0.1` y `localhost`
**excluidos** — RootCause no se analiza a sí mismo. No se ejecuta en páginas
internas del navegador porque el navegador no lo permite, y hace bien.

Lo que ese script puede mirar y lo que no está acotado por
[`scripts/check-page-guard-privacy.mjs`](../scripts/check-page-guard-privacy.mjs),
que **tumba el build** si alguien añade lectura de campos, HTML crudo, capturas,
listeners de teclado o un destino de red. Detalle completo en
[`POLITICA_DE_PRIVACIDAD_LOCAL.md`](POLITICA_DE_PRIVACIDAD_LOCAL.md).

**El valor de las cookies nunca se lee.** Solo `Secure`, `HttpOnly`, `SameSite`
y la caducidad. El valor *es* la credencial: recogerlo convertiría el informe
forense en un botín. Verificable en `extension/collectors.js`.

**Un solo destino de red.** La CSP del manifiesto limita `connect-src` a
`http://127.0.0.1:*` y `http://localhost:*`. Aunque alguien colara un `fetch`
remoto en el código, el navegador lo bloquearía. Y `scripts/check-local-only.mjs`
tumba el build de CI si esa CSP se abriera.

---

## Desinstalar y borrar la evidencia

Primero, si usaste Browser Guard: en el popup, **🗑 Borrar** elimina su
historial de eventos, y desactivar el interruptor desinstala los observadores de
todas las páginas.

```bash
# 1. Borrar el historial desde el panel: pestaña Historial → 🗑 Borrar historial
#    O directamente:
rm -rf ~/.rootcause-web            # Linux / macOS
```

```powershell
Remove-Item -Recurse -Force "$env:USERPROFILE\.rootcause-web"   # Windows
```

Luego quita la extensión desde `chrome://extensions` y borra el repositorio.
No queda nada en ningún otro sitio: no hay cuenta, no hay servidor, no hay nube.
