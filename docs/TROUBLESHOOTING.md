# Problemas comunes

## El panel

### `node: command not found` / `no se reconoce como comando`

Node no está instalado o no está en el `PATH`.

```bash
node --version   # debe decir v20.11.0 o superior
```

Instalación → [`REQUIREMENTS.md`](REQUIREMENTS.md).

### `El puerto 7317 ya esta en uso`

Otro proceso lo ocupa (probablemente otro panel de RootCause ya corriendo).

```bash
node server/cli.js --port 7318
```

Recuerda cambiar también el puerto en el popup de la extensión.

### El navegador no se abre con `--open`

En un servidor sin entorno gráfico es normal, y no es un error: el panel sigue
levantado. Abre la URL a mano.

### `SyntaxError: Unexpected token` al arrancar

Node demasiado antiguo. El repositorio usa módulos ES, `node:test` y
`crypto.subtle`, que requieren Node ≥ 20.11.

### El panel arranca pero el navegador dice «no se puede acceder»

Comprueba que usas `127.0.0.1` o `localhost`, no la IP de tu equipo en la red.
El panel **solo** escucha en loopback, a propósito: no es alcanzable desde otro
equipo, y eso no es un fallo.

---

## La extensión

### El popup dice «El panel local no responde en 127.0.0.1:7317»

En orden:

1. ¿Está el panel corriendo? `node server/cli.js` en otra terminal.
2. ¿Coincide el puerto del popup con el del panel?
3. Prueba `curl http://127.0.0.1:7317/api/health` — si responde, el problema es
   la extensión; si no, es el panel.

### La extensión no aparece tras «Cargar descomprimida»

Selecciona la carpeta `extension/` (la que contiene `manifest.json`), no la raíz
del repositorio.

### `Service worker (inactivo)` en `chrome://extensions`

Es lo normal en MV3: el service worker duerme y despierta con el `alarm` o al
abrir el popup. No hay que hacer nada.

### La pestaña Permisos aparece vacía o incompleta

Límite real del navegador, no un fallo: `chrome.contentSettings` no permite
**enumerar** los sitios con un permiso concedido, solo **preguntar** por uno
concreto. RootCause pregunta por los orígenes que conoce (cookies + pestañas
abiertas). Detalle en [`LIMITACIONES.md`](LIMITACIONES.md).

### La pestaña Almacenamiento solo muestra unos pocos orígenes

Mismo tipo de límite: solo se pueden medir los orígenes con **pestaña abierta**.
La propia pestaña lo declara en su motivo.

### Firefox no carga la extensión

No está soportado todavía. Firefox implementa MV3 con un modelo de service
worker distinto y sin `chrome.contentSettings`. Está en
[`ROADMAP.md`](ROADMAP.md) v0.4.0.

---

## Los datos

### El historial está vacío después de capturar

El historial guarda las capturas que llegan **de la extensión**. Cargar la demo
con el botón 🎬 no escribe historial a propósito: son datos falsos y no deben
contaminar tu evidencia.

### Quiero mover el directorio de datos

```bash
ROOTCAUSE_WEB_HOME=/ruta/que/prefieras node server/cli.js
```

```powershell
$env:ROOTCAUSE_WEB_HOME = "D:\rootcause"; node server/cli.js
```

### Borrar toda la evidencia local

Pestaña **Historial → 🗑 Borrar historial**, o:

```bash
rm -rf ~/.rootcause-web
```

---

## El panel dice cosas que no me cuadran

### Sale rojo por una extensión que uso todos los días

El puntaje mide **capacidad concedida, no comportamiento**. Un gestor de
contraseñas legítimo necesita `<all_urls>` y `cookies`: puntúa alto porque
*puede* mucho, no porque haga algo malo.

Si tu caso es así de forma estable, sube el umbral en **Configuración** en vez
de acostumbrarte a ignorar el rojo.

### RootCause se señala a sí misma

Aparece en la lista de extensiones con su puntaje real (pide `<all_urls>` y
`cookies` — es su trabajo), pero **no** dispara el hallazgo `extension-risky`:
acusarse en cada captura convertiría el semáforo en ruido. Está documentado en
[`HEURISTICAS.md`](HEURISTICAS.md) y [`LIMITACIONES.md`](LIMITACIONES.md), no
escondido.

Lo que sí puede aparecer es `extension-sideloaded`, porque se carga sin
empaquetar. Es correcto: es exactamente lo que es.

### El puntaje de mi equipo es más alto que el de un compañero

No significa nada. El puntaje solo compara **el mismo equipo consigo mismo**
entre capturas.

---

## Desarrollo

### `npm install` no hace nada

Correcto: **cero dependencias**. No hay nada que instalar.

### Los tests no se ejecutan con `node --test test/`

Node interpreta esa ruta como módulo. Usa `node --test` (autodescubre) o apunta
al archivo: `node --test test/rule_engine.test.js`.

### `check-local-only.mjs` falla tras un cambio mío

Está haciendo su trabajo. Lee el mensaje: normalmente es una URL remota literal
en un archivo que además contiene un `fetch`, un recurso remoto en un HTML, o
una dependencia recién añadida. Contexto en [`CI_GITHUB.md`](CI_GITHUB.md).

### `check-syntax.mjs` se queja de `console.log`

El repositorio usa `process.stdout.write` en el código de servidor/CLI. Es una
regla de estilo deliberada para que la salida sea explícita.
