# Política de seguridad

## Versiones con soporte

| Versión | Soporte |
|---|---|
| 0.2.x | ✅ Correcciones de seguridad |
| 0.1.x | ❌ (sustituida por 0.2.x) |
| < 0.1 | ❌ |

## Reportar una vulnerabilidad

1. **No abras un issue público** con el detalle del fallo.
2. Usa **GitHub Security Advisories** del repositorio
   (`Security → Report a vulnerability`) para un reporte privado.
3. Incluye: versión afectada, navegador y sistema operativo, pasos de
   reproducción y el impacto que estimas.

Compromiso: acuse de recibo en un plazo razonable y crédito en el advisory si lo
deseas.

---

## Superficie del producto (qué sí y qué no hace)

### El panel local

- **Escucha solo en `127.0.0.1`.** El host no es configurable: publicarlo en
  `0.0.0.0` sería publicar la evidencia de tu navegador en la red local.
- **Valida la cabecera `Host`.** Defensa contra **DNS rebinding**: una página
  web puede hacer que su dominio resuelva a `127.0.0.1`, pero no puede falsear
  la cabecera `Host` que envía el navegador.
- **Allowlist de `Origin`.** La API solo acepta al propio panel servido en
  loopback y a una extensión de navegador (`chrome-extension://…`). Cualquier
  página web recibe `403`.
- **CSP `default-src 'none'`** en cada respuesta, más `nosniff`,
  `X-Frame-Options: DENY` y `Referrer-Policy: no-referrer`.
- **No hace ninguna petición saliente.** Nunca.

Las cuatro guardas tienen test de integración contra el servidor real en
`test/server.test.js`.

### La extensión colectora

- **Un solo destino de red posible.** La CSP del manifiesto limita `connect-src`
  a `http://127.0.0.1:*` y `http://localhost:*`. Aunque alguien colara un
  `fetch` remoto en el código, el navegador lo bloquearía.
- **El valor de las cookies nunca se lee.** Solo `Secure`, `HttpOnly`,
  `SameSite` y la caducidad. El valor de una cookie de sesión *es* la
  credencial; recogerlo convertiría el informe forense en un botín.
- **No lee el contenido de tu correo ni de `localStorage`.** La única inyección
  de medición que hace cuenta bytes y claves.
- **Sí analiza la estructura de las páginas, si tú lo activas.** Ver la sección
  de RootCause Browser Guard, más abajo.
- **Lectura, no intervención.** No borra cookies, no desinstala extensiones, no
  modifica configuración y no eleva privilegios.
- **Se incluye a sí misma** en la lista de extensiones que audita, con su
  puntaje real.

### RootCause Browser Guard (desde v0.2.0)

Es la única capa del producto que mira **dentro** de una página, y por eso lleva
sus propias reglas duras:

- **Desactivada por defecto.** Requiere activación informada del usuario, con la
  frontera de privacidad explicada **antes** de poder encenderla. Apagada, el
  content script sale sin instalar un solo observador.
- **Mundo aislado**, `document_start`, solo `http`/`https`, y con el propio
  panel local (`127.0.0.1`, `localhost`) **excluido**.
- **Nunca lee `.value`** de un input, textarea o elemento editable. Mira el
  **tipo** del campo, no su contenido.
- **Nunca lee HTML crudo, imágenes, capturas de pantalla ni el DOM completo**, y
  **no instala listeners de teclado, pegado, `input` ni `change`**.
- **Lectura de texto acotada**: como mucho 240 caracteres de la franja superior
  de una ventana candidata, y exclusivamente para extraer hostnames. El texto se
  descarta en la misma función; no se envía, no se persiste y no aparece en
  ningún export.
- **La página nunca declara su propia identidad.** El dominio real lo obtiene el
  service worker de `sender.tab.url`. Confiar en el origen que una página afirma
  sobre sí misma sería confiar en el sospechoso.
- **Validación estricta del mensaje**: se exige `sender.tab`, se comprueba que
  el emisor sea un content script propio, se descartan las claves desconocidas y
  se acotan longitudes, arreglos, números y profundidad.
- **El puntaje se recalcula** en el core desde las señales. Un emisor
  manipulado no puede inflar ni apagar un hallazgo.
- **La advertencia no se dibuja en el DOM de la página analizada.** Vive en el
  badge, el popup, la página interna `warning.html` y —solo si se concede el
  permiso opcional— una notificación del sistema.
- **No interviene.** No bloquea formularios, no cierra pestañas y no modifica
  páginas. *Diagnóstico primero, intervención después.*
- **`notifications` es un permiso OPCIONAL.** Negarlo no desactiva la detección.

Todo lo anterior lo comprueba
[`scripts/check-page-guard-privacy.mjs`](scripts/check-page-guard-privacy.mjs)
en cada push, en cada PR y en cada release. No es una promesa del documento: es
un paso de build que tumba la construcción.

```bash
node scripts/check-page-guard-privacy.mjs
```

### La evidencia

- Vive en `~/.rootcause-web/`, fuera del repositorio, para que un `git add .`
  distraído no pueda publicarla. El `.gitignore` la cubre igualmente.
- El historial guarda **veredicto y hallazgos**, nunca las cookies crudas.
- El export forense lleva una **huella SHA-256** del contenido canónico: si
  alguien edita el archivo, la huella deja de cuadrar.

### Cadena de suministro

- **Cero dependencias** de runtime y de desarrollo. No hay `node_modules`, no
  hay `package-lock.json`, y CI falla si aparecen.
- **Actions de GitHub pinneadas a commit SHA**, no a tags móviles. Un tag puede
  reapuntarse a otro commit por quien controle el repositorio de la action.
- Los iconos PNG se **generan desde código** y CI verifica que los versionados
  coinciden con su generador: no hay binarios opacos en el repositorio.

---

## El claim, y cómo comprobarlo

«Cero telemetría» está verificado en cada push y en cada PR por
`scripts/check-local-only.mjs`, que tumba el build si:

1. aparece cualquier dependencia declarada;
2. hay una llamada de red fuera de loopback;
3. el HTML o el CSS del panel o de la extensión cargan algo remoto;
4. la CSP de la extensión se abre a otro destino;
5. el servidor escucha en una interfaz pública.

```bash
node scripts/check-local-only.mjs
```

Cualquiera puede correrlo.

---

## Límites de seguridad conocidos

Se publican porque un límite escrito vale más que una garantía implícita.

| Límite | Estado |
|---|---|
| **No hay token entre extensión y panel.** Otro programa local con tus permisos de usuario podría hablarle al panel. Las guardas actuales solo bloquean a las páginas web | [`ROADMAP.md`](docs/ROADMAP.md) v0.2.0 |
| **El panel no está autenticado.** Cualquiera con tu sesión de usuario puede abrirlo — el mismo modelo de amenaza que tu propio navegador | Aceptado por diseño |
| **La extensión se carga sin empaquetar**, así que no recibe revisión de la tienda ni actualizaciones automáticas. A cambio, puedes leer todo el código antes de cargarla | [`ROADMAP.md`](docs/ROADMAP.md) v0.4.0 |
| **La extensión pide permisos amplios** (`<all_urls>`, `cookies`, `management`, `downloads`). Es lo que necesita para hacer su trabajo, y lo que la compensa es que no tiene ningún destino remoto posible | Documentado en [`INSTALACION_EXTENSION.md`](docs/INSTALACION_EXTENSION.md) |

## Lo que este producto NO es

No es un antivirus ni un EDR. No elimina malware, no bloquea por firma y no
reemplaza a tu solución de seguridad. Es un **sensor forense y de apoyo a la
decisión**: el indicio temprano que te dice dónde mirar.

Mapa honesto de qué detecta y qué no →
[`docs/DETECCION_AMENAZAS.md`](docs/DETECCION_AMENAZAS.md)
