# Checklist de release

Cada paso lleva su **comando de verificación**. Un paso no está hecho hasta que
su comando responde lo que debe: una afirmación sin verificar no cuenta.

---

## 1 · Preparar

### 1.1 · Todo verde en local

```bash
npm run ci
```

Debe terminar con **todo** en verde: sintaxis, claim «solo local», frontera de
privacidad de Browser Guard, motor sincronizado y los **160 tests**.

```bash
node scripts/check-page-guard-privacy.mjs   # la frontera, por separado
node scripts/sync-page-guard.mjs --check    # core/ y extension/ coinciden
node --test test/page_guard_engine.test.js      # motor de Browser Guard (55)
node --test test/page_guard_background.test.js  # service worker (23)
```

Si `--check` falla, **no se edita la copia**: se regenera con
`node scripts/sync-page-guard.mjs` y se revisa el diff.

### 1.2 · El panel arranca y responde

```bash
node server/cli.js --port 7399 &
curl -s http://127.0.0.1:7399/api/health
curl -s http://127.0.0.1:7399/ | head -5
```

Debe devolver `"product":"rootcause-web-inspector"` y el HTML del panel.

### 1.3 · La extensión captura de verdad

Esto **no** lo cubre CI (requiere un navegador real). Es obligatorio:

1. Recargar la extensión en `chrome://extensions`.
2. Pulsar **↻ Capturar ahora** en el popup.
3. Comprobar que el badge se pinta y que el panel deja de mostrar el aviso de
   demostración.
4. Recorrer las **11** pestañas: ninguna debe quedar vacía sin explicar por qué.

### 1.4 · Browser Guard, en un navegador real

Tampoco lo cubre CI. También es obligatorio:

```bash
node scripts/serve-fixtures.mjs
```

1. Activar **🛡️ Protección contra páginas falsas** en el popup y aceptar el
   consentimiento.
2. Abrir `http://fixtures.localhost:8099/bitb-simulado.html` → badge rojo `!!` y
   evento crítico en el popup.
3. Comprobar que la advertencia aparece **fuera** de la página (badge, título
   del icono, popup, `warning.html`) y **no** dentro del DOM del fixture.
4. Abrir `modal-legitimo.html` y `banner-cookies.html` → **ninguna alerta**.
5. Abrir `canvas-no-detectable.html` → **ninguna alerta**, que es lo correcto.
6. Pulsar **↻ Capturar ahora** y confirmar que el panel muestra el evento en
   «🛡️ Páginas sospechosas».
7. **Desactivar** Browser Guard y recargar el fixture BitB: no debe registrarse
   nada, y `pageThreats` debe llegar al panel como *no disponible* con su motivo.
8. Pulsar **🗑 Borrar** y comprobar que el historial de Browser Guard desaparece.

---

## 2 · Versionar

### 2.1 · Subir la versión en los tres sitios

| Archivo | Campo |
|---|---|
| `package.json` | `version` |
| `extension/manifest.json` | `version` |
| `core/models.js` | `PRODUCT_VERSION` |
| `core/demo_snapshot.js` | `version` del snapshot de demostración |
| `web/index.html` | `foot-version` y `about-version` |

Y actualizar `CHANGELOG.md` con la entrada nueva.

### 2.2 · Verificar que coinciden

```bash
node -p "require('./package.json').version"
node -p "require('./extension/manifest.json').version"
node -e "import('./core/models.js').then(m => console.error(m.PRODUCT_VERSION))"
```

Los tres deben decir lo mismo. **El workflow de release falla si el tag no
coincide con `package.json` y `manifest.json`** — esta comprobación es para
enterarse antes, no después.

### 2.3 · Buscar versiones olvidadas

```bash
grep -rn "0\.1\.0" --include="*.md" --include="*.html" --include="*.json" . | grep -v node_modules
```

Distinguir siempre:

- **Marcadores de versión actual** (README, landing, `sidebar-foot`) → se
  actualizan.
- **Referencias históricas** del CHANGELOG → **se conservan**.

---

## 3 · Publicar

### 3.1 · Commit y push

```bash
git add -A
git commit -m "release: v0.2.0"
git push origin main
```

### 3.2 · Esperar a que CI pase

```bash
gh run watch
```

No se etiqueta sobre un CI rojo.

### 3.3 · Tag

```bash
git tag v0.2.0
git push origin v0.2.0
```

### 3.4 · Verificar el release

```bash
gh run list --workflow release-web.yml --limit 1
gh release view v0.2.0
```

Debe haber tres artefactos: el zip de la extensión, el zip del panel y
`SHA256SUMS.txt`.

---

## 4 · Verificar el artefacto publicado

**Un build en verde no es prueba de un artefacto correcto.** Hay que abrirlo.

```bash
gh release download v0.2.0 --dir /tmp/rc-check
cd /tmp/rc-check
sha256sum -c SHA256SUMS.txt

# La extensión trae el manifiesto, los colectores y los tres iconos
unzip -l rootcause-web-extension-0.2.0.zip | grep -E "manifest.json|collectors.js|icon-"

# El panel arranca desde el zip, sin el repositorio
unzip -q rootcause-web-panel-0.2.0.zip -d panel
cd panel && node server/cli.js --check
```

El último comando debe imprimir el veredicto de la demo. Si el zip se empaquetó
mal —falta `core/`, falta `web/`— aquí se ve, no en el equipo de un usuario.

---

## 5 · Después

- [ ] La landing se desplegó si cambió: `gh run list --workflow deploy-landing.yml`
- [ ] Los badges del README apuntan a la versión nueva
- [ ] `docs/ROADMAP.md` refleja lo que entró y lo que se movió
- [ ] Probar el zip del panel en un equipo **sin** el repositorio clonado

---

## Errores que este checklist previene

| Error | Lo atrapa |
|---|---|
| Tag `v0.2.0` con `package.json` en `0.1.0` | 2.2 y el propio workflow |
| Zip del panel sin `core/` → arranca y falla al primer import | 4 |
| Iconos regenerados distintos de los versionados | CI (`git diff --exit-code`) |
| Extensión que ya no conecta con el panel | 1.3 |
| CHANGELOG con la versión anterior reescrita | 2.3 |
| Publicar con una dependencia recién introducida | `check-local-only.mjs` en el release |
