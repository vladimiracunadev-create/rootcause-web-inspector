# 03 · Arquitectura

← [Índice](README.md)

> Complementa a [`../ARCHITECTURE.md`](../ARCHITECTURE.md), que explica la
> separación en tres piezas desde el punto de vista de producto. Este documento
> añade el detalle estructural: capas, patrones, flujos síncronos y asíncronos,
> manejo de estado y errores, y siete diagramas.

## Estilo arquitectónico

**Arquitectura en tres piezas con un núcleo puro compartido**, comunicadas por
un único canal HTTP local.

No es cliente-servidor clásico (el «servidor» vive en el mismo equipo que el
cliente y no es alcanzable desde fuera), ni microservicios, ni monolito. La
mejor descripción es: **pipeline de recolección → evaluación → presentación, con
el evaluador aislado como función pura**.

Cuatro decisiones estructurales lo definen:

| Decisión | Consecuencia arquitectónica |
|---|---|
| **El motor de reglas no toca red, disco ni `chrome.*`** | Se puede probar entero con `node --test`, sin navegador y sin servidor. 160 tests lo aprovechan |
| **Cada pieza tiene un nivel de privilegio distinto** | Un fallo en la de menor privilegio (content script) no compromete a las demás |
| **El panel importa el motor real, servido bajo `/core/`** | El front no puede desincronizarse del back: no hay una copia de la tabla de hallazgos en JavaScript de cliente |
| **Cero dependencias** | La superficie de suministro es el propio repositorio. Nada transitivo que auditar |

## Capas del sistema

```mermaid
flowchart TB
    L1["① RECOLECCIÓN — máximo privilegio<br/>extension/ · lee las APIs chrome.*"]
    L3["③ PERSISTENCIA Y TRANSPORTE — privilegio de disco<br/>server/ · HTTP, 4 guardas, historial"]
    L2["② NÚCLEO — cero privilegio, función pura<br/>core/ · 16 reglas, sin red ni disco"]
    L4["④ PRESENTACIÓN — sin privilegio<br/>web/ y las páginas de la extensión"]

    L1 -->|"snapshot JSON · POST 127.0.0.1"| L3
    L3 -->|"evaluate(snapshot, config)"| L2
    L2 -->|"veredicto + hallazgos"| L3
    L3 -->|"GET /api/status"| L4
    L4 -.->|"import directo de /core/"| L2
    L1 -.->|"copia generada del motor"| L2

    style L2 fill:#0d3868,color:#fff
    style L1 fill:#f6f8fa
    style L3 fill:#f6f8fa
    style L4 fill:#f6f8fa
```

**Qué archivo vive en cada capa:**

| Capa | Archivos |
|---|---|
| ① Recolección | `collectors.js` · `background.js` · `page_guard_background.js` · `page_guard_content.js` |
| ② Núcleo | `models.js` · `config.js` · `rule_engine.js` · `page_guard_engine.js` · `snapshot_json.js` · `demo_snapshot.js` · `strings/` |
| ③ Persistencia y transporte | `server.js` · `cli.js` · `history_store.js` · `paths.js` |
| ④ Presentación | `web/app.js` · `popup.js` · `warning.js` |

**Responsabilidad de cada capa:**

| Capa | Responsabilidad única | Lo que tiene prohibido |
|---|---|---|
| **① Recolección** | Leer la superficie del navegador y emitirla con la forma del contrato | Interpretar, puntuar o decidir severidades. El core recalcula todo |
| **② Núcleo** | Convertir un snapshot en un veredicto con hallazgos | Tocar red, disco, reloj propio o `chrome.*` |
| **③ Persistencia y transporte** | Servir HTTP, aplicar las guardas, persistir el historial | Contener reglas de negocio |
| **④ Presentación** | Pintar evidencia con `textContent` | Calcular veredictos por su cuenta o usar `innerHTML` con datos del snapshot |

## Dependencias entre componentes

```mermaid
flowchart LR
    models["core/models.js"]
    pge["core/page_guard_engine.js"]
    config["core/config.js"]
    rules["core/rule_engine.js"]
    strings["core/strings/es.js"]
    demo["core/demo_snapshot.js"]
    sjson["core/snapshot_json.js"]

    paths["server/paths.js"]
    hstore["server/history_store.js"]
    server["server/server.js"]
    cli["server/cli.js"]

    app["web/app.js"]

    pge --> models
    pge --> config
    models --> sjson
    config --> rules
    models --> rules
    pge --> rules

    paths --> hstore
    config --> hstore
    sjson --> hstore

    rules --> server
    demo --> server
    sjson --> server
    models --> server
    paths --> server
    hstore --> server

    server --> cli
    rules --> cli
    demo --> cli
    models --> cli
    strings --> cli

    strings --> app
    rules --> app
    models --> app
    pge --> app

    style pge fill:#1f6feb,color:#fff
    style models fill:#1f6feb,color:#fff
```

**Lectura del grafo.** Las flechas van *de la dependencia al dependiente* («A es
importado por B»). Tres observaciones que importan:

1. **`core/page_guard_engine.js` no importa nada.** Es deliberado y está escrito
   en su cabecera: una extensión cargada desde `extension/` no puede importar
   fuera de su raíz, así que el motor tiene que poder copiarse tal cual.
2. **`core/models.js` y `core/config.js` son el centro de gravedad.** Cambiar la
   forma de un snapshot toca todo lo demás.
3. **No hay ciclos.** `config.js` importa de `page_guard_engine.js` y reexporta
   sus tablas, de modo que el resto del sistema tiene un único punto de entrada
   a la configuración sin que nadie tenga que saber en qué archivo vive cada
   tabla.

## Patrones de diseño identificados

| Patrón | Dónde | Qué resuelve |
|---|---|---|
| **Pipeline de reglas** | `RULES` en `rule_engine.js` es un array de funciones que se recorre en `evaluate()` | Añadir una regla es añadir una función al array, no tocar el evaluador |
| **Núcleo puro / cáscara imperativa** *(functional core, imperative shell)* | `core/` es puro; `server/` y `extension/` hacen la E/S | Testabilidad total del núcleo |
| **Normalización defensiva en la frontera** | `normalizeSnapshot()`, `normalizePageThreatEvent()`, `validateDescriptor()`, `resolveConfig()` | Nada de fuera entra sin acotarse. Un emisor manipulado no puede apagar hallazgos |
| **Recálculo desde la fuente** | `rulePageThreats()` y `renderPageThreats()` recalculan el puntaje con `scorePageGuardSignals()` | El puntaje que llega en el mensaje es una sugerencia, no un dato |
| **Ids neutrales al idioma + tabla de textos** | `core/strings/` traduce ids como `cookie-insecure` | Un export forense es comparable entre equipos e idiomas |
| **Fuente canónica y copia generada** | `core/page_guard_engine.js` → `extension/page_guard_engine.js` vía `sync-page-guard.mjs` | Dos copias que un día divergirían; CI lo impide |
| **Familias de evidencia** | `PAGE_GUARD_FAMILIES` + `WEAK_FAMILIES` | Impide que muchas señales del *mismo* tipo se acumulen hasta parecer prueba independiente |
| **Degradación explícita** | `{available, reason, items}` en cada superficie | Distinguir «no hay nada» de «no puedo mirar» |
| **Deduplicación por forma, no por tiempo** | `dedupeKey()` omite la marca de tiempo a propósito | Una página que redibuja su overlay 20 veces por minuto no genera 20 avisos |
| **Inyección de reloj** | `demoSnapshot(now)`, `prunePageThreatEvents(…, now)` | Tests deterministas sin *mocks* de `Date` |
| **Guardas en cadena con orden significativo** | `handle()` en `server.js` | Host antes que Origin; invertirlo abriría un agujero |

## Principios de ingeniería aplicados

| Principio | Evidencia concreta en el repositorio |
|---|---|
| **El claim se comprueba, no se promete** | `check-local-only.mjs` y `check-page-guard-privacy.mjs` tumban el build |
| **Mínimo privilegio** | `notifications` es permiso *opcional*; el manifiesto no pide `webRequest`, `proxy` ni `debugger` |
| **Honestidad por defecto** | Superficie apagada → `available: false` con motivo, nunca lista vacía |
| **Consentimiento informado** | Browser Guard arranca en `false` y exige confirmación tras leer qué analiza |
| **La herramienta se audita a sí misma** | El colector se incluye en la lista de extensiones con su puntaje real (`isSelf`) |
| **Reproducibilidad de los binarios versionados** | Iconos y capturas se generan desde código y CI compara |
| **Compatibilidad hacia atrás honesta** | `SCHEMA_VERSION_INITIAL` existe para que una captura vieja se explique en vez de romperse |

## Flujo entre interfaz, lógica, datos e integraciones

```mermaid
sequenceDiagram
    actor U as Usuario
    participant P as Popup
    participant SW as Service worker
    participant C as collectors.js
    participant S as server.js
    participant R as rule_engine.js
    participant D as history.jsonl
    participant W as Panel web

    U->>P: pulsa «Capturar ahora»
    P->>SW: sendMessage({type:'capture'})
    SW->>C: captureSnapshot({downloadWindowDays})
    C->>C: collectCookies()
    C->>C: knownOrigins(cookies)
    par superficies en paralelo
        C->>C: collectExtensions()
        C->>C: collectDownloads()
        C->>C: collectSitePermissions(origins)
        C->>C: collectStorage()
        C->>C: collectBrowser()
        C->>C: collectPageThreats()
    end
    C-->>SW: snapshot (esquema 2)
    SW->>S: POST /api/snapshot
    S->>S: hostIsLoopback + originIsAllowed
    S->>S: readBody (máx. 12 MB)
    S->>R: evaluate(body, config)
    R->>R: normalizeSnapshot
    R->>R: 9 funciones de regla
    R-->>S: {verdict, score, findings, snapshot, config}
    S->>D: appendHistory(toHistoryEntry(...))
    S-->>SW: 201 {verdict, score, findings}
    SW->>P: pinta badge y semáforo
    U->>W: abre / recarga el panel
    W->>S: GET /api/status
    S-->>W: evaluación completa
    W->>W: render() — todo con textContent
```

**Lectura de la secuencia.** El detalle que merece atención es el bloque `par`:
las cookies se recogen **primero y en serie**, porque `knownOrigins()` las
necesita para saber por qué orígenes preguntar en `collectSitePermissions()`.
Las seis superficies restantes se recogen **en paralelo** con `Promise.all`. Es
la única concurrencia real del producto, y está donde tiene que estar: seis
llamadas a APIs del navegador que no dependen entre sí.

El segundo detalle: la evaluación ocurre **en el servidor**, no en la extensión.
La extensión no decide severidades. Envía observaciones.

## Secuencia de Browser Guard

```mermaid
sequenceDiagram
    participant PG as Página web
    participant CS as content script
    participant SW as page_guard_background.js
    participant E as page_guard_engine.js
    participant ST as chrome.storage.local

    Note over CS: document_start, mundo ISOLATED
    CS->>SW: {type:'page-guard/enabled'}
    SW-->>CS: {enabled:false}
    Note over CS: sale sin instalar ningún observador

    Note over CS: ... el usuario activa la protección ...

    CS->>SW: {type:'page-guard/enabled'}
    SW-->>CS: {enabled:true}
    CS->>CS: MutationObserver + debounce 400 ms
    PG-->>CS: aparece un overlay flotante
    CS->>CS: collectCandidates → describe()
    CS->>CS: pick(descriptor, DESCRIPTOR_KEYS)
    CS->>SW: {type:'page-guard/report', descriptor}
    SW->>SW: sender.id === chrome.runtime.id ?
    SW->>SW: validateDescriptor(descriptor)
    SW->>SW: actualHost ← sender.tab.url (NO del mensaje)
    SW->>E: evaluatePageGuard({...descriptor, actualHost})
    E->>E: señales → scorePageGuardSignals
    E-->>SW: evento o null
    SW->>SW: dedupeKey + freno de tormenta (3/min/pestaña)
    SW->>ST: persistEvent (retención 24 h, máx. 100)
    SW->>SW: badge en ESA pestaña + notificación opcional
    SW-->>CS: {enabled:true, accepted:true, level}
```

**Lectura de la secuencia.** Hay tres momentos donde la arquitectura pone
deliberadamente una barrera:

1. **La primera pregunta.** El content script pregunta *antes* de mirar nada. Si
   la protección está apagada, ese frame no instala un solo observador. La
   privacidad no depende de filtrar después: depende de no mirar.
2. **`actualHost` desde `sender.tab.url`.** La página nunca declara su propia
   identidad. Confiar en el origen que una página afirma sobre sí misma sería
   confiar en el sospechoso. Hay un test que lo blinda: *«la pagina NO puede
   declarar su propio origen»*.
3. **El aviso nunca se dibuja dentro de la página.** Va al badge, al popup y a
   `warning.html`, todas superficies que la página atacante no controla.

## Diagrama de componentes

```mermaid
flowchart LR
    EXT["extension/ — 15 archivos<br/>manifest · background · collectors<br/>page_guard_* · popup · warning · icons"]
    CORE["core/ — 8 archivos, cero E/S<br/>models · config · rule_engine<br/>page_guard_engine · snapshot_json<br/>demo_snapshot · strings"]
    SER["server/ — 4 archivos<br/>server · cli · history_store · paths"]
    WEB["web/ — 4 archivos<br/>index.html (11 secciones) · app.js<br/>styles.css · favicon"]
    SCR["scripts/ — 10 archivos<br/>3 puertas de calidad<br/>4 generadores · fixtures · ci-local"]

    PG["core/page_guard_engine.js<br/><b>FUENTE CANÓNICA</b>"]
    PE["extension/page_guard_engine.js<br/><i>COPIA GENERADA</i>"]

    EXT -->|"HTTP loopback"| SER
    SER --> CORE
    WEB -->|"import de /core/"| CORE
    PG ==>|"sync-page-guard.mjs"| PE
    SCR -.->|"--check en CI:<br/>git diff --exit-code"| PE
    PG -.- CORE
    PE -.- EXT

    style PG fill:#1f6feb,color:#fff
    style PE fill:#6e7681,color:#fff
```

**Lectura del diagrama.** La flecha gruesa entre los dos
`page_guard_engine.js` es la parte no obvia de esta arquitectura: el mismo motor
existe **físicamente dos veces**, una como fuente en `core/` y otra como copia
generada dentro de `extension/`. La duplicación no es descuido; es la respuesta a
una restricción dura de MV3 — una extensión no puede importar módulos fuera de su
propia raíz. Lo que la hace segura es que un script la regenera y CI compara con
`git diff --exit-code`: una copia editada a mano tumba el build antes de que el
panel y la advertencia del navegador puedan contradecirse.

## Diagrama de flujo principal — evaluar un snapshot

```mermaid
flowchart TD
    A["evaluate(rawSnapshot, userConfig)"] --> B["normalizeSnapshot(raw)"]
    B --> C{"¿superficie presente<br/>y con items[]?"}
    C -->|no| D["available:false<br/>+ motivo declarado"]
    C -->|sí| E["available según el emisor<br/>+ normalización estricta si aplica"]
    D --> F["resolveConfig(userConfig)"]
    E --> F
    F --> G["recorrer RULES[]"]
    G --> H["ruleCookies · ruleMailSessions<br/>ruleExtensions · ruleDownloads<br/>ruleSitePermissions · ruleStorage<br/>rulePageThreats · ruleBrowserSurface<br/>ruleSurfaceAvailability"]
    H --> I["findings.sort(severidad desc)"]
    I --> J["summarize(findings)"]
    J --> K{"¿algún crítico?"}
    K -->|sí| L["verdict = critical"]
    K -->|no| M{"¿alguna advertencia?"}
    M -->|sí| N["verdict = warning"]
    M -->|no| O["verdict = normal"]
    L --> P["score = Σ pesos<br/>info 0 · warning 10 · critical 30"]
    N --> P
    O --> P
    P --> Q["{verdict, score, findings,<br/>snapshot, config}"]
```

**Lectura del flujo.** Dos reglas de negocio quedan explícitas aquí:

- **El veredicto es el máximo, no la media.** Un solo crítico manda, por muchos
  informativos que haya. Se implementa en `summarize()`.
- **El puntaje es acumulativo y sirve para comparar el mismo equipo consigo
  mismo**, no para comparar equipos distintos. Está escrito así en el JSDoc de
  `summarize()`.

La rama de la izquierda es igual de importante: una superficie ausente **no** se
trata como vacía. Hay un test que lo blinda: *«una superficie ausente NO se
trata como vacia: normalizar no puede apagar reglas»*.

## Diagrama de despliegue

```mermaid
flowchart TB
    subgraph EQ["Equipo del usuario — todo ocurre aquí"]
        subgraph NAV["Proceso del navegador"]
            EXTP["Extensión MV3<br/>service worker + content scripts"]
        end
        subgraph NODE["Proceso Node.js"]
            SRVP["server/cli.js → server.js<br/>bind 127.0.0.1:7317"]
        end
        subgraph FS["Sistema de archivos"]
            HOME[("~/.rootcause-web/<br/>history.jsonl<br/>config.json")]
            CST[("chrome.storage.local<br/>ajustes + pageGuardEvents")]
        end
        EXTP -->|"HTTP loopback"| SRVP
        SRVP --> HOME
        EXTP --> CST
    end

    subgraph GH["GitHub — solo desarrollo y distribución"]
        CI["Actions: ci.yml<br/>release-web.yml<br/>deploy-landing.yml"]
        REL["Releases: 2 ZIP + SHA256SUMS"]
        PAG["Pages: landing/"]
    end

    GH -.->|"el usuario descarga<br/>una vez"| EQ

    style EQ fill:#0d3868,color:#fff
```

**Lectura del despliegue.** No hay servidor de aplicación, ni contenedor, ni
base de datos, ni entorno de *staging*. La línea punteada hacia GitHub es la
única que cruza el equipo, y solo ocurre **una vez, en la descarga**, iniciada
por el usuario. En tiempo de ejecución no hay ninguna flecha saliente.

## Diagrama entidad-relación

No hay base de datos relacional. Lo que sí hay es un **modelo de datos con
relaciones bien definidas** entre entidades que viven en JSON. Se documenta como
ER porque es la forma más clara de ver esas relaciones:

```mermaid
erDiagram
    SNAPSHOT ||--|| BROWSER : "tiene"
    SNAPSHOT ||--o{ SURFACE : "declara 7"
    SURFACE ||--o{ COOKIE : "cookies"
    SURFACE ||--o{ MAIL_SESSION : "mailSessions"
    SURFACE ||--o{ EXTENSION : "extensions"
    SURFACE ||--o{ DOWNLOAD : "downloads"
    SURFACE ||--o{ SITE_PERMISSION : "sitePermissions"
    SURFACE ||--o{ STORAGE_ORIGIN : "storage"
    SURFACE ||--o{ PAGE_THREAT : "pageThreats"
    EVALUATION ||--|| SNAPSHOT : "evalúa"
    EVALUATION ||--o{ FINDING : "produce"
    EVALUATION ||--|| CONFIG : "usa"
    HISTORY_ENTRY ||--o{ FINDING : "conserva"
    FORENSIC_EXPORT ||--|| EVALUATION : "serializa"
    PAGE_THREAT ||--o{ SIGNAL : "activa"
    SIGNAL }o--|| FAMILY : "pertenece a"

    SNAPSHOT {
        int schema "2"
        string version
        string capturedAt "ISO 8601"
        string source "extension|demo|unknown"
    }
    SURFACE {
        bool available "PK lógica del contrato"
        string reason "máx. 200 caracteres"
        array items
    }
    FINDING {
        string id "neutral al idioma"
        string severity "info|warning|critical"
        string surface
        array subjects
        object evidence
    }
    PAGE_THREAT {
        string eventId
        string observedAt
        string kind
        string actualHost "desde sender.tab.url"
        array claimedHosts "máx. 5"
        int score "0-100, recalculado"
    }
    FORENSIC_EXPORT {
        string fingerprint "SHA-256 del JSON canónico"
        string fingerprintAlgorithm
    }
```

**Lectura del ER.** La relación clave es `EVALUATION → FINDING`: un hallazgo no
existe fuera de una evaluación, y una evaluación siempre lleva la configuración
con la que se hizo. Por eso el export forense incluye `thresholds`: sin saber
contra qué número se juzgó, un hallazgo no es interpretable dentro de un año.

El diccionario de datos completo, campo por campo, está en
[07 · Base de datos](07-database.md).

## Procesos síncronos y asíncronos

| Proceso | Naturaleza | Detalle |
|---|---|---|
| `evaluate()` y todo `core/` | **Síncrono** | Sin `await` en ninguna regla. Un snapshot entra, un veredicto sale |
| Colecta de cookies | Asíncrono, **en serie** | Debe terminar antes: `knownOrigins()` depende de ella |
| Las 6 superficies restantes | Asíncrono, **en paralelo** | `Promise.all` en `captureSnapshot()` |
| `collectSitePermissions()` | Asíncrono, **en serie interna** | Bucle anidado de hasta 120 orígenes × 4 permisos |
| Servidor HTTP | Asíncrono por petición | `createHttpServer(async (req,res) => …)` |
| Lectura del cuerpo | Asíncrono con **tope duro** | `for await (const chunk of req)` con corte a 12 MB |
| Historial | Asíncrono, `node:fs/promises` | `appendFile` + recorte posterior |
| Auto-captura | Temporizado | `chrome.alarms`, por defecto cada 30 min |
| Barrido del content script | Temporizado con *debounce* | 400 ms normal, 120 ms tras una acción de autenticación |
| Captura tras un crítico de Browser Guard | *Debounce* de 4 s | `scheduleCapture()` en `background.js` |
| Huella SHA-256 | Asíncrono | `crypto.subtle.digest` es una promesa por API |

## Manejo de estado

No hay gestor de estado, ni store, ni base de datos en memoria compartida. Hay
**cuatro estados independientes** y ninguno es la fuente de verdad de otro:

| Estado | Dónde vive | Vida | Qué pasa si se pierde |
|---|---|---|---|
| Última evaluación | `state.evaluation` en `createServer()` | Mientras corre el proceso Node | Se pierde el «ahora»; el historial en disco permanece |
| Historial y umbrales | `~/.rootcause-web/` | Permanente hasta que el usuario borre | Se pierde la comparación histórica |
| Ajustes y eventos de la extensión | `chrome.storage.local` | Hasta desinstalar la extensión | Browser Guard vuelve a `false`; se pierden los eventos |
| Correlación por pestaña | `memory` en `page_guard_background.js` | Lo que vive el service worker | Nada crítico: hay respaldo por dominio en `pageGuardState()` |

La decisión más interesante está comentada en el código: **el estado indexado por
pestaña no se persiste nunca**, porque un id de pestaña es un identificador de
sesión de navegación y guardarlo en disco convertiría el historial de amenazas en
un historial de navegación.

## Manejo de errores

La estrategia es uniforme y se puede resumir en una frase: **degradar con motivo
declarado, nunca fallar en silencio ni tumbar el proceso.**

| Situación | Comportamiento | Dónde |
|---|---|---|
| Una API `chrome.*` no existe o lanza | `{available:false, reason:'api-…-no-disponible'}` | Cada colector |
| El panel local no responde | Mensaje accionable al usuario: *«Arrancalo con "npm start"»* | `captureAndSend()` |
| Cuerpo HTTP no es JSON | `400 {error:'invalid-json'}` | `readBody()` |
| Cuerpo mayor de 12 MB | `413` y `req.destroy()` | `readBody()` |
| Excepción no controlada en una ruta | `500 {error:'internal-error', detail}` | `createServer()` |
| Línea corrupta en `history.jsonl` | Se descarta esa línea; el resto sigue siendo evidencia válida | `readHistory()` |
| `config.json` corrupto | Se cae a `DEFAULT_CONFIG` | `readConfig()` |
| Puerto ocupado | Mensaje con la alternativa concreta y `exit 1` | `server.on('error')` en `cli.js` |
| Sin navegador para `--open` | Se ignora: el panel sigue levantado y la URL ya se imprimió | `openBrowser()` |
| Service worker dormido al reportar | El aviso se pierde sin reintentos | `report()` en el content script |
| Contexto de extensión invalidado | `teardown()`: deja de observar | `report()` |
| Id de hallazgo desconocido en el panel | `findingText()` degrada devolviendo el propio id | `core/strings/es.js` |

Ningún `catch` del proyecto está vacío sin comentario: todos explican por qué se
ignora la excepción. Es una convención visible y consistente.

## Autenticación y autorización

**No existen, y es correcto que no existan.** No hay cuentas, roles, sesiones,
tokens ni contraseñas. El modelo de confianza es distinto: *quien puede ejecutar
procesos en este equipo ya tiene acceso a estos datos por otras vías*.

Lo que sí hay es **control de acceso a la API local**, que cumple otra función:
impedir que una página web cualquiera abierta en el navegador hable con el panel.

| Control | Implementación | Ataque que corta |
|---|---|---|
| Bind a loopback | `HOST = '127.0.0.1'` no configurable | Acceso desde la red local |
| Validación de `Host` | `hostIsLoopback()` | **DNS rebinding** |
| Allowlist de `Origin` | `originIsAllowed()` | Que un sitio web lea la evidencia o inyecte un snapshot falso |
| CSP `default-src 'none'` | `securityHeaders()` | Carga de recursos externos en el panel |
| Bloqueo de *path traversal* | `serveStatic()` compara la ruta resuelta | Servir archivos fuera de `web/` y `core/` |

Detalle completo en [11 · Seguridad](11-security.md).

## Persistencia y caché

**Persistencia:** dos almacenes de archivos planos, cubiertos en
[07 · Base de datos](07-database.md).

**Caché:** ninguna. Al contrario — todas las respuestas del servidor llevan
`Cache-Control: no-store`, incluidos los estáticos. Es deliberado: una
herramienta forense que sirve evidencia cacheada mostraría un estado que ya no
es el actual.

## Procesos en segundo plano

| Proceso | Disparador | Frecuencia | Se puede desactivar |
|---|---|---|---|
| Auto-captura | `chrome.alarms` (`rootcause-auto-capture`) | `intervalMinutes`, por defecto 30, mínimo 1 | Sí, `autoCapture` en el popup |
| Barrido del DOM | `MutationObserver` + clic en acción de autenticación + `visibilitychange` | Con *debounce*, y con tope de 40 informes por frame | Sí — apagando Browser Guard no se instala |
| Captura tras crítico | Evento crítico de Browser Guard | *Debounce* de 4 s | Ligado a Browser Guard |
| Recorte del historial | Tras cada `appendHistory()` | Cada captura | No, pero el límite es configurable |
| Caducidad de eventos | En cada lectura de eventos | Continuo | No; la retención es configurable (1 h a 30 días) |

El barrido del DOM tiene un presupuesto de trabajo explícito, escrito en la
constante `LIMITS` del content script — máximo 400 nodos por pasada, 8
candidatos, 60 raíces en cola, 6 informes por minuto y 40 en total. El
razonamiento está en el propio código: *«un detector que congela la pestaña es
un detector que el usuario apaga»*.

---

← [02 · Instalación y ejecución](02-installation-and-execution.md) · [Índice](README.md) · Siguiente → [04 · Mapa del código](04-code-map.md)
