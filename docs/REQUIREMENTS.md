# Requisitos

## Para usar el producto

| Requisito | Versión | Notas |
|---|---|---|
| **Node.js** | ≥ 20.11.0 | Solo para el panel local. `node --version` |
| **Navegador Chromium** | Chrome/Edge/Brave/Opera ≥ 114 | Para la extensión colectora |
| Espacio en disco | < 5 MB | El repositorio completo, sin dependencias |
| Conexión a internet | **No** | Ni para instalar ni para usar |
| Cuenta o registro | **No** | No existe tal cosa |
| Permisos de administrador | **No** | Todo corre como tu usuario |

El panel funciona **sin la extensión** (con datos de demostración marcados como
tales). La extensión funciona **sin el panel**, pero no tiene dónde enviar la
captura y el popup lo dice.

### ¿Sin Node instalado?

- **Windows**: `winget install OpenJS.NodeJS.LTS`
- **macOS**: `brew install node`
- **Linux**: el gestor de tu distribución, o [nodejs.org](https://nodejs.org)

No hace falta `npm install`: este repositorio tiene **cero dependencias**.

---

## Para desarrollar

| Requisito | Para qué |
|---|---|
| Node.js ≥ 20.11.0 | Ejecutar, testear y validar |
| Git | Clonar y contribuir |
| Un navegador Chromium | Probar la extensión con `chrome://extensions` |
| `zip` (solo CI) | Empaquetar la extensión en el release |

Nada más. Sin bundler, sin transpilador, sin linter externo, sin framework de
tests. El porqué está en
[`JAVASCRIPT_PARA_ROOTCAUSE.md`](JAVASCRIPT_PARA_ROOTCAUSE.md).

```bash
git clone https://github.com/vladimiracunadev-create/rootcause-web-inspector.git
cd rootcause-web-inspector
npm run ci        # las tres puertas de calidad + la sincronía del motor + los tests
node server/cli.js --open
```

---

## Compatibilidad por navegador

| Navegador | Estado | Detalle |
|---|---|---|
| Chrome ≥ 114 | ✅ Soportado | Plataforma de referencia |
| Edge ≥ 114 | ✅ Soportado | Mismo motor y mismas APIs |
| Brave / Opera / Vivaldi | ✅ Esperado | Chromium; algunas APIs pueden variar |
| Firefox | ⚠️ No soportado hoy | MV3 con service worker distinto y sin `chrome.contentSettings` → [`ROADMAP.md`](ROADMAP.md) |
| Safari | ❌ No soportado | Requiere empaquetado con Xcode y cuenta Apple Developer |

## Compatibilidad por sistema operativo

El panel es Node puro: funciona igual en Windows, macOS y Linux. Las rutas de
datos se resuelven con `os.homedir()`, y la detección de ejecutables en las
descargas cubre extensiones de los tres sistemas (`.exe`/`.msi`, `.dmg`/`.pkg`,
`.deb`/`.rpm`/`.appimage`).

---

## Lo que NO se requiere, a propósito

- **Ninguna dependencia npm.** Verificado en CI: `npm ls` no puede devolver
  nada, y `package-lock.json` no puede existir.
- **Ningún servicio en la nube.** No hay backend, no hay API key, no hay
  telemetría.
- **Ningún privilegio elevado.** Si algún día hiciera falta `sudo` o
  «Ejecutar como administrador» para diagnosticar tu navegador, algo se habría
  hecho mal.
