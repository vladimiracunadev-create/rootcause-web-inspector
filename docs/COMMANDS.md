# Referencia de comandos

## Panel local

```bash
node server/cli.js                 # arranca en http://127.0.0.1:7317
node server/cli.js --open          # y abre el navegador
node server/cli.js --port 8080     # otro puerto
node server/cli.js --no-demo       # arranca vacío, esperando la extensión
node server/cli.js --check         # evalúa la demo en consola y sale
node server/cli.js --help
node server/cli.js --version
```

Equivalentes por npm:

```bash
npm start          # node server/cli.js
npm run dev        # node server/cli.js --open
```

> El **host no es configurable**: el panel vive en `127.0.0.1` y punto.
> Publicarlo en `0.0.0.0` sería publicar la evidencia de tu navegador.

## Calidad

```bash
npm test                            # node --test — la suite completa (160 tests)
npm run check                       # sintaxis, JSON, restos de depuración
npm run check:local-only            # el claim "solo local"
npm run check:page-guard            # la frontera de privacidad de Browser Guard
npm run check:sync                  # el motor de Browser Guard, sincronizado
npm run ci                          # las cinco cosas, como en CI

node --test test/rule_engine.test.js       # un solo archivo
node --test test/page_guard_engine.test.js     # motor de Browser Guard (55)
node --test test/page_guard_background.test.js # service worker de Browser Guard (23)
node --test --test-name-pattern cookie     # por nombre de test
```

## Browser Guard

```bash
npm run sync:page-guard             # regenera extension/page_guard_engine.js
npm run check:sync                  # falla si la copia y la fuente divergen
npm run fixtures                    # sirve los fixtures de prueba manual
```

> La copia `extension/page_guard_engine.js` **no se edita a mano**. Se edita la
> fuente `core/page_guard_engine.js` y se regenera; CI compara con
> `git diff --exit-code`.

## Scripts del repositorio

| Comando | Qué hace |
|---|---|
| `node scripts/check-syntax.mjs` | Parsea todo `.js`/`.mjs` con `node --check`, valida JSON, busca `console.log`/`debugger` |
| `node scripts/check-local-only.mjs` | Verifica cero dependencias y cero red saliente |
| `node scripts/check-page-guard-privacy.mjs` | La frontera de privacidad de Browser Guard, comprobada archivo a archivo |
| `node scripts/sync-page-guard.mjs` | Regenera la copia del motor en `extension/`; `--check` falla si divergen |
| `node scripts/serve-fixtures.mjs` | Sirve los fixtures manuales en `http://fixtures.localhost:8099/` |
| `node scripts/make-screenshots.mjs` | Regenera las capturas de `docs/img/` con un Chromium headless (necesita el panel y los fixtures arriba) |
| `node scripts/make-icons.mjs` | Regenera los PNG de la extensión (codificador propio con `node:zlib`) |
| `./scripts/ci-local.sh` | Réplica local del job `quality` (Linux/macOS) |
| `.\scripts\ci-local.ps1` | Réplica local del job `quality` (Windows) |

## API HTTP del panel

Solo alcanzable desde `127.0.0.1`, y solo desde el propio panel o una extensión
de navegador (allowlist de `Origin`).

| Método | Ruta | Qué hace |
|---|---|---|
| `GET` | `/api/health` | Producto, versión y si hay captura cargada |
| `GET` | `/api/status` | Veredicto, puntaje, hallazgos, snapshot y umbrales |
| `POST` | `/api/snapshot` | Ingesta de una captura de la extensión |
| `POST` | `/api/demo` | Carga el snapshot de demostración |
| `GET` | `/api/history?limit=N` | Historial local, de la más reciente a la más antigua |
| `DELETE` | `/api/history` | Borra la evidencia local |
| `GET` | `/api/config` | Umbrales efectivos |
| `PUT` | `/api/config` | Guarda umbrales y reevalúa la captura actual |
| `GET` | `/api/export` | Informe forense JSON con huella SHA-256 |

Ejemplos:

```bash
curl -s http://127.0.0.1:7317/api/health
curl -s http://127.0.0.1:7317/api/status | node -e "let d='';process.stdin.on('data',c=>d+=c).on('end',()=>console.error(JSON.parse(d).verdict))"
curl -s -o informe.json http://127.0.0.1:7317/api/export
curl -s -X PUT -H 'Content-Type: application/json' -d '{"cookieLongLivedDays":90}' http://127.0.0.1:7317/api/config
```

## Datos locales

```bash
ls ~/.rootcause-web/               # history.jsonl + config.json
rm -rf ~/.rootcause-web            # borrar toda la evidencia local
ROOTCAUSE_WEB_HOME=/tmp/rc node server/cli.js   # mover el directorio de datos
```

```powershell
Get-ChildItem "$env:USERPROFILE\.rootcause-web"
Remove-Item -Recurse -Force "$env:USERPROFILE\.rootcause-web"
$env:ROOTCAUSE_WEB_HOME = "C:\temp\rc"; node server/cli.js
```

## Git y releases

```bash
gh repo view --web
gh run list --limit 10
gh run watch

# Release: el tag debe coincidir con package.json Y extension/manifest.json
git tag v0.2.0
git push origin v0.2.0
gh release view v0.2.0
```

Checklist completo → [`RELEASE_CHECKLIST.md`](RELEASE_CHECKLIST.md).
