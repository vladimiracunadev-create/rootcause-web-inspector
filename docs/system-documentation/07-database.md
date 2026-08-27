# 07 · Base de datos y persistencia

← [Índice](README.md)

## No hay base de datos, y es deliberado

**RootCause Web Inspector no usa ningún motor de base de datos.** No hay
PostgreSQL, MySQL, SQLite, MongoDB ni ORM. No hay migraciones, esquemas SQL,
procedimientos almacenados, vistas, índices ni triggers.

Verificable:

```bash
grep -riE "sqlite|postgres|mysql|mongo|prisma|sequelize|knex|typeorm" --include=*.js --include=*.json .
```

No devuelve ninguna coincidencia en código de producto.

**El motivo está escrito en la cabecera de `server/history_store.js`:**

> Formato: JSON Lines (una captura por linea). Elegido a proposito frente a
> SQLite: sin dependencias nativas, apendable sin reescribir el archivo, y
> legible con cualquier editor si un dia hay que auditar la evidencia a mano.

Tres razones, y las tres se sostienen:

1. **Cero dependencias.** SQLite en Node exige un módulo nativo, y eso rompe el
   claim central del repositorio.
2. **Apendable.** Añadir una captura es un `appendFile`, no una reescritura.
3. **Auditable a mano.** La evidencia forense tiene que poder leerse con un
   editor de texto dentro de cinco años, sin la herramienta que la produjo.

## Mecanismo de persistencia real

Hay **dos almacenes**, en dos lugares distintos, con dueños distintos:

```mermaid
flowchart TB
    subgraph FS["Sistema de archivos — dueño: el proceso Node"]
        H["~/.rootcause-web/history.jsonl<br/><i>JSON Lines · apendable</i>"]
        C["~/.rootcause-web/config.json<br/><i>JSON · 15 umbrales</i>"]
    end
    subgraph BR["Navegador — dueño: la extensión"]
        S["chrome.storage.local<br/><i>clave-valor</i>"]
    end
    subgraph MEM["Memoria — se pierde al reiniciar"]
        E["state.evaluation<br/><i>última captura evaluada</i>"]
        M["memory (page_guard_background)<br/><i>correlación por pestaña</i>"]
    end

    SRV["server/server.js"] --> H
    SRV --> C
    SRV --> E
    EXT["extensión"] --> S
    EXT --> M

    style H fill:#3fb950,color:#fff
    style S fill:#3fb950,color:#fff
```

**Lectura del diagrama.** Los dos almacenes persistentes no se comunican entre
sí. El archivo `history.jsonl` no sabe nada de `chrome.storage.local` y
viceversa; el único puente es el snapshot que viaja por HTTP en el momento de
capturar. Borrar uno no borra el otro, y eso importa a la hora de limpiar un
equipo: ver la sección [Borrado](#borrado-y-derecho-al-olvido).

## Almacén 1 — `~/.rootcause-web/`

### Ubicación y configuración

| Aspecto | Detalle |
|---|---|
| Ruta por defecto | `join(homedir(), '.rootcause-web')` |
| Configurable con | `ROOTCAUSE_WEB_HOME` |
| Definida en | `server/paths.js` → `dataDir()` |
| Creación | `ensureDataDir()` con `mkdirSync(dir, {recursive:true})` — idempotente |
| Versionado | **Nunca.** `.gitignore` excluye `.rootcause-web/`, `history.jsonl`, `*.snapshot.json` y `*.forense.json` |

La razón de vivir en `HOME` y no en el proyecto está comentada en `paths.js`:
*«para que un `git add .` distraido no publique jamas los dominios y las cookies
de nadie»*.

### Archivo `history.jsonl`

| Aspecto | Detalle |
|---|---|
| Formato | JSON Lines — un objeto JSON por línea, terminada en `\n` |
| Codificación | UTF-8 |
| Escritura | `appendFile()` en `appendHistory()` |
| Lectura | `readFile()` completo + `split('\n')` en `readHistory()` |
| Orden en disco | Cronológico ascendente (append) |
| Orden al leer | **Descendente** — `entries.reverse()` |
| Retención | `historyLimit`, por defecto **500** capturas |
| Recorte | `enforceLimit()` conserva las últimas N líneas |
| Tolerancia a corrupción | Una línea que no parsea **se descarta**; el resto sigue siendo válido |
| Borrado | `clearHistory()` escribe cadena vacía |

### Diccionario de datos — `HistoryEntry`

Una línea de `history.jsonl`:

| Campo | Tipo | Nulo | Descripción | Origen |
|---|---|---|---|---|
| `id` | `string` | No | `<epoch de capturedAt>-<verdict>`. Clave lógica, **no garantiza unicidad** | `toHistoryEntry()` |
| `capturedAt` | `string` ISO 8601 | No | Cuándo se tomó la captura | `snapshot.capturedAt` |
| `source` | `string` | No | `extension` · `demo` · `unknown` | `snapshot.source` |
| `verdict` | `string` | No | `normal` · `warning` · `critical` | `summarize()` |
| `score` | `number` | No | Puntaje acumulado | `summarize()` |
| `browser` | `string` | No | Nombre del navegador, o `'unknown'` | `snapshot.browser.name` |
| `findings` | `Finding[]` | No | Hallazgos completos con su evidencia | `evaluate()` |
| `surfaces` | `object` | No | Por superficie: `{available, count, reason}` | `summarizeSurfaces()` |

**Lo que NO se guarda:** el snapshot crudo. Ni la lista de cookies, ni la de
descargas, ni la de extensiones. Solo el veredicto, los hallazgos y el recuento
por superficie. Está blindado por el test *«toHistoryEntry guarda veredicto y
hallazgos, no el snapshot crudo»*.

> **Nota sobre datos sensibles.** Los hallazgos **sí** contienen dominios,
> nombres de cookie y nombres de archivo, dentro de `subjects` y `evidence`. Es
> evidencia real de un equipo real. Por eso el directorio vive fuera del
> repositorio y está en `.gitignore`. Nunca se debe compartir `history.jsonl` sin
> revisarlo.

Ejemplo de una línea (**datos ficticios**):

```json
{"id":"1756200000000-warning","capturedAt":"2026-08-27T10:00:00.000Z","source":"extension","verdict":"warning","score":30,"browser":"Chromium","findings":[{"id":"cookie-longlived","severity":"warning","surface":"cookies","subjects":["ejemplo.test"],"evidence":{"count":2,"thresholdDays":400,"maxDays":730,"sample":["ejemplo.test · 730 d"]}}],"surfaces":{"cookies":{"available":true,"count":12,"reason":""},"pageThreats":{"available":false,"count":0,"reason":"browser-guard-desactivado-por-el-usuario"}}}
```

### Archivo `config.json`

| Aspecto | Detalle |
|---|---|
| Formato | JSON con indentación de 2 espacios y salto final |
| Escritura | `writeConfig()`, tras pasar por `resolveConfig()` |
| Lectura | `readConfig()` |
| Creación | Solo si el usuario guarda umbrales en el panel |
| Si no existe | Se usan los defaults |
| Si está corrupto | Se cae a los defaults **sin romper el panel** |
| Claves | Exactamente las 15 de `DEFAULT_CONFIG` — cualquier otra se descarta |

Diccionario completo de las 15 claves en
[05 · Referencia técnica](05-technical-reference.md#coreconfigjs--default_config-15-claves)
y sus consecuencias en [10 · Configuración](10-configuration.md).

Ejemplo (**valores por defecto**):

```json
{
  "cookieLongLivedDays": 400,
  "cookieThirdPartyWarning": 150,
  "cookieThirdPartyCritical": 500,
  "downloadWindowDays": 30,
  "downloadExecutableCritical": 5,
  "extensionRiskWarning": 40,
  "extensionRiskCritical": 70,
  "storageHeavyMb": 250,
  "historyLimit": 500,
  "pageGuardWarningScore": 50,
  "pageGuardCriticalScore": 80,
  "pageGuardMinFamiliesWarning": 2,
  "pageGuardMinFamiliesCritical": 3,
  "pageGuardRetentionHours": 24,
  "pageGuardMaxEvents": 100
}
```

## Almacén 2 — `chrome.storage.local`

Dueño: la extensión. Vive dentro del perfil del navegador y se borra al
desinstalarla.

### Diccionario de claves

| Clave | Tipo | Por defecto | Escrita por | Contenido |
|---|---|---|---|---|
| `port` | `number` | `7317` | `setSettings()` | Puerto del panel local |
| `autoCapture` | `boolean` | `true` | `setSettings()` | ¿Captura periódica activa? |
| `intervalMinutes` | `number` | `30` | `setSettings()` | Intervalo de la alarma |
| `downloadWindowDays` | `number` | `30` | `setSettings()` | Ventana pasada a `collectDownloads()` |
| `lastCapture` | `object` | — | `captureAndSend()` | `{at, verdict, findings}` |
| `lastError` | `object\|null` | `null` | `fail()` | `{at, message}` |
| `pageGuardEnabled` | `boolean` | **`false`** | `setPageGuardSettings()` | Interruptor de Browser Guard |
| `pageGuardNotifications` | `boolean` | `false` | `setPageGuardSettings()` | Notificaciones del sistema |
| `pageGuardTrustedHosts` | `string[]` | `[]` | `trustHost()` | Máximo **100** hosts normalizados |
| `pageGuardRetentionHours` | `number` | `24` | `setPageGuardSettings()` | Acotado entre 1 y 720 |
| `pageGuardMaxEvents` | `number` | `100` | — | Tope de eventos |
| `pageGuardEvents` | `PageThreatEvent[]` | `[]` | `persistEvent()` | Evidencia de Browser Guard |

### Diccionario de datos — `PageThreatEvent`

| Campo | Tipo | Restricción | Origen |
|---|---|---|---|
| `eventId` | `string` | ≤ 64 car., `/^[a-z0-9][a-z0-9._-]*$/i`, o id de respaldo | `candidateId` o `fallbackId()` |
| `observedAt` | `string` | ISO 8601 válido, cadena ≤ 40 car. | Content script |
| `kind` | `string` | Solo `browser-in-browser-suspected` o `phishing-lookalike-domain` | Motor |
| `actualHost` | `string` | Hostname normalizado, ≤ 253 car. | **`sender.tab.url`** |
| `claimedHosts` | `string[]` | Máximo **5**, normalizados | Franja superior del overlay |
| `signals` | `string[]` | Solo las 8 conocidas, orden estable | Motor |
| `families` | `string[]` | Derivado de `signals` | Motor |
| `score` | `number` | 0-100, **siempre recalculado** | Motor |
| `confidence` | `string` | `low` · `medium` · `high` | Motor |
| `level` | `string` | `none` · `warning` · `critical` | Motor |
| `recommendation` | `string` | Constante `do-not-enter-credentials` | Motor |
| `imitatedGroup` | `string\|null` | Id de un grupo protegido existente | Motor |
| `detector` | `number` | 0-1000 | Content script |
| `geometry` | `object` | 7 enteros acotados a ±100 000 px | Content script |
| `counts` | `object` | 2 enteros acotados a 999 | Content script |

**Lo que NO contiene, y hay tests que lo comprueban:**

| No contiene | Test que lo blinda |
|---|---|
| Rutas, query strings ni fragmentos de URL | *«no se guarda la ruta, ni el query string, ni el fragmento»* |
| Identificadores de pestaña | *«no se guarda ningun identificador de pestaña»* |
| Texto de la página, HTML, títulos | *«los eventos de Browser Guard no llevan contenido de pagina»* |
| Valores de campos de formulario | Impuesto por `check-page-guard-privacy.mjs` |

### Reglas de integridad y retención

| Regla | Implementación |
|---|---|
| Tope de eventos | `slice(0, min(100, pageGuardMaxEvents))` en `persistEvent()` |
| Caducidad | `prunePageThreatEvents()` en cada escritura **y en cada lectura** |
| Deduplicación | Por `dedupeKey()` — tipo + host + hosts declarados + señales |
| Revalidación al leer | `readEvents()` pasa cada evento por `normalizePageThreatEvent()` |
| Al confiar en un host | `removeEventsForHost()` borra sus eventos previos |

La revalidación al leer es la garantía más fuerte del almacén: aunque alguien
editase `chrome.storage.local` a mano, todo lo que sale de `readEvents()` está
normalizado y con el puntaje recalculado.

## Relación entre datos y módulos

| Dato | Lo produce | Lo persiste | Lo consume |
|---|---|---|---|
| `Snapshot` | `extension/collectors.js` | Nadie (transitorio) | `core/rule_engine.js` |
| `Finding` | `core/rule_engine.js` | `history.jsonl` | `web/app.js`, `server/cli.js`, export |
| `HistoryEntry` | `server/history_store.js` | `history.jsonl` | `web/app.js` (`renderHistory`) |
| Configuración | `web/app.js` → `PUT /api/config` | `config.json` | `core/rule_engine.js`, `web/app.js` |
| `PageThreatEvent` | `core/page_guard_engine.js` | `chrome.storage.local` | `collectPageThreats()`, popup, `warning.html`, panel |
| Ajustes de la extensión | `popup.js` | `chrome.storage.local` | `background.js`, `page_guard_background.js` |
| Export forense | `core/snapshot_json.js` | Lo guarda el usuario donde quiera | Herramientas externas, el propio verificador |

## Transacciones y concurrencia

**No hay transacciones**, y la concurrencia real es baja:

| Situación | Comportamiento | Riesgo |
|---|---|---|
| Dos `POST /api/snapshot` simultáneos | Node es monohilo; los `await` se intercalan | Un `appendFile` podría intercalarse con el recorte. Improbable: las capturas son manuales o cada 30 min |
| Dos instancias del panel con el mismo `ROOTCAUSE_WEB_HOME` | Escriben en el mismo archivo | `Requiere validación`. No hay bloqueo de archivo. Ver [15](15-risks-and-technical-debt.md) |
| `enforceLimit()` durante un corte de energía | Reescritura no atómica | Podría dejar el archivo a medias. `readHistory()` sobrevive descartando la línea rota |
| `chrome.storage.local` desde varias pestañas | Lo serializa el propio navegador | Bajo |

## Respaldo y recuperación

**No hay política de respaldo automática.** `No documentado en el repositorio.`

Respaldo manual del historial y la configuración:

```bash
cp -r ~/.rootcause-web ~/rootcause-web-backup-$(date +%Y%m%d)
```

En PowerShell:

```powershell
Copy-Item -Recurse "$env:USERPROFILE\.rootcause-web" "$env:USERPROFILE\rootcause-web-backup"
```

Recuperación: restaurar la carpeta. No hace falta nada más — no hay esquema que
migrar ni índices que reconstruir.

**Respaldo del almacén de la extensión:** no hay mecanismo de exportación de
`chrome.storage.local` en el producto. `Requiere validación` si esto se considera
necesario; hoy la evidencia de Browser Guard que importa acaba en el snapshot y,
por tanto, en el historial.

El **export forense** (`GET /api/export`) es el mecanismo pensado para conservar
evidencia a largo plazo: es autocontenido, canónico y verificable con
`verifyForensicExport()`.

## Migraciones

No hay sistema de migraciones. Lo que hay es **versionado de esquema con
degradación explícita**:

| Versión | Superficies | Comportamiento al leer una captura antigua |
|---|---|---|
| `SCHEMA_VERSION_INITIAL = 1` | 6 (`SURFACES_SCHEMA_1`) | Se acepta; `pageThreats` se marca `no-disponible-en-esquema-1` |
| `SCHEMA_VERSION = 2` | 7 | Actual |

El panel refuerza la distinción en `renderPageThreats()`: una captura del esquema
1 **no falló**, es que la superficie no existía todavía. Test:
*«declara que pageThreats no existia en ese esquema, no que fallara»*.

Para futuras versiones del esquema, el patrón está establecido: subir
`SCHEMA_VERSION`, añadir la superficie a `SURFACES`, y añadir la rama de
compatibilidad en `normalizeSnapshot()`.

## Datos sensibles

| Dato | Dónde acaba | Sensibilidad | Mitigación |
|---|---|---|---|
| Dominios de cookies | `findings.subjects`, `evidence.sample` → `history.jsonl` | **Alta** — revela sitios visitados | Fuera del repo, en `.gitignore` |
| Nombres de cookie | `evidence.sample` | Media | Ídem |
| **Valores de cookie** | **En ningún sitio** | — | No se recogen jamás |
| Nombres de archivo descargados | `findings.subjects` | **Alta** | Ídem |
| Orígenes con permisos de sensor | `evidence.detail` | Alta | Ídem |
| Nombres de extensiones instaladas | `findings.subjects` | Media | Ídem |
| Proveedores de correo con sesión | `findings.subjects` | Alta | Solo el proveedor, nunca el contenido |
| `actualHost` de un evento de Guard | `chrome.storage.local` | **Alta** — es un sitio visitado | Retención 24 h, tope 100, sin ruta |
| Rutas, títulos, texto de página | **En ningún sitio** | — | Verificado en CI |

Regla operativa: **`~/.rootcause-web/` y un export forense son evidencia
privada.** Revísalos antes de adjuntarlos a un ticket.

## Borrado y derecho al olvido

Al haber dos almacenes independientes, un borrado completo son **tres**
acciones:

| Qué borra | Cómo | Alcance |
|---|---|---|
| Historial local | Botón *Borrar historial* del panel, o `DELETE /api/history` | `history.jsonl` |
| Historial + configuración | `rm -rf ~/.rootcause-web` | Todo el almacén de disco |
| Evidencia de Browser Guard | Botón *🗑 Borrar* del popup, o mensaje `page-guard/clear` | `pageGuardEvents` |
| Todo lo de la extensión | Desinstalarla desde `chrome://extensions` | `chrome.storage.local` completo |

Ambos borrados del panel piden **confirmación explícita** (`window.confirm`) y no
se pueden deshacer.

---

← [06 · Explicación profunda del código](06-deep-code-explanation.md) · [Índice](README.md) · Siguiente → [08 · Flujo de datos](08-data-flow.md)
