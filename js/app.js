(function () {
  'use strict';

  /* ========================================================================
     DOM References
     ======================================================================== */
  const root = document.documentElement;
  const appShell = document.getElementById('appShell');
  const sidebarBackdrop = document.getElementById('sidebarBackdrop');
  const sidebarToggleBtn = document.getElementById('sidebarToggleBtn');
  const sidebarCloseBtn = document.getElementById('sidebarCloseBtn');
  const newChatSidebarBtn = document.getElementById('newChatSidebarBtn');
  const conversationsList = document.getElementById('conversationsList');

  const themeToggleBtn = document.getElementById('themeToggleBtn');
  const settingsBtn = document.getElementById('settingsBtn');
  const settingsDialog = document.getElementById('settingsDialog');
  const closeSettingsBtn = document.getElementById('closeSettingsBtn');
  const themeOptionBtns = document.querySelectorAll('[data-theme-option]');
  const fontOptionBtns = document.querySelectorAll('[data-font-option]');
  const enterToSendToggle = document.getElementById('enterToSendToggle');
  const clearChatBtn = document.getElementById('clearChatBtn');

  const chatViewport = document.getElementById('chatViewport');
  const emptyState = document.getElementById('emptyState');
  const messagesList = document.getElementById('messagesList');

  const composerForm = document.getElementById('composerForm');
  const messageInput = document.getElementById('messageInput');
  const sendBtn = document.getElementById('sendBtn');

  // Right-side Context Monitor elements
  const contextMonitor = document.getElementById('contextMonitor');
  const contextMonitorToggleBtn = document.getElementById('contextMonitorToggleBtn');
  const contextMonitorCloseBtn = document.getElementById('contextMonitorCloseBtn');
  const monitorBackdrop = document.getElementById('monitorBackdrop');
  const cmStatusBadge = document.getElementById('cmStatusBadge');
  const cmUsedTokens = document.getElementById('cmUsedTokens');
  const cmCapacityInline = document.getElementById('cmCapacityInline');
  const cmProgressBar = document.getElementById('cmProgressBar');
  const cmProgressFill = document.getElementById('cmProgressFill');
  const cmRemainingTokens = document.getElementById('cmRemainingTokens');
  const cmPercentValue = document.getElementById('cmPercentValue');
  const cmCaption = document.getElementById('cmCaption');
  const cmEmptyNote = document.getElementById('cmEmptyNote');
  const cmActualInput = document.getElementById('cmActualInput');
  const cmActualOutput = document.getElementById('cmActualOutput');
  const cmEstimatedInput = document.getElementById('cmEstimatedInput');
  const cmLastCapacity = document.getElementById('cmLastCapacity');
  const cmModelName = document.getElementById('cmModelName');
  const cmConfiguredCtx = document.getElementById('cmConfiguredCtx');
  const cmUsageStatus = document.getElementById('cmUsageStatus');

  /* ========================================================================
     State & Preferences
     ======================================================================== */
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const mobileMedia = window.matchMedia('(max-width: 768px)');
  const monitorDrawerMedia = window.matchMedia('(max-width: 1024px)');

  const STORAGE_KEYS = {
    theme: 'chat-theme',
    fontSize: 'chat-font-size',
    enterToSend: 'chat-enter-to-send',
    conversations: 'local_ai_assistant_conversations',
  };

  const OLLAMA_MODEL = 'gemma3:1b';
  const CHAT_API_URL = '/api/chat';
  const HEALTH_API_URL = '/api/health';
  const DEFAULT_NUM_CTX = 4096;
  const DEFAULT_NUM_PREDICT = 512;

  // Runtime backend configuration (populated from GET /api/health)
  const backendConfig = {
    model: OLLAMA_MODEL,
    numCtx: DEFAULT_NUM_CTX,
    numPredict: DEFAULT_NUM_PREDICT,
    loaded: false,
  };

  // Conversation sessions (persisted to localStorage)
  let conversations = [];
  let activeConversationId = null;
  let conversationSeq = 0;

  let activeAbortController = null;
  let enterToSend = loadPreference(STORAGE_KEYS.enterToSend, 'true') !== 'false';
  let currentFontSize = loadPreference(STORAGE_KEYS.fontSize, 'md');
  let activeReplyTimer = null;
  let activeStreamTimer = null;
  let isGenerating = false;

  const COPY_ICON = `
    <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <rect width="14" height="14" x="8" y="8" rx="2" ry="2" />
      <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
    </svg>`;

  const CHECK_ICON = `
    <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M20 6 9 17l-5-5" />
    </svg>`;

  function loadPreference(key, fallback) {
    try {
      const value = localStorage.getItem(key);
      return value !== null ? value : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function savePreference(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch (_) {}
  }

  /* ========================================================================
     Theme Toggle (with View Transitions API radial reveal)
     ======================================================================== */
  function getTheme() {
    return root.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
  }

  function syncThemeUI(theme) {
    const isDark = theme === 'dark';
    themeToggleBtn.setAttribute('aria-checked', String(isDark));
    themeToggleBtn.setAttribute(
      'aria-label',
      isDark ? 'Switch to light mode' : 'Switch to dark mode'
    );
    themeToggleBtn.title = isDark ? 'Switch to light mode' : 'Switch to dark mode';

    themeOptionBtns.forEach((btn) => {
      const active = btn.dataset.themeOption === theme;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }

  let activeThemeTransition = null;
  let activeFallbackRaf = null;
  let activeVtCleanupTimer = null;

  const WAVE_STYLE_ID = 'liquid-vt-style';
  const GLOW_LAYER_ID = 'liquid-glow-layer';
  const WAVE_DURATION_MS = 1550;

  /**
   * Compute an array of organic, irregular multi-harmonic liquid-wave coordinates
   * centered on the exact toggle button screen coordinates (cx, cy).
   */
  function buildLiquidCoords(cx, cy, baseRadius, phase, vw, vh, radiusOffset) {
    const segments = 120;
    const coords = new Array(segments);
    const ampScale = Math.min(1, Math.max(0, baseRadius) / 130);

    for (let i = 0; i < segments; i++) {
      const theta = (i / segments) * Math.PI * 2;
      const wave =
        0.13 * Math.sin(theta * 3 + phase * 1.35) +
        0.09 * Math.cos(theta * 5 - phase * 1.85) +
        0.052 * Math.sin(theta * 7 + phase * 2.4) +
        0.028 * Math.cos(theta * 11 - phase * 3.1) +
        0.015 * Math.sin(theta * 15 + phase * 4.2);

      const r = Math.max(0, baseRadius * (1 + wave * ampScale) + radiusOffset);
      const x = cx + Math.cos(theta) * r;
      const y = cy + Math.sin(theta) * r;
      coords[i] = `${((x / vw) * 100).toFixed(2)}% ${((y / vh) * 100).toFixed(2)}%`;
    }

    return coords;
  }

  function buildLiquidPolygon(cx, cy, baseRadius, phase, vw, vh) {
    return `polygon(${buildLiquidCoords(cx, cy, baseRadius, phase, vw, vh, 0).join(',')})`;
  }

  /**
   * Build a hollow organic ribbon (evenodd) that sits directly along the moving
   * wave boundary so the purple/cyan glow hugs every peak and valley.
   */
  function buildLiquidRingPolygon(cx, cy, baseRadius, phase, vw, vh, outerPad, innerPad) {
    const outer = buildLiquidCoords(cx, cy, baseRadius, phase, vw, vh, outerPad);
    // Reverse inner ring winding order for clean evenodd hollow cutout
    const inner = buildLiquidCoords(cx, cy, baseRadius, phase, vw, vh, -innerPad).reverse();
    return `polygon(evenodd, ${outer.join(',')}, ${outer[0]}, ${inner.join(',')}, ${inner[0]})`;
  }

  /**
   * Compute SVG path string matching the exact same organic liquid wave geometry.
   */
  function buildLiquidSvgPath(cx, cy, baseRadius, phase) {
    const segments = 72;
    const ampScale = Math.min(1, baseRadius / 130);
    let d = '';

    for (let i = 0; i < segments; i++) {
      const theta = (i / segments) * Math.PI * 2;
      const wave =
        0.14 * Math.sin(theta * 3 + phase * 1.35) +
        0.095 * Math.cos(theta * 5 - phase * 1.85) +
        0.055 * Math.sin(theta * 7 + phase * 2.4) +
        0.032 * Math.cos(theta * 11 - phase * 3.1) +
        0.018 * Math.sin(theta * 15 + phase * 4.2);

      const r = Math.max(0, baseRadius * (1 + wave * ampScale));
      const x = (cx + Math.cos(theta) * r).toFixed(1);
      const y = (cy + Math.sin(theta) * r).toFixed(1);
      d += i === 0 ? `M${x},${y}` : ` L${x},${y}`;
    }

    return `${d} Z`;
  }

  /**
   * Easing curve:
   *   0–14%  (~0–220ms):   Initial glowing liquid droplet formation
   *   14–82% (~220–1270ms): Flowing wave sweep across the entire viewport
   *   82–100%(~1270–1550ms): Full coverage & smooth glow dissolve
   */
  function easeLiquidRadius(t) {
    if (t <= 0.14) {
      const p = t / 0.14;
      return 0.05 * (p * p * (3 - 2 * p));
    }
    if (t <= 0.82) {
      const p = (t - 0.14) / 0.68;
      const eased = 1 - Math.pow(1 - p, 2.25);
      return 0.05 + eased * 0.95;
    }
    return 1;
  }

  /**
   * Compute consistent 3-layer purple/cyan energy drop-shadow string.
   * Always keeps identical function count so CSS/WAAPI interpolates cleanly.
   */
  function buildGlowFilter(t) {
    let glow = 1;
    if (t < 0.12) {
      glow = 0.55 + (t / 0.12) * 0.45;
    } else if (t > 0.78) {
      glow = Math.max(0, 1 - (t - 0.78) / 0.22);
    }

    const coreA = (0.9 * glow).toFixed(3);
    const purpleA = (0.95 * glow).toFixed(3);
    const cyanA = (0.78 * glow).toFixed(3);
    const innerBlur = (4 * glow).toFixed(1);
    const midBlur = (14 * glow).toFixed(1);
    const outerBlur = (28 * glow).toFixed(1);

    return `drop-shadow(0 0 ${innerBlur}px rgba(224,242,254,${coreA})) drop-shadow(0 0 ${midBlur}px rgba(168,85,247,${purpleA})) drop-shadow(0 0 ${outerBlur}px rgba(34,211,238,${cyanA}))`;
  }

  function removeWaveStyle() {
    if (activeVtCleanupTimer !== null) {
      clearTimeout(activeVtCleanupTimer);
      activeVtCleanupTimer = null;
    }
    const existing = document.getElementById(WAVE_STYLE_ID);
    if (existing) existing.remove();
    const glowLayer = document.getElementById(GLOW_LAYER_ID);
    if (glowLayer) glowLayer.remove();
  }

  /**
   * Inject CSS @keyframes BEFORE calling document.startViewTransition so
   * Chromium registers the full animation duration synchronously (no microtask race).
   */
  function injectLiquidWaveKeyframes(cx, cy, maxRadius, vw, vh) {
    removeWaveStyle();

    const steps = 28;
    let revealFrames = '';
    let glowFrames = '';

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const pct = (t * 100).toFixed(2);
      const baseRadius = easeLiquidRadius(t) * maxRadius;
      const phase = t * Math.PI * 2.6;

      // Exact organic theme reveal boundary
      const clipPath = buildLiquidPolygon(cx, cy, baseRadius, phase, vw, vh);
      revealFrames += `${pct}%{clip-path:${clipPath};}\n`;

      // Glowing purple/cyan hollow ribbon tracking the exact wave boundary
      let opacity = 0.92;
      if (t < 0.08) {
        opacity = 0.35 + (t / 0.08) * 0.57;
      } else if (t > 0.78) {
        opacity = Math.max(0, (1 - (t - 0.78) / 0.22) * 0.92);
      }

      const outerPad = baseRadius < 18 ? 8 : 14;
      const innerPad = Math.min(baseRadius * 0.6, 8);
      const ringClip = buildLiquidRingPolygon(
        cx,
        cy,
        baseRadius,
        phase,
        vw,
        vh,
        outerPad,
        innerPad
      );
      glowFrames += `${pct}%{clip-path:${ringClip};opacity:${opacity.toFixed(3)};}\n`;
    }

    const styleEl = document.createElement('style');
    styleEl.id = WAVE_STYLE_ID;
    styleEl.textContent = `
@keyframes liquid-wave-reveal {
${revealFrames}
}
@keyframes liquid-wave-glow {
${glowFrames}
}
::view-transition-group(root) {
  z-index: 1 !important;
}
::view-transition-old(root) {
  animation: none !important;
  mix-blend-mode: normal !important;
  z-index: 1 !important;
}
::view-transition-new(root) {
  animation: liquid-wave-reveal ${WAVE_DURATION_MS}ms linear both !important;
  mix-blend-mode: normal !important;
  z-index: 2 !important;
}
::view-transition-group(liquid-glow) {
  z-index: 3 !important;
  animation: none !important;
}
::view-transition-old(liquid-glow) {
  display: none !important;
}
::view-transition-new(liquid-glow) {
  animation: liquid-wave-glow ${WAVE_DURATION_MS}ms linear both !important;
  filter: blur(7px) !important;
  mix-blend-mode: normal !important;
}
`;
    document.head.appendChild(styleEl);
  }

  function cancelFallbackOverlay() {
    if (activeFallbackRaf !== null) {
      cancelAnimationFrame(activeFallbackRaf);
      activeFallbackRaf = null;
    }
    const oldOverlay = document.querySelector('.liquid-fallback-overlay');
    if (oldOverlay) oldOverlay.remove();
  }

  /**
   * Reliable DOM/SVG fallback when View Transitions API is unavailable or fails.
   * Shows the new theme inside a glowing organic SVG wave expanding over the old theme.
   */
  function runFallbackLiquidWave(cx, cy, maxRadius, nextTheme, applyChange) {
    cancelFallbackOverlay();

    const vw = window.innerWidth || 1;
    const vh = window.innerHeight || 1;
    const prevBg = getComputedStyle(document.body).backgroundColor;

    // Create overlay showing a visual snapshot of the old theme background
    // and sweeping a glowing organic SVG liquid wave before revealing the new theme
    const overlay = document.createElement('div');
    overlay.className = 'liquid-fallback-overlay';
    overlay.setAttribute('aria-hidden', 'true');

    const oldLayer = document.createElement('div');
    oldLayer.className = 'liquid-fallback-old';
    oldLayer.style.backgroundColor = prevBg;
    overlay.appendChild(oldLayer);

    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('class', 'liquid-fallback-glow');
    svg.setAttribute('viewBox', `0 0 ${vw} ${vh}`);
    svg.setAttribute('preserveAspectRatio', 'none');

    const defs = document.createElementNS(svgNS, 'defs');
    const grad = document.createElementNS(svgNS, 'linearGradient');
    grad.setAttribute('id', 'liquidWaveGrad');
    grad.setAttribute('x1', '0%');
    grad.setAttribute('y1', '0%');
    grad.setAttribute('x2', '100%');
    grad.setAttribute('y2', '100%');

    const stop1 = document.createElementNS(svgNS, 'stop');
    stop1.setAttribute('offset', '0%');
    stop1.setAttribute('stop-color', '#a855f7');
    const stop2 = document.createElementNS(svgNS, 'stop');
    stop2.setAttribute('offset', '50%');
    stop2.setAttribute('stop-color', '#22d3ee');
    const stop3 = document.createElementNS(svgNS, 'stop');
    stop3.setAttribute('offset', '100%');
    stop3.setAttribute('stop-color', '#c084fc');

    grad.append(stop1, stop2, stop3);
    defs.appendChild(grad);
    svg.appendChild(defs);

    const newBgPath = document.createElementNS(svgNS, 'path');
    newBgPath.setAttribute('fill', nextTheme === 'dark' ? '#212121' : '#ffffff');
    newBgPath.setAttribute('stroke', 'url(#liquidWaveGrad)');
    newBgPath.setAttribute('stroke-width', '8');
    svg.appendChild(newBgPath);

    overlay.appendChild(svg);
    document.body.appendChild(overlay);

    const startTime = performance.now();
    let swapped = false;

    function tick(now) {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / WAVE_DURATION_MS);
      const baseRadius = easeLiquidRadius(t) * maxRadius;
      const phase = t * Math.PI * 2.6;

      newBgPath.setAttribute('d', buildLiquidSvgPath(cx, cy, baseRadius, phase));

      if (!swapped && t >= 0.48) {
        swapped = true;
        applyChange();
      }

      if (t > 0.75) {
        const fade = Math.max(0, 1 - (t - 0.75) / 0.25);
        overlay.style.opacity = fade.toFixed(3);
      }

      if (t < 1) {
        activeFallbackRaf = requestAnimationFrame(tick);
      } else {
        if (!swapped) applyChange();
        cancelFallbackOverlay();
      }
    }

    activeFallbackRaf = requestAnimationFrame(tick);
  }

  function setTheme(nextTheme, originEl) {
    if (nextTheme !== 'light' && nextTheme !== 'dark') return;
    if (nextTheme === getTheme()) {
      syncThemeUI(nextTheme);
      return;
    }

    const applyChange = () => {
      root.setAttribute('data-theme', nextTheme);
      savePreference(STORAGE_KEYS.theme, nextTheme);
      syncThemeUI(nextTheme);
    };

    const applyChangeWithGlow = () => {
      applyChange();
      if (!document.getElementById(GLOW_LAYER_ID)) {
        const glowLayer = document.createElement('div');
        glowLayer.id = GLOW_LAYER_ID;
        glowLayer.className = 'liquid-glow-layer';
        glowLayer.setAttribute('aria-hidden', 'true');
        document.body.appendChild(glowLayer);
      }
    };

    if (prefersReducedMotion.matches) {
      applyChange();
      return;
    }

    const rect = (originEl || themeToggleBtn).getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const vw = window.innerWidth || 1;
    const vh = window.innerHeight || 1;

    // Ensure maxRadius completely covers all 4 viewport corners even at wave troughs
    const maxDistX = Math.max(cx, vw - cx);
    const maxDistY = Math.max(cy, vh - cy);
    const maxRadius = Math.hypot(maxDistX, maxDistY) * 1.48;

    const supportsViewTransition = typeof document.startViewTransition === 'function';
    if (!supportsViewTransition) {
      runFallbackLiquidWave(cx, cy, maxRadius, nextTheme, applyChange);
      return;
    }

    // Cancel any overlapping transition cleanly
    cancelFallbackOverlay();
    if (activeThemeTransition && typeof activeThemeTransition.skipTransition === 'function') {
      activeThemeTransition.skipTransition();
    }

    // Inject @keyframes synchronously BEFORE starting the View Transition
    injectLiquidWaveKeyframes(cx, cy, maxRadius, vw, vh);

    let transition;
    try {
      transition = document.startViewTransition(applyChangeWithGlow);
    } catch (_) {
      removeWaveStyle();
      runFallbackLiquidWave(cx, cy, maxRadius, nextTheme, applyChange);
      return;
    }

    activeThemeTransition = transition;

    // Safety cleanup in case browser cancels transition without firing finished
    activeVtCleanupTimer = setTimeout(() => {
      if (activeThemeTransition === transition) {
        activeThemeTransition = null;
        removeWaveStyle();
      }
    }, WAVE_DURATION_MS + 400);

    transition.finished
      .catch(() => {})
      .finally(() => {
        if (activeThemeTransition === transition) {
          activeThemeTransition = null;
          removeWaveStyle();
        }
      });
  }

  /* ========================================================================
     Font Size & Enter-to-Send Preferences
     ======================================================================== */
  function setFontSize(size) {
    if (size !== 'sm' && size !== 'md' && size !== 'lg') size = 'md';
    currentFontSize = size;
    root.setAttribute('data-font-size', size);
    savePreference(STORAGE_KEYS.fontSize, size);

    fontOptionBtns.forEach((btn) => {
      const active = btn.dataset.fontOption === size;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }

  function setEnterToSend(enabled) {
    enterToSend = Boolean(enabled);
    savePreference(STORAGE_KEYS.enterToSend, String(enterToSend));
    enterToSendToggle.setAttribute('aria-checked', String(enterToSend));
  }

  /* ========================================================================
     Sidebar Handling (Desktop collapse + Mobile drawer)
     ======================================================================== */
  function toggleSidebar() {
    if (mobileMedia.matches) {
      const isOpen = appShell.classList.toggle('sidebar-mobile-open');
      sidebarToggleBtn.setAttribute('aria-expanded', String(isOpen));
      return;
    }
    const isCollapsed = appShell.classList.toggle('sidebar-collapsed');
    sidebarToggleBtn.setAttribute('aria-expanded', String(!isCollapsed));
  }

  function closeSidebar() {
    if (mobileMedia.matches) {
      appShell.classList.remove('sidebar-mobile-open');
      sidebarToggleBtn.setAttribute('aria-expanded', 'false');
    } else {
      appShell.classList.add('sidebar-collapsed');
      sidebarToggleBtn.setAttribute('aria-expanded', 'false');
    }
  }

  /* ========================================================================
     Settings Dialog
     ======================================================================== */
  function openSettings() {
    if (mobileMedia.matches) {
      appShell.classList.remove('sidebar-mobile-open');
    }
    if (typeof settingsDialog.showModal === 'function') {
      settingsDialog.showModal();
    } else {
      settingsDialog.setAttribute('open', '');
    }
  }

  function closeSettings() {
    if (typeof settingsDialog.close === 'function') {
      settingsDialog.close();
    } else {
      settingsDialog.removeAttribute('open');
    }
  }

  /* ========================================================================
     Backend Health Config & Token Estimation Helpers
     ======================================================================== */
  async function loadBackendConfig() {
    try {
      const response = await fetch(HEALTH_API_URL, { method: 'GET' });
      if (!response.ok) {
        console.warn(`[Config] /api/health returned status ${response.status}; using defaults.`);
        return;
      }

      const data = await response.json();
      if (!data || typeof data !== 'object') {
        console.warn('[Config] Invalid /api/health response; using defaults.');
        return;
      }

      if (typeof data.model === 'string' && data.model.trim()) {
        backendConfig.model = data.model.trim();
      }

      if (typeof data.num_ctx === 'number' && Number.isFinite(data.num_ctx) && data.num_ctx > 0) {
        backendConfig.numCtx = Math.floor(data.num_ctx);
      }

      if (
        typeof data.num_predict === 'number' &&
        Number.isFinite(data.num_predict) &&
        data.num_predict > 0
      ) {
        backendConfig.numPredict = Math.floor(data.num_predict);
      }

      backendConfig.loaded = true;
    } catch (err) {
      console.warn('[Config] Could not fetch /api/health; using defaults:', err);
    } finally {
      renderContextMonitor();
    }
  }

  function toNonNegativeNumber(value, fallback = 0) {
    return typeof value === 'number' && Number.isFinite(value) && value >= 0
      ? value
      : fallback;
  }

  function sanitizeUsage(raw) {
    if (!raw || typeof raw !== 'object') return null;

    const hasTokenCounts =
      typeof raw.promptTokens === 'number' || typeof raw.completionTokens === 'number';
    if (!hasTokenCounts) return null;

    const numCtx =
      typeof raw.numCtx === 'number' && Number.isFinite(raw.numCtx) && raw.numCtx > 0
        ? Math.floor(raw.numCtx)
        : backendConfig.numCtx;

    return {
      promptTokens: Math.floor(toNonNegativeNumber(raw.promptTokens, 0)),
      completionTokens: Math.floor(toNonNegativeNumber(raw.completionTokens, 0)),
      promptEvalDuration: toNonNegativeNumber(raw.promptEvalDuration, 0),
      evalDuration: toNonNegativeNumber(raw.evalDuration, 0),
      totalDuration: toNonNegativeNumber(raw.totalDuration, 0),
      numCtx,
    };
  }

  function extractUsageFromDoneChunk(payload) {
    if (!payload || payload.done !== true) return null;

    const hasPrompt = typeof payload.prompt_eval_count === 'number';
    const hasEval = typeof payload.eval_count === 'number';
    if (!hasPrompt && !hasEval) return null;

    return sanitizeUsage({
      promptTokens: hasPrompt ? payload.prompt_eval_count : 0,
      completionTokens: hasEval ? payload.eval_count : 0,
      promptEvalDuration: payload.prompt_eval_duration,
      evalDuration: payload.eval_duration,
      totalDuration: payload.total_duration,
      numCtx: payload.num_ctx,
    });
  }

  /**
   * Lightweight pre-request input token estimator.
   *
   * Limitations:
   * - Uses a ~4 characters-per-token heuristic plus small per-message formatting overhead.
   * - This is ONLY an estimate and NOT exact Gemma SentencePiece tokenization;
   *   actual counts can vary (typically ~15–25%) on code, punctuation, numbers, or non-English text.
   * - Never overwrites actual usage counts reported by Ollama.
   */
  function estimateInputTokens(messages) {
    if (!Array.isArray(messages) || messages.length === 0) {
      return { estimatedTokens: 0, isEstimate: true, numCtx: backendConfig.numCtx };
    }

    const CHARS_PER_TOKEN = 4;
    const PER_MESSAGE_OVERHEAD = 4;
    const CONVERSATION_OVERHEAD = 2;

    let total = CONVERSATION_OVERHEAD;
    for (const msg of messages) {
      if (!msg || typeof msg.content !== 'string') continue;
      total += Math.ceil(msg.content.length / CHARS_PER_TOKEN) + PER_MESSAGE_OVERHEAD;
    }

    return {
      estimatedTokens: total,
      isEstimate: true,
      numCtx: backendConfig.numCtx,
    };
  }

  /* ========================================================================
     Dynamic Context Budget & Pure Context Builder (Feature 4B)
     ======================================================================== */
  /**
   * Compute dynamic input token budget safely across any context-window size.
   * Never forces a minimum input budget that could exceed numCtx.
   */
  function calculateContextBudget(numCtx, requestedReserve) {
    const safeNumCtx =
      typeof numCtx === 'number' && Number.isFinite(numCtx) && numCtx > 0
        ? Math.floor(numCtx)
        : DEFAULT_NUM_CTX;

    const rawReserve =
      typeof requestedReserve === 'number' &&
      Number.isFinite(requestedReserve) &&
      requestedReserve > 0
        ? Math.floor(requestedReserve)
        : Math.min(DEFAULT_NUM_PREDICT, Math.max(1, Math.floor(safeNumCtx / 4)));

    // Reserve generation tokens without consuming more than half of tiny windows
    const reservedResponseTokens = Math.min(
      rawReserve,
      Math.max(0, Math.floor(safeNumCtx * 0.5))
    );

    const remainingAfterReserve = Math.max(0, safeNumCtx - reservedResponseTokens);

    // Conservative safety margin to absorb ~4 chars/token estimator drift
    const targetMargin =
      safeNumCtx >= 1024
        ? Math.max(128, Math.ceil(safeNumCtx * 0.08))
        : Math.ceil(safeNumCtx * 0.08);
    const safetyMargin = Math.min(targetMargin, remainingAfterReserve);

    const availableInputBudget = Math.max(0, remainingAfterReserve - safetyMargin);

    return {
      numCtx: safeNumCtx,
      reservedResponseTokens,
      safetyMargin,
      availableInputBudget,
    };
  }

  /**
   * Pure read-only context builder.
   * Never mutates conversation.messages.
   *
   * Feature 4B behaviour:
   * - Preserves full history when no summary memory exists.
   * - Does NOT silently discard older messages.
   * - Reports overBudget and wouldOmitCount so the UI and caller know when
   *   the active conversation exceeds the safe input budget.
   */
  function buildContextMessages(conversation, options = {}) {
    const numCtx =
      typeof options.numCtx === 'number' ? options.numCtx : backendConfig.numCtx;
    const requestedReserve =
      typeof options.numPredict === 'number'
        ? options.numPredict
        : backendConfig.numPredict;

    const budget = calculateContextBudget(numCtx, requestedReserve);
    const rawMessages =
      conversation && Array.isArray(conversation.messages)
        ? conversation.messages
        : [];

    // Copy strictly to role/content objects for Ollama
    const fullHistory = rawMessages
      .filter(
        (msg) =>
          msg &&
          (msg.role === 'system' || msg.role === 'user' || msg.role === 'assistant') &&
          typeof msg.content === 'string' &&
          msg.content.trim().length > 0
      )
      .map(({ role, content }) => ({ role, content }));

    const totalEstimated = estimateInputTokens(fullHistory).estimatedTokens;
    const overBudget = totalEstimated > budget.availableInputBudget;

    // Calculate how many oldest messages would need to be omitted to fit strictly
    let wouldOmitCount = 0;
    if (overBudget && fullHistory.length > 0) {
      let running = 2; // CONVERSATION_OVERHEAD
      let fittingCount = 0;
      for (let i = fullHistory.length - 1; i >= 0; i--) {
        const msgCost = Math.ceil(fullHistory[i].content.length / 4) + 4;
        if (running + msgCost > budget.availableInputBudget) break;
        running += msgCost;
        fittingCount += 1;
      }
      wouldOmitCount = fullHistory.length - fittingCount;
    }

    return {
      messages: fullHistory,
      budget,
      breakdown: {
        system: 0,
        summary: 0,
        facts: 0,
        retrieval: 0,
        recent: totalEstimated,
        totalEstimated,
      },
      selectedMessageCount: fullHistory.length,
      omittedMessageCount: 0,
      wouldOmitCount,
      overBudget,
      truncated: false,
    };
  }

  /* ========================================================================
     Conversation Sessions (Persisted in localStorage) & Live Ollama Streaming
     ======================================================================== */
  function saveConversations() {
    try {
      const payload = {
        activeConversationId,
        conversations: conversations.map((conv) => ({
          id: conv.id,
          title: conv.title,
          messages: conv.messages.map((msg) => ({
            role: msg.role,
            content: msg.content,
          })),
          ...(conv.lastUsage ? { lastUsage: sanitizeUsage(conv.lastUsage) } : {}),
        })),
      };
      localStorage.setItem(STORAGE_KEYS.conversations, JSON.stringify(payload));
    } catch (err) {
      console.warn('[Storage] Could not save conversations to localStorage:', err);
    }
  }

  function loadConversations() {
    let raw = null;
    try {
      raw = localStorage.getItem(STORAGE_KEYS.conversations);
    } catch (err) {
      console.warn('[Storage] localStorage is unavailable:', err);
      return false;
    }

    if (raw === null) {
      return false;
    }

    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      console.warn('[Storage] Corrupted conversation data in localStorage; resetting:', err);
      return false;
    }

    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.conversations)) {
      console.warn('[Storage] Invalid conversation payload structure; resetting.');
      return false;
    }

    const validConversations = [];
    const seenIds = new Set();

    for (const item of parsed.conversations) {
      if (!item || typeof item !== 'object') continue;
      if (typeof item.id !== 'string' || !item.id.trim() || seenIds.has(item.id)) continue;
      if (!Array.isArray(item.messages)) continue;

      const validMessages = [];
      for (const msg of item.messages) {
        if (!msg || typeof msg !== 'object') continue;
        if (
          (msg.role === 'user' || msg.role === 'assistant' || msg.role === 'system') &&
          typeof msg.content === 'string'
        ) {
          validMessages.push({ role: msg.role, content: msg.content });
        }
      }

      const title =
        typeof item.title === 'string' && item.title.trim()
          ? item.title.trim()
          : 'New chat';

      seenIds.add(item.id);
      validConversations.push({
        id: item.id,
        title,
        messages: validMessages,
        lastUsage: sanitizeUsage(item.lastUsage),
        lastEstimate: null,
        lastContextReport: null,
      });

      // Keep sequence counter ahead of any restored ID suffix
      const seqMatch = item.id.match(/-(\d+)$/);
      if (seqMatch) {
        const num = Number(seqMatch[1]);
        if (Number.isFinite(num) && num > conversationSeq) {
          conversationSeq = num;
        }
      }
    }

    if (validConversations.length === 0) {
      console.warn('[Storage] No valid conversations found in localStorage; starting fresh.');
      return false;
    }

    conversations = validConversations;

    const savedActiveId = parsed.activeConversationId;
    const hasValidActive =
      typeof savedActiveId === 'string' &&
      validConversations.some((conv) => conv.id === savedActiveId);

    activeConversationId = hasValidActive ? savedActiveId : validConversations[0].id;
    return true;
  }

  function generateConversationId() {
    conversationSeq += 1;
    return `conv-${Date.now()}-${conversationSeq}`;
  }

  function deriveConversationTitle(text) {
    const clean = text.replace(/\s+/g, ' ').trim();
    if (!clean) return 'New chat';
    return clean.length > 36 ? `${clean.slice(0, 36).trim()}…` : clean;
  }

  function createConversation() {
    const conversation = {
      id: generateConversationId(),
      title: 'New chat',
      messages: [],
      lastUsage: null,
      lastEstimate: null,
      lastContextReport: null,
    };
    conversations.unshift(conversation);
    return conversation;
  }

  function getActiveConversation() {
    return conversations.find((conv) => conv.id === activeConversationId) || null;
  }

  function renderConversationList() {
    conversationsList.innerHTML = '';

    for (const conv of conversations) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'conversation-item';
      btn.textContent = conv.title;
      btn.title = conv.title;
      btn.dataset.conversationId = conv.id;

      const isActive = conv.id === activeConversationId;
      btn.classList.toggle('is-active', isActive);
      if (isActive) {
        btn.setAttribute('aria-current', 'true');
      }

      btn.addEventListener('click', () => {
        switchConversation(conv.id);
      });

      conversationsList.appendChild(btn);
    }
  }

  /* ========================================================================
     Right-Side Context Usage Monitor
     ======================================================================== */
  function formatTokenCount(value) {
    return typeof value === 'number' && Number.isFinite(value)
      ? Math.max(0, Math.round(value)).toLocaleString()
      : '—';
  }

  function toggleContextMonitor() {
    if (monitorDrawerMedia.matches) {
      const isOpen = appShell.classList.toggle('monitor-mobile-open');
      contextMonitorToggleBtn.setAttribute('aria-expanded', String(isOpen));
      return;
    }
    const isCollapsed = appShell.classList.toggle('monitor-collapsed');
    contextMonitorToggleBtn.setAttribute('aria-expanded', String(!isCollapsed));
  }

  function closeContextMonitor() {
    if (monitorDrawerMedia.matches) {
      appShell.classList.remove('monitor-mobile-open');
      contextMonitorToggleBtn.setAttribute('aria-expanded', 'false');
    } else {
      appShell.classList.add('monitor-collapsed');
      contextMonitorToggleBtn.setAttribute('aria-expanded', 'false');
    }
  }

  function renderContextMonitor() {
    const active = getActiveConversation();
    const messages = active ? active.messages : [];
    const actual = active && active.lastUsage ? active.lastUsage : null;
    const configuredCtx = backendConfig.numCtx > 0 ? backendConfig.numCtx : DEFAULT_NUM_CTX;
    const capacity = actual && actual.numCtx > 0 ? actual.numCtx : configuredCtx;

    // Model info always reflects backendConfig
    cmModelName.textContent = backendConfig.model;
    cmConfiguredCtx.textContent = formatTokenCount(configuredCtx);

    // Pre-request estimate for current conversation (never overwrites actual usage)
    const contextPreview = messages.length > 0 ? buildContextMessages(active) : null;
    const nextEstimate = contextPreview
      ? {
          estimatedTokens: contextPreview.breakdown.totalEstimated,
          isEstimate: true,
          numCtx: contextPreview.budget.numCtx,
        }
      : null;

    // Determine primary utilization display without summing prompt + completion
    let statusKey = 'waiting';
    let statusLabel = 'Waiting';
    let used = null;
    let captionText = 'Waiting for first response from Ollama.';

    const hasInFlightEstimate =
      isGenerating &&
      active &&
      active.lastEstimate &&
      typeof active.lastEstimate.estimatedTokens === 'number';

    if (hasInFlightEstimate) {
      statusKey = 'estimated';
      statusLabel = 'Estimated';
      used = active.lastEstimate.estimatedTokens;
      captionText =
        'Generating response — bar shows approximate input tokens for the current request.';
    } else if (actual) {
      statusKey = 'actual';
      statusLabel = 'Actual';
      used = actual.promptTokens;
      captionText =
        'Latest actual prompt tokens reported by Ollama (prompt_eval_count).';
    } else if (nextEstimate) {
      statusKey = 'estimated';
      statusLabel = 'Estimated';
      used = nextEstimate.estimatedTokens;
      captionText =
        'No actual metadata available yet — bar shows approximate input estimate.';
    }

    cmStatusBadge.dataset.status = statusKey;
    cmStatusBadge.textContent = statusLabel;
    cmUsageStatus.textContent = statusLabel;

    cmCapacityInline.textContent = `/ ${formatTokenCount(capacity)} tokens`;

    if (used === null) {
      cmUsedTokens.textContent = '—';
      cmRemainingTokens.textContent = formatTokenCount(capacity);
      cmPercentValue.textContent = '0%';
      cmProgressBar.setAttribute('aria-valuenow', '0');
      cmProgressFill.style.transform = 'scaleX(0)';
      cmProgressFill.dataset.level = 'normal';
    } else {
      const remaining = Math.max(0, capacity - used);
      const percentage = capacity > 0 ? Math.min(100, (used / capacity) * 100) : 0;
      const roundedPct = percentage < 10 && percentage > 0 ? percentage.toFixed(1) : Math.round(percentage);

      cmUsedTokens.textContent = statusKey === 'estimated'
        ? `~${formatTokenCount(used)}`
        : formatTokenCount(used);
      cmRemainingTokens.textContent = formatTokenCount(remaining);
      cmPercentValue.textContent = `${roundedPct}%`;
      cmProgressBar.setAttribute('aria-valuenow', String(Math.round(percentage)));
      cmProgressFill.style.transform = `scaleX(${(percentage / 100).toFixed(4)})`;
      cmProgressFill.dataset.level =
        percentage >= 85 ? 'high' : percentage >= 70 ? 'warn' : 'normal';
    }

    if (contextPreview && contextPreview.overBudget) {
      captionText += ` Exceeds safe input budget (${formatTokenCount(contextPreview.budget.availableInputBudget)} avail.; ${contextPreview.wouldOmitCount} oldest msg(s) would be omitted once summarization is enabled).`;
    }

    cmCaption.textContent = captionText;

    // Breakdown rows: keep actual counts strictly separate from estimates
    cmEmptyNote.classList.toggle('is-hidden', Boolean(actual));
    if (actual) {
      cmActualInput.textContent = formatTokenCount(actual.promptTokens);
      cmActualOutput.textContent = formatTokenCount(actual.completionTokens);
      cmLastCapacity.textContent = formatTokenCount(actual.numCtx);
    } else {
      cmActualInput.textContent = 'Unavailable';
      cmActualOutput.textContent = 'Unavailable';
      cmLastCapacity.textContent = '—';
    }

    if (hasInFlightEstimate) {
      cmEstimatedInput.textContent = `~${formatTokenCount(active.lastEstimate.estimatedTokens)} (approx.)`;
    } else if (nextEstimate) {
      cmEstimatedInput.textContent = `~${formatTokenCount(nextEstimate.estimatedTokens)} (approx.)`;
    } else {
      cmEstimatedInput.textContent = '—';
    }
  }

  function renderActiveConversation() {
    const active = getActiveConversation();
    messagesList.innerHTML = '';

    if (active) {
      for (const msg of active.messages) {
        const { row } = createMessageRow(msg.role, msg.content);
        messagesList.appendChild(row);
      }
    }

    updateEmptyState();
    scrollToBottom();
    renderContextMonitor();
  }

  function startNewChat() {
    cancelActiveTimers();
    const conv = createConversation();
    activeConversationId = conv.id;
    saveConversations();
    renderConversationList();
    renderActiveConversation();
    resizeTextarea();
    if (mobileMedia.matches) closeSidebar();
    messageInput.focus();
  }

  function switchConversation(conversationId) {
    if (conversationId === activeConversationId) {
      if (mobileMedia.matches) closeSidebar();
      messageInput.focus();
      return;
    }

    const exists = conversations.some((conv) => conv.id === conversationId);
    if (!exists) return;

    cancelActiveTimers();
    activeConversationId = conversationId;
    saveConversations();
    renderConversationList();
    renderActiveConversation();
    resizeTextarea();
    if (mobileMedia.matches) closeSidebar();
    messageInput.focus();
  }

  function cancelActiveTimers() {
    if (activeAbortController !== null) {
      activeAbortController.abort();
      activeAbortController = null;
    }
    if (activeReplyTimer !== null) {
      clearTimeout(activeReplyTimer);
      activeReplyTimer = null;
    }
    if (activeStreamTimer !== null) {
      clearInterval(activeStreamTimer);
      activeStreamTimer = null;
    }
    isGenerating = false;
  }

  function updateEmptyState() {
    const hasMessages = messagesList.children.length > 0;
    emptyState.classList.toggle('is-hidden', hasMessages);
  }

  function scrollToBottom() {
    chatViewport.scrollTop = chatViewport.scrollHeight;
  }

  function resizeTextarea() {
    messageInput.style.height = 'auto';
    const nextHeight = Math.min(messageInput.scrollHeight, 180);
    messageInput.style.height = `${nextHeight}px`;
    sendBtn.disabled = isGenerating || messageInput.value.trim().length === 0;
  }

  function clearConversation() {
    cancelActiveTimers();
    const active = getActiveConversation();
    if (active) {
      active.messages = [];
      active.title = 'New chat';
      active.lastUsage = null;
      active.lastEstimate = null;
      active.lastContextReport = null;
    }
    saveConversations();
    renderConversationList();
    renderActiveConversation();
    resizeTextarea();
    messageInput.focus();
  }

  function createMessageRow(role, text) {
    const row = document.createElement('div');
    row.className = `message-row ${role}`;

    const bubble = document.createElement('div');
    bubble.className = 'message-bubble';
    bubble.textContent = text;
    row.appendChild(bubble);

    if (role === 'assistant') {
      const actions = document.createElement('div');
      actions.className = 'message-actions';

      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'copy-btn';
      copyBtn.setAttribute('aria-label', 'Copy response');
      copyBtn.innerHTML = `${COPY_ICON}<span>Copy</span>`;

      copyBtn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(bubble.textContent);
          copyBtn.classList.add('copied');
          copyBtn.innerHTML = `${CHECK_ICON}<span>Copied</span>`;
          setTimeout(() => {
            copyBtn.classList.remove('copied');
            copyBtn.innerHTML = `${COPY_ICON}<span>Copy</span>`;
          }, 1600);
        } catch (_) {}
      });

      actions.appendChild(copyBtn);
      row.appendChild(actions);
    }

    return { row, bubble };
  }

  async function sendMessage(rawText) {
    const text = rawText.trim();
    if (!text || isGenerating) return;

    let targetConversation = getActiveConversation();
    if (!targetConversation) {
      targetConversation = createConversation();
      activeConversationId = targetConversation.id;
    }
    const targetConversationId = targetConversation.id;

    isGenerating = true;
    messageInput.value = '';
    resizeTextarea();

    const userMsg = createMessageRow('user', text);
    messagesList.appendChild(userMsg.row);
    updateEmptyState();
    scrollToBottom();

    // Add user message only to the active conversation
    targetConversation.messages.push({ role: 'user', content: text });

    // Derive session title from the first user message
    if (targetConversation.messages.length === 1 && targetConversation.title === 'New chat') {
      targetConversation.title = deriveConversationTitle(text);
      renderConversationList();
    }

    // Persist the new user message (and updated title)
    saveConversations();

    // Assistant typing indicator
    const assistantMsg = createMessageRow('assistant', '');
    const typingIndicator = document.createElement('div');
    typingIndicator.className = 'typing-dots';
    typingIndicator.setAttribute('aria-label', 'Thinking');
    typingIndicator.innerHTML = '<span></span><span></span><span></span>';
    assistantMsg.bubble.appendChild(typingIndicator);
    messagesList.appendChild(assistantMsg.row);
    scrollToBottom();

    const controller = new AbortController();
    activeAbortController = controller;
    let assistantReply = '';
    let firstChunkReceived = false;

    // Build context via pure read-only builder (preserves full history in 4B)
    const contextResult = buildContextMessages(targetConversation);
    const isolatedMessages = contextResult.messages;
    targetConversation.lastContextReport = contextResult;

    // Pre-request estimate stored separately from actual Ollama usage
    targetConversation.lastEstimate = {
      estimatedTokens: contextResult.breakdown.totalEstimated,
      isEstimate: true,
      numCtx: contextResult.budget.numCtx,
    };

    if (contextResult.overBudget) {
      console.warn('[Context Budget] Conversation exceeds safe input budget (full history preserved):', {
        conversationId: targetConversationId,
        estimatedTokens: contextResult.breakdown.totalEstimated,
        availableInputBudget: contextResult.budget.availableInputBudget,
        wouldOmitCount: contextResult.wouldOmitCount,
      });
    }

    renderContextMonitor();
    let actualUsage = null;

    try {
      const response = await fetch(CHAT_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: backendConfig.model,
          messages: isolatedMessages,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        let errorMsg = `Server returned status ${response.status}.`;
        try {
          const errData = await response.json();
          if (errData && errData.error) errorMsg = errData.error;
        } catch (_) {}
        throw new Error(errorMsg);
      }

      if (!response.body) {
        throw new Error('Streaming response body is unavailable in this browser.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line) continue;

          let payload;
          try {
            payload = JSON.parse(line);
          } catch (_) {
            continue;
          }

          if (payload.error) {
            throw new Error(payload.error);
          }

          if (payload.content) {
            if (!firstChunkReceived) {
              firstChunkReceived = true;
              if (activeConversationId === targetConversationId) {
                assistantMsg.bubble.textContent = '';
              }
            }
            assistantReply += payload.content;
            if (activeConversationId === targetConversationId) {
              assistantMsg.bubble.textContent = assistantReply;
              scrollToBottom();
            }
          }

          if (payload.done === true) {
            const parsedUsage = extractUsageFromDoneChunk(payload);
            if (parsedUsage) {
              actualUsage = parsedUsage;
            }
          }
        }
      }

      if (!firstChunkReceived) {
        if (activeConversationId === targetConversationId) {
          assistantMsg.bubble.textContent = '(No response received from Ollama.)';
        }
      } else {
        targetConversation.messages.push({ role: 'assistant', content: assistantReply });
        if (actualUsage) {
          targetConversation.lastUsage = actualUsage;
        }
        saveConversations();
      }
    } catch (err) {
      if (err && err.name === 'AbortError') {
        return;
      }
      // Remove the unanswered prompt from this conversation only
      if (
        targetConversation.messages.length > 0 &&
        targetConversation.messages[targetConversation.messages.length - 1].role === 'user'
      ) {
        targetConversation.messages.pop();
        if (targetConversation.messages.length === 0) {
          targetConversation.title = 'New chat';
          renderConversationList();
        }
        saveConversations();
      }
      if (activeConversationId === targetConversationId) {
        const message =
          err && err.message ? err.message : 'Unable to connect to local Ollama server.';
        assistantMsg.bubble.textContent =
          `Error: ${message}\n\nMake sure Ollama is running and start this app with: python server.py`;
        scrollToBottom();
      }
    } finally {
      if (activeAbortController === controller) {
        activeAbortController = null;
        isGenerating = false;
        resizeTextarea();
        renderContextMonitor();
      }
    }
  }

  /* ========================================================================
     Event Listeners
     ======================================================================== */
  sidebarToggleBtn.addEventListener('click', toggleSidebar);
  sidebarCloseBtn.addEventListener('click', closeSidebar);
  sidebarBackdrop.addEventListener('click', closeSidebar);

  contextMonitorToggleBtn.addEventListener('click', toggleContextMonitor);
  contextMonitorCloseBtn.addEventListener('click', closeContextMonitor);
  monitorBackdrop.addEventListener('click', closeContextMonitor);

  newChatSidebarBtn.addEventListener('click', startNewChat);

  themeToggleBtn.addEventListener('click', () => {
    const next = getTheme() === 'dark' ? 'light' : 'dark';
    setTheme(next, themeToggleBtn);
  });

  settingsBtn.addEventListener('click', openSettings);
  closeSettingsBtn.addEventListener('click', closeSettings);

  settingsDialog.addEventListener('click', (event) => {
    if (event.target === settingsDialog) {
      closeSettings();
    }
  });

  themeOptionBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      setTheme(btn.dataset.themeOption, btn);
    });
  });

  fontOptionBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      setFontSize(btn.dataset.fontOption);
    });
  });

  enterToSendToggle.addEventListener('click', () => {
    setEnterToSend(!enterToSend);
  });

  clearChatBtn.addEventListener('click', () => {
    clearConversation();
    closeSettings();
  });

  messageInput.addEventListener('input', resizeTextarea);

  messageInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && enterToSend && !event.shiftKey) {
      event.preventDefault();
      sendMessage(messageInput.value);
    }
  });

  composerForm.addEventListener('submit', (event) => {
    event.preventDefault();
    sendMessage(messageInput.value);
  });

  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      if (mobileMedia.matches) {
        appShell.classList.remove('sidebar-mobile-open');
      }
      if (monitorDrawerMedia.matches) {
        appShell.classList.remove('monitor-mobile-open');
      }
    }
  });

  window.addEventListener('pagehide', () => {
    cancelActiveTimers();
    cancelFallbackOverlay();
    removeWaveStyle();
  });

  /* ========================================================================
     Initialize
     ======================================================================== */
  syncThemeUI(getTheme());
  setFontSize(currentFontSize);
  setEnterToSend(enterToSend);

  const restored = loadConversations();
  if (!restored) {
    conversations = [];
    const initialConversation = createConversation();
    activeConversationId = initialConversation.id;
    saveConversations();
  }
  // Initialize monitor toggle state for responsive drawer
  if (monitorDrawerMedia.matches) {
    contextMonitorToggleBtn.setAttribute('aria-expanded', 'false');
  }

  renderConversationList();
  renderActiveConversation();
  resizeTextarea();
  // Non-blocking startup fetch of backend model and num_ctx configuration
  loadBackendConfig();
})();
