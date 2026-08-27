# 01 · Descripción general del sistema

← [Índice](README.md)

## Qué es

**RootCause Web Inspector** es un *sensor forense de la superficie del
navegador*. Observa lo que un navegador guarda, deja entrar y deja salir, lo
evalúa con un motor de reglas local y devuelve un **veredicto con evidencia**.

Tres afirmaciones que lo definen, todas verificables en el código:

1. **Es un sensor, no un antivirus.** No borra cookies, no desinstala
   extensiones, no bloquea formularios y no modifica ninguna configuración. El
   lema del proyecto, escrito en `core/strings/es.js` como `UI.tagline`, es
   *«Diagnóstico primero. Intervención después.»*
2. **No sale del equipo.** El panel escucha exclusivamente en `127.0.0.1` y la
   extensión tiene un único destino de red posible, impuesto por la CSP del
   propio navegador. Comprobado en CI por `scripts/check-local-only.mjs`.
3. **No promete más de lo que la evidencia sostiene.** Cada superficie que no se
   pudo leer se declara como *no disponible con su motivo*, nunca como un cero
   que parezca «todo limpio».

Es la tercera edición de una familia de productos: existen también
[rootcause-windows-inspector](https://github.com/vladimiracunadev-create/rootcause-windows-inspector)
(Rust) y
[rootcause-mobile-inspector](https://github.com/vladimiracunadev-create/rootcause-mobile-inspector)
(Flutter). La comparativa vive en [`../CATALOGO_PRODUCTO.md`](../CATALOGO_PRODUCTO.md).

## Qué problema resuelve

El navegador es hoy el sistema operativo real de la mayoría de la gente: ahí
está el correo, el banco, el trabajo y la identidad. Y sin embargo, la
información sobre su estado de seguridad está **repartida en seis pantallas de
configuración distintas**, cada una con un lenguaje propio y ninguna con una
lectura de conjunto.

El problema concreto que RootCause ataca es ese: **nadie sabe responder, de un
vistazo, qué superficie tiene abierta su navegador ahora mismo.**

| Pregunta que una persona no puede responder hoy | Superficie que RootCause lee |
|---|---|
| ¿Qué extensiones pueden leer todas las páginas que visito, incluida la del banco? | `extensions` |
| ¿Tengo una sesión de correo viva en este equipo que alguien podría usar sin contraseña? | `mailSessions` |
| ¿Qué ejecutables entraron a mi disco por el navegador este mes, y desde dónde? | `downloads` |
| ¿A qué sitios les concedí la cámara o el micrófono y ya no recuerdo? | `sitePermissions` |
| ¿Cuántos identificadores de rastreo persistente llevo encima? | `cookies` |
| ¿Esta ventana de «entrar con Google» es real o la está dibujando la propia página? | `pageThreats` (Browser Guard) |

Y el problema de **fondo**, el que justifica el enfoque forense: cuando algo
malo ya ocurrió, no existe una foto anterior con la que comparar. RootCause
guarda un historial local de veredictos precisamente para que esa comparación
sea posible.

## A quién está dirigido

`Inferencia basada en el código y en la documentación de producto del repositorio.`

| Perfil | Uso principal |
|---|---|
| **Persona técnica que cuida su propio equipo** | Revisión periódica, veredicto de un vistazo, limpieza informada |
| **Analista o responsable de soporte** | Diagnóstico rápido de un equipo ajeno, con export forense que acompaña al ticket |
| **Periodista, activista o perfil de riesgo** | Comprobar que no hay extensiones con capacidad amplia ni sesiones abiertas |
| **Equipo pequeño sin MDM** | Foto reproducible del navegador de un puesto, sin instalar agentes ni enviar nada a un servidor |
| **Persona no técnica acompañada** | El panel explica cada hallazgo con lenguaje llano y recomendación concreta |

No está dirigido a: despliegue corporativo masivo (no hay consola central, y es
una decisión de diseño, no una carencia), ni a sustituir un EDR.

## Casos de uso principales

1. **Revisión de rutina.** Arrancar el panel, pulsar *Capturar ahora* en la
   extensión, leer el semáforo y los hallazgos.
2. **Diagnóstico tras un susto.** Alguien hizo clic donde no debía: mirar
   descargas ejecutables recientes, extensiones instaladas fuera de la tienda y
   sesiones de correo con cookies inseguras.
3. **Evidencia para un ticket o un informe.** Exportar el documento forense
   firmado con SHA-256 desde *Exportar* o `GET /api/export`.
4. **Vigilancia en tiempo real de ventanas falsas.** Activar Browser Guard y
   navegar: el icono de la extensión avisa si una página dibuja algo con forma
   de ventana del navegador que dice ser otro dominio.
5. **Comparación entre dos momentos.** El historial local guarda veredicto y
   hallazgos de cada captura; la pestaña *Historial* los muestra en orden.
6. **Ajuste de umbrales.** La pestaña *Configuración* permite mover los 15
   umbrales y reevaluar la captura actual sin volver a capturar.

## Funcionalidades principales

| Funcionalidad | Dónde vive | Estado |
|---|---|---|
| Lectura de 7 superficies del navegador | `extension/collectors.js` | Activo |
| Motor de reglas con 16 familias de hallazgo | `core/rule_engine.js` | Activo |
| Veredicto semáforo (normal / advertencia / crítico) y puntaje acumulado | `core/models.js` → `summarize()` | Activo |
| Panel local de 11 secciones | `web/` | Activo |
| Detección Browser-in-the-Browser y dominios *lookalike* | `core/page_guard_engine.js` | Activo, **desactivado por defecto** |
| Export forense JSON canónico con huella SHA-256 | `core/snapshot_json.js` | Activo |
| Historial local en JSON Lines con retención | `server/history_store.js` | Activo |
| Umbrales configurables desde el panel | `core/config.js` + `PUT /api/config` | Activo |
| Snapshot de demostración marcado como tal | `core/demo_snapshot.js` | Activo |
| Textos en español e inglés | `core/strings/es.js`, `core/strings/en.js` | `en.js` existe pero **el panel y el CLI importan solo `es.js`** — ver [15](15-risks-and-technical-debt.md) |

## Actores del sistema

No hay cuentas, ni roles, ni autenticación: es una herramienta de un solo
usuario en su propio equipo. Los «actores» son componentes, no personas con
permisos distintos.

| Actor | Qué hace | Privilegio |
|---|---|---|
| **Usuario** | Arranca el panel, activa o no Browser Guard, captura, lee, exporta, borra | Total sobre sus propios datos |
| **Extensión colectora** | Lee las APIs `chrome.*` y envía el snapshot al panel | El más alto del sistema: ve cookies, extensiones y descargas |
| **Content script de Browser Guard** | Observa estructura del DOM en mundo aislado | El más bajo: no sabe en qué dominio está y solo emite booleanos y geometría |
| **Service worker** | Pone el dominio real, valida, deduplica, persiste y envía | Intermedio; es el único que habla con la red (siempre a loopback) |
| **Panel local (servidor)** | Evalúa, persiste el historial y sirve el front | Lee y escribe en `~/.rootcause-web/` |
| **Panel local (navegador)** | Pinta la evidencia | Ninguno: solo `fetch` a su propio origen |

## Flujo general de funcionamiento

```mermaid
flowchart LR
    subgraph NAV["Navegador"]
        CS["Content script<br/>page_guard_content.js<br/><i>estructura, mundo aislado</i>"]
        SW["Service worker<br/>background.js + page_guard_background.js"]
        POP["Popup<br/>popup.html"]
    end

    subgraph EQUIPO["Equipo del usuario · 127.0.0.1"]
        SRV["Servidor Node<br/>server/server.js"]
        CORE["Motor de reglas<br/>core/rule_engine.js"]
        DISK[("~/.rootcause-web/<br/>history.jsonl · config.json")]
        WEB["Panel web<br/>web/app.js"]
    end

    CS -->|"descriptor sin texto"| SW
    POP -->|"capturar"| SW
    SW -->|"POST /api/snapshot"| SRV
    SRV --> CORE
    CORE -->|"veredicto + hallazgos"| SRV
    SRV --> DISK
    WEB -->|"GET /api/status"| SRV
    WEB -.->|"importa el MISMO motor"| CORE

    style CORE fill:#1f6feb,color:#fff
    style DISK fill:#3fb950,color:#fff
```

**Lectura del diagrama, en palabras.** El content script observa la *forma* de
las páginas y manda descriptores sin una línea de texto libre. El service worker
les añade el dato que la página no puede falsear —el dominio real de la pestaña—
y, cuando el usuario captura, junta todo con las demás superficies y lo envía por
HTTP a `127.0.0.1`. El servidor evalúa ese snapshot con el motor de reglas,
guarda el resultado en disco y lo sirve al panel. El detalle importante es la
flecha punteada: **el panel del navegador importa exactamente el mismo motor de
reglas que usa el servidor**, servido bajo `/core/`, de modo que el front no
puede desincronizarse del back.

## Entradas y salidas

**Entradas:**

| Entrada | Origen | Formato |
|---|---|---|
| Snapshot de la superficie del navegador | Extensión → `POST /api/snapshot` | JSON, esquema 2, máx. 12 MB |
| Snapshot de demostración | `core/demo_snapshot.js` | JSON generado en memoria |
| Umbrales del usuario | Panel → `PUT /api/config` | JSON de 15 claves numéricas |
| Descriptor de candidato | Content script → `chrome.runtime.sendMessage` | 7 claves declaradas, sin texto libre |
| Variable de entorno `ROOTCAUSE_WEB_HOME` | Entorno del proceso | Ruta de directorio |
| Argumentos de CLI | `node server/cli.js …` | `--port`, `--open`, `--no-demo`, `--check`, `--help`, `--version` |

**Salidas:**

| Salida | Destino | Formato |
|---|---|---|
| Veredicto y hallazgos | Panel web y `GET /api/status` | JSON |
| Historial de capturas | `~/.rootcause-web/history.jsonl` | JSON Lines |
| Documento forense | Descarga desde `GET /api/export` | JSON canónico + huella SHA-256 |
| Evaluación en consola | `node server/cli.js --check` | Texto con emoji de semáforo |
| Aviso de página sospechosa | Badge del icono, popup, `extension/warning.html` | Interfaz de la extensión |
| Notificación del sistema | `chrome.notifications`, solo si el usuario concede el permiso opcional | Notificación nativa |

## Componentes más importantes

| Componente | Archivo | Por qué es importante |
|---|---|---|
| **Motor de reglas** | `core/rule_engine.js` (642 líneas) | Es el producto. Todo lo demás lo alimenta o lo muestra |
| **Motor de Browser Guard** | `core/page_guard_engine.js` (1003 líneas) | El módulo más grande y el más delicado: decide si acusar a una página |
| **Modelos** | `core/models.js` | Define la *forma* del snapshot y del hallazgo: es el contrato entre las tres piezas |
| **Servidor** | `server/server.js` | Contiene las cuatro guardas de seguridad del panel |
| **Colectores** | `extension/collectors.js` | Único lugar del proyecto que toca `chrome.*` |
| **Panel** | `web/app.js` (855 líneas) | Sin framework ni bundler; importa el motor real |

## Tecnologías utilizadas

| Tecnología | Uso | Versión |
|---|---|---|
| **JavaScript ESM** | Todo el código | `"type": "module"` |
| **Node.js** | Servidor, CLI, scripts, tests | ≥ 20.11.0 (`engines`) |
| `node:http` | Servidor del panel | Biblioteca estándar |
| `node:test` | Suite de 160 tests | Biblioteca estándar |
| `node:zlib` | Codificador PNG de los iconos | Biblioteca estándar |
| **Web Crypto** (`crypto.subtle`) | Huella SHA-256 del export | Disponible en Node ≥ 20 y en el navegador |
| **Chrome Extension MV3** | Extensión colectora | `manifest_version: 3`, `minimum_chrome_version: 114` |
| **HTML + CSS + JS sin framework** | Panel y landing | Sin bundler, sin transpilación |

El razonamiento detrás de esta elección está en
[`../JAVASCRIPT_PARA_ROOTCAUSE.md`](../JAVASCRIPT_PARA_ROOTCAUSE.md).

## Dependencias

**Ninguna.** Literalmente:

```json
"dependencies": {},
"devDependencies": {}
```

No existe `package-lock.json` y `.gitignore` excluye `node_modules/`. El job
`local-only` de CI ejecuta `npm ls --all --json` y falla si el árbol de
dependencias no está vacío.

Verificable en cualquier momento:

```bash
node scripts/check-local-only.mjs
```

## Límites del sistema

Lo que este sistema **no puede** hacer, por diseño o por límite del navegador:

| Límite | Motivo |
|---|---|
| No enumera todos los sitios con un permiso concedido | `chrome.contentSettings` solo permite *preguntar por un origen*, no listar. Se pregunta por los orígenes conocidos (cookies + pestañas abiertas) |
| No mide el almacenamiento de orígenes sin pestaña abierta | No existe API que liste el almacenamiento de todos los orígenes |
| No lee el valor de ninguna cookie | Decisión de diseño: el valor *es* la credencial |
| No detecta phishing en general | Browser Guard detecta variantes concretas y las declara |
| No detecta una ventana falsa dibujada en `canvas` | Si el dominio está pintado, no se puede leer. Hay un fixture que lo demuestra: `test/fixtures/page-guard/canvas-no-detectable.html` |
| No bloquea nada | *Diagnóstico primero, intervención después* |
| No hay consola central ni despliegue en flota | No hay servidores, por diseño |

El catálogo exhaustivo, navegador por navegador y API por API, está en
[`../LIMITACIONES.md`](../LIMITACIONES.md) y
[`../ALCANCE_BROWSER_GUARD.md`](../ALCANCE_BROWSER_GUARD.md).

## Integraciones externas

**Ninguna en tiempo de ejecución.** No hay API de terceros, ni lista de
reputación, ni servicio de telemetría, ni CDN, ni fuente remota. Las únicas
integraciones son de desarrollo y publicación:

| Integración | Cuándo | Alcance |
|---|---|---|
| GitHub Actions | En `push`, `pull_request` y tags `v*` | CI, release y publicación de la landing |
| GitHub Pages | Al cambiar `landing/**` | Publica la página de producto |
| GitHub Releases | Al empujar un tag `v*` | Publica los ZIP y `SHA256SUMS.txt` |

Detalle en [09 · APIs e integraciones](09-apis-and-integrations.md).

## Estado general observado en el repositorio

| Indicador | Observación |
|---|---|
| Tests | 160 tests / 48 suites, todos en verde |
| Puertas de calidad | 3 scripts propios, todos en verde |
| Documentación previa | 21 documentos en `docs/` más `README`, `SECURITY` y `CHANGELOG` |
| Comentarios en el código | Cabecera explicativa en todos los archivos de `core/`, `server/`, `extension/`, `web/` y `scripts/` |
| Historia | 4 commits; el repositorio es joven pero está completo y coherente |
| Tags de versión | Ninguno en el clon local — `Requiere validación` en el remoto |
| Código muerto | Un único caso claro: `core/strings/en.js` no lo importa nadie. Ver [15](15-risks-and-technical-debt.md) |
| Deuda técnica | Baja. Los hallazgos son de acabado, no estructurales |

---

## El sistema explicado para una persona no técnica

Imagina tu navegador como una **casa muy transitada**. Con el tiempo se acumulan
cosas: llaves que diste a gente que ya no viene, ventanas que dejaste abiertas,
paquetes que alguien dejó en el recibidor y una libreta con tu nombre en la que
media ciudad ha ido apuntando cuándo entras y sales.

Nada de eso es necesariamente un robo. Pero **nadie ha hecho nunca el
inventario**.

RootCause Web Inspector es ese inventario. Enciendes una pequeña aplicación en
tu propio computador, ella mira la casa y te entrega un informe con un semáforo:

- 🟢 **Verde:** nada llamó la atención.
- 🟡 **Amarillo:** hay cosas que conviene mirar.
- 🔴 **Rojo:** hay algo que merece atención hoy.

Y debajo del semáforo, la lista de lo que encontró, **explicado en palabras
normales y con evidencia concreta**. No dice «riesgo alto detectado»: dice
*«hay una sesión de correo abierta cuyas cookies viajan sin cifrar»*, te explica
por qué eso importa y te dice qué hacer.

### Las tres promesas que hace, y por qué puedes comprobarlas

**Primera: nada sale de tu equipo.** No hay servidores, no hay cuenta, no hay
nube. El informe se queda en tu disco. Esto no es una frase de marketing: hay un
programa dentro del propio proyecto (`scripts/check-local-only.mjs`) cuyo único
trabajo es revisar el código y **negarse a publicar una versión** si alguien
metiera una conexión hacia afuera.

**Segunda: no toca nada.** RootCause mira e informa. No borra tus cookies, no
desinstala nada, no cierra tus sesiones. Las decisiones son tuyas.

**Tercera: no te miente cuando no puede ver.** Esta es la más importante. Si el
navegador no le deja mirar algo, el informe **lo dice** —«esta parte no se pudo
leer, y este es el motivo»— en vez de poner un cero que parecería tranquilizador.
Un diagnóstico incompleto que se presenta como completo es peor que no
diagnosticar.

### La función que hay que entender antes de encenderla

Existe una capacidad extra llamada **Browser Guard**. Sirve contra una estafa
muy concreta: hay páginas que **dibujan dentro de sí mismas algo idéntico a una
ventana del navegador**, con su barra de direcciones y su candado, para que
escribas ahí tu contraseña de Google o de tu banco. Como está *dibujada*, la
dirección que muestra es un dibujo: puede decir lo que quiera.

Browser Guard compara la forma de esa ventana con los patrones conocidos de esa
estafa y te avisa —fuera de la página, en el icono del navegador, para que la
propia página atacante no pueda tapar el aviso—.

Y hay que decir tres cosas con honestidad:

- **Viene apagada.** Es la única parte que mira la estructura de las páginas que
  visitas, así que se te explica qué analiza y qué nunca lee **antes** de que
  puedas encenderla.
- **Nunca lee lo que escribes**, ni el texto de la página, ni imágenes, ni
  capturas de pantalla. Mira formas: dónde está una ventana, qué tamaño tiene,
  si un campo es de tipo contraseña. El tipo, jamás el contenido.
- **Puede equivocarse en los dos sentidos.** Puede avisar de algo inofensivo, y
  puede no ver una estafa bien hecha. Por eso avisa, y no bloquea.

---

← [Índice](README.md) · Siguiente → [02 · Instalación y ejecución](02-installation-and-execution.md)
