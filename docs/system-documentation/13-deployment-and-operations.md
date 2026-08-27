# 13 · Despliegue y operación

← [Índice](README.md)

> El checklist paso a paso para publicar una versión, con el comando de
> verificación de cada paso, es [`../RELEASE_CHECKLIST.md`](../RELEASE_CHECKLIST.md).
> El detalle de los workflows está en [`../CI_GITHUB.md`](../CI_GITHUB.md).
> Este documento aporta el análisis operativo completo.

## Qué significa «desplegar» en este producto

**No hay servidor que desplegar.** No hay contenedor, ni base de datos, ni
entorno de *staging*, ni infraestructura que administrar. Lo que se «despliega»
es un ZIP que el usuario descarga y ejecuta en su propio equipo.

Consecuencia operativa importante: **no hay rollback centralizado**. Si una
versión sale mal, no se revierte un despliegue: se publica una versión
corregida y cada usuario actualiza cuando quiere.

## Entornos

| Entorno | Existe | Dónde |
|---|---|---|
| Desarrollo | Sí | El equipo del desarrollador |
| CI | Sí | GitHub Actions, `ubuntu-latest` |
| *Staging* | **No** | — |
| Producción | Sí, en un sentido literal | El equipo de cada usuario |
| Landing | Sí | GitHub Pages |

## Proceso de construcción

No hay compilación. Lo que se construye son **tres artefactos generados desde
código**, y los tres se versionan y se verifican:

| Artefacto | Generador | Verificación en CI |
|---|---|---|
| `extension/page_guard_engine.js` | `node scripts/sync-page-guard.mjs` | Regenerar + `git diff --exit-code` |
| `extension/icons/*.png` | `node scripts/make-icons.mjs` | Regenerar + `git diff --exit-code` |
| `docs/img/*.png` | `node scripts/make-screenshots.mjs` | **No corre en CI** — necesita Chromium |

> El patrón es el mismo en los tres casos y merece señalarse: *se versiona el
> resultado, pero se produce desde código*. Un binario en un repositorio de
> seguridad que nadie sabe de dónde salió vale lo mismo que un rumor.

## Empaquetado

### En CI, en cada push (job `extension`)

```bash
VERSION=$(node -p "require('./package.json').version")
mkdir -p dist
cd extension
zip -r "../dist/rootcause-web-extension-${VERSION}.zip" . -x '*.DS_Store'
cd ..
sha256sum dist/*.zip
```

Se sube como artefacto de CI con retención de 7 días y
`if-no-files-found: error` — un paso que no produce el artefacto falla en vez de
pasar en verde.

### En un release (workflow `release-web.yml`)

Dos ZIP:

| Artefacto | Contenido | Cómo se usa |
|---|---|---|
| `rootcause-web-extension-<v>.zip` | Toda la carpeta `extension/` | Descomprimir y cargar sin empaquetar en `chrome://extensions` |
| `rootcause-web-panel-<v>.zip` | `core/`, `server/`, `web/`, `scripts/`, `package.json`, `README.md`, `LICENSE`, `SECURITY.md` | Descomprimir y `node server/cli.js` |
| `SHA256SUMS.txt` | Hashes de los dos ZIP | Verificación de integridad |

> El ZIP del panel incluye `core/` y `web/` porque el servidor los necesita: sin
> `core/` no hay motor y sin `web/` no hay panel. Es la razón por la que copiar
> solo `server/` no funciona.

## CI/CD

### `ci.yml` — 4 jobs

| Job | Contenido | Matriz |
|---|---|---|
| `quality` | `check-syntax` · `node --test` · Browser Guard aislado · `cli --check` · **humo HTTP real** | Node **20, 22, 24** |
| `local-only` | `check-local-only.mjs` + `npm ls --all --json` vacío | Node 22 |
| `page-guard` | `check-page-guard-privacy.mjs` + motor regenerado sin diferencias | Node 22 |
| `extension` | Iconos regenerados sin diferencias + empaquetado + `sha256sum` | Node 22 |

Todos con `timeout-minutes: 10`, `permissions: contents: read` y `concurrency`
con cancelación del run anterior.

El humo HTTP del job `quality` es más exigente de lo habitual:

```bash
node server/cli.js --port 7399 &
SERVER_PID=$!
for i in $(seq 1 30); do
  if curl -sf http://127.0.0.1:7399/api/health > /dev/null; then break; fi
  sleep 0.5
done
curl -sf http://127.0.0.1:7399/api/health | tee /dev/stderr | grep -q rootcause-web-inspector
curl -sf http://127.0.0.1:7399/ | grep -q "RootCause Web Inspector"
kill $SERVER_PID
```

Espera hasta 15 segundos en bucle, comprueba la API **y** que la portada
contenga el nombre del producto. No solo que el proceso arranque: que responda
lo que debe.

### `release-web.yml` — al empujar un tag `v*`

Las **cinco puertas corren antes de empaquetar**. Un tag no puede publicar un
artefacto que no pasó el claim «solo local» ni la frontera de privacidad.

Y la verificación de coherencia de versión, que es la que evita el error clásico
de publicar con el manifiesto desactualizado:

```bash
TAG="${GITHUB_REF_NAME#v}"
PKG=$(node -p "require('./package.json').version")
EXT=$(node -p "require('./extension/manifest.json').version")
test "$TAG" = "$PKG" || (echo "El tag no coincide con package.json" && exit 1)
test "$TAG" = "$EXT" || (echo "El tag no coincide con extension/manifest.json" && exit 1)
```

Las notas del release se generan en el propio workflow, con la tabla de
artefactos, la puesta en marcha y las dos garantías verificables.

### `deploy-landing.yml`

Se dispara solo cuando cambia `landing/**` o el propio workflow. Publica la
carpeta `landing/` en GitHub Pages con `concurrency: group: pages` y
`cancel-in-progress: false` — una publicación no se cancela a mitad.

### Réplica local de CI

```bash
./scripts/ci-local.sh
```

```powershell
.\scripts\ci-local.ps1
```

Ambos replican el job `quality` paso a paso e imprimen `CI local: TODO VERDE` al
terminar.

## Publicar una versión

Procedimiento completo, derivado de `release-web.yml` y de
[`../RELEASE_CHECKLIST.md`](../RELEASE_CHECKLIST.md):

1. Actualizar la versión en **los dos** sitios: `package.json` y
   `extension/manifest.json`.
2. Actualizar `PRODUCT_VERSION` en `core/models.js` si procede.
3. Añadir la entrada al `CHANGELOG.md`.
4. Regenerar los artefactos:

   ```bash
   node scripts/sync-page-guard.mjs && node scripts/make-icons.mjs
   ```

5. Verificar en local:

   ```bash
   ./scripts/ci-local.sh
   ```

6. Commit y push a `main`.
7. Crear y empujar el tag:

   ```bash
   git tag v0.3.0 && git push origin v0.3.0
   ```

8. El workflow publica el release. Verificar los artefactos y los hashes.

> **Cuidado con `PRODUCT_VERSION`.** Vive en `core/models.js` como literal
> `'0.2.0'` y **no** se comprueba contra el tag en el workflow, a diferencia de
> `package.json` y `manifest.json`. Un olvido ahí produce un export forense que
> declara una versión de producto equivocada. Registrado en
> [15 · Riesgos](15-risks-and-technical-debt.md).

## Generación de los PDF de la documentación

Los PDF de esta carpeta se producen con un script del repositorio, sin
dependencias:

```bash
node scripts/docs-to-pdf.mjs
```

| Opción | Efecto |
|---|---|
| *(sin opciones)* | Genera un PDF por cada `.md` de `docs/system-documentation/` |
| `--only <prefijo>` | Solo los documentos cuyo nombre empieza así (p. ej. `--only 03`) |
| `--chrome "<ruta>"` | Ruta explícita al ejecutable de Chromium |
| `--no-mermaid` | No rasteriza los diagramas |

**Cómo funciona:**

1. **Markdown → HTML** con un renderizador propio incluido en el script,
   acotado a lo que esta documentación usa (títulos, párrafos, listas, tablas,
   citas, bloques de código, enlaces y énfasis).
2. **Diagramas Mermaid → SVG** con `mmdc` (mermaid-cli) si está instalado. Cada
   SVG se **redimensiona en milímetros** a partir de su `viewBox` para que quepa
   entero en una página A4: sin ese ajuste, un diagrama alto se parte por la
   mitad entre dos páginas.
3. **HTML → PDF** hablando con Chrome por el DevTools Protocol
   (`Page.printToPDF`), igual que hace `make-screenshots.mjs`.

**Requisitos:**

| Requisito | Si falta |
|---|---|
| Chromium (Chrome o Edge) | El script avisa y sale con código 1 |
| `mmdc` | **Degrada, no falla**: el diagrama sale como bloque de código con un aviso visible |

Para instalar el rasterizador de diagramas (opcional, y **global — no entra en
el repositorio**):

```bash
npm install -g @mermaid-js/mermaid-cli
```

**Reglas de mantenimiento:**

- El **Markdown es la fuente**. Los PDF son artefactos derivados y no se editan
  a mano.
- Cada PDF lleva portada con nombre del sistema, título del documento, versión,
  commit, archivo de origen y fecha; cabecera y pie con numeración; e índice
  navegable cuando el documento tiene 6 o más secciones de nivel 2.
- El script **no corre en CI** porque necesita un Chromium instalado. Se ejecuta
  a mano cuando cambia la documentación.

`Requiere validación:` al no correr en CI, un PDF puede quedar desincronizado de
su Markdown sin que nada lo detecte. Registrado en
[15 · Riesgos](15-risks-and-technical-debt.md) con la recomendación de añadir un
job opcional que regenere y compare.

## Migraciones

No hay sistema de migraciones. El versionado del esquema de snapshot se maneja
con degradación explícita en `normalizeSnapshot()`. Ver
[07 · Base de datos](07-database.md#migraciones).

## Logs

| Fuente | Contenido | Persistencia |
|---|---|---|
| `server/server.js` | Banner de arranque: versión, URL, directorio de datos, modo | **Solo consola** |
| `server/cli.js` | Mensajes de error y de parada | Solo consola |
| `server/cli.js --check` | Evaluación completa con emoji de semáforo | Solo consola |
| Extensión | `lastError` en `chrome.storage.local`, visible en el popup | Último error únicamente |
| Navegador | Errores del service worker | Consola de `chrome://extensions` |

**No hay archivo de log.** `Inferencia basada en el código:` es deliberado — un
log de acceso sería otro archivo con evidencia del usuario.

Ejemplo de arranque:

```text
  RootCause Web Inspector v0.2.0
  Panel local:  http://127.0.0.1:7317/
  Datos:        C:\Users\<usuario>\.rootcause-web
  Modo:         demostracion (datos de ejemplo)

  Escuchando solo en loopback. Ctrl+C para detener.
```

## Métricas, monitoreo y alertas

| Aspecto | Estado |
|---|---|
| Métricas de aplicación | **No existen** |
| Monitoreo | **No existe** |
| Alertas operativas | **No existen** |
| Health check | `GET /api/health` — para el humo de CI y para diagnóstico local |
| Telemetría | **Cero**, verificado en CI |

`Inferencia basada en el código:` coherente con un producto sin servidores. Las
únicas «alertas» son las del propio producto hacia su usuario: el badge del
icono y el semáforo del panel.

## Respaldo y recuperación

| Qué | Cómo | Automático |
|---|---|---|
| Historial y configuración | Copiar `~/.rootcause-web/` | **No** |
| Evidencia de Browser Guard | No hay exportación en el producto | No |
| Evidencia a largo plazo | `GET /api/export` — documento autocontenido y verificable | No |

```bash
cp -r ~/.rootcause-web ~/rootcause-web-backup-$(date +%Y%m%d)
```

```powershell
Copy-Item -Recurse "$env:USERPROFILE\.rootcause-web" "$env:USERPROFILE\rootcause-web-backup"
```

Recuperación: restaurar la carpeta. No hay esquema que migrar ni índices que
reconstruir.

`No documentado en el repositorio:` no hay política de respaldo definida.

## Rollback

| Escenario | Procedimiento |
|---|---|
| Una versión del panel falla | Descomprimir el ZIP de la versión anterior, o `git checkout <tag-anterior>` |
| Una versión de la extensión falla | Recargarla desde la carpeta de la versión anterior en `chrome://extensions` |
| Un cambio de umbral empeoró el veredicto | Botón *Restaurar* del panel, o `PUT /api/config` con `{}` |
| Un artefacto generado quedó mal | Regenerarlo y comparar: `node scripts/sync-page-guard.mjs && git diff` |
| El historial se borró por error | **No hay recuperación.** `clearHistory()` es irreversible. Por eso el panel pide confirmación explícita |

No hay rollback centralizado: cada usuario controla su propia versión.

## Mantenimiento básico

### Semanal o tras cambiar código

```bash
./scripts/ci-local.sh
```

### Al tocar `core/page_guard_engine.js`

```bash
node scripts/sync-page-guard.mjs
```

Y commitear la copia regenerada. Si no, CI cae en el job `page-guard`.

### Al cambiar el generador de iconos

```bash
node scripts/make-icons.mjs
```

Y commitear los PNG. Si no, CI cae en el job `extension`.

### Al cambiar el panel o los fixtures, para actualizar las capturas

```bash
node server/cli.js
```

```bash
node scripts/serve-fixtures.mjs
```

```bash
node scripts/make-screenshots.mjs
```

(Los dos servidores tienen que estar corriendo antes.)

### Al cambiar esta documentación

```bash
node scripts/docs-to-pdf.mjs
```

### Revisión periódica de las listas del producto

Cuatro listas envejecen y conviene revisarlas cada cierto tiempo:

| Lista | Dónde | Por qué envejece |
|---|---|---|
| `TRACKER_DOMAINS` (25) | `core/config.js` | Aparecen redes de rastreo nuevas |
| `MAIL_PROVIDERS` (8) | `core/config.js` | Cambian los dominios de los proveedores |
| `PROTECTED_DOMAIN_GROUPS` (7) | `core/page_guard_engine.js` | Cambian los proveedores de identidad de alto valor |
| `PAGE_GUARD_TRUSTED_HOSTS` (18) | `core/page_guard_engine.js` | Aparecen CDN nuevos que causarían falsos positivos |

`No documentado en el repositorio:` no hay cadencia definida para esta revisión.

## Operación día a día para el usuario

Cubierta en [`../OPERACION.md`](../OPERACION.md) — qué hacer ante un rojo y, tan
importante, qué **no** hacer.

Resumen operativo:

| Situación | Acción |
|---|---|
| Semáforo rojo | Leer los hallazgos críticos y sus recomendaciones. No borrar nada a ciegas |
| Aviso de Browser Guard | **No escribir contraseña, OTP ni datos de pago.** Abrir el sitio a mano en una pestaña nueva |
| Diagnóstico marcado como PARCIAL | Revisar la pestaña *Navegador* → tabla de cobertura, y ver qué superficie no se pudo leer |
| Falso positivo persistente en un dominio | Marcarlo como confiable en el popup — con criterio: silencia todos los avisos futuros sobre él |
| Hay que compartir evidencia | Usar *Exportar*, **revisar el contenido** y adjuntar el JSON |

## Lo que este análisis no pudo verificar

| # | Elemento | Motivo |
|---|---|---|
| 1 | Estado real de los workflows en GitHub Actions | No se consultó la API de GitHub |
| 2 | Existencia de releases publicados | `git tag -l` no devuelve tags en el clon local |
| 3 | Publicación efectiva de la landing en GitHub Pages | Se auditó el workflow, no el resultado |
| 4 | Comportamiento del empaquetado en `ubuntu-latest` | Los comandos `zip` y `sha256sum` no se ejecutaron aquí |

---

← [12 · Pruebas y calidad](12-testing-and-quality.md) · [Índice](README.md) · Siguiente → [14 · Solución de problemas](14-troubleshooting.md)
