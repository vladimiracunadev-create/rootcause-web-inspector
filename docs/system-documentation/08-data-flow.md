# 08 · Flujo de datos

← [Índice](README.md)

De dónde viene cada dato, cómo se valida, en qué se transforma, dónde acaba y
quién lo consume. Todos los ejemplos usan **datos ficticios**.

## Panorama

```mermaid
flowchart LR
    subgraph O["ORIGEN"]
        A1["chrome.cookies"]
        A2["chrome.management"]
        A3["chrome.downloads"]
        A4["chrome.contentSettings"]
        A5["navigator.storage<br/>(inyectado)"]
        A6["navigator / userAgentData"]
        A7["DOM de páginas<br/>(solo estructura)"]
    end

    subgraph V["VALIDACIÓN"]
        B1["colectores:<br/>{available, reason, items}"]
        B2["validateDescriptor()"]
        B3["normalizeSnapshot()"]
        B4["normalizePageThreatEvent()"]
        B5["resolveConfig()"]
    end

    subgraph T["TRANSFORMACIÓN"]
        C1["9 funciones de regla"]
        C2["scorePageGuardSignals()"]
        C3["summarize()"]
        C4["canonicalJson + SHA-256"]
    end

    subgraph P["PERSISTENCIA"]
        D1[("history.jsonl")]
        D2[("config.json")]
        D3[("chrome.storage.local")]
    end

    subgraph C["CONSUMO"]
        E1["Panel web"]
        E2["Popup + badge"]
        E3["warning.html"]
        E4["CLI --check"]
        E5["Export forense<br/><i>lo guarda el usuario</i>"]
    end

    A1 & A2 & A3 & A4 & A5 & A6 --> B1
    A7 --> B2
    B2 --> B4
    B4 --> D3
    D3 --> B1
    B1 --> B3
    B5 --> C1
    B3 --> C1
    C1 --> C2
    C1 --> C3
    C3 --> D1
    C3 --> E1 & E2 & E4
    C3 --> C4 --> E5
    D3 --> E2 & E3
    D2 --> B5

    style B3 fill:#1f6feb,color:#fff
    style C3 fill:#1f6feb,color:#fff
```

**Lectura del panorama.** Hay **dos puntos de estrangulamiento** deliberados, en
azul. `normalizeSnapshot()` es por donde pasa todo dato que entra al motor, y
`summarize()` es por donde sale todo veredicto. Nada rodea a ninguno de los dos.
Un tercero, menos visible, es `validateDescriptor()`: es el único punto por el
que un dato observado en una página ajena entra al sistema.

---

## Flujo 1 — Captura completa de la superficie

### Origen de los datos

| Superficie | API de origen | Qué se lee exactamente | Qué NO se lee |
|---|---|---|---|
| `cookies` | `chrome.cookies.getAll({})` | Dominio, nombre, ruta, `Secure`, `HttpOnly`, `SameSite`, sesión, caducidad | **El valor de la cookie** |
| `mailSessions` | *Derivada de cookies* | Proveedor, nº de cookies, cuántas seguras e inseguras, dominios | El contenido del correo, los asuntos, los remitentes |
| `extensions` | `chrome.management.getAll()` | Id, nombre, versión, activa, origen de instalación, permisos | Datos internos de la extensión |
| `downloads` | `chrome.downloads.search()` | Nombre, URL final, referrer, MIME, tamaño, fecha, si existe, peligro | El contenido del archivo |
| `sitePermissions` | `chrome.contentSettings.<perm>.get()` | Origen, permiso, estado | — |
| `storage` | `navigator.storage.estimate()` inyectado | Bytes usados, **número** de claves de `localStorage` | Ninguna clave, ningún valor |
| `browser` | `navigator`, `userAgentData`, `chrome.privacy` | Nombre, versión, plataforma, idioma, cookies habilitadas, DNT, cookies de terceros | — |
| `pageThreats` | `chrome.storage.local` | Eventos ya evaluados de Browser Guard | Páginas visitadas |

### Validación en origen

Cada colector envuelve su lectura y **declara el resultado**:

| Situación | Salida |
|---|---|
| API ausente | `{available:false, reason:'api-X-no-disponible', items:[]}` |
| API lanza | `{available:false, reason:'error-X: <mensaje>', items:[]}` |
| Éxito con límite | `{available:true, reason:'solo-…: <explicación>', items:[…]}` |
| Éxito completo | `{available:true, reason:'', items:[…]}` |

Ese `{available, reason, items}` es el contrato que sostiene la honestidad del
producto: **un cero nunca significa «todo limpio» si no fue posible mirar**.

### Transformaciones en el colector

| Transformación | Dónde | Efecto |
|---|---|---|
| `.github.com` → `github.com` | `clean()` | Quita el punto inicial de dominio de cookie |
| `expirationDate` (epoch s) → `expiresDays` | `collectCookies()` | Días desde ahora, mínimo 0 |
| Cookies → sesiones de correo | `collectMailSessions()` | Agrupación por dominio de proveedor |
| Marcado `isSelf` | `collectExtensions()` | Identifica al propio colector |
| Tope de 300 descargas | `collectDownloads()` | Acotación |
| Tope de 120 orígenes | `collectSitePermissions()` | Acotación |
| Deduplicación por origen | `collectStorage()` | Una medición por origen, no por pestaña |

### Transporte

```text
POST http://127.0.0.1:7317/api/snapshot
Content-Type: application/json
Origin: chrome-extension://<id>
```

Guardas que debe pasar, en orden: `Host` de loopback → `Origin` permitido →
cuerpo ≤ 12 MB → cuerpo parseable como JSON.

### Validación en destino — `normalizeSnapshot()`

| Campo | Tratamiento |
|---|---|
| `schema` | Debe ser entero; si no, `2` |
| `version`, `capturedAt`, `source` | Deben ser cadenas; si no, el default |
| `browser` | Se funde con el base — nunca falta una clave |
| Cada superficie | Si falta o `items` no es array → **no disponible**, no vacía |
| `available` | Exige `=== true` |
| `reason` | Truncado a 200 caracteres |
| `pageThreats.items` | Normalización estricta, evento a evento |

### Transformación — el motor

```text
snapshot normalizado + config resuelta
        ↓
  9 funciones de regla → findings[]
        ↓
  sort por severidad descendente
        ↓
  summarize() → {verdict, score}
```

### Almacenamiento

```text
toHistoryEntry(evaluation) → una línea en history.jsonl → enforceLimit(500)
```

Y en memoria: `state.evaluation` guarda la evaluación completa (incluido el
snapshot) hasta que llegue otra o se reinicie el proceso.

### Consumo

| Consumidor | Ruta | Qué recibe |
|---|---|---|
| Panel web | `GET /api/status` | Evaluación completa **con snapshot** |
| Panel web | `GET /api/history?limit=60` | Últimas 60 entradas |
| Popup | Respuesta del `POST` | `{verdict, score, findings}` — solo el recuento |
| CLI | `--check` | Impresión en consola |
| Export | `GET /api/export` | Documento canónico con huella |

### Dónde puede haber pérdidas o inconsistencias

| Punto | Riesgo | Mitigación existente |
|---|---|---|
| Colector con API ausente | La superficie no se lee | Se declara con motivo; `surface-unavailable` lo señala |
| Panel apagado al capturar | La captura se pierde entera | Mensaje accionable; el usuario reintenta |
| Cuerpo > 12 MB | Captura rechazada | `413` con `maxBytes` en la respuesta |
| Corte de energía durante `enforceLimit()` | Línea truncada | `readHistory()` la descarta |
| Reinicio del proceso Node | Se pierde `state.evaluation` | El historial en disco permanece; se recarga con la siguiente captura |
| `collectSitePermissions` con > 120 orígenes | Permisos no vistos | Declarado en `reason` |
| Almacenamiento sin pestaña abierta | Origen no medido | Declarado en `reason` |

---

## Flujo 2 — Detección de una página sospechosa

```mermaid
sequenceDiagram
    participant DOM as DOM de la página
    participant CS as content script
    participant SW as service worker
    participant ST as chrome.storage.local
    participant SN as snapshot

    DOM->>CS: MutationObserver dispara
    Note over CS: debounce 400 ms (120 ms tras clic de auth)
    CS->>CS: collectCandidates — máx. 400 nodos
    CS->>CS: describe(element)
    Note over CS: lee ≤ 240 car. de la franja superior<br/>SOLO para extraer hostnames.<br/>El texto muere en la función.
    CS->>CS: pick(descriptor, DESCRIPTOR_KEYS) — 7 claves
    CS->>SW: page-guard/report

    SW->>SW: ¿sender.id es esta extensión?
    SW->>SW: ¿sender.tab existe?
    SW->>SW: validateDescriptor — descarta lo desconocido
    SW->>SW: actualHost ← sender.tab.url
    SW->>SW: evaluatePageGuard

    alt level === 'none'
        SW-->>CS: {level:'none'} — nada se guarda
    else duplicado o throttled
        SW-->>CS: {level:'duplicate'|'throttled'}
    else evento válido
        SW->>ST: persistEvent (24 h, máx. 100)
        SW->>SW: badge en ESA pestaña
        SW-->>CS: {level:'warning'|'critical'}
    end

    Note over SN: en la siguiente captura...
    ST->>SN: collectPageThreats() → superficie pageThreats
```

### Qué sale del frame — el descriptor completo

Estas son **todas** las claves que cruzan la frontera. No hay más:

```json
{
  "candidateId": "pg-1a2b3c",
  "claimedHosts": ["accounts.google.com"],
  "counts":   { "sensitiveFields": 1, "candidateNodes": 1 },
  "detector": 1,
  "features": {
    "fixedOrAbsolute": true, "highZIndex": true, "centered": true,
    "popupLikeSize": true, "titleBarLike": true, "hostTextInHeader": true,
    "windowControls": true, "passwordField": true,
    "appearedAfterAuthAction": true
  },
  "geometry": {
    "width": 520, "height": 600, "top": 90, "left": 380,
    "viewportWidth": 1440, "viewportHeight": 900, "zIndex": 2147483000
  },
  "observedAt": "2026-08-27T10:00:00.000Z"
}
```

Booleanos, enteros acotados, hostnames y una marca de tiempo. **Ni una cadena de
texto libre.** La lista se declara en dos sitios —el content script y el motor—
y `check-page-guard-privacy.mjs` falla si divergen o si alguna clave tiene forma
de texto libre (`text`, `html`, `title`, `value`, `content`…).

### El dato que la página no aporta

`actualHost` **no está en el descriptor**. Lo pone el service worker desde
`sender.tab.url`. Una página no es una fuente fiable sobre su propia identidad.

### Datos personales tratados en este flujo

| Dato | ¿Sale del frame? | ¿Se persiste? | Retención |
|---|---|---|---|
| Geometría del overlay | Sí | Sí | 24 h |
| Rasgos booleanos | Sí | Solo como señales derivadas | 24 h |
| Hostnames visibles en la ventana | Sí, máx. 5 | Sí (`claimedHosts`) | 24 h |
| **Dominio real de la pestaña** | No — lo pone el SW | Sí (`actualHost`) | 24 h |
| Ruta, query string, fragmento | **No** | **No** | — |
| Título de la página | **No** | **No** | — |
| Texto de la página | **No** | **No** | — |
| Lo que el usuario escribe | **No** — no se lee | **No** | — |
| Identificador de pestaña | Solo en memoria | **No** | Vive lo que el service worker |

Los cuatro «No» de persistencia tienen test propio en
`test/page_guard_background.test.js`.

---

## Flujo 3 — Configuración de umbrales

```text
Panel: el usuario edita los inputs
   ↓ btn-save-config recorre [data-config] y construye {clave: Number(valor)}
PUT /api/config
   ↓ readBody → JSON
writeConfig(body)
   ↓ resolveConfig — descarta claves desconocidas y valores no numéricos
config.json (2 espacios de indentación)
   ↓
state.evaluation = evaluate(state.evaluation.snapshot, saved)
   ↓ REEVALÚA la captura actual sin volver a capturar
GET /api/status → el panel repinta con el nuevo veredicto
```

El detalle relevante: **la reevaluación es inmediata y no requiere una captura
nueva**. El snapshot ya está en memoria, así que mover un umbral y ver el efecto
es instantáneo. Hay un test que lo cubre: *«PUT /api/config guarda umbrales
validos y reevalua la captura»*.

Y la validación es por **allowlist**: `resolveConfig()` recorre las claves de
`DEFAULT_CONFIG`, no las del usuario. Test: *«PUT /api/config descarta valores
invalidos en vez de aceptarlos»*.

---

## Flujo 4 — Export forense

```text
GET /api/export
   ↓ ¿hay captura? si no → 409 no-snapshot
buildForensicExport(state.evaluation)
   ↓ construye el cuerpo: producto, versiones, veredicto, umbrales,
   ↓ navegador, hallazgos y resumen por superficie
canonicalJson(body)          claves ordenadas en profundidad
   ↓                          (los arrays NO se ordenan: su orden es dato)
sha256Hex(...)               crypto.subtle
   ↓
{...body, fingerprint, fingerprintAlgorithm:'sha256-canonical-json'}
   ↓ Content-Disposition: attachment; filename="rootcause-web-<marca>.json"
El usuario guarda el archivo donde quiera
```

### Qué contiene el documento

| Bloque | Contenido | Por qué está |
|---|---|---|
| Identificación | `product`, `productVersion`, `schema` | Saber qué lo generó |
| Tiempos | `generatedAt`, `capturedAt` | Distinguir cuándo se miró de cuándo se exportó |
| Veredicto | `verdict`, `light`, `score` | El resultado |
| **`thresholds`** | Los 15 umbrales usados | **Sin ellos, un hallazgo no es interpretable a futuro** |
| `browser` | Variables del navegador | Contexto |
| `findings` | Id, severidad, superficie, sujetos, evidencia | La evidencia |
| `surfaces` | Por superficie: disponible, recuento, motivo | Un cero solo se interpreta sabiendo si se pudo mirar |
| `fingerprint` | SHA-256 del cuerpo canónico | Detecta cualquier edición posterior |

### Verificación de integridad

```javascript
import { verifyForensicExport } from './core/snapshot_json.js';
import { readFile } from 'node:fs/promises';

const doc = JSON.parse(await readFile('rootcause-web-....json', 'utf8'));
console.error(await verifyForensicExport(doc)); // true si está intacto
```

Tres tests lo cubren: la huella verifica un documento intacto, detecta una
edición posterior, y un documento sin huella no se da por bueno.

**Contiene datos sensibles**: dominios, nombres de cookie y nombres de archivo
reales. Revísalo antes de adjuntarlo a nada.

---

## Flujo 5 — Historial

```text
Cada POST /api/snapshot
   ↓ toHistoryEntry(evaluation)   ← descarta el snapshot crudo
appendFile(history.jsonl, línea + '\n')
   ↓
enforceLimit(historyLimit)        ← conserva las últimas 500
   ↓
GET /api/history?limit=60
   ↓ readHistory: parsea, descarta líneas corruptas, invierte el orden
Panel → renderHistory()
```

**Reducción deliberada:** una captura completa puede rondar 1-2 MB; una entrada
de historial son unos pocos KB. El historial sirve para ver la evolución, no para
acumular indefinidamente cada cookie de cada día.

---

## Qué se envía a servicios externos

**Nada. Nunca.** No hay una sola petición saliente en tiempo de ejecución:

| Sumidero de red | Existe en el producto | Destino |
|---|---|---|
| `fetch` | Sí, **en dos sitios** | `background.js` → `http://127.0.0.1:<puerto>/api/snapshot`; `web/app.js` → rutas relativas del propio panel |
| `XMLHttpRequest` | **No** | Prohibido explícitamente por `check-local-only.mjs` |
| `WebSocket`, `EventSource`, `sendBeacon`, `importScripts` | **No** en el producto | — |
| Recursos remotos en HTML/CSS | **No** | Verificado en CI |

Y hay tres capas que lo sostienen:

1. **CSP de la extensión:** `connect-src http://127.0.0.1:* http://localhost:*`.
   Aunque alguien colara un `fetch` remoto, **el navegador lo bloquearía**.
2. **CSP del panel:** `default-src 'none'; connect-src 'self'`.
3. **CI:** `check-local-only.mjs` tumba el build ante una dependencia, un `fetch`
   remoto, un CDN en el HTML o una CSP abierta.

La política completa está en
[`../POLITICA_DE_PRIVACIDAD_LOCAL.md`](../POLITICA_DE_PRIVACIDAD_LOCAL.md).

## Qué se muestra al usuario

| Superficie de presentación | Datos mostrados | Cómo se pintan |
|---|---|---|
| Panel, resumen | Veredicto, puntaje, 7 métricas, hallazgos con evidencia | `textContent` |
| Panel, 10 pestañas de detalle | Tablas por superficie | `textContent` |
| Panel, historial | Fecha, veredicto, puntaje, nº de hallazgos, origen | `textContent` |
| Popup | Semáforo, último evento de la pestaña, recuento | `textContent` |
| Badge del icono | `OK` / `!` / `!!` con color | API del navegador |
| `warning.html` | Evidencia completa del evento, señales y límites | `textContent` |
| CLI `--check` | Veredicto, hallazgos y hasta 3 líneas de detalle | `process.stdout.write` |

---

## Resumen de datos personales

| Categoría | Ejemplos | Dónde se procesa | Dónde se guarda | Sale del equipo |
|---|---|---|---|---|
| Navegación indirecta | Dominios de cookies, orígenes con permisos | Motor | `history.jsonl` | **No** |
| Archivos locales | Nombres de descargas | Motor | `history.jsonl` | **No** |
| Software instalado | Nombres de extensiones | Motor | `history.jsonl` | **No** |
| Identidad de servicios | Proveedores de correo con sesión | Motor | `history.jsonl` | **No** |
| Sitios sospechosos | `actualHost`, `claimedHosts` | Service worker | `chrome.storage.local`, 24 h | **No** |
| Entorno | Navegador, versión, plataforma, idioma | Motor | `history.jsonl` | **No** |
| **Credenciales** | — | **No se procesan** | — | — |
| **Contenido** | — | **No se procesa** | — | — |

---

← [07 · Base de datos](07-database.md) · [Índice](README.md) · Siguiente → [09 · APIs e integraciones](09-apis-and-integrations.md)
