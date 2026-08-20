# CI/CD en GitHub Actions

Tres workflows, todos con actions **pinneadas a commit SHA**, permisos mínimos y
timeouts explícitos — el estándar de la casa RootCause.

```mermaid
flowchart TB
    P["push / PR a main"] --> Q["quality<br/>Node 20 · 22 · 24"]
    P --> L["local-only<br/>cero deps · cero red"]
    P --> E["extension<br/>empaquetar MV3"]
    T["tag v*"] --> R["release-web<br/>puertas → zips → Release"]
    LP["push a landing/"] --> D["deploy-landing<br/>GitHub Pages"]
```

---

## `ci.yml` — en cada push y PR a `main`

### Job `quality` (matriz Node 20 · 22 · 24)

| Paso | Qué comprueba |
|---|---|
| `check-syntax.mjs` | Sintaxis de todo `.js`/`.mjs`, JSON válido, sin `console.log` ni `debugger` |
| `node --test` | La suite completa (160 tests) |
| `node --test test/page_guard_engine.test.js` | Humo aislado de Browser Guard: si se rompe, se sabe sin leer el resto |
| `cli.js --check` | Humo: evaluar el snapshot de demostración sin levantar servidor |
| Humo HTTP | Levanta el panel en el puerto 7399, consulta `/api/health` y `/`, y lo mata |

La matriz existe por un motivo concreto: **20 es el mínimo que declara
`package.json`, 24 es el actual**. Si algo funciona solo en el Node del
desarrollador, el build lo dice.

No hay `npm ci` ni `npm install`: no hay dependencias que instalar, así que CI
**no toca la red de npm**.

### Job `local-only` — el claim central, comprobado

Es el equivalente de este repositorio al `check-no-internet.sh` de la edición
Mobile. Verifica cinco cosas:

1. `package.json` declara **cero** dependencias (de runtime y de desarrollo).
2. Ningún `fetch` / `WebSocket` / `sendBeacon` del código apunta fuera de
   loopback.
3. El HTML del panel y de la extensión no carga **nada** remoto (sin CDNs, sin
   fuentes, sin analytics).
4. La CSP de la extensión limita `connect-src` a `127.0.0.1` / `localhost`.
5. El servidor no escucha en `0.0.0.0` ni en ninguna interfaz pública.

Y una segunda red independiente del script: `npm ls` no puede devolver ningún
paquete instalado, ni puede existir `package-lock.json`.

> **Por qué esto y no una frase en el README.** El claim del producto es que tu
> evidencia no sale de tu equipo. Un README no lo garantiza; un build que cae
> cuando alguien introduce un CDN, sí. Protege también contra el descuido
> futuro, no solo contra la mala fe presente.

### Job `extension`

Empaqueta la extensión MV3 como artefacto de CI (7 días de retención) y verifica
algo que suele pasarse por alto: **los iconos PNG versionados coinciden con su
generador**.

```yaml
- run: |
    node scripts/make-icons.mjs
    git diff --exit-code -- extension/icons
```

Los PNG están en el repositorio porque Chrome no acepta SVG en `manifest.icons`,
pero se generan desde código (`scripts/make-icons.mjs`, codificador PNG con
`node:zlib`). Sin esta comprobación, el repositorio acabaría con un binario que
nadie sabe de dónde salió — justo lo que este producto critica.

---

### Job `page-guard` — la frontera de privacidad, comprobada

Browser Guard es la primera capacidad que mira la **estructura** de las páginas
que visitas. Eso obliga a convertir la promesa en un paso de build:

| Paso | Qué comprueba |
|---|---|
| `check-page-guard-privacy.mjs` | Ni `.value`, ni HTML crudo, ni capturas, ni rasterizado de canvas, ni listeners de teclado/pegado, ni `FormData`, ni `webRequest`, ni `eval`, ni un solo destino de red. Además, que el descriptor que sale de la página se filtre por una lista de claves declarada que **coincide** con la del motor |
| `sync-page-guard.mjs` + `git diff --exit-code` | Que `extension/page_guard_engine.js` siga siendo una copia exacta de `core/page_guard_engine.js` |

Lo segundo importa más de lo que parece: la extensión necesita el motor para
advertir en el acto, y MV3 **no permite importar** fuera de la raíz de la
extensión. Si las dos copias divergieran, el panel y la advertencia del
navegador dirían cosas distintas sobre el mismo evento. Es el mismo principio
que ya se aplicaba a los iconos PNG: se versionan, pero se generan desde código.

---

## `release-web.yml` — al empujar un tag `v*`

Orden deliberado: **las puertas de calidad corren ANTES de empaquetar.**

1. `check-syntax.mjs` · `check-local-only.mjs` · `check-page-guard-privacy.mjs` ·
   `sync-page-guard.mjs --check` · `node --test`
2. **Coherencia de versión**: el tag, `package.json` y
   `extension/manifest.json` tienen que decir lo mismo. Si no, el release para.
3. Empaqueta los artefactos (tabla abajo).
4. `gh release create` con notas generadas.

| Artefacto | Contenido |
|---|---|
| `rootcause-web-extension-<v>.zip` | Extensión MV3 lista para cargar |
| `rootcause-web-panel-<v>.zip` | Panel local (`core/`, `server/`, `web/`, `scripts/`) |
| `SHA256SUMS.txt` | Hashes de integridad |

Un tag no puede publicar un artefacto que no pasó el claim «solo local».

---

## `deploy-landing.yml` — al cambiar `landing/`

Publica `landing/` en GitHub Pages. Se dispara solo cuando cambia la landing o
el propio workflow, con `concurrency: pages` sin cancelación (dos despliegues
simultáneos a Pages se pisan).

Para que funcione hay que activar Pages una vez:
**Settings → Pages → Source: GitHub Actions**.

---

## Por qué pinnear a SHA y no a tag

`actions/checkout@v4` es un **tag móvil**: quien controle el repositorio de la
action puede reapuntarlo a otro commit, y tu CI ejecutaría código distinto sin
que cambie una línea de tu repositorio. Ese es un ataque de cadena de suministro
real, ya visto en la práctica.

Un SHA no se puede reapuntar. El comentario al lado (`# v4.3.0`) mantiene la
legibilidad:

```yaml
uses: actions/checkout@08eba0b27e820071cde6df949e0beb9ba4906955 # v4.3.0
```

Actions pinneadas en este repositorio:

| Action | SHA | Versión |
|---|---|---|
| `actions/checkout` | `08eba0b…06955` | v4.3.0 |
| `actions/setup-node` | `8207627…e5020` | v7.0.0 |
| `actions/upload-artifact` | `ea165f8…7fa02` | v4.6.2 |
| `actions/configure-pages` | `983d773…d7745b` | v5.0.0 |
| `actions/upload-pages-artifact` | `56afc60…b719fa` | v3.0.1 |
| `actions/deploy-pages` | `d6db901…c0c03e` | v4.0.5 |

---

## Réplica local

```bash
./scripts/ci-local.sh
```

```powershell
.\scripts\ci-local.ps1
```

Corren lo mismo que el job `quality`. Lo que no replican es la matriz de
versiones de Node — para eso está el CI.
