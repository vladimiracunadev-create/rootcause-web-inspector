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

**El valor de las cookies nunca se lee.** Solo `Secure`, `HttpOnly`, `SameSite`
y la caducidad. El valor *es* la credencial: recogerlo convertiría el informe
forense en un botín. Verificable en `extension/collectors.js`.

**Un solo destino de red.** La CSP del manifiesto limita `connect-src` a
`http://127.0.0.1:*` y `http://localhost:*`. Aunque alguien colara un `fetch`
remoto en el código, el navegador lo bloquearía. Y `scripts/check-local-only.mjs`
tumba el build de CI si esa CSP se abriera.

---

## Desinstalar y borrar la evidencia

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
