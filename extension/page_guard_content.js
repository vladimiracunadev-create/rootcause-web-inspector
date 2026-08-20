// ─────────────────────────────────────────────────────────────────────────────
// RootCause Browser Guard — content script estructural
//
// Corre en mundo AISLADO, en `document_start`, y solo si el usuario activo la
// proteccion con consentimiento informado. Si esta desactivada, este archivo no
// instala un solo observador: sale y no vuelve.
//
// ── QUE MIRA ─────────────────────────────────────────────────────────────────
//   · geometria (posicion, tamaño, z-index, si esta centrado)
//   · atributos estructurales (position, clases y `aria-label` de los controles)
//   · TIPOS de campo (`input[type=password]`, `autocomplete="one-time-code"`,
//     `autocomplete="cc-number"`) — el tipo, jamas el contenido
//   · `textContent` de la franja superior de un candidato, como MUCHO 240
//     caracteres, y unicamente para extraer nombres de host
//
// ── QUE NO MIRA, NUNCA ───────────────────────────────────────────────────────
//   · `.value` de un input, textarea o elemento editable
//   · `innerHTML` / `outerHTML` / el DOM completo
//   · pulsaciones de tecla, pegado, `input`, `keydown`, `keyup`, `change`
//   · capturas de pantalla, canvas rasterizado, OCR
//   · texto libre de la pagina: el `textContent` que se lee se descarta en la
//     misma funcion, no se guarda, no se envia y no aparece en ningun export
//
// `scripts/check-page-guard-privacy.mjs` comprueba esta frontera en CI: si
// alguien añade `.value`, un listener de teclado o un `innerHTML`, el build cae.
//
// No es un modulo ES a proposito: `content_scripts` de MV3 no acepta `import`.
// ─────────────────────────────────────────────────────────────────────────────

(() => {
  'use strict';

  // Paginas internas del navegador y esquemas sin origen real: fuera.
  if (location.protocol !== 'http:' && location.protocol !== 'https:') return;

  // ── Frontera de privacidad, declarada aqui y verificada en CI ─────────────
  //
  // Estas son las UNICAS claves que salen de la pagina. La lista tiene que
  // coincidir con `PAGE_GUARD_DESCRIPTOR_KEYS` de `core/page_guard_engine.js`;
  // el script de privacidad compara las dos y falla si divergen.
  const DESCRIPTOR_KEYS = [
    'candidateId',
    'claimedHosts',
    'counts',
    'detector',
    'features',
    'geometry',
    'observedAt',
  ];

  const DETECTOR = 1;

  // ── Presupuesto de trabajo ────────────────────────────────────────────────
  //
  // Un detector que congela la pestaña es un detector que el usuario apaga.
  const LIMITS = {
    debounceMs: 400,
    fastDebounceMs: 120,
    maxNodesPerPass: 400,
    maxCandidates: 8,
    maxRootsQueued: 60,
    maxReportsPerMinute: 6,
    maxReportsTotal: 40,
    maxHeaderTextChars: 240,
    maxClaimedHosts: 5,
    headerMaxHeight: 72,
    minCandidateWidth: 260,
    minCandidateHeight: 160,
    authActionWindowMs: 5000,
  };

  /** Selectores de accion de autenticacion — solo ATRIBUTOS, nunca texto. */
  const AUTH_ACTION_SELECTOR = [
    '[href*="oauth" i]',
    '[href*="login" i]',
    '[href*="signin" i]',
    '[href*="sign-in" i]',
    '[href*="auth" i]',
    '[class*="login" i]',
    '[class*="signin" i]',
    '[class*="oauth" i]',
    '[data-provider]',
  ].join(',');

  /** Controles que imitan el marco de una ventana — atributos y clases. */
  const WINDOW_CONTROL_SELECTOR = [
    '[aria-label*="close" i]',
    '[aria-label*="cerrar" i]',
    '[aria-label*="minimi" i]',
    '[aria-label*="maximi" i]',
    '[title*="close" i]',
    '[title*="cerrar" i]',
    '[class*="close" i]',
    '[class*="minimize" i]',
    '[class*="maximize" i]',
    '[class*="titlebar" i]',
    '[class*="title-bar" i]',
    '[class*="window-control" i]',
  ].join(',');

  /** Glifos de cerrar / minimizar / maximizar. */
  const CONTROL_GLYPHS = /[×✕✖✗✘╳–—□▢☐⛌ｘ]/;

  /** Campos sensibles, por TIPO declarado. Nunca se toca su contenido. */
  const PASSWORD_SELECTOR = 'input[type="password" i]';
  const OTP_SELECTOR = 'input[autocomplete~="one-time-code" i]';
  const PAYMENT_SELECTOR = [
    'input[autocomplete*="cc-number" i]',
    'input[autocomplete*="cc-csc" i]',
    'input[autocomplete*="cc-exp" i]',
    'input[autocomplete*="cc-name" i]',
    'input[name*="cardnumber" i]',
    'input[name*="card-number" i]',
  ].join(',');

  /**
   * Hostnames dentro de un texto corto. Acepta Punycode y etiquetas Unicode
   * porque una barra falsa muestra justo eso.
   */
  const HOST_RE =
    /(?:[a-z0-9¡-￿](?:[a-z0-9¡-￿-]{0,61}[a-z0-9¡-￿])?\.)+[a-z¡-￿]{2,24}/gi;

  // ── Estado del frame ──────────────────────────────────────────────────────

  const state = {
    enabled: false,
    observer: null,
    timer: null,
    roots: new Set(),
    firstPassDone: false,
    reported: new Set(),
    reportTimes: [],
    reportsTotal: 0,
    lastAuthActionAt: 0,
    pendingVisibility: false,
  };

  // ── Arranque: se pregunta ANTES de mirar nada ─────────────────────────────

  start();

  async function start() {
    let enabled = false;
    try {
      const reply = await chrome.runtime.sendMessage({ type: 'page-guard/enabled' });
      enabled = reply?.enabled === true;
    } catch {
      // Sin service worker disponible: no se analiza nada. El silencio es el
      // comportamiento correcto, no un fallo que haya que compensar mirando.
      return;
    }

    if (!enabled) return;
    state.enabled = true;

    listenForStateChanges();

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', install, { once: true });
    } else {
      install();
    }
  }

  function listenForStateChanges() {
    chrome.runtime.onMessage.addListener((message) => {
      if (message?.type === 'page-guard/state' && message.enabled === false) teardown();
    });
  }

  function install() {
    if (!state.enabled || state.observer) return;

    // Clic: solo se registra QUE hubo una accion de autenticacion y CUANDO.
    // No se lee el texto del boton, ni a donde apunta, ni que se escribio.
    document.addEventListener('click', onPossibleAuthAction, { capture: true, passive: true });
    document.addEventListener('visibilitychange', onVisibilityChange, { passive: true });

    state.observer = new MutationObserver(onMutations);
    state.observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['style', 'class', 'hidden'],
    });

    schedule(LIMITS.debounceMs);
  }

  function teardown() {
    state.enabled = false;
    if (state.observer) {
      state.observer.disconnect();
      state.observer = null;
    }
    clearTimeout(state.timer);
    state.timer = null;
    state.roots.clear();
    document.removeEventListener('click', onPossibleAuthAction, { capture: true });
    document.removeEventListener('visibilitychange', onVisibilityChange);
  }

  // ── Disparadores ──────────────────────────────────────────────────────────

  function onPossibleAuthAction(event) {
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (target.closest(AUTH_ACTION_SELECTOR)) {
      state.lastAuthActionAt = Date.now();
      // Justo despues de pulsar "entrar con Google" es cuando aparece la
      // ventana falsa: se mira antes, no menos.
      schedule(LIMITS.fastDebounceMs);
    }
  }

  function onVisibilityChange() {
    if (!document.hidden && state.pendingVisibility) {
      state.pendingVisibility = false;
      schedule(LIMITS.debounceMs);
    }
  }

  function onMutations(records) {
    if (!state.enabled) return;

    for (const record of records) {
      if (state.roots.size >= LIMITS.maxRootsQueued) break;
      if (record.type === 'attributes' && record.target instanceof Element) {
        state.roots.add(record.target);
        continue;
      }
      for (const node of record.addedNodes) {
        if (node instanceof Element) state.roots.add(node);
        if (state.roots.size >= LIMITS.maxRootsQueued) break;
      }
    }

    schedule(LIMITS.debounceMs);
  }

  function schedule(delay) {
    if (!state.enabled) return;
    clearTimeout(state.timer);
    state.timer = setTimeout(scan, delay);
  }

  // ── Barrido ───────────────────────────────────────────────────────────────

  function scan() {
    if (!state.enabled) return;

    // Pestaña oculta: no hay ventana falsa que el usuario pueda estar mirando.
    // Se aplaza hasta que vuelva a estar visible.
    if (document.hidden) {
      state.pendingVisibility = true;
      return;
    }

    if (state.reportsTotal >= LIMITS.maxReportsTotal) return teardown();

    const roots = state.firstPassDone && state.roots.size > 0
      ? [...state.roots]
      : [document.documentElement];
    state.roots.clear();
    state.firstPassDone = true;

    const candidates = collectCandidates(roots);
    for (const element of candidates) {
      const descriptor = describe(element);
      if (descriptor) report(descriptor);
    }
  }

  /**
   * Candidatos: elementos flotantes, por encima de todo y con tamaño de
   * ventana. Ninguna de estas tres cosas significa nada por si sola — un
   * banner de cookies las cumple. Solo sirven para acotar donde mirar.
   */
  function collectCandidates(roots) {
    const out = [];
    const seen = new Set();
    let budget = LIMITS.maxNodesPerPass;

    for (const root of roots) {
      if (!(root instanceof Element) || !root.isConnected) continue;

      // Se recorre el propio nodo y despues su NodeList, SIN copiarla a un
      // array: en el primer barrido `root` es `documentElement`, y duplicar el
      // DOM entero para luego descartar casi todo por presupuesto seria
      // exactamente lo que este detector promete no hacer — pesar en la pagina.
      for (const element of withSelf(root)) {
        if (budget-- <= 0) return out;
        if (seen.has(element)) continue;
        seen.add(element);

        if (!isFloating(element)) continue;

        const rect = element.getBoundingClientRect();
        if (rect.width < LIMITS.minCandidateWidth || rect.height < LIMITS.minCandidateHeight) continue;

        out.push(element);
        if (out.length >= LIMITS.maxCandidates) return out;
      }
    }

    return out;
  }

  /** Itera un elemento y sus descendientes, sin materializar un array nuevo. */
  function* withSelf(root) {
    yield root;
    yield* root.querySelectorAll('*');
  }

  function isFloating(element) {
    let style;
    try {
      style = getComputedStyle(element);
    } catch {
      return false;
    }
    if (style.position !== 'fixed' && style.position !== 'absolute') return false;
    if (style.visibility === 'hidden' || style.display === 'none') return false;
    return zIndexOf(style) >= 100;
  }

  function zIndexOf(style) {
    const z = Number.parseInt(style.zIndex, 10);
    return Number.isFinite(z) ? z : 0;
  }

  // ── Descriptor de un candidato ────────────────────────────────────────────

  /**
   * Convierte un elemento en el descriptor reducido que viaja al service
   * worker. Devuelve null si no hay nada estructuralmente interesante.
   *
   * NUNCA incluye la URL real: el service worker la obtiene de `sender.tab.url`
   * porque una pagina no es una fuente fiable sobre su propia identidad.
   */
  function describe(element) {
    let style;
    try {
      style = getComputedStyle(element);
    } catch {
      return null;
    }

    const rect = element.getBoundingClientRect();
    const vw = Math.max(1, window.innerWidth || document.documentElement.clientWidth || 1);
    const vh = Math.max(1, window.innerHeight || document.documentElement.clientHeight || 1);

    const header = findHeaderStrip(element, rect);
    const claimedHosts = header ? extractHosts(header) : [];

    const sensitive = countSensitiveFields(element);

    const features = {
      fixedOrAbsolute: true,
      highZIndex: true,
      centered: isCentered(rect, vw, vh),
      popupLikeSize: isPopupSized(rect, vw, vh),
      titleBarLike: Boolean(header),
      hostTextInHeader: claimedHosts.length > 0,
      windowControls: header ? hasWindowControls(header) : false,
      canvasOrImageHeader: header ? headerIsPainted(header) : false,
      passwordField: sensitive.password,
      otpField: sensitive.otp,
      paymentField: sensitive.payment,
      appearedAfterAuthAction: Date.now() - state.lastAuthActionAt <= LIMITS.authActionWindowMs,
    };

    // Nada estructural que reportar: se descarta aqui, sin gastar un mensaje.
    const interesting =
      (features.titleBarLike && features.hostTextInHeader) ||
      features.windowControls ||
      (features.centered && features.popupLikeSize);
    if (!interesting) return null;

    const geometry = {
      width: Math.round(rect.width),
      height: Math.round(rect.height),
      top: Math.round(rect.top),
      left: Math.round(rect.left),
      viewportWidth: Math.round(vw),
      viewportHeight: Math.round(vh),
      zIndex: Math.max(0, zIndexOf(style)),
    };

    const counts = {
      sensitiveFields: sensitive.count,
      candidateNodes: 1,
    };

    const descriptor = {
      candidateId: candidateIdFor(features, claimedHosts, geometry),
      claimedHosts,
      counts,
      detector: DETECTOR,
      features,
      geometry,
      observedAt: new Date().toISOString(),
    };

    return pick(descriptor, DESCRIPTOR_KEYS);
  }

  /** Solo las claves declaradas salen del frame. Todo lo demas se queda. */
  function pick(source, keys) {
    const out = {};
    for (const key of keys) if (key in source) out[key] = source[key];
    return out;
  }

  function isCentered(rect, vw, vh) {
    const cx = rect.left + rect.width / 2;
    return Math.abs(cx - vw / 2) <= vw * 0.2 && rect.top >= 0 && rect.top <= vh * 0.5;
  }

  function isPopupSized(rect, vw, vh) {
    if (rect.width < 280 || rect.width > 980) return false;
    if (rect.height < 180 || rect.height > 900) return false;
    return rect.width * rect.height < vw * vh * 0.85;
  }

  /**
   * Franja superior del candidato: el elemento que ocupa el borde de arriba a
   * lo ancho, con altura de barra de titulo. Es donde una ventana falsa dibuja
   * su barra de direcciones.
   */
  function findHeaderStrip(element, rect) {
    let best = null;
    let budget = 40;

    for (const child of element.querySelectorAll('*')) {
      if (budget-- <= 0) break;
      const box = child.getBoundingClientRect();
      if (box.height < 16 || box.height > LIMITS.headerMaxHeight) continue;
      if (box.width < rect.width * 0.6) continue;
      if (box.top - rect.top > 16) continue;
      if (!best || box.top < best.getBoundingClientRect().top) best = child;
    }

    return best;
  }

  /**
   * Extrae nombres de host del texto de la franja superior.
   *
   * Aqui esta la unica lectura de texto de todo el detector, y esta acotada por
   * los cuatro lados: como maximo 240 caracteres, solo de esta franja, solo
   * para sacar hostnames, y el texto original muere al salir de esta funcion.
   * No se guarda, no se envia y no aparece en ningun snapshot ni export.
   */
  function extractHosts(header) {
    const sample = String(header.textContent ?? '').slice(0, LIMITS.maxHeaderTextChars);
    const hosts = [];

    for (const match of sample.matchAll(HOST_RE)) {
      const host = match[0].toLowerCase().replace(/\.+$/, '');
      if (host.length < 4 || host.length > 253) continue;
      if (!hosts.includes(host)) hosts.push(host);
      if (hosts.length >= LIMITS.maxClaimedHosts) break;
    }

    return hosts;
  }

  function hasWindowControls(header) {
    // Un solo boton de cerrar lo tiene cualquier modal. Se exige o bien dos
    // controles distintos, o bien el glifo tipico del marco de ventana.
    if (header.querySelectorAll(WINDOW_CONTROL_SELECTOR).length >= 2) return true;

    const glyphs = String(header.textContent ?? '').slice(0, LIMITS.maxHeaderTextChars);
    let hits = 0;
    for (const ch of glyphs) if (CONTROL_GLYPHS.test(ch)) hits += 1;
    if (hits >= 2) return true;

    // Estilo macOS: tres circulos pequeños en fila.
    let dots = 0;
    let budget = 24;
    for (const child of header.querySelectorAll('*')) {
      if (budget-- <= 0) break;
      const box = child.getBoundingClientRect();
      if (box.width >= 8 && box.width <= 18 && Math.abs(box.width - box.height) <= 3) dots += 1;
    }
    return dots >= 3;
  }

  /**
   * ¿La franja es un canvas o una imagen?
   *
   * Es una señal DEBIL a proposito: si la barra falsa esta pintada, RootCause
   * no puede leer el dominio que muestra, y por tanto no puede confirmar nada.
   * Sirve para saber que se esta mirando algo opaco, no para acusar.
   */
  function headerIsPainted(header) {
    const painted = header.querySelectorAll('canvas,img,svg,picture');
    const headerBox = header.getBoundingClientRect();
    for (const node of painted) {
      const box = node.getBoundingClientRect();
      if (box.width >= headerBox.width * 0.6) return true;
    }
    return false;
  }

  /** Cuenta campos sensibles por su TIPO declarado. Jamas su contenido. */
  function countSensitiveFields(element) {
    const password = element.querySelectorAll(PASSWORD_SELECTOR).length;
    const otp = element.querySelectorAll(OTP_SELECTOR).length;
    const payment = element.querySelectorAll(PAYMENT_SELECTOR).length;
    return {
      password: password > 0,
      otp: otp > 0,
      payment: payment > 0,
      count: Math.min(999, password + otp + payment),
    };
  }

  /**
   * Identificador efimero del candidato: huella de lo OBSERVADO, no de la
   * pagina. Sirve para deduplicar y muere con la pestaña.
   */
  function candidateIdFor(features, claimedHosts, geometry) {
    const shape = [
      Object.keys(features).filter((k) => features[k] === true).sort().join(','),
      claimedHosts.join(','),
      Math.round(geometry.width / 20),
      Math.round(geometry.height / 20),
    ].join('|');

    // FNV-1a de 32 bits: barato, estable y suficiente para deduplicar.
    let hash = 0x811c9dc5;
    for (let i = 0; i < shape.length; i += 1) {
      hash ^= shape.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return `pg-${hash.toString(36)}`;
  }

  // ── Envio ─────────────────────────────────────────────────────────────────

  function report(descriptor) {
    if (state.reported.has(descriptor.candidateId)) return;

    const now = Date.now();
    state.reportTimes = state.reportTimes.filter((t) => now - t < 60_000);
    if (state.reportTimes.length >= LIMITS.maxReportsPerMinute) return;

    state.reported.add(descriptor.candidateId);
    state.reportTimes.push(now);
    state.reportsTotal += 1;

    try {
      chrome.runtime
        .sendMessage({ type: 'page-guard/report', descriptor })
        .then((reply) => {
          if (reply?.enabled === false) teardown();
        })
        .catch(() => {
          // El service worker puede estar dormido o recargandose. Un aviso
          // perdido no justifica reintentos que si podrian molestar.
        });
    } catch {
      // Contexto de extension invalidado (recarga de la extension): se para.
      teardown();
    }
  }
})();
