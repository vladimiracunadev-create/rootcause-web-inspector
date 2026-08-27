# 10 · Configuración

← [Índice](README.md)

> **Ningún valor de este documento es un secreto real.** No hay secretos en este
> producto: no hay cuentas, ni tokens, ni claves de API, ni cadenas de conexión.
> Ver [Secretos detectados](#secretos-detectados).

## Panorama

| Archivo | Ámbito | Quién lo edita | Versionado |
|---|---|---|---|
| `package.json` | Proyecto | Persona | Sí |
| `extension/manifest.json` | Extensión | Persona | Sí |
| `~/.rootcause-web/config.json` | Umbrales del usuario | El panel | **No** |
| `chrome.storage.local` | Ajustes de la extensión | El popup | No (vive en el navegador) |
| `.markdownlint-cli2.jsonc` | Linter de Markdown | Persona | Sí |
| `.gitattributes` / `.gitignore` | git | Persona | Sí |
| `.claude/launch.json` | Entorno de desarrollo | Persona | Sí |
| `.github/workflows/*.yml` | CI/CD | Persona | Sí |

---

## Variables de entorno

| Variable | Obligatoria | Por defecto | Efecto | Consecuencia de un valor incorrecto |
|---|---|---|---|---|
| `ROOTCAUSE_WEB_HOME` | **No** | `~/.rootcause-web` | Directorio de datos locales | Una ruta sin permisos de escritura hace fallar `ensureDataDir()` con `EACCES` y el `POST /api/snapshot` devuelve `500`. Una ruta nueva y válida arranca con historial vacío — **no se migra nada** |

Es la única del producto.

```bash
ROOTCAUSE_WEB_HOME=/ruta/a/mis-datos node server/cli.js
```

```powershell
$env:ROOTCAUSE_WEB_HOME = 'C:\ruta\a\mis-datos'; node server/cli.js
```

Implementación:

```javascript
export function dataDir() {
  const custom = process.env.ROOTCAUSE_WEB_HOME;
  return custom && custom.trim() ? resolve(custom) : join(homedir(), '.rootcause-web');
}
```

Una cadena vacía o solo espacios **cae al valor por defecto**: no rompe.

---

## `package.json`

| Campo | Valor | Consecuencia si es incorrecto |
|---|---|---|
| `name` | `rootcause-web-inspector` | — |
| `version` | `0.2.0` | **El release falla** si no coincide con el tag y con `manifest.json` |
| `type` | `module` | Sin esto, todos los `import` fallan |
| `private` | `true` | Impide una publicación accidental en npm |
| `license` | `Apache-2.0` | — |
| `engines.node` | `>=20.11.0` | Informativo; Node no lo impone sin `engine-strict` |
| `main` | `server/server.js` | — |
| `bin.rootcause-web` | `server/cli.js` | Nombre del ejecutable si se instala globalmente |
| `dependencies` | `{}` | **CI falla si deja de estar vacío** |
| `devDependencies` | `{}` | Ídem |

---

## `extension/manifest.json`

| Campo | Valor | Consecuencia si es incorrecto |
|---|---|---|
| `manifest_version` | `3` | Con `2`, Chrome moderno rechaza la extensión |
| `version` | `0.2.0` | **El release falla** si no coincide con el tag |
| `minimum_chrome_version` | `114` | Con un valor menor, podrían fallar APIs en tiempo de ejecución |
| `permissions` | 8 permisos | Uno de más rompe el mínimo privilegio; `check-page-guard-privacy.mjs` falla ante 5 permisos prohibidos |
| `optional_permissions` | `["notifications"]` | **CI falla** si `notifications` pasa a `permissions`, o si desaparece de aquí |
| `host_permissions` | loopback + `<all_urls>` | Sin `<all_urls>` no hay content script ni medición de almacenamiento |
| `content_scripts[0].world` | `ISOLATED` | **CI falla** con `MAIN`: el script vería y sería visible desde la página |
| `content_scripts[0].run_at` | `document_start` | **CI falla** con otro valor: se perdería el overlay que aparece pronto |
| `content_scripts[0].matches` | `http://*/*`, `https://*/*` | **CI falla** si se añade un esquema no HTTP |
| `content_scripts[0].exclude_matches` | `127.0.0.1`, `localhost` | **CI falla** si falta: RootCause se analizaría a sí misma |
| `content_security_policy.extension_pages` | `connect-src http://127.0.0.1:* http://localhost:*` | **CI falla** con cualquier destino no loopback |

Las líneas marcadas «CI falla» las comprueba
`scripts/check-page-guard-privacy.mjs` (bloque 11) y
`scripts/check-local-only.mjs` (bloque 4).

---

## `~/.rootcause-web/config.json` — los 15 umbrales

Editable desde la pestaña **Configuración** del panel, o por
`PUT /api/config`. Si el archivo no existe, se usan los defaults; si está
corrupto, también.

### Cookies

| Clave | Defecto | Unidad | Qué decide | Bajarlo | Subirlo |
|---|---|---|---|---|---|
| `cookieLongLivedDays` | `400` | días | Cookie longeva → `cookie-longlived` | Más advertencias; con `0` **todas** las cookies persistentes se marcan | Con un valor muy alto la regla deja de disparar |
| `cookieThirdPartyWarning` | `150` | cookies | `cookie-tracker` → advertencia | Amarillo casi permanente | La regla se queda en informativa |
| `cookieThirdPartyCritical` | `500` | cookies | `cookie-tracker` → crítico | Rojo por rastreo publicitario, que rara vez es una emergencia | Nunca llega a crítico |

> **Coherencia no forzada:** nada impide poner `Critical` por debajo de
> `Warning`. Si ocurre, la regla evalúa primero la condición de crítico, así que
> el umbral de advertencia queda inalcanzable. Ver
> [15 · Riesgos](15-risks-and-technical-debt.md).

### Descargas

| Clave | Defecto | Unidad | Qué decide | Bajarlo | Subirlo |
|---|---|---|---|---|---|
| `downloadWindowDays` | `30` | días | Ventana de observación | Se pierde de vista lo descargado hace más tiempo | Se acumulan descargas antiguas ya irrelevantes |
| `downloadExecutableCritical` | `5` | archivos | `download-executable` → crítico | Con `1`, cualquier instalador legítimo pone el semáforo en rojo | Un goteo de ejecutables no llega a crítico |

> `downloadWindowDays` existe **dos veces**: aquí (lo usa la regla del core) y en
> los ajustes de la extensión (lo usa `collectDownloads()` para pedir a la API).
> Son independientes. Si el de la extensión es menor que el del core, la regla
> mirará una ventana que el colector nunca llenó. Registrado en
> [15 · Riesgos](15-risks-and-technical-debt.md).

### Extensiones

| Clave | Defecto | Unidad | Qué decide | Bajarlo | Subirlo |
|---|---|---|---|---|---|
| `extensionRiskWarning` | `40` | 0-100 | Extensión riesgosa | Con `5`, casi cualquier extensión con `tabs` entra en la lista | Ninguna extensión aparece |
| `extensionRiskCritical` | `70` | 0-100 | Extensión crítica | Rojo permanente si se usa un bloqueador de anuncios (60/100 en la demo) | Nunca llega a crítico |

Referencia: en el snapshot de demostración, *Buscador de cupones* puntúa 80/100 y
*Bloqueador de anuncios* 60/100. Un bloqueador de anuncios legítimo necesita
`<all_urls>` + `webRequest`, y eso **es** capacidad amplia — la regla mide
capacidad, no intención.

### Almacenamiento e historial

| Clave | Defecto | Unidad | Qué decide | Consecuencia de moverlo |
|---|---|---|---|---|
| `storageHeavyMb` | `250` | MB | `storage-heavy-origin` | Con `1`, cualquier aplicación web aparece; con `100000`, ninguna |
| `historyLimit` | `500` | capturas | Retención | **`0` o negativo desactiva el recorte** y el archivo crece sin límite. Un valor bajo **borra** capturas antiguas en el siguiente recorte, de forma irreversible |

> `enforceLimit()` sale temprano si `limit <= 0`. Es la única clave cuyo valor
> «cero» tiene un significado especial y no obvio.

### Browser Guard

| Clave | Defecto | Unidad | Qué decide | Consecuencia de moverlo |
|---|---|---|---|---|
| `pageGuardWarningScore` | `50` | 0-100 | Evento → advertencia | Con `10`, cualquier modal centrado con un botón de cerrar se convierte en aviso |
| `pageGuardCriticalScore` | `80` | 0-100 | Evento → crítico | Con `20`, casi todo evento es crítico y el semáforo pierde significado |
| `pageGuardMinFamiliesWarning` | `2` | familias | Evidencia independiente mínima | **Con `1` se pierde la protección contra falsos positivos**: tres señales de `chrome-mimicry` bastarían |
| `pageGuardMinFamiliesCritical` | `3` | familias | Ídem para crítico | Con `1`, un puntaje alto de una sola familia produce crítico |
| `pageGuardRetentionHours` | `24` | horas | Caducidad del evento | Más horas = más rastro de sitios visitados en disco. **Sube la exposición de privacidad** |
| `pageGuardMaxEvents` | `100` | eventos | Tope conservado | El motor lo acota a 100 de todas formas (`PAGE_GUARD_LIMITS.maxEvents`) |

> **Los dos umbrales de familias son el control de calidad del detector.**
> Bajarlos a 1 elimina la defensa que impide que muchas señales del mismo tipo de
> observación se acumulen hasta parecer una prueba independiente. El panel lo
> explica en su propia etiqueta: *«Impide que un montón de señales del mismo tipo
> se acumulen hasta parecer una prueba.»*

### Validación de la configuración

```javascript
if (typeof value === 'number' && Number.isFinite(value) && value >= 0) out[key] = value;
```

| Valor enviado | Resultado |
|---|---|
| `"400"` (cadena) | **Descartado** — se mantiene el default |
| `-1` | Descartado |
| `NaN`, `Infinity` | Descartado |
| `null`, `undefined`, objeto, array | Descartado |
| Clave desconocida | **Descartada silenciosamente** |
| Número finito ≥ 0 | Aceptado |

`Requiere validación:` no se comprueba que los umbrales sean **coherentes entre
sí** (crítico > advertencia) ni que estén en el rango 0-100 donde tiene sentido.
Un `pageGuardWarningScore: 5000` se acepta y hace la regla inalcanzable. Sin
impacto de seguridad, pero es una carencia de usabilidad.

### Restaurar los valores por defecto

Botón *Restaurar* del panel, o:

```bash
curl -s -X PUT http://127.0.0.1:7317/api/config -H "Content-Type: application/json" -d '{}'
```

---

## Ajustes de la extensión (`chrome.storage.local`)

Editables desde el popup.

| Clave | Defecto | Rango | Consecuencia de un valor incorrecto |
|---|---|---|---|
| `port` | `7317` | 1-65535 (el input HTML lo acota) | Un puerto donde no está el panel produce el error *«El panel local no responde»* |
| `autoCapture` | `true` | booleano | Con `false` no hay alarma; solo capturas manuales |
| `intervalMinutes` | `30` | 1-1440 (input HTML) | `syncAlarm()` aplica `Math.max(1, …)`. Un valor muy bajo captura constantemente y gasta batería |
| `downloadWindowDays` | `30` | — | Ver la nota de duplicidad arriba |
| `pageGuardEnabled` | **`false`** | booleano | **El ajuste más importante del producto.** Ver abajo |
| `pageGuardNotifications` | `false` | booleano | Sin el permiso opcional concedido, no hace nada; la detección sigue avisando |
| `pageGuardTrustedHosts` | `[]` | máx. 100 hosts | Un host añadido aquí **silencia todos los avisos** sobre él y borra sus eventos previos |
| `pageGuardRetentionHours` | `24` | 1-720 | Acotado en `setPageGuardSettings()` |

### `pageGuardEnabled` — por qué arranca en `false`

```javascript
export const PAGE_GUARD_DEFAULTS = Object.freeze({
  pageGuardEnabled: false,
  …
});
```

El comentario del código lo explica: *«la proteccion analiza la estructura de las
paginas que visitas, asi que exige activacion informada del usuario. Una
herramienta que se auto-concede permisos no puede predicar consentimiento.»*

Con `false`:

- El content script sale sin instalar **ningún** observador.
- No se instalan escuchas de `tabs` ni `windows`.
- `collectPageThreats()` devuelve `available:false` con motivo, **no** una lista
  vacía.

Activarlo requiere: desplegar la explicación, marcar la casilla y confirmar en un
diálogo que enumera qué se analiza y qué nunca se lee.

### `pageGuardTrustedHosts` — el ajuste con más consecuencias

```javascript
const next = await setPageGuardSettings({
  pageGuardTrustedHosts: [...settings.pageGuardTrustedHosts, clean],
});
await removeEventsForHost(clean);
```

Añadir un host aquí hace dos cosas: silencia los avisos futuros **y borra los
eventos ya registrados** para ese dominio. Es irreversible desde la interfaz — el
popup ofrece añadir, no quitar. `Requiere validación` si esto se considera una
carencia; hoy la única forma de deshacerlo es reinstalar la extensión o editar el
almacenamiento a mano.

El popup pide confirmación explícita antes de hacerlo.

---

## Diferencias entre entornos

**No hay entornos.** No hay `NODE_ENV`, ni configuración por entorno, ni
*feature flags*, ni banderas de compilación. `Inferencia basada en el código:`
es coherente con un producto que se ejecuta únicamente en el equipo del usuario y
no tiene despliegue.

Las únicas diferencias observables:

| Diferencia | Desarrollo | Uso normal |
|---|---|---|
| Snapshot de demostración | Activo por defecto | Se recomienda `--no-demo` |
| Servidor de fixtures | `node scripts/serve-fixtures.mjs` | No se usa |
| Directorio de datos | Redirigido a temporal en los tests | `~/.rootcause-web` |

## Banderas de funcionalidad

Solo hay una, y no está en un archivo de configuración sino en el
almacenamiento del usuario: `pageGuardEnabled`. Todo lo demás siempre está
activo.

---

## Configuraciones sensibles

| Configuración | Por qué es sensible | Recomendación |
|---|---|---|
| `HOST` en `cli.js` | **No es configurable, y no debe serlo.** Cambiarlo a `0.0.0.0` publicaría la evidencia en la red local | No tocar. `check-local-only.mjs` falla si se intenta |
| `pageGuardRetentionHours` | Más horas = más rastro de sitios visitados en disco | Mantener bajo; 24 h es un compromiso razonable |
| `pageGuardTrustedHosts` | Silencia avisos de forma permanente | Añadir solo dominios propios o verificados |
| `historyLimit` | Con `0` el historial crece indefinidamente con dominios reales | Mantener un límite finito |
| `ROOTCAUSE_WEB_HOME` | Apuntarlo a una carpeta sincronizada con la nube **exportaría la evidencia** | Mantenerlo local |
| CSP de `manifest.json` | Es lo que hace cumplir «cero telemetría» | No ampliar `connect-src` |

---

## Secretos detectados

**Ninguno.**

Dos búsquedas ejecutadas durante este análisis. Sobre el árbol de trabajo:

```bash
grep -rniE "(api[_-]?key|secret|password|passwd|token|bearer|private[_-]?key|BEGIN [A-Z ]*PRIVATE KEY)" --include="*.js" --include="*.mjs" --include="*.json" --include="*.yml" --include="*.html" .
```

Y sobre el historial completo de git, incluidos los blobs ya sustituidos:

```bash
git log --all -p | grep -niE "(api[_-]?key\s*[:=]|secret\s*[:=]|password\s*[:=]|BEGIN [A-Z ]*PRIVATE KEY|ghp_[A-Za-z0-9]{20})"
```

La segunda no devolvió ninguna coincidencia salvo dos líneas de
`countSensitiveFields()` (`const password = element.querySelectorAll(…)`), que es
un recuento de elementos del DOM.

Las coincidencias de la primera búsqueda, todas benignas:

| Coincidencia | Dónde | Qué es |
|---|---|---|
| `GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}` | `.github/workflows/release-web.yml` | Referencia al token efímero que GitHub inyecta en el runner. **No es un secreto en el repositorio** |
| `id-token: write` | `.github/workflows/deploy-landing.yml` | Permiso OIDC para GitHub Pages |
| `PASSWORD_SELECTOR = 'input[type="password" i]'` | `page_guard_content.js` | Un selector CSS |
| `passwordField`, `otpField`, `paymentField` | Código de Browser Guard | Nombres de rasgo booleano |
| `dev_token` | `core/demo_snapshot.js` | **Nombre** de una cookie ficticia de `localhost`, sin valor |
| `type="password"` en los fixtures | `test/fixtures/page-guard/*.html` | Campos `readonly` de simulaciones que no aceptan credenciales |
| `?usuario=vlad#token` | `test/page_guard_background.test.js` | URL ficticia usada **precisamente para comprobar que la ruta, el query string y el fragmento NO se persisten** |
| Menciones a «token» en la landing | `landing/index.html`, `landing/privacidad.html` | Texto que declara una limitación conocida: hoy no hay token compartido entre la extensión y el panel. Ver [11 · Seguridad](11-security.md) |

Y hay dos garantías estructurales:

1. **No se recogen valores de cookie**, que serían las credenciales reales.
   Verificado leyendo `collectCookies()`: `c.value` no aparece.
2. **`.gitignore` excluye** `.rootcause-web/`, `*.snapshot.json`,
   `*.forense.json`, `history.jsonl`, `*.pem` y `*.crx`.

`Requiere validación:` las búsquedas anteriores son por patrón, no una
herramienta especializada de escaneo de secretos (`gitleaks`, `detect-secrets`).
El repositorio tiene 4 commits, así que la superficie histórica es mínima y las
dos búsquedas la cubren entera, pero un escaneo con firma de entropía sigue
siendo la comprobación de referencia si el proyecto se audita formalmente.

---

← [09 · APIs e integraciones](09-apis-and-integrations.md) · [Índice](README.md) · Siguiente → [11 · Seguridad](11-security.md)
