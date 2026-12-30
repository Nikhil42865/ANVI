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
  const memoryBtn = document.getElementById('memoryBtn');
  const memoryDialog = document.getElementById('memoryDialog');
  const closeMemoryBtn = document.getElementById('closeMemoryBtn');
  const memoryTabBtns = document.querySelectorAll('[data-memory-tab]');
  const memorySearchInput = document.getElementById('memorySearchInput');
  const memoryStatusFilter = document.getElementById('memoryStatusFilter');
  const clearPersonalMemoriesBtn = document.getElementById('clearPersonalMemoriesBtn');
  const memoryList = document.getElementById('memoryList');
  const memoryBackfillRow = document.getElementById('memoryBackfillRow');
  const backfillMemoriesBtn = document.getElementById('backfillMemoriesBtn');
  const backfillStatusText = document.getElementById('backfillStatusText');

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

  // Feature 4G-2: Observational diagnostics elements (collapsed by default)
  const diagFreshness = document.getElementById('diagFreshness');
  const diagValidation = document.getElementById('diagValidation');
  const diagTier = document.getElementById('diagTier');
  const diagSafeBudget = document.getElementById('diagSafeBudget');
  const diagReserveMargin = document.getElementById('diagReserveMargin');
  const diagSafetyFactor = document.getElementById('diagSafetyFactor');
  const diagRawAdjEst = document.getElementById('diagRawAdjEst');
  const diagRecentArchived = document.getElementById('diagRecentArchived');
  const diagPersonalInjected = document.getElementById('diagPersonalInjected');
  const diagConvInjected = document.getElementById('diagConvInjected');
  const diagArchivedSrc = document.getElementById('diagArchivedSrc');
  const diagSummaryStatus = document.getElementById('diagSummaryStatus');
  const diagDoneReason = document.getElementById('diagDoneReason');
  const diagRatio = document.getElementById('diagRatio');
  const diagGlobalPersonal = document.getElementById('diagGlobalPersonal');
  const diagLastSummary = document.getElementById('diagLastSummary');
  const diagLastExtraction = document.getElementById('diagLastExtraction');
  const diagRejectionCounts = document.getElementById('diagRejectionCounts');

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
    personalMemory: 'local_ai_assistant_personal_memory',
  };

  const OLLAMA_MODEL = 'gemma3:1b';
  const CHAT_API_URL = '/api/chat';
  const HEALTH_API_URL = '/api/health';
  const SUMMARIZE_API_URL = '/api/summarize';
  const EXTRACT_MEMORY_API_URL = '/api/extract-memory';
  const DEFAULT_NUM_CTX = 4096;
  const DEFAULT_NUM_PREDICT = 512;

  // Threshold manager defaults (evaluated against availableInputBudget)
  const SUMMARY_THRESHOLDS = {
    prepare: 65,
    prioritize: 75,
    urgent: 100,
  };
  const MIN_PROTECTED_RECENT_MESSAGES = 2;
  const MIN_SUMMARY_BATCH_TOKENS = 120;
  const URGENT_MIN_BATCH_TOKENS = 40;
  const MAX_URGENT_SUMMARY_PASSES = 6;
  const summarizingConversationIds = new Set();

  // Feature 4G-1: Ephemeral in-memory observational diagnostics (never persisted)
  const lastSummaryEvents = new Map();
  const lastExtractionEvents = new Map();
  const lastRuntimeMeta = new Map();
  const lastAttemptMeta = new Map();
  let diagnosticRequestSeq = 0;

  function setLastSummaryEvent(conversationId, event) {
    if (!conversationId) return;
    lastSummaryEvents.set(conversationId, {
      status: event.status || 'unavailable',
      timestamp: typeof event.timestamp === 'string' ? event.timestamp : null,
      anchorSeq: typeof event.anchorSeq === 'number' ? event.anchorSeq : null,
      lastSummarizedCount:
        typeof event.lastSummarizedCount === 'number' ? event.lastSummarizedCount : null,
      lastStopReason:
        typeof event.lastStopReason === 'string' ? event.lastStopReason : null,
      beforeTokens: typeof event.beforeTokens === 'number' ? event.beforeTokens : null,
      afterTokens: typeof event.afterTokens === 'number' ? event.afterTokens : null,
    });
  }

  function setLastExtractionEvent(conversationId, event) {
    if (!conversationId) return;
    const reasonCounts =
      event.rejectionReasonCounts && typeof event.rejectionReasonCounts === 'object'
        ? { ...event.rejectionReasonCounts }
        : {};
    lastExtractionEvents.set(conversationId, {
      status: event.status || 'unavailable',
      timestamp: typeof event.timestamp === 'string' ? event.timestamp : null,
      httpStatus: typeof event.httpStatus === 'number' ? event.httpStatus : null,
      addedCount: typeof event.addedCount === 'number' ? event.addedCount : null,
      supersededCount:
        typeof event.supersededCount === 'number' ? event.supersededCount : null,
      droppedCount: typeof event.droppedCount === 'number' ? event.droppedCount : null,
      rejectionReasonCounts: reasonCounts,
    });
  }

  /**
   * Pure, read-only observational diagnostic snapshot for a single conversation.
   * Zero model calls, zero network requests, zero localStorage writes, zero mutation.
   * Returns a fresh snapshot object with explicit null/unavailable values (never fake 0s).
   */
  function getConversationDiagnostics(conversation) {
    const isValidConv = Boolean(conversation && typeof conversation === 'object' && conversation.id);
    const convId = isValidConv ? conversation.id : null;
    const report = isValidConv && conversation.lastContextReport && typeof conversation.lastContextReport === 'object'
      ? conversation.lastContextReport
      : null;
    const reportBudget = report && report.budget && typeof report.budget === 'object'
      ? report.budget
      : null;
    const reportBreakdown = report && report.breakdown && typeof report.breakdown === 'object'
      ? report.breakdown
      : null;
    const retrievalStats = report && report.retrievalStats && typeof report.retrievalStats === 'object'
      ? report.retrievalStats
      : null;
    const usage = isValidConv && conversation.lastUsage && typeof conversation.lastUsage === 'object'
      ? conversation.lastUsage
      : null;
    const runtimeMeta = convId ? lastRuntimeMeta.get(convId) || null : null;
    const attemptMeta = convId ? lastAttemptMeta.get(convId) || null : null;

    const toNumOrNull = (val) =>
      typeof val === 'number' && Number.isFinite(val) ? val : null;
    const toBoolOrNull = (val) => (typeof val === 'boolean' ? val : null);

    // A. Budget and Validation
    const numCtx = reportBudget
      ? toNumOrNull(reportBudget.numCtx)
      : toNumOrNull(backendConfig.numCtx);
    const responseReserve = reportBudget
      ? toNumOrNull(reportBudget.reservedResponseTokens)
      : toNumOrNull(backendConfig.numPredict);
    const safetyMargin = reportBudget ? toNumOrNull(reportBudget.safetyMargin) : null;
    const estimationSafetyFactor = reportBudget
      ? toNumOrNull(reportBudget.estimationSafetyFactor)
      : null;
    const availableInputBudget = reportBudget
      ? toNumOrNull(reportBudget.availableInputBudget)
      : null;
    const rawEstimatedTokens = reportBreakdown
      ? toNumOrNull(reportBreakdown.totalEstimated)
      : null;
    const adjustedEstimatedTokens = reportBreakdown
      ? toNumOrNull(reportBreakdown.adjustedEstimated)
      : null;
    const fitsSafely = report ? toBoolOrNull(report.fitsSafely) : null;
    const tier = report && typeof report.tier === 'string' ? report.tier : null;
    const validationStatus =
      fitsSafely === true ? 'PASS' : fitsSafely === false ? 'BLOCKED' : 'UNAVAILABLE';

    // B. Context Composition
    const selectedMessageCount = report ? toNumOrNull(report.selectedMessageCount) : null;
    const omittedMessageCount = report ? toNumOrNull(report.omittedMessageCount) : null;
    const personalCount = retrievalStats ? toNumOrNull(retrievalStats.personalCount) : null;
    const conversationCount = retrievalStats
      ? toNumOrNull(retrievalStats.conversationCount)
      : null;
    const archivedSourceCount = retrievalStats
      ? toNumOrNull(retrievalStats.archivedSourceCount)
      : null;
    const summaryIncluded = retrievalStats
      ? toBoolOrNull(retrievalStats.summaryIncluded)
      : null;
    const hasSummaryText = Boolean(
      isValidConv &&
        conversation.memory &&
        typeof conversation.memory.summary === 'string' &&
        conversation.memory.summary.trim().length > 0
    );

    let summaryStatus = 'unavailable';
    let summaryStatusLabel = 'Unavailable — diagnostic information missing.';
    if (retrievalStats && summaryIncluded !== null) {
      if (!hasSummaryText) {
        summaryStatus = 'none';
        summaryStatusLabel = 'None — no summary available.';
      } else if (summaryIncluded) {
        summaryStatus = 'included_unverified_secondary';
        summaryStatusLabel = 'Included — unverified secondary context.';
      } else {
        summaryStatus = 'skipped_focused_match';
        summaryStatusLabel = 'Skipped — focused memory match.';
      }
    }

    // C. Actual Runtime Telemetry (strictly separate from estimates)
    const promptEvalCount = usage ? toNumOrNull(usage.promptTokens) : null;
    const evalCount = usage ? toNumOrNull(usage.completionTokens) : null;
    const doneReason =
      usage && typeof usage.doneReason === 'string' && usage.doneReason.trim()
        ? usage.doneReason
        : null;
    const runtimeTimestamp =
      runtimeMeta && typeof runtimeMeta.completedAt === 'string'
        ? runtimeMeta.completedAt
        : null;

    // Only compute ratio when both exist, rawEst > 0, and they belong to the same completed request
    let actualToEstimatedRatio = null;
    if (
      usage &&
      runtimeMeta &&
      promptEvalCount !== null &&
      typeof runtimeMeta.rawEstimatedTokens === 'number' &&
      runtimeMeta.rawEstimatedTokens > 0
    ) {
      actualToEstimatedRatio = Number(
        (promptEvalCount / runtimeMeta.rawEstimatedTokens).toFixed(3)
      );
    }

    // D. Ephemeral Summarization & Extraction Events (cloned, non-sensitive metadata only)
    const rawSumEvent = convId ? lastSummaryEvents.get(convId) || null : null;
    const lastSummaryEvent = rawSumEvent ? { ...rawSumEvent } : null;
    const rawExtEvent = convId ? lastExtractionEvents.get(convId) || null : null;
    const lastExtractionEvent = rawExtEvent
      ? {
          ...rawExtEvent,
          rejectionReasonCounts: { ...rawExtEvent.rejectionReasonCounts },
        }
      : null;

    // Freshness indicator (never uses Date.now() of the snapshot call)
    let freshness = 'no_data';
    if (!report && !usage && !runtimeMeta && !attemptMeta) {
      freshness = 'no_data';
    } else if (attemptMeta && attemptMeta.completed === false) {
      freshness = 'latest_attempted_request';
    } else if (
      runtimeMeta &&
      attemptMeta &&
      attemptMeta.completed === true &&
      runtimeMeta.requestId === attemptMeta.requestId
    ) {
      freshness = 'latest_completed_response';
    } else if (usage) {
      freshness = 'previous_response';
    } else {
      freshness = 'unavailable';
    }

    // Global personal memory stats (strictly separate from conversation retrieval counts)
    const globalItems =
      typeof personalMemory !== 'undefined' &&
      personalMemory &&
      Array.isArray(personalMemory.items)
        ? personalMemory.items
        : null;
    const globalPersonalMemory = globalItems
      ? {
          totalSaved: globalItems.length,
          activeSaved: globalItems.filter((it) => it && it.status === 'active').length,
        }
      : { totalSaved: null, activeSaved: null };

    return {
      conversationId: convId,
      freshness,
      budget: {
        numCtx,
        responseReserve,
        safetyMargin,
        estimationSafetyFactor,
        availableInputBudget,
        rawEstimatedTokens,
        adjustedEstimatedTokens,
        fitsSafely,
        tier,
        validationStatus,
      },
      contextComposition: {
        selectedMessageCount,
        omittedMessageCount,
        personalCount,
        conversationCount,
        archivedSourceCount,
        summaryIncluded,
        summaryStatus,
        summaryStatusLabel,
      },
      runtimeTelemetry: {
        prompt_eval_count: promptEvalCount,
        eval_count: evalCount,
        doneReason,
        timestamp: runtimeTimestamp,
        actualToEstimatedRatio,
      },
      events: {
        lastSummaryEvent,
        lastExtractionEvent,
      },
      globalPersonalMemory,
    };
  }

  // Runtime backend configuration (populated from GET /api/health)
  const backendConfig = {
    model: OLLAMA_MODEL,
    numCtx: DEFAULT_NUM_CTX,
    numPredict: DEFAULT_NUM_PREDICT,
    loaded: false,
  };

  // Conversation sessions (persisted to localStorage)
  const SCHEMA_VERSION = 2;
  let conversations = [];
  let activeConversationId = null;
  let conversationSeq = 0;
  let messageSeq = 0;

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
     Memory Management Dialog (Feature 4E-4)
     Editing or deleting memories NEVER modifies original conversation messages.
     ======================================================================== */
  let activeMemoryTab = 'personal';
  let editingMemoryId = null;

  function openMemoryDialog() {
    if (mobileMedia.matches) {
      appShell.classList.remove('sidebar-mobile-open');
    }
    editingMemoryId = null;
    renderMemoryManager();
    if (typeof memoryDialog.showModal === 'function') {
      memoryDialog.showModal();
    } else {
      memoryDialog.setAttribute('open', '');
    }
  }

  function closeMemoryDialog() {
    editingMemoryId = null;
    if (typeof memoryDialog.close === 'function') {
      memoryDialog.close();
    } else {
      memoryDialog.removeAttribute('open');
    }
  }

  function getMemorySourceLabel(item, isPersonal) {
    if (isPersonal) {
      if (item.sourceStatus === 'source_cleared') return 'Source: chat cleared';
      if (item.sourceStatus === 'source_deleted') return 'Source: chat deleted';
      const conv = conversations.find((c) => c.id === item.sourceConversationId);
      const convTitle = conv ? conv.title : 'Unknown chat';
      const seqLabel = item.sourceMessageSeq ? ` (msg #${item.sourceMessageSeq})` : '';
      return `Source: ${convTitle}${seqLabel}`;
    }
    return item.sourceMessageSeq
      ? `Source: msg #${item.sourceMessageSeq}`
      : 'Source: this chat';
  }

  function isMemoryUncertain(item) {
    return item.recordType === 'uncertain' || item.category === 'uncertain';
  }

  function renderMemoryManager() {
    if (!memoryList) return;

    const isPersonal = activeMemoryTab === 'personal';
    memoryTabBtns.forEach((btn) => {
      const selected = btn.dataset.memoryTab === activeMemoryTab;
      btn.classList.toggle('is-active', selected);
      btn.setAttribute('aria-selected', String(selected));
    });
    clearPersonalMemoriesBtn.classList.toggle('is-hidden', !isPersonal);
    if (memoryBackfillRow) {
      memoryBackfillRow.classList.toggle('is-hidden', !isPersonal);
    }
    updateBackfillUI();

    const activeConv = getActiveConversation();
    const rawItems = isPersonal
      ? personalMemory.items
      : activeConv && activeConv.memory && Array.isArray(activeConv.memory.items)
        ? activeConv.memory.items
        : [];

    const query = (memorySearchInput.value || '').trim().toLowerCase();
    const statusFilter = memoryStatusFilter.value || 'all';

    const filtered = rawItems.filter((item) => {
      if (statusFilter === 'active' && item.status !== 'active') return false;
      if (statusFilter === 'superseded' && item.status !== 'superseded') return false;
      if (statusFilter === 'uncertain' && !isMemoryUncertain(item)) return false;

      if (query) {
        const haystack = [
          item.content || '',
          item.category || '',
          item.recordType || '',
          item.subject || '',
          item.entity || '',
          item.attribute || '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });

    memoryList.innerHTML = '';

    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'memory-empty';
      empty.textContent = isPersonal
        ? rawItems.length === 0
          ? 'No personal memories saved yet.'
          : 'No personal memories match your current filter.'
        : rawItems.length === 0
          ? 'No structured memories saved for this conversation yet.'
          : 'No conversation memories match your current filter.';
      memoryList.appendChild(empty);
      return;
    }

    // Show newest source seq first for convenient review
    const ordered = [...filtered].sort(
      (a, b) => (b.sourceMessageSeq || 0) - (a.sourceMessageSeq || 0)
    );

    for (const item of ordered) {
      const card = document.createElement('article');
      card.className = 'memory-item-card';
      if (item.status === 'superseded') card.classList.add('is-superseded');

      const top = document.createElement('div');
      top.className = 'memory-item-top';

      const badges = document.createElement('div');
      badges.className = 'memory-badges';

      const catBadge = document.createElement('span');
      catBadge.className = 'mem-badge';
      catBadge.textContent = item.category || 'other';
      badges.appendChild(catBadge);

      if (item.recordType) {
        const typeBadge = document.createElement('span');
        typeBadge.className = 'mem-badge';
        if (isMemoryUncertain(item)) typeBadge.dataset.state = 'uncertain';
        typeBadge.textContent = item.recordType;
        badges.appendChild(typeBadge);
      }

      const statusBadge = document.createElement('span');
      statusBadge.className = 'mem-badge';
      statusBadge.dataset.state = isMemoryUncertain(item) && item.status === 'active'
        ? 'uncertain'
        : item.status || 'active';
      statusBadge.textContent = item.status || 'active';
      badges.appendChild(statusBadge);

      const actions = document.createElement('div');
      actions.className = 'memory-item-actions';

      const isEditing = editingMemoryId === item.id;
      if (isEditing) {
        const saveBtn = document.createElement('button');
        saveBtn.type = 'button';
        saveBtn.className = 'memory-small-btn';
        saveBtn.textContent = 'Save';

        const cancelBtn = document.createElement('button');
        cancelBtn.type = 'button';
        cancelBtn.className = 'memory-small-btn';
        cancelBtn.textContent = 'Cancel';
        cancelBtn.addEventListener('click', () => {
          editingMemoryId = null;
          renderMemoryManager();
        });

        actions.append(saveBtn, cancelBtn);
        top.append(badges, actions);
        card.appendChild(top);

        const textarea = document.createElement('textarea');
        textarea.className = 'memory-edit-input';
        textarea.value = item.content || '';
        textarea.setAttribute('aria-label', 'Edit memory content');
        card.appendChild(textarea);

        saveBtn.addEventListener('click', () => {
          const nextContent = textarea.value.trim();
          if (!nextContent) return;

          if (isPersonal) {
            updatePersonalMemoryItem(item.id, {
              content: nextContent,
              validationStatus: 'user_edited',
            });
          } else if (activeConv && activeConv.memory && Array.isArray(activeConv.memory.items)) {
            const target = activeConv.memory.items.find((entry) => entry.id === item.id);
            if (target) {
              target.content = nextContent;
              target.validationStatus = 'user_edited';
              target.updatedAt = new Date().toISOString();
              saveConversations();
            }
          }
          editingMemoryId = null;
          renderMemoryManager();
          renderContextMonitor();
        });
      } else {
        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'memory-small-btn';
        editBtn.textContent = 'Edit';
        editBtn.addEventListener('click', () => {
          editingMemoryId = item.id;
          renderMemoryManager();
        });

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'memory-small-btn danger';
        delBtn.textContent = 'Delete';
        delBtn.addEventListener('click', () => {
          if (isPersonal) {
            deletePersonalMemoryItem(item.id);
          } else if (activeConv && activeConv.memory && Array.isArray(activeConv.memory.items)) {
            const idx = activeConv.memory.items.findIndex((entry) => entry.id === item.id);
            if (idx !== -1) {
              activeConv.memory.items.splice(idx, 1);
              saveConversations();
            }
          }
          renderMemoryManager();
          renderContextMonitor();
        });

        actions.append(editBtn, delBtn);
        top.append(badges, actions);
        card.appendChild(top);

        const textEl = document.createElement('p');
        textEl.className = 'memory-item-content';
        textEl.textContent = item.content || '';
        card.appendChild(textEl);
      }

      const meta = document.createElement('div');
      meta.className = 'memory-item-meta';

      const sourceSpan = document.createElement('span');
      sourceSpan.textContent = getMemorySourceLabel(item, isPersonal);
      meta.appendChild(sourceSpan);

      const valSpan = document.createElement('span');
      valSpan.textContent = `Validation: ${item.validationStatus || 'needs_review'}`;
      meta.appendChild(valSpan);

      if (item.entity) {
        const entitySpan = document.createElement('span');
        entitySpan.textContent = `Entity: ${item.entity}`;
        meta.appendChild(entitySpan);
      }

      if (item.updatedAt) {
        const updatedSpan = document.createElement('span');
        updatedSpan.textContent = `Updated: ${new Date(item.updatedAt).toLocaleString()}`;
        meta.appendChild(updatedSpan);
      }

      card.appendChild(meta);
      memoryList.appendChild(card);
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

    const doneReason =
      typeof raw.doneReason === 'string' && raw.doneReason.trim()
        ? raw.doneReason.trim()
        : null;

    return {
      promptTokens: Math.floor(toNonNegativeNumber(raw.promptTokens, 0)),
      completionTokens: Math.floor(toNonNegativeNumber(raw.completionTokens, 0)),
      promptEvalDuration: toNonNegativeNumber(raw.promptEvalDuration, 0),
      evalDuration: toNonNegativeNumber(raw.evalDuration, 0),
      totalDuration: toNonNegativeNumber(raw.totalDuration, 0),
      numCtx,
      doneReason,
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
      doneReason: payload.done_reason,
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

  // Initial conservative assumption for ~4 chars/token underestimation (NOT a proven bound)
  const ESTIMATION_SAFETY_FACTOR = 1.2;
  const calibrationRatios = [];

  function recordEstimationObservation(rawEstimated, actualPromptTokens) {
    if (
      typeof rawEstimated !== 'number' ||
      typeof actualPromptTokens !== 'number' ||
      rawEstimated < 50 ||
      actualPromptTokens <= 0
    ) {
      return;
    }

    const ratio = actualPromptTokens / rawEstimated;
    calibrationRatios.push(ratio);
    if (calibrationRatios.length > 5) {
      calibrationRatios.shift();
    }

    if (calibrationRatios.length >= 3) {
      const avgRatio =
        calibrationRatios.reduce((sum, val) => sum + val, 0) / calibrationRatios.length;
      if (avgRatio > ESTIMATION_SAFETY_FACTOR) {
        console.warn('[Context Calibration] Actual prompt tokens consistently exceed safety factor:', {
          avgObservedRatio: Number(avgRatio.toFixed(2)),
          configuredFactor: ESTIMATION_SAFETY_FACTOR,
          samples: calibrationRatios.length,
        });
      }
    }
  }

  function evaluateContextTier(utilizationPct) {
    if (utilizationPct >= SUMMARY_THRESHOLDS.urgent) return 'urgent';
    if (utilizationPct >= SUMMARY_THRESHOLDS.prioritize) return 'prioritize';
    if (utilizationPct >= SUMMARY_THRESHOLDS.prepare) return 'prepare';
    return 'normal';
  }

  function formatRecoveryReason(reason) {
    switch (reason) {
      case 'api_unavailable':
        return 'Summarization API is unavailable (ensure server.py is restarted and running).';
      case 'batch_too_large':
        return 'The summarization batch exceeded the summarizer context budget.';
      case 'request_failed':
        return 'The summarization request to Ollama failed or timed out.';
      case 'empty_summary':
        return 'Ollama returned an empty or invalid summary response.';
      case 'anchor_changed':
      case 'conversation_removed':
      case 'anchor_message_missing':
        return 'The conversation changed during summarization; commit was safely skipped.';
      case 'protected_recent_exceeds_budget':
        return 'The protected recent messages alone exceed the safe input budget (kept verbatim).';
      case 'single_message_exceeds_summarizer_budget':
        return 'An older eligible message is larger than the summarizer budget.';
      case 'batch_too_small':
      case 'no_eligible_messages':
        return 'No further eligible older messages remain to summarize.';
      case 'no_progress':
        return 'Summarization completed but did not reduce the estimated prompt size.';
      case 'pass_limit_reached':
        return `Reached the maximum of ${MAX_URGENT_SUMMARY_PASSES} recovery passes.`;
      case 'in_flight_or_missing':
        return 'Summarization is already running for this conversation.';
      default:
        return 'Unable to reduce the prompt below the safe input budget.';
    }
  }

  /**
   * Select an incremental batch of unsummarized older messages sorted strictly by seq.
   * Always protects the newest verbatim messages and caps the batch to the
   * summarizer's own context budget.
   */
  function selectEligibleMessagesForSummary(conversation, budget, urgent = false) {
    if (!conversation || !Array.isArray(conversation.messages)) {
      return { batch: [], reason: 'no_eligible_messages' };
    }

    const memory = conversation.memory || createEmptyMemory();
    const anchorSeq =
      memory.summaryMeta && typeof memory.summaryMeta.summarizedThroughSeq === 'number'
        ? memory.summaryMeta.summarizedThroughSeq
        : 0;

    // Work on unsummarized messages strictly ordered by numeric seq
    const unsummarized = conversation.messages
      .filter((msg) => msg && typeof msg.seq === 'number' && msg.seq > anchorSeq)
      .sort((a, b) => a.seq - b.seq);

    if (unsummarized.length <= MIN_PROTECTED_RECENT_MESSAGES) {
      const protectedRaw = estimateInputTokens(unsummarized).estimatedTokens;
      const protectedAdj = Math.ceil(protectedRaw * ESTIMATION_SAFETY_FACTOR);
      return {
        batch: [],
        reason:
          protectedAdj > budget.availableInputBudget
            ? 'protected_recent_exceeds_budget'
            : 'no_eligible_messages',
      };
    }

    // Protect newest ~35% of availableInputBudget (and at least MIN_PROTECTED_RECENT_MESSAGES)
    const protectedBudget = Math.max(0, Math.floor(budget.availableInputBudget * 0.35));
    let protectedRunning = 0;
    let protectedStart = unsummarized.length;

    for (let i = unsummarized.length - 1; i >= 0; i--) {
      const msgTokens = Math.ceil((unsummarized[i].content || '').length / 4) + 4;
      const protectedCount = unsummarized.length - i;
      if (
        protectedCount > MIN_PROTECTED_RECENT_MESSAGES &&
        protectedRunning + msgTokens > protectedBudget
      ) {
        break;
      }
      protectedRunning += msgTokens;
      protectedStart = i;
    }

    const protectedMessages = unsummarized.slice(protectedStart);
    const protectedAdj = Math.ceil(
      estimateInputTokens(protectedMessages).estimatedTokens * ESTIMATION_SAFETY_FACTOR
    );
    if (protectedAdj > budget.availableInputBudget) {
      return { batch: [], reason: 'protected_recent_exceeds_budget' };
    }

    const candidates = unsummarized.slice(0, protectedStart);
    if (candidates.length < 2) {
      return { batch: [], reason: 'no_eligible_messages' };
    }

    // Cap batch strictly within the summarizer's own context budget
    const summaryOutputReserve = Math.min(384, Math.max(64, Math.floor(budget.numCtx / 6)));
    const summarizerMargin = Math.max(96, Math.ceil(budget.numCtx * 0.08));
    const promptOverhead = Math.ceil((memory.summary || '').length / 4) + 140;
    const batchBudget = Math.max(
      0,
      Math.floor((budget.numCtx - summaryOutputReserve - summarizerMargin) / ESTIMATION_SAFETY_FACTOR) -
        promptOverhead
    );
    if (batchBudget <= 0) {
      return { batch: [], reason: 'batch_too_large' };
    }

    const batch = [];
    let batchTokens = 0;
    for (const msg of candidates) {
      const cost = Math.ceil((msg.content || '').length / 4) + 6;
      if (batch.length > 0 && batchTokens + cost > batchBudget) break;
      if (batch.length === 0 && cost > batchBudget) {
        return { batch: [], reason: 'single_message_exceeds_summarizer_budget' };
      }
      batch.push(msg);
      batchTokens += cost;
    }

    const minTokens = urgent ? URGENT_MIN_BATCH_TOKENS : MIN_SUMMARY_BATCH_TOKENS;
    if (batch.length < 2 || batchTokens < minTokens) {
      return { batch: [], reason: 'batch_too_small' };
    }

    return { batch, reason: null };
  }

  /**
   * Run bounded non-streaming incremental summarization against POST /api/summarize.
   * Commits atomically only if the conversation and anchor are still unchanged.
   */
  async function runIncrementalSummarization(targetConversation, { urgent = false } = {}) {
    if (!targetConversation || summarizingConversationIds.has(targetConversation.id)) {
      return {
        ok: false,
        skipped: true,
        reason: 'in_flight_or_missing',
        selectedCount: 0,
        status: 'skipped',
      };
    }

    const budget = calculateContextBudget(backendConfig.numCtx, backendConfig.numPredict);
    const selection = selectEligibleMessagesForSummary(targetConversation, budget, urgent);
    const batch = selection.batch;
    if (batch.length === 0) {
      return {
        ok: false,
        skipped: true,
        reason: selection.reason || 'no_eligible_messages',
        selectedCount: 0,
        status: 'skipped',
      };
    }

    const targetConversationId = targetConversation.id;
    const memory = targetConversation.memory || createEmptyMemory();
    const baseAnchorSeq = memory.summaryMeta.summarizedThroughSeq || 0;
    const lastBatchMsg = batch[batch.length - 1];

    summarizingConversationIds.add(targetConversationId);
    try {
      const response = await fetch(SUMMARIZE_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: backendConfig.model,
          previous_summary: memory.summary || '',
          messages: batch.map(({ role, content }) => ({ role, content })),
        }),
      });

      if (!response.ok) {
        const status = response.status;
        const reason =
          status === 404
            ? 'api_unavailable'
            : status === 400
              ? 'batch_too_large'
              : 'request_failed';
        console.warn('[Summarizer] API failed:', { status, reason, selectedCount: batch.length });
        return { ok: false, skipped: false, reason, selectedCount: batch.length, status };
      }

      const data = await response.json();
      const newSummary =
        data && typeof data.summary === 'string' ? data.summary.trim() : '';
      if (!newSummary) {
        console.warn('[Summarizer] Empty summary returned; anchor not advanced.');
        return {
          ok: false,
          skipped: false,
          reason: 'empty_summary',
          selectedCount: batch.length,
          status: 200,
        };
      }

      // Atomic commit check: verify target conversation still exists & anchor matches
      const liveConv = conversations.find((c) => c.id === targetConversationId);
      if (!liveConv || !liveConv.memory) {
        return {
          ok: false,
          skipped: true,
          reason: 'conversation_removed',
          selectedCount: batch.length,
          status: 200,
        };
      }
      if ((liveConv.memory.summaryMeta.summarizedThroughSeq || 0) !== baseAnchorSeq) {
        return {
          ok: false,
          skipped: true,
          reason: 'anchor_changed',
          selectedCount: batch.length,
          status: 200,
        };
      }
      const anchorExists = liveConv.messages.some(
        (m) => m.id === lastBatchMsg.id && m.seq === lastBatchMsg.seq
      );
      if (!anchorExists) {
        return {
          ok: false,
          skipped: true,
          reason: 'anchor_message_missing',
          selectedCount: batch.length,
          status: 200,
        };
      }

      liveConv.memory.summary = newSummary;
      liveConv.memory.summaryMeta = {
        summarizedThroughMessageId: lastBatchMsg.id,
        summarizedThroughSeq: lastBatchMsg.seq,
        updatedAt: new Date().toISOString(),
        version: (liveConv.memory.summaryMeta.version || 0) + 1,
      };
      saveConversations();
      setLastSummaryEvent(targetConversationId, {
        status: 'success',
        timestamp: liveConv.memory.summaryMeta.updatedAt,
        anchorSeq: lastBatchMsg.seq,
        lastSummarizedCount: batch.length,
        lastStopReason: null,
        beforeTokens: null,
        afterTokens: null,
      });

      if (activeConversationId === targetConversationId) {
        renderContextMonitor();
      }
      return {
        ok: true,
        summarizedCount: batch.length,
        selectedCount: batch.length,
        anchorBefore: baseAnchorSeq,
        anchorAfter: lastBatchMsg.seq,
        status: 200,
      };
    } catch (err) {
      console.warn('[Summarizer] Request error:', {
        reason: 'request_failed',
        selectedCount: batch.length,
      });
      return {
        ok: false,
        skipped: false,
        reason: 'request_failed',
        selectedCount: batch.length,
        status: 'network_error',
      };
    } finally {
      summarizingConversationIds.delete(targetConversationId);
    }
  }

  /* ========================================================================
     Feature 4E-3: Scoped Keyword Retrieval & Context Integration
     ======================================================================== */
  const RETRIEVAL_STOPWORDS = new Set([
    'a', 'an', 'the', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
    'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'should',
    'could', 'can', 'may', 'might', 'must', 'of', 'at', 'by', 'for', 'with',
    'about', 'against', 'between', 'into', 'through', 'during', 'before',
    'after', 'above', 'below', 'to', 'from', 'up', 'down', 'in', 'out',
    'on', 'off', 'over', 'under', 'again', 'further', 'then', 'once', 'here',
    'there', 'when', 'where', 'why', 'how', 'all', 'any', 'both', 'each',
    'few', 'more', 'most', 'other', 'some', 'such', 'no', 'nor', 'not', 'only',
    'own', 'same', 'so', 'than', 'too', 'very', 'just', 'and', 'but', 'if',
    'or', 'because', 'as', 'until', 'while', 'what', 'which', 'who', 'whom',
    'this', 'that', 'these', 'those', 'am', 'i', 'me', 'my', 'myself', 'we',
    'our', 'you', 'your', 'it', 'its', 'they', 'them', 'their', 'tell', 'please',
    'give', 'show', 'explain', 'installed', 'used', 'using',
  ]);

  // Small controlled domain alias groups (expand only from real missed-query tests)
  // Feature 5A-2: Separated RAM vs. VRAM, removed 'gb', and separated generic device
  // nouns so hardware attribute queries do not pull unrelated laptop specs.
  const MEMORY_SYNONYM_GROUPS = [
    ['gpu', 'graphics', 'graphic', 'video', 'radeon', 'nvidia', 'rx6500m', '6500m'],
    ['vram'],
    ['ram', 'ddr4', 'ddr5'],
    ['cpu', 'processor', 'ryzen', 'intel', '5600h'],
    ['storage', 'ssd', 'nvme', 'hdd'],
    ['name', 'identity', 'called'],
    ['skill', 'technology', 'tech', 'stack', 'language', 'framework', 'know'],
    ['learn', 'learning', 'study', 'studying', 'course', 'practice'],
    ['goal', 'career', 'aim', 'become', 'target', 'aspiration', 'future'],
    ['job', 'role', 'profession', 'work', 'engineer', 'developer'],
    ['education', 'college', 'university', 'degree', 'student', 'school'],
    ['city', 'location', 'live', 'from', 'based'],
    ['auth', 'authentication', 'login', 'signin', 'jwt', 'session'],
    ['db', 'database', 'sqlite', 'localstorage', 'mongodb', 'persist', 'persistence'],
    ['deploy', 'deployment', 'host', 'hosting', 'server', 'backend'],
  ];

  // Specific hardware concepts detected phrase-first before single-token matching
  const HARDWARE_CONCEPT_RULES = [
    {
      concept: 'vram',
      attributes: new Set(['vram', 'graphics_memory', 'video_memory']),
      pattern: /\b(vram|graphics?\s+memory|video\s+memory|gpu\s+memory)\b/i,
    },
    {
      concept: 'ram',
      attributes: new Set(['ram', 'ram_size', 'system_memory']),
      pattern: /\b(ram|system\s+memory|main\s+memory|ddr[45])\b/i,
    },
    {
      concept: 'gpu',
      attributes: new Set(['gpu', 'graphics_card', 'graphics_processor']),
      pattern: /\b(gpu|graphics?\s+card|graphics?\s+processor|video\s+card|radeon|nvidia|rx\s*6500m)\b/i,
    },
    {
      concept: 'cpu',
      attributes: new Set(['cpu', 'processor']),
      pattern: /\b(cpu|processor|ryzen|intel\s+core|5600h)\b/i,
    },
    {
      concept: 'storage',
      attributes: new Set(['storage', 'ssd', 'hdd', 'disk']),
      pattern: /\b(ssd|nvme|hdd|hard\s+drive|storage\s+capacity|disk\s+space)\b/i,
    },
  ];
  const ALL_HARDWARE_ATTRIBUTES = new Set([
    'vram', 'graphics_memory', 'video_memory',
    'ram', 'ram_size', 'system_memory',
    'gpu', 'graphics_card', 'graphics_processor',
    'cpu', 'processor',
    'storage', 'ssd', 'hdd', 'disk',
  ]);

  function escapeRegExp(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function hasWholeWordPhrase(haystack, phrase) {
    if (!haystack || !phrase) return false;
    const re = new RegExp(`(?:^|\\s)${escapeRegExp(phrase)}(?:\\s|$)`);
    return re.test(haystack);
  }

  function detectHardwareConcepts(queryNorm) {
    const matched = new Set();
    let remaining = queryNorm;
    // Strip matched compound phrases so e.g. "graphics processor" does not also trigger cpu
    for (const rule of HARDWARE_CONCEPT_RULES) {
      const m = remaining.match(rule.pattern);
      if (m) {
        matched.add(rule.concept);
        remaining = remaining.replace(new RegExp(escapeRegExp(m[0]), 'gi'), ' ');
      }
    }
    return matched;
  }

  const SYNONYM_LOOKUP = new Map();
  for (const group of MEMORY_SYNONYM_GROUPS) {
    const normalizedGroup = new Set(group.map((w) => stemRetrievalToken(w)));
    for (const term of normalizedGroup) {
      if (!SYNONYM_LOOKUP.has(term)) {
        SYNONYM_LOOKUP.set(term, new Set());
      }
      for (const peer of normalizedGroup) {
        if (peer !== term) SYNONYM_LOOKUP.get(term).add(peer);
      }
    }
  }

  const MIN_RETRIEVAL_SCORE = 2.0;

  function stemRetrievalToken(word) {
    let w = (word || '').toLowerCase();
    if (w.length > 4 && w.endsWith('ies')) return `${w.slice(0, -3)}y`;
    if (w.length > 4 && w.endsWith('ing')) return w.slice(0, -3);
    if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
    return w;
  }

  function tokenizeForRetrieval(text) {
    const norm = normalizeMemoryText(text);
    if (!norm) return [];
    const tokens = [];
    for (const raw of norm.split(' ')) {
      if (raw.length < 2 || RETRIEVAL_STOPWORDS.has(raw)) continue;
      tokens.push(stemRetrievalToken(raw));
    }
    return tokens;
  }

  function expandQueryTokens(tokens) {
    const direct = new Set(tokens);
    const aliases = new Set();
    for (const tok of direct) {
      const peers = SYNONYM_LOOKUP.get(tok);
      if (peers) {
        for (const peer of peers) {
          if (!direct.has(peer)) aliases.add(peer);
        }
      }
    }
    return { direct, aliases };
  }

  function isBroadOverviewQuery(query) {
    if (typeof query !== 'string') return false;
    return /\b(summarize|summary|recap|overview|everything so far|what have we done|entire project|full context|catch me up|so far)\b/i.test(
      query
    );
  }

  function isPersonalQuery(query) {
    if (typeof query !== 'string') return false;
    return /\b(who am i|my name|my laptop|which laptop|what laptop|my pc|what pc|my gpu|what gpu|which gpu|graphics card|graphics processor|graphics memory|video memory|my vram|how much vram|my ram|how much ram|how much memory|system memory|my cpu|what cpu|what processor|my processor|my hardware|my storage|my ssd|my skill|what do i know|my tech|technologies|learning|my goal|career|my education|my city|where am i from|my preference)\b/i.test(
      query
    );
  }

  /**
   * Feature 5A-4: Lightweight 1-turn follow-up pronoun disambiguation.
   * Looks back strictly 1 user turn ONLY when the current query has an ambiguous
   * pronoun ("it", "its", "this one", "that one") and no explicit entity.
   * Never guesses when 0 or 2+ conflicting referents exist.
   */
  function resolveFollowUpQuery(activeQuery, orderedMessages) {
    if (typeof activeQuery !== 'string' || !activeQuery.trim()) {
      return { query: activeQuery, ambiguous: false, resolvedReferent: null };
    }

    const hasPronoun = /\b(it|its|this one|that one)\b/i.test(activeQuery);
    if (!hasPronoun) {
      return { query: activeQuery, ambiguous: false, resolvedReferent: null };
    }

    const hasExplicitEntity =
      /\b(laptop|computer|pc|notebook|victus|desktop|gpu|graphics?\s+card|graphics?\s+processor|radeon|nvidia|rx\s*6500m|cpu|processor|ryzen|intel|ssd|nvme|hdd|storage|phone)\b/i.test(
        activeQuery
      );
    if (hasExplicitEntity) {
      return { query: activeQuery, ambiguous: false, resolvedReferent: null };
    }

    // Find the immediately preceding user message (skipping the current query itself)
    let currentUserIdx = -1;
    for (let i = orderedMessages.length - 1; i >= 0; i--) {
      if (orderedMessages[i].role === 'user') {
        currentUserIdx = i;
        break;
      }
    }

    let prevUserContent = '';
    if (currentUserIdx > 0) {
      for (let i = currentUserIdx - 1; i >= 0; i--) {
        if (orderedMessages[i].role === 'user') {
          prevUserContent = orderedMessages[i].content || '';
          break;
        }
      }
    }
    if (!prevUserContent) {
      return { query: activeQuery, ambiguous: true, resolvedReferent: null };
    }

    const foundReferents = [];
    if (/\b(gpu|graphics?\s+card|graphics?\s+processor|video\s+card|radeon|nvidia|rx\s*6500m|vram)\b/i.test(prevUserContent)) {
      foundReferents.push('gpu');
    }
    if (/\b(laptop|computer|pc|notebook|victus|desktop)\b/i.test(prevUserContent)) {
      foundReferents.push('laptop');
    }
    if (/\b(cpu|processor|ryzen|intel\s+core|5600h)\b/i.test(prevUserContent)) {
      foundReferents.push('cpu');
    }
    if (/\b(ssd|nvme|hdd|hard\s+drive)\b/i.test(prevUserContent)) {
      foundReferents.push('storage');
    }

    // Strictly refuse to guess when 0 or 2+ referents are mentioned
    if (foundReferents.length !== 1) {
      return { query: activeQuery, ambiguous: true, resolvedReferent: null };
    }

    const referent = foundReferents[0];
    let resolvedQuery = `${activeQuery} ${referent}`;
    if (/\bmemory\b/i.test(activeQuery)) {
      if (referent === 'gpu') {
        resolvedQuery = `${activeQuery} graphics memory vram`;
      } else if (referent === 'laptop') {
        resolvedQuery = `${activeQuery} system memory ram`;
      }
    }

    return {
      query: resolvedQuery,
      ambiguous: false,
      resolvedReferent: referent,
    };
  }

  function scoreMemoryItem(item, queryNorm, directTokens, aliasTokens, queryConcepts = new Set()) {
    if (!item || item.status !== 'active') return 0;

    let score = 0;
    const contentNorm = normalizeMemoryText(item.content || '');
    const subjectNorm = normalizeMemoryText(item.subject || '');
    const attributeNorm = normalizeMemoryText(item.attribute || '');
    const entityNorm = normalizeMemoryText(item.entity || '');
    const categoryNorm = normalizeMemoryText(item.category || '');

    // Feature 5A-2: Phrase-first hardware concept guard prevents RAM/VRAM/SSD bleed
    if (queryConcepts.size > 0 && attributeNorm && ALL_HARDWARE_ATTRIBUTES.has(attributeNorm)) {
      let matchesConcept = false;
      for (const rule of HARDWARE_CONCEPT_RULES) {
        if (queryConcepts.has(rule.concept) && rule.attributes.has(attributeNorm)) {
          matchesConcept = true;
          score += 4.0;
          break;
        }
      }
      if (!matchesConcept) return 0;
    }

    const itemTokens = new Set([
      ...tokenizeForRetrieval(contentNorm),
      ...tokenizeForRetrieval(subjectNorm),
      ...tokenizeForRetrieval(attributeNorm),
      ...tokenizeForRetrieval(entityNorm),
      ...tokenizeForRetrieval(categoryNorm),
    ]);

    // 1. Whole-word phrase / attribute / subject match (avoids short-substring false positives)
    if (attributeNorm && hasWholeWordPhrase(queryNorm, attributeNorm)) score += 3.5;
    if (subjectNorm && hasWholeWordPhrase(queryNorm, subjectNorm)) score += 3.0;
    if (entityNorm && hasWholeWordPhrase(queryNorm, entityNorm)) score += 2.0;

    // 2. Direct token overlap
    let directHits = 0;
    for (const tok of directTokens) {
      if (itemTokens.has(tok)) directHits += 1;
    }
    score += directHits * 2.0;

    // 3. Controlled synonym / alias overlap
    let aliasHits = 0;
    for (const tok of aliasTokens) {
      if (itemTokens.has(tok)) aliasHits += 1;
    }
    score += aliasHits * 1.4;

    // Apply confidence & validation bonus ONLY when there is a real lexical match
    if (score >= MIN_RETRIEVAL_SCORE) {
      if (item.confidence === 'high') score += 0.35;
      if (item.validationStatus === 'verified_user_source') score += 0.25;
      // Tiny recency tie-breaker (never overrides relevance)
      const seq = typeof item.sourceMessageSeq === 'number' ? item.sourceMessageSeq : 0;
      score += Math.min(0.15, seq * 0.001);
    }

    return score;
  }

  /**
   * Clean retrieval adapter interface so embeddings/hybrid can plug in later.
   * scope: 'personal' | 'conversation'
   */
  function retrieve(query, scope, options = {}) {
    if (typeof query !== 'string' || !query.trim()) return [];
    const maxResults = typeof options.maxResults === 'number' ? options.maxResults : 5;
    const minScore =
      typeof options.minScore === 'number' ? options.minScore : MIN_RETRIEVAL_SCORE;

    let pool = [];
    if (scope === 'personal') {
      pool = Array.isArray(personalMemory.items) ? personalMemory.items : [];
    } else if (scope === 'conversation') {
      const conv = options.conversation;
      if (!conv || !conv.memory || !Array.isArray(conv.memory.items)) return [];
      pool = conv.memory.items;
    } else {
      return [];
    }

    const queryNorm = normalizeMemoryText(query);
    const queryConcepts = detectHardwareConcepts(queryNorm);
    const { direct, aliases } = expandQueryTokens(tokenizeForRetrieval(query));
    if (direct.size === 0 && aliases.size === 0 && queryConcepts.size === 0) return [];

    const scored = [];
    for (const item of pool) {
      const score = scoreMemoryItem(item, queryNorm, direct, aliases, queryConcepts);
      if (score >= minScore) {
        scored.push({ item, score });
      }
    }

    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, maxResults).map((entry) => entry.item);
  }

  function retrievePersonalMemory(query, maxResults = 5) {
    if (!isPersonalQuery(query) && tokenizeForRetrieval(query).length === 0) return [];
    return retrieve(query, 'personal', {
      maxResults,
      minScore: MIN_RETRIEVAL_SCORE,
    });
  }

  function retrieveConversationMemory(conversation, query, maxResults = 6) {
    if (!conversation || !conversation.id) return [];
    return retrieve(query, 'conversation', { conversation, maxResults });
  }

  /**
   * Retrieve relevant archived original source messages (seq <= anchorSeq)
   * strictly within the active conversation, sorted ascending by seq.
   */
  function retrieveArchivedSourceMessages(conversation, query, anchorSeq, matchedItems, maxResults = 3) {
    if (!conversation || !Array.isArray(conversation.messages) || anchorSeq <= 0) {
      return [];
    }

    const archived = conversation.messages.filter(
      (msg) =>
        msg &&
        typeof msg.seq === 'number' &&
        msg.seq <= anchorSeq &&
        typeof msg.content === 'string' &&
        msg.content.trim().length > 0
    );
    if (archived.length === 0) return [];

    const referencedIds = new Set(
      (matchedItems || [])
        .map((it) => it && it.sourceMessageId)
        .filter((id) => typeof id === 'string')
    );

    const { direct, aliases } = expandQueryTokens(tokenizeForRetrieval(query));
    const scored = [];

    for (const msg of archived) {
      let score = referencedIds.has(msg.id) ? 5.0 : 0;
      const msgTokens = new Set(tokenizeForRetrieval(msg.content));
      for (const tok of direct) {
        if (msgTokens.has(tok)) score += 2.0;
      }
      for (const tok of aliases) {
        if (msgTokens.has(tok)) score += 1.2;
      }
      if (score >= 3.0) {
        scored.push({ msg, score });
      }
    }

    scored.sort((a, b) => b.score - a.score);
    return scored
      .slice(0, maxResults)
      .map((entry) => entry.msg)
      .sort((a, b) => (a.seq || 0) - (b.seq || 0));
  }

  /**
   * Pure read-only context builder.
   * Never mutates conversation.messages.
   *
   * Feature 4E-3 behaviour:
   * - Enforces scoped retrieval (personal memory + active conversation memory + archived sources).
   * - Avoids injecting the entire personal store or duplicate messages already in recent history.
   * - Keeps summary as UNVERIFIED secondary context (skipped on focused queries with strong matches).
   * - Strictly tracks per-component token budgets and adjustedEstimate <= availableInputBudget.
   */
  /* ========================================================================
     Feature 5C-1: Lightweight Task-Aware System Prompt Builder
     Concise grounding instructions tuned for gemma3:1b within minimal token budget.
     ======================================================================== */
  const TASK_SYSTEM_PROMPTS = {
    coding:
      'You are Anvi, a concise local AI assistant. Provide clean, working code first, explain briefly, and note any assumptions or edge cases.',
    explanation:
      'You are Anvi, a concise local AI assistant. Explain clearly step by step with concrete examples and avoid unnecessary filler.',
    personal_fact:
      'You are Anvi, a concise local AI assistant. Rely strictly on verified user memories and messages; never guess or invent personal details.',
    comparison:
      'You are Anvi, a concise local AI assistant. Compare options concisely on key trade-offs using short bullets or a table, then give a clear recommendation.',
    recap:
      'You are Anvi, a concise local AI assistant. Summarize key facts, decisions, and open next steps concisely from the provided context only.',
    general:
      'You are Anvi, a helpful, concise local AI assistant. Be accurate, direct, and honest when uncertain.',
  };

  function classifyQueryTask(query, options = {}) {
    const text = typeof query === 'string' ? query.trim() : '';
    if (!text) return 'general';
    if (
      isBroadOverviewQuery(text) ||
      /\b(recap|summarize|summary|what did we discuss|catch me up|so far|overview)\b/i.test(text)
    ) {
      return 'recap';
    }
    if (options.isPersonal || isPersonalQuery(text)) return 'personal_fact';
    if (
      /\b(vs\.?|versus|compare|comparison|difference between|better than|pros and cons|which is better)\b/i.test(text)
    ) {
      return 'comparison';
    }
    if (
      /`/.test(text) ||
      /\b(code|bug|debug|error|exception|stack\s*trace|function|script|algorithm|refactor|syntax|compile|html|css|javascript|python|sql|api|regex|json|typescript|node)\b/i.test(
        text
      )
    ) {
      return 'coding';
    }
    if (
      /\b(explain|how does|how do|why does|why is|what is|what are|define|tutorial|step by step|walk me through)\b/i.test(
        text
      )
    ) {
      return 'explanation';
    }
    return 'general';
  }

  function buildTaskSystemPrompt(taskType) {
    return TASK_SYSTEM_PROMPTS[taskType] || TASK_SYSTEM_PROMPTS.general;
  }

  function buildContextMessages(conversation, options = {}) {
    const numCtx =
      typeof options.numCtx === 'number' ? options.numCtx : backendConfig.numCtx;
    const requestedReserve =
      typeof options.numPredict === 'number'
        ? options.numPredict
        : backendConfig.numPredict;
    const safetyFactor =
      typeof options.estimationSafetyFactor === 'number' &&
      Number.isFinite(options.estimationSafetyFactor) &&
      options.estimationSafetyFactor >= 1
        ? options.estimationSafetyFactor
        : ESTIMATION_SAFETY_FACTOR;

    const budget = calculateContextBudget(numCtx, requestedReserve);
    const rawMessages =
      conversation && Array.isArray(conversation.messages)
        ? conversation.messages
        : [];
    const memory =
      conversation && conversation.memory ? conversation.memory : createEmptyMemory();
    const hasSummary =
      typeof memory.summary === 'string' && memory.summary.trim().length > 0;
    const anchorSeq =
      hasSummary &&
      memory.summaryMeta &&
      typeof memory.summaryMeta.summarizedThroughSeq === 'number'
        ? memory.summaryMeta.summarizedThroughSeq
        : 0;

    // Sort valid messages strictly by numeric seq when available
    const validRaw = rawMessages.filter(
      (msg) =>
        msg &&
        (msg.role === 'system' || msg.role === 'user' || msg.role === 'assistant') &&
        typeof msg.content === 'string' &&
        msg.content.trim().length > 0
    );

    const ordered = [...validRaw].sort((a, b) => {
      const sa = typeof a.seq === 'number' ? a.seq : 0;
      const sb = typeof b.seq === 'number' ? b.seq : 0;
      return sa - sb;
    });

    // Determine active query for retrieval (explicit option or latest user message)
    let activeQuery = typeof options.query === 'string' ? options.query.trim() : '';
    if (!activeQuery) {
      for (let i = ordered.length - 1; i >= 0; i--) {
        if (ordered[i].role === 'user') {
          activeQuery = ordered[i].content;
          break;
        }
      }
    }

    // Feature 5A-4: Lightweight 1-turn follow-up pronoun disambiguation
    const followUp = activeQuery
      ? resolveFollowUpQuery(activeQuery, ordered)
      : { query: activeQuery, ambiguous: false, resolvedReferent: null };
    const effectiveQuery = followUp.query;

    const activeRecords = ordered.filter(
      (msg) => !hasSummary || (typeof msg.seq === 'number' ? msg.seq > anchorSeq : true)
    );
    const activeIds = new Set(activeRecords.map((m) => m.id).filter(Boolean));
    const activeMessages = activeRecords.map(({ role, content }) => ({ role, content }));
    const omittedMessageCount = ordered.length - activeMessages.length;

    // Scoped retrieval (never leaks across conversations; do not guess on ambiguous pronouns)
    const matchedPersonal =
      effectiveQuery && !followUp.ambiguous
        ? retrievePersonalMemory(effectiveQuery, 5)
        : [];
    const matchedConv =
      effectiveQuery && !followUp.ambiguous
        ? retrieveConversationMemory(conversation, effectiveQuery, 6)
        : [];
    const matchedArchived =
      effectiveQuery && !followUp.ambiguous && omittedMessageCount > 0
        ? retrieveArchivedSourceMessages(
            conversation,
            effectiveQuery,
            anchorSeq,
            matchedConv,
            3
          ).filter((m) => !activeIds.has(m.id))
        : [];

    // Summary remains UNVERIFIED secondary context:
    // skip it on focused queries that already have strong personal/conversation/archived matches
    const hasFocusedMatches =
      matchedPersonal.length > 0 ||
      matchedConv.length > 0 ||
      matchedArchived.length > 0;
    const includeSummary =
      hasSummary && (isBroadOverviewQuery(activeQuery) || !hasFocusedMatches);

    // Honest fallback grounding when a personal question has no verified match
    const queryIsPersonal = Boolean(effectiveQuery) && isPersonalQuery(effectiveQuery);
    const needsHonestFallback =
      queryIsPersonal &&
      !followUp.ambiguous &&
      !hasFocusedMatches;

    // Feature 5C-1: Task-aware concise system prompt (zero extra AI calls, minimal tokens)
    const taskType = classifyQueryTask(effectiveQuery, { isPersonal: queryIsPersonal });
    const baseSystemBlock = {
      role: 'system',
      content: buildTaskSystemPrompt(taskType),
    };

    const systemContextBlocks = [];
    const ambiguityBlock = followUp.ambiguous
      ? {
          role: 'system',
          content:
            'Ambiguous reference: The user used a pronoun ("it"/"that") that could refer to multiple items or has no clear referent. Ask a brief clarifying question instead of guessing.',
        }
      : null;
    const fallbackBlock = needsHonestFallback
      ? {
          role: 'system',
          content:
            'Honest fallback: No verified personal memory matched this question. If the answer is not in the conversation messages below, clearly state that you do not know rather than guessing.',
        }
      : null;
    const personalBlock =
      matchedPersonal.length > 0
        ? {
            role: 'system',
            content:
              'Relevant personal memory (user-stated; verify if uncertain):\n' +
              matchedPersonal
                .map((it) => `- [${it.recordType}] ${it.content}`)
                .join('\n'),
          }
        : null;
    const convMemoryBlock =
      matchedConv.length > 0
        ? {
            role: 'system',
            content:
              'Relevant conversation memory (scoped to this chat):\n' +
              matchedConv
                .map((it) => `- [${it.category}] ${it.content}`)
                .join('\n'),
          }
        : null;
    const retrievalBlock =
      matchedArchived.length > 0
        ? {
            role: 'system',
            content:
              'Relevant archived original messages (for verification):\n' +
              matchedArchived
                .map((m) => `[seq=${m.seq} ${m.role.toUpperCase()}]: ${m.content}`)
                .join('\n'),
          }
        : null;
    const summaryBlock = includeSummary
      ? {
          role: 'system',
          content:
            'Conversation summary (unverified secondary context for older messages — never override original messages or confirmed records):\n' +
            memory.summary.trim(),
        }
      : null;

    systemContextBlocks.push(baseSystemBlock);
    if (ambiguityBlock) systemContextBlocks.push(ambiguityBlock);
    if (fallbackBlock) systemContextBlocks.push(fallbackBlock);
    if (personalBlock) systemContextBlocks.push(personalBlock);
    if (convMemoryBlock) systemContextBlocks.push(convMemoryBlock);
    if (retrievalBlock) systemContextBlocks.push(retrievalBlock);
    if (summaryBlock) systemContextBlocks.push(summaryBlock);

    const assembled = [...systemContextBlocks, ...activeMessages];

    const systemTokens =
      estimateInputTokens([baseSystemBlock]).estimatedTokens +
      (ambiguityBlock ? estimateInputTokens([ambiguityBlock]).estimatedTokens : 0) +
      (fallbackBlock ? estimateInputTokens([fallbackBlock]).estimatedTokens : 0);
    const factsTokens =
      (personalBlock ? estimateInputTokens([personalBlock]).estimatedTokens : 0) +
      (convMemoryBlock ? estimateInputTokens([convMemoryBlock]).estimatedTokens : 0);
    const retrievalTokens = retrievalBlock
      ? estimateInputTokens([retrievalBlock]).estimatedTokens
      : 0;
    const summaryTokens = summaryBlock
      ? estimateInputTokens([summaryBlock]).estimatedTokens
      : 0;
    const recentTokens = estimateInputTokens(activeMessages).estimatedTokens;
    const rawEstimated = estimateInputTokens(assembled).estimatedTokens;
    const adjustedEstimated = Math.ceil(rawEstimated * safetyFactor);
    const fitsSafely = adjustedEstimated <= budget.availableInputBudget;
    const overBudget = !fitsSafely;
    const utilizationPct =
      budget.availableInputBudget > 0
        ? (adjustedEstimated / budget.availableInputBudget) * 100
        : 100;
    const tier = evaluateContextTier(utilizationPct);

    // Calculate how many oldest active messages would still need to be summarized/omitted
    let wouldOmitCount = 0;
    if (overBudget && activeMessages.length > 0) {
      let runningRaw = systemTokens + factsTokens + retrievalTokens + summaryTokens;
      let fittingCount = 0;
      for (let i = activeMessages.length - 1; i >= 0; i--) {
        const msgCost = Math.ceil(activeMessages[i].content.length / 4) + 4;
        if (Math.ceil((runningRaw + msgCost) * safetyFactor) > budget.availableInputBudget) {
          break;
        }
        runningRaw += msgCost;
        fittingCount += 1;
      }
      wouldOmitCount = activeMessages.length - fittingCount;
    }

    return {
      messages: assembled,
      budget: {
        ...budget,
        estimationSafetyFactor: safetyFactor,
      },
      taskType,
      breakdown: {
        system: systemTokens,
        summary: summaryTokens,
        facts: factsTokens,
        retrieval: retrievalTokens,
        recent: recentTokens,
        totalEstimated: rawEstimated,
        adjustedEstimated,
      },
      retrievalStats: {
        personalCount: matchedPersonal.length,
        conversationCount: matchedConv.length,
        archivedSourceCount: matchedArchived.length,
        summaryIncluded: includeSummary,
        retrievedMessageIds: matchedArchived.map((m) => m.id),
      },
      utilizationPct,
      tier,
      fitsSafely,
      selectedMessageCount: activeMessages.length,
      omittedMessageCount,
      wouldOmitCount,
      overBudget,
      truncated: omittedMessageCount > 0,
    };
  }

  const PERSONAL_MEMORY_SCHEMA_VERSION = 1;
  const PERSONAL_CATEGORIES = new Set([
    'identity',
    'education',
    'skills',
    'hardware',
    'career',
    'preferences',
    'other',
  ]);
  const PERSONAL_RECORD_TYPES = new Set([
    'confirmed_personal_fact',
    'current_skill',
    'learning_in_progress',
    'learning_goal',
    'career_goal',
    'current_role',
    'completed_experience',
    'preference',
    'temporary_info',
    'uncertain',
  ]);
  const PERSONAL_ITEM_STATUSES = new Set(['active', 'superseded']);
  const MEMORY_CONFIDENCE_LEVELS = new Set(['high', 'medium', 'low']);
  const MEMORY_VALIDATION_STATUSES = new Set([
    'verified_user_source',
    'candidate_downgraded', // Reserved for Feature 4E-2 candidate-level semantic validation
    'needs_review',
    'user_edited',
  ]);
  const SOURCE_STATUSES = new Set(['available', 'source_cleared', 'source_deleted']);

  let personalMemory = createEmptyPersonalMemory();
  let personalMemorySeq = 0;
  let personalMemoryEpoch = 0;

  function createEmptyPersonalMemory() {
    return {
      schemaVersion: PERSONAL_MEMORY_SCHEMA_VERSION,
      items: [],
      backfillMeta: {
        status: 'idle',
        lastConversationId: null,
        lastMessageSeq: 0,
        updatedAt: null,
      },
    };
  }

  function generatePersonalMemoryId() {
    personalMemorySeq += 1;
    return `pmem-${Date.now()}-${personalMemorySeq}`;
  }

  /**
   * Sanitize a single global personal memory record.
   * Rule: Never fabricate entity (e.g. do NOT default to "primary_device" without evidence).
   */
  function sanitizePersonalMemoryItem(raw) {
    if (!raw || typeof raw !== 'object') return null;

    const content =
      typeof raw.content === 'string' && raw.content.trim() ? raw.content.trim() : null;
    if (!content) return null;

    const id =
      typeof raw.id === 'string' && raw.id.trim()
        ? raw.id.trim()
        : generatePersonalMemoryId();

    const category =
      typeof raw.category === 'string' && PERSONAL_CATEGORIES.has(raw.category)
        ? raw.category
        : 'other';

    const recordType =
      typeof raw.recordType === 'string' && PERSONAL_RECORD_TYPES.has(raw.recordType)
        ? raw.recordType
        : 'uncertain';

    // Entity stays null unless explicitly provided with evidence
    const entity =
      typeof raw.entity === 'string' && raw.entity.trim()
        ? raw.entity.trim().toLowerCase()
        : null;

    const attribute =
      typeof raw.attribute === 'string' && raw.attribute.trim()
        ? raw.attribute.trim().toLowerCase()
        : null;

    const subject =
      typeof raw.subject === 'string' && raw.subject.trim()
        ? raw.subject.trim().toLowerCase()
        : null;

    const status =
      typeof raw.status === 'string' && PERSONAL_ITEM_STATUSES.has(raw.status)
        ? raw.status
        : 'active';

    const confidence =
      typeof raw.confidence === 'string' && MEMORY_CONFIDENCE_LEVELS.has(raw.confidence)
        ? raw.confidence
        : 'low';

    const validationStatus =
      typeof raw.validationStatus === 'string' &&
      MEMORY_VALIDATION_STATUSES.has(raw.validationStatus)
        ? raw.validationStatus
        : 'needs_review';

    const sourceConversationId =
      typeof raw.sourceConversationId === 'string' && raw.sourceConversationId.trim()
        ? raw.sourceConversationId.trim()
        : null;

    const sourceMessageId =
      typeof raw.sourceMessageId === 'string' && raw.sourceMessageId.trim()
        ? raw.sourceMessageId.trim()
        : null;

    const sourceMessageSeq =
      typeof raw.sourceMessageSeq === 'number' &&
      Number.isInteger(raw.sourceMessageSeq) &&
      raw.sourceMessageSeq >= 1
        ? raw.sourceMessageSeq
        : null;

    const sourceStatus =
      typeof raw.sourceStatus === 'string' && SOURCE_STATUSES.has(raw.sourceStatus)
        ? raw.sourceStatus
        : sourceConversationId && sourceMessageId
          ? 'available'
          : 'source_deleted';

    const now = new Date().toISOString();
    const createdAt =
      typeof raw.createdAt === 'string' && raw.createdAt.trim()
        ? raw.createdAt.trim()
        : now;
    const updatedAt =
      typeof raw.updatedAt === 'string' && raw.updatedAt.trim()
        ? raw.updatedAt.trim()
        : createdAt;

    const supersedesId =
      typeof raw.supersedesId === 'string' && raw.supersedesId.trim()
        ? raw.supersedesId.trim()
        : null;

    return {
      id,
      category,
      recordType,
      entity,
      attribute,
      subject,
      content,
      status,
      confidence,
      validationStatus,
      sourceConversationId,
      sourceMessageId,
      sourceMessageSeq,
      sourceStatus,
      createdAt,
      updatedAt,
      supersedesId,
    };
  }

  function savePersonalMemory() {
    try {
      const payload = {
        schemaVersion: PERSONAL_MEMORY_SCHEMA_VERSION,
        items: personalMemory.items,
        backfillMeta: personalMemory.backfillMeta,
      };
      localStorage.setItem(STORAGE_KEYS.personalMemory, JSON.stringify(payload));
      return true;
    } catch (err) {
      console.warn('[Personal Memory] Could not save to localStorage:', err);
      return false;
    }
  }

  function loadPersonalMemory() {
    let raw = null;
    try {
      raw = localStorage.getItem(STORAGE_KEYS.personalMemory);
    } catch (err) {
      console.warn('[Personal Memory] localStorage is unavailable:', err);
      personalMemory = createEmptyPersonalMemory();
      return false;
    }

    if (raw === null) {
      personalMemory = createEmptyPersonalMemory();
      return false;
    }

    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      console.warn('[Personal Memory] Corrupted data in localStorage; resetting:', err);
      personalMemory = createEmptyPersonalMemory();
      return false;
    }

    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.items)) {
      console.warn('[Personal Memory] Invalid payload structure; resetting.');
      personalMemory = createEmptyPersonalMemory();
      return false;
    }

    const validItems = [];
    const seenIds = new Set();
    for (const rawItem of parsed.items) {
      const item = sanitizePersonalMemoryItem(rawItem);
      if (!item || seenIds.has(item.id)) continue;
      seenIds.add(item.id);
      validItems.push(item);

      const seqMatch = item.id.match(/-(\d+)$/);
      if (seqMatch) {
        const num = Number(seqMatch[1]);
        if (Number.isFinite(num) && num > personalMemorySeq) {
          personalMemorySeq = num;
        }
      }
    }

    // Clear dangling supersedesId references
    for (const item of validItems) {
      if (item.supersedesId && !seenIds.has(item.supersedesId)) {
        item.supersedesId = null;
      }
    }

    const rawBackfill =
      parsed.backfillMeta && typeof parsed.backfillMeta === 'object'
        ? parsed.backfillMeta
        : {};
    personalMemory = {
      schemaVersion: PERSONAL_MEMORY_SCHEMA_VERSION,
      items: validItems,
      backfillMeta: {
        status:
          typeof rawBackfill.status === 'string' && rawBackfill.status.trim()
            ? rawBackfill.status.trim()
            : 'idle',
        lastConversationId:
          typeof rawBackfill.lastConversationId === 'string' &&
          rawBackfill.lastConversationId.trim()
            ? rawBackfill.lastConversationId.trim()
            : null,
        lastMessageSeq:
          typeof rawBackfill.lastMessageSeq === 'number' &&
          Number.isInteger(rawBackfill.lastMessageSeq) &&
          rawBackfill.lastMessageSeq >= 0
            ? rawBackfill.lastMessageSeq
            : 0,
        updatedAt:
          typeof rawBackfill.updatedAt === 'string' && rawBackfill.updatedAt.trim()
            ? rawBackfill.updatedAt.trim()
            : null,
      },
    };
    return true;
  }

  /**
   * Failure-safe provenance reconciliation across the two localStorage keys.
   * Runs on startup after both stores load so any interrupted Clear Chat write
   * self-heals cleanly without losing personal memories.
   */
  function reconcilePersonalMemoryProvenance() {
    const convById = new Map();
    for (const conv of conversations) {
      const msgIds = new Set(conv.messages.map((m) => m.id));
      convById.set(conv.id, msgIds);
    }

    let changed = false;
    const now = new Date().toISOString();

    for (const item of personalMemory.items) {
      if (item.sourceStatus !== 'available') continue;
      if (!item.sourceConversationId || !convById.has(item.sourceConversationId)) {
        item.sourceStatus = 'source_deleted';
        item.updatedAt = now;
        changed = true;
        continue;
      }
      const msgIds = convById.get(item.sourceConversationId);
      if (!item.sourceMessageId || !msgIds.has(item.sourceMessageId)) {
        item.sourceStatus = 'source_cleared';
        item.updatedAt = now;
        changed = true;
      }
    }

    if (changed) {
      savePersonalMemory();
    }
    return changed;
  }

  function markPersonalMemorySourceStatus(conversationId, nextStatus) {
    if (!conversationId || !SOURCE_STATUSES.has(nextStatus)) return 0;

    let updatedCount = 0;
    const now = new Date().toISOString();
    for (const item of personalMemory.items) {
      if (item.sourceConversationId === conversationId && item.sourceStatus !== nextStatus) {
        item.sourceStatus = nextStatus;
        item.updatedAt = now;
        updatedCount += 1;
      }
    }

    if (updatedCount > 0) {
      const saved = savePersonalMemory();
      if (!saved) {
        console.warn(
          '[Personal Memory] Provenance update persisted in memory only; will reconcile on next startup.'
        );
      }
    }
    return updatedCount;
  }

  /* Personal Memory CRUD helpers (no LLM extraction in 4E-1) */
  function getPersonalMemories({ status = 'active', category = null } = {}) {
    return personalMemory.items.filter((item) => {
      if (status && item.status !== status) return false;
      if (category && item.category !== category) return false;
      return true;
    });
  }

  function addPersonalMemoryItem(rawItem) {
    const item = sanitizePersonalMemoryItem({
      ...rawItem,
      id: rawItem && rawItem.id ? rawItem.id : generatePersonalMemoryId(),
    });
    if (!item) return null;
    if (personalMemory.items.some((existing) => existing.id === item.id)) {
      return null;
    }
    personalMemory.items.push(item);
    savePersonalMemory();
    return item;
  }

  function updatePersonalMemoryItem(id, updates) {
    const item = personalMemory.items.find((entry) => entry.id === id);
    if (!item || !updates || typeof updates !== 'object') return null;

    const merged = sanitizePersonalMemoryItem({
      ...item,
      ...updates,
      id: item.id,
      createdAt: item.createdAt,
      updatedAt: new Date().toISOString(),
    });
    if (!merged) return null;

    Object.assign(item, merged);
    savePersonalMemory();
    return item;
  }

  function deletePersonalMemoryItem(id) {
    const index = personalMemory.items.findIndex((entry) => entry.id === id);
    if (index === -1) return false;
    personalMemory.items.splice(index, 1);
    savePersonalMemory();
    return true;
  }

  function clearAllPersonalMemories() {
    backfillCancelRequested = true;
    personalMemoryEpoch += 1;
    personalMemory = createEmptyPersonalMemory();
    savePersonalMemory();
  }

  /* ========================================================================
     Feature 4E-5: Optional User-Triggered Historical Memory Backfill
     Never runs automatically on startup. Reuses Feature 4E-2 validation.
     ======================================================================== */
  const BACKFILL_BATCH_SIZE = 3;
  let isBackfillRunning = false;
  let backfillCancelRequested = false;
  let backfillLastSummary = '';

  function updateBackfillUI() {
    if (!backfillMemoriesBtn || !backfillStatusText) return;
    const meta = personalMemory.backfillMeta || {};

    if (isBackfillRunning) {
      backfillMemoriesBtn.textContent = backfillCancelRequested ? 'Stopping…' : 'Stop scan';
      backfillMemoriesBtn.disabled = backfillCancelRequested;
      return;
    }

    backfillMemoriesBtn.disabled = false;
    if (meta.status === 'paused' || meta.status === 'error') {
      backfillMemoriesBtn.textContent = 'Resume scan';
    } else {
      backfillMemoriesBtn.textContent = 'Scan history';
    }

    if (backfillLastSummary) {
      backfillStatusText.textContent = backfillLastSummary;
    } else if (meta.status === 'paused') {
      backfillStatusText.textContent = 'Paused — click Resume scan to continue.';
    } else if (meta.status === 'error') {
      backfillStatusText.textContent = 'Previous scan stopped on error — click Resume scan.';
    } else if (meta.status === 'completed' && meta.updatedAt) {
      backfillStatusText.textContent = 'Last full scan completed.';
    } else {
      backfillStatusText.textContent = '';
    }
  }

  function buildBackfillBatches() {
    const meta = personalMemory.backfillMeta || {};
    const resuming =
      (meta.status === 'paused' || meta.status === 'error') &&
      typeof meta.lastConversationId === 'string' &&
      meta.lastConversationId.length > 0;

    // Deterministic conversation ordering so resume cursor is stable across reloads
    const orderedConvs = [...conversations].sort((a, b) => a.id.localeCompare(b.id));
    const batches = [];
    let totalMessages = 0;

    for (const conv of orderedConvs) {
      if (resuming && conv.id.localeCompare(meta.lastConversationId) < 0) {
        continue;
      }

      const minSeq =
        resuming && conv.id === meta.lastConversationId
          ? meta.lastMessageSeq || 0
          : 0;

      const eligible = (conv.messages || [])
        .filter(
          (msg) =>
            msg &&
            msg.role === 'user' &&
            typeof msg.id === 'string' &&
            typeof msg.seq === 'number' &&
            msg.seq > minSeq &&
            typeof msg.content === 'string' &&
            msg.content.trim().length >= 8 &&
            !containsSensitiveSecret(msg.content)
        )
        .sort((a, b) => a.seq - b.seq);

      for (let i = 0; i < eligible.length; i += BACKFILL_BATCH_SIZE) {
        const slice = eligible.slice(i, i + BACKFILL_BATCH_SIZE);
        batches.push({ conversation: conv, messages: slice });
        totalMessages += slice.length;
      }
    }

    return { batches, totalMessages };
  }

  async function runHistoricalBackfill() {
    if (isBackfillRunning) {
      backfillCancelRequested = true;
      updateBackfillUI();
      return;
    }

    const { batches, totalMessages } = buildBackfillBatches();
    if (batches.length === 0) {
      personalMemory.backfillMeta = {
        status: 'completed',
        lastConversationId: null,
        lastMessageSeq: 0,
        updatedAt: new Date().toISOString(),
      };
      savePersonalMemory();
      backfillLastSummary = 'No eligible user messages left to scan.';
      updateBackfillUI();
      return;
    }

    isBackfillRunning = true;
    backfillCancelRequested = false;
    let processed = 0;
    let totalAdded = 0;
    let totalSuperseded = 0;
    let finalStatus = 'completed';
    let lastErrorDetail = '';

    personalMemory.backfillMeta = {
      ...personalMemory.backfillMeta,
      status: 'running',
      updatedAt: new Date().toISOString(),
    };
    savePersonalMemory();
    backfillLastSummary = `Scanning… (0/${totalMessages} msgs)`;
    if (backfillStatusText) backfillStatusText.textContent = backfillLastSummary;
    updateBackfillUI();

    try {
      for (const batch of batches) {
        if (backfillCancelRequested) {
          finalStatus = 'paused';
          break;
        }

        const result = await runPersonalMemoryExtraction(
          batch.conversation,
          batch.messages
        );

        if (!result.ok && !result.skipped) {
          finalStatus = 'error';
          lastErrorDetail = result.errorHint || 'Ensure server.py and Ollama are running.';
          break;
        }

        const lastMsg = batch.messages[batch.messages.length - 1];
        processed += batch.messages.length;
        totalAdded += result.added || 0;
        totalSuperseded += result.superseded || 0;

        personalMemory.backfillMeta = {
          status: 'running',
          lastConversationId: batch.conversation.id,
          lastMessageSeq: lastMsg.seq,
          updatedAt: new Date().toISOString(),
        };
        savePersonalMemory();

        backfillLastSummary = `Scanning… (${processed}/${totalMessages} msgs, +${totalAdded} saved)`;
        if (backfillStatusText) backfillStatusText.textContent = backfillLastSummary;
      }

      if (finalStatus === 'completed') {
        personalMemory.backfillMeta = {
          status: 'completed',
          lastConversationId: null,
          lastMessageSeq: 0,
          updatedAt: new Date().toISOString(),
        };
        backfillLastSummary = `Done: scanned ${processed} msg(s), +${totalAdded} saved, ${totalSuperseded} updated.`;
      } else if (finalStatus === 'paused') {
        personalMemory.backfillMeta = {
          ...personalMemory.backfillMeta,
          status: 'paused',
          updatedAt: new Date().toISOString(),
        };
        backfillLastSummary = `Paused at ${processed}/${totalMessages} msg(s) (+${totalAdded} saved).`;
      } else {
        personalMemory.backfillMeta = {
          ...personalMemory.backfillMeta,
          status: 'error',
          updatedAt: new Date().toISOString(),
        };
        backfillLastSummary = `Stopped on error at ${processed}/${totalMessages} msg(s) (+${totalAdded} saved). ${lastErrorDetail || 'Ensure server.py and Ollama are running.'}`;
      }
      savePersonalMemory();
    } finally {
      isBackfillRunning = false;
      backfillCancelRequested = false;
      updateBackfillUI();
      if (typeof memoryDialog !== 'undefined' && memoryDialog && memoryDialog.open) {
        renderMemoryManager();
      }
    }
  }

  /* ========================================================================
     Feature 4E-2: Extraction, Candidate-Level Validation & Conflict Logic
     (No retrieval, no buildContextMessages changes, no memory UI yet)
     ======================================================================== */
  const extractingConversationIds = new Set();

  // Only singular attributes may supersede an existing active record on the same non-null entity
  const SINGULAR_PERSONAL_ATTRIBUTES = new Set([
    'name',
    'age',
    'city',
    'location',
    'gpu',
    'cpu',
    'ram',
    'ram_size',
    'storage',
    'os',
    'laptop_model',
    'primary_role',
    'current_job',
    'education_degree',
    'university',
  ]);

  // Feature 5B-4: Canonicalize synonymous singular attribute names
  const ATTRIBUTE_CANONICAL_MAP = {
    ram_size: 'ram',
    memory: 'ram',
    memory_size: 'ram',
    graphics_card: 'gpu',
    graphics: 'gpu',
    video_card: 'gpu',
    processor: 'cpu',
    cpu_model: 'cpu',
    location: 'city',
    operating_system: 'os',
    degree: 'education_degree',
    college: 'university',
  };

  function canonicalizeAttribute(attr) {
    if (typeof attr !== 'string') return null;
    const cleaned = attr.trim().toLowerCase().replace(/[\s-]+/g, '_');
    if (!cleaned) return null;
    return ATTRIBUTE_CANONICAL_MAP[cleaned] || cleaned;
  }

  const SENSITIVE_SECRET_RE =
    /\b(password|passwd|api[\s_-]?key|secret[\s_-]?key|auth[\s_-]?token|bearer\s+[a-z0-9._-]+|access[\s_-]?token|private[\s_-]?key|otp|cvv|credit\s*card|bank\s*account|aadhaar|ssn|sk-[a-z0-9]{12,}|ghp_[a-z0-9]{20,})\b/i;
  const CONTACT_PII_RE =
    /(\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b|\b(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?)\d{3}[\s.-]?\d{4}\b)/i;

  function normalizeMemoryText(text) {
    if (typeof text !== 'string') return '';
    return text
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function containsSensitiveSecret(text) {
    return typeof text === 'string' && SENSITIVE_SECRET_RE.test(text);
  }

  function containsContactPII(text) {
    return typeof text === 'string' && CONTACT_PII_RE.test(text);
  }

  /**
   * Select the specific clause/sentence in the source message that best matches
   * a single candidate claim, so validation operates at candidate level rather
   * than downgrading the entire multi-clause message.
   */
  function findMatchingClause(sourceText, candidateContent) {
    if (typeof sourceText !== 'string' || !sourceText.trim()) return '';
    // Split on sentence boundaries, contrast words, and clause-level ", and"
    // without breaking compound noun phrases like "HTML and CSS" or "research and development"
    const clauses = sourceText
      .split(/(?<=[.!?;\n])|,\s+and\s+|\b(?:but|while|whereas|however)\b|\band\s+(?=(?:i|we|my|it|they|he|she)\b)/i)
      .map((part) => part.trim())
      .filter((part) => part.length > 0);

    if (clauses.length <= 1) return sourceText.trim();

    const candidateTokens = new Set(
      normalizeMemoryText(candidateContent)
        .split(' ')
        .filter((tok) => tok.length >= 2)
    );
    if (candidateTokens.size === 0) return sourceText.trim();

    let bestClause = sourceText.trim();
    let bestScore = 0;

    for (const clause of clauses) {
      const words = normalizeMemoryText(clause).split(' ');
      let score = 0;
      for (const word of words) {
        if (candidateTokens.has(word)) score += 1;
      }
      if (score > bestScore) {
        bestScore = score;
        bestClause = clause;
      }
    }

    return bestScore > 0 ? bestClause : sourceText.trim();
  }

  function logDroppedCandidate(reason, sourceMessageId) {
    console.warn('[Memory Extractor] Dropped candidate:', {
      reason,
      sourceMessageId: sourceMessageId || null,
    });
  }

  /**
   * Validate and normalize one candidate personal memory record against its
   * exact source user message. Returns null if the candidate must be dropped.
   */
  function validatePersonalMemoryCandidate(
    rawCandidate,
    sourceById,
    conversationId,
    onRejectReason = null
  ) {
    const reject = (reason, srcId) => {
      logDroppedCandidate(reason, srcId);
      if (typeof onRejectReason === 'function') onRejectReason(reason);
      return null;
    };

    if (!rawCandidate || typeof rawCandidate !== 'object') {
      return reject('invalid_candidate_object', null);
    }

    const sourceMessageId =
      typeof rawCandidate.sourceMessageId === 'string'
        ? rawCandidate.sourceMessageId.trim()
        : '';
    const sourceMsg = sourceById.get(sourceMessageId);

    // Must trace strictly to an actual USER message in the submitted batch
    if (!sourceMsg) {
      return reject('missing_or_unknown_source_id', sourceMessageId);
    }
    if (sourceMsg.role !== 'user') {
      return reject('non_user_source_role', sourceMessageId);
    }

    const content =
      typeof rawCandidate.content === 'string' ? rawCandidate.content.trim() : '';
    if (!content || content.length < 3) {
      return reject('empty_or_short_content', sourceMessageId);
    }

    // Privacy gate: block secrets and do not auto-save emails/phone numbers
    if (containsSensitiveSecret(content) || containsSensitiveSecret(sourceMsg.content)) {
      return reject('sensitive_secret_blocked', sourceMessageId);
    }
    if (containsContactPII(content)) {
      return reject('contact_pii_blocked', sourceMessageId);
    }

    // Feature 5B-1: Strict category <-> recordType compatibility & invalid type downgrade
    const ALLOWED_RECORD_TYPES_BY_CATEGORY = {
      identity: new Set(['confirmed_personal_fact', 'current_role', 'temporary_info', 'uncertain']),
      education: new Set(['confirmed_personal_fact', 'learning_in_progress', 'learning_goal', 'completed_experience', 'uncertain']),
      skills: new Set(['current_skill', 'learning_in_progress', 'learning_goal', 'completed_experience', 'uncertain']),
      hardware: new Set(['confirmed_personal_fact', 'temporary_info', 'uncertain']),
      career: new Set(['current_role', 'career_goal', 'completed_experience', 'learning_goal', 'confirmed_personal_fact', 'uncertain']),
      preferences: new Set(['preference', 'temporary_info', 'uncertain']),
      other: new Set(['confirmed_personal_fact', 'temporary_info', 'uncertain']),
    };

    const rawCategoryValid =
      typeof rawCandidate.category === 'string' && PERSONAL_CATEGORIES.has(rawCandidate.category);
    let category = rawCategoryValid ? rawCandidate.category : 'other';

    const rawRecordTypeValid =
      typeof rawCandidate.recordType === 'string' &&
      PERSONAL_RECORD_TYPES.has(rawCandidate.recordType);
    let recordType = rawRecordTypeValid ? rawCandidate.recordType : 'uncertain';

    let confidence =
      typeof rawCandidate.confidence === 'string' &&
      MEMORY_CONFIDENCE_LEVELS.has(rawCandidate.confidence)
        ? rawCandidate.confidence
        : 'medium';

    let validationStatus = 'verified_user_source';

    // Invalid recordType must never stay 'verified_user_source' with medium/high confidence
    if (!rawRecordTypeValid) {
      recordType = 'uncertain';
      confidence = 'low';
      validationStatus = 'needs_review';
    }

    // Lexical grounding check: candidate content must share meaningful terms with source message
    const contentTokens = tokenizeForRetrieval(content);
    const sourceTokens = new Set(tokenizeForRetrieval(sourceMsg.content));
    let overlap = 0;
    if (contentTokens.length > 0 && sourceTokens.size > 0) {
      for (const tok of contentTokens) {
        if (sourceTokens.has(tok)) overlap += 1;
      }
      if (overlap === 0) {
        return reject('ungrounded_content', sourceMessageId);
      }
    }
    const overlapRatio = contentTokens.length > 0 ? overlap / contentTokens.length : 0;

    // Candidate-level semantic validation against the best-matching clause only
    const clause = findMatchingClause(sourceMsg.content, content);
    const clauseLower = clause.toLowerCase();

    const isNegated =
      /\b(do\s+not|don't|does\s+not|doesn't|did\s+not|didn't|no\s+longer|stopped\s+using|stopped\s+learning|quit\s+using|never\s+used|not\s+using|don't\s+have|do\s+not\s+have|don't\s+know|do\s+not\s+know)\b/i.test(
        clauseLower
      );
    const isHypothetical =
      /\b(maybe|what if|suppose|hypothetically|for example|imagine|might|perhaps)\b/i.test(
        clauseLower
      );
    const isLearning =
      /\b(learning|studying|practicing|taking a course|currently learning)\b/i.test(
        clauseLower
      );
    const isCareerOrLearningGoal =
      /\b(want to become|aiming to|hope to become|plan to become|want to learn|planning to learn|someday|goal is to)\b/i.test(
        clauseLower
      );

    // Feature 5B-2: Never save negated claims as active affirmative facts/skills
    if (
      isNegated &&
      (recordType === 'current_skill' ||
        recordType === 'confirmed_personal_fact' ||
        recordType === 'current_role' ||
        recordType === 'learning_in_progress' ||
        recordType === 'preference')
    ) {
      return reject('negated_claim_blocked', sourceMessageId);
    }

    if (isHypothetical) {
      recordType = 'uncertain';
      confidence = 'low';
      validationStatus = 'candidate_downgraded';
    } else if (isCareerOrLearningGoal) {
      if (recordType === 'current_role' || recordType === 'confirmed_personal_fact') {
        recordType = /\b(learn|study)\b/i.test(clauseLower) ? 'learning_goal' : 'career_goal';
        confidence = confidence === 'high' ? 'medium' : confidence;
        validationStatus = 'candidate_downgraded';
      } else if (recordType === 'current_skill') {
        recordType = 'learning_goal';
        confidence = confidence === 'high' ? 'medium' : confidence;
        validationStatus = 'candidate_downgraded';
      }
    } else if (isLearning && recordType === 'current_skill') {
      recordType = 'learning_in_progress';
      confidence = confidence === 'high' ? 'medium' : confidence;
      validationStatus = 'candidate_downgraded';
    }

    // Enforce category <-> recordType consistency after semantic adjustments
    const allowedForCat = ALLOWED_RECORD_TYPES_BY_CATEGORY[category];
    if (allowedForCat && !allowedForCat.has(recordType)) {
      if (recordType === 'career_goal' || recordType === 'current_role') {
        category = 'career';
        validationStatus = 'candidate_downgraded';
      } else if (recordType === 'current_skill' || recordType === 'learning_in_progress') {
        category = 'skills';
        validationStatus = 'candidate_downgraded';
      } else if (recordType === 'learning_goal') {
        category = /\b(b[\s-]?tech|college|university|degree|school|mca|bca|phd|m[\s-]?tech)\b/i.test(clauseLower)
          ? 'education'
          : 'skills';
        validationStatus = 'candidate_downgraded';
      } else {
        confidence = 'low';
        validationStatus = 'needs_review';
      }
    }

    // Feature 5B-3: Never blindly trust model self-reported 'high' confidence.
    // Require verified user source, non-uncertain recordType, no hedging, and strong lexical grounding.
    const isHedged =
      /\b(probably|i think|pretty sure|usually|sometimes|mostly|roughly|around|kind of|sort of|not sure)\b/i.test(
        clauseLower
      );
    if (confidence === 'high') {
      const canKeepHigh =
        validationStatus === 'verified_user_source' &&
        recordType !== 'uncertain' &&
        !isHedged &&
        overlapRatio >= 0.6;
      if (!canKeepHigh) {
        confidence = 'medium';
      }
    }

    // Word-boundary entity check: stays null unless explicitly named AND evidenced
    let entity = null;
    if (typeof rawCandidate.entity === 'string' && rawCandidate.entity.trim()) {
      const candidateEntity = rawCandidate.entity.trim().toLowerCase();
      const normSource = normalizeMemoryText(sourceMsg.content);
      const normEntity = normalizeMemoryText(candidateEntity);
      if (
        normEntity &&
        candidateEntity !== 'primary_device' &&
        hasWholeWordPhrase(normSource, normEntity)
      ) {
        entity = candidateEntity;
      }
    }

    const attribute = canonicalizeAttribute(rawCandidate.attribute);

    const subject =
      typeof rawCandidate.subject === 'string' && rawCandidate.subject.trim()
        ? rawCandidate.subject.trim().toLowerCase()
        : null;

    return sanitizePersonalMemoryItem({
      category,
      recordType,
      entity,
      attribute,
      subject,
      content,
      status: 'active',
      confidence,
      validationStatus,
      sourceConversationId: conversationId,
      sourceMessageId: sourceMsg.id,
      sourceMessageSeq: sourceMsg.seq,
      sourceStatus: 'available',
      supersedesId: null,
    });
  }

  const CONFIDENCE_RANK = { low: 0, medium: 1, high: 2 };

  /**
   * Deduplicate and apply entity/attribute-aware superseding rules.
   * Multi-valued skills, goals, preferences, and learning items NEVER supersede each other.
   * Feature 5B-3: Protect 'user_edited' records and higher-confidence active records from auto-superseding.
   */
  function commitPersonalMemoryCandidates(validatedCandidates) {
    let added = 0;
    let superseded = 0;
    let skipped = 0;
    const now = new Date().toISOString();

    for (const candidate of validatedCandidates) {
      const normContent = normalizeMemoryText(candidate.content);
      if (!normContent) {
        skipped += 1;
        continue;
      }

      const candidateAttr = canonicalizeAttribute(candidate.attribute);
      if (candidateAttr !== null) {
        candidate.attribute = candidateAttr;
      }

      // 1. Exact/near-duplicate check (handles null vs. populated entity/attribute & attribute synonyms)
      const isDuplicate = personalMemory.items.some((existing) => {
        if (existing.status !== 'active') return false;
        if (existing.category !== candidate.category) return false;
        const existingAttr = canonicalizeAttribute(existing.attribute);
        const entitiesCompatible =
          existing.entity === candidate.entity ||
          existing.entity === null ||
          candidate.entity === null;
        const attrsCompatible =
          existingAttr === candidateAttr ||
          existingAttr === null ||
          candidateAttr === null;
        return (
          entitiesCompatible &&
          attrsCompatible &&
          normalizeMemoryText(existing.content) === normContent
        );
      });
      if (isDuplicate) {
        skipped += 1;
        continue;
      }

      // 2. Conservative superseding: requires same category, compatible recordType,
      //    matching NON-NULL entity, and canonical singular attribute.
      //    Feature 5B-4: Supersede ALL matching active conflicts (no orphaned duplicates).
      let supersedesTargets = [];
      if (
        candidate.entity !== null &&
        candidateAttr !== null &&
        SINGULAR_PERSONAL_ATTRIBUTES.has(candidateAttr) &&
        candidate.recordType !== 'uncertain'
      ) {
        supersedesTargets = personalMemory.items.filter(
          (existing) =>
            existing.status === 'active' &&
            existing.category === candidate.category &&
            existing.recordType === candidate.recordType &&
            existing.entity === candidate.entity &&
            canonicalizeAttribute(existing.attribute) === candidateAttr &&
            normalizeMemoryText(existing.content) !== normContent
        );
      }

      if (supersedesTargets.length > 0) {
        const candidateRank = CONFIDENCE_RANK[candidate.confidence] ?? 0;
        const hasProtectedConflict = supersedesTargets.some((existing) => {
          const existingRank = CONFIDENCE_RANK[existing.confidence] ?? 0;
          return existing.validationStatus === 'user_edited' || candidateRank < existingRank;
        });

        if (hasProtectedConflict) {
          skipped += 1;
          continue;
        }

        for (const target of supersedesTargets) {
          target.status = 'superseded';
          target.updatedAt = now;
        }
        candidate.supersedesId = supersedesTargets[0].id;
        superseded += supersedesTargets.length;
      }

      personalMemory.items.push(candidate);
      added += 1;
    }

    if (added > 0 || superseded > 0) {
      savePersonalMemory();
    }

    return { added, superseded, skipped };
  }

  /**
   * Non-blocking personal memory extraction triggered after an assistant reply completes.
   * Does not modify buildContextMessages(), retrieval, or UI.
   */
  async function runPersonalMemoryExtraction(targetConversation, userMessages) {
    if (
      !targetConversation ||
      !Array.isArray(userMessages) ||
      userMessages.length === 0 ||
      extractingConversationIds.has(targetConversation.id)
    ) {
      return { ok: false, skipped: true };
    }

    const eligible = userMessages.filter(
      (msg) =>
        msg &&
        msg.role === 'user' &&
        typeof msg.id === 'string' &&
        typeof msg.content === 'string' &&
        msg.content.trim().length >= 8 &&
        !containsSensitiveSecret(msg.content)
    );
    if (eligible.length === 0) {
      return { ok: false, skipped: true };
    }

    const targetConversationId = targetConversation.id;
    const startEpoch = personalMemoryEpoch;
    const sourceById = new Map(eligible.map((m) => [m.id, m]));
    extractingConversationIds.add(targetConversationId);
    const rejectionReasonCounts = {};
    let droppedCount = 0;
    const recordRejection = (reason) => {
      droppedCount += 1;
      rejectionReasonCounts[reason] = (rejectionReasonCounts[reason] || 0) + 1;
    };

    setLastExtractionEvent(targetConversationId, {
      status: 'running',
      timestamp: new Date().toISOString(),
      httpStatus: null,
      addedCount: null,
      supersededCount: null,
      droppedCount: null,
      rejectionReasonCounts: {},
    });

    try {
      const response = await fetch(EXTRACT_MEMORY_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: backendConfig.model,
          messages: eligible.map(({ id, seq, role, content }) => ({
            id,
            seq,
            role,
            content,
          })),
        }),
      });

      if (!response.ok) {
        let errorHint = 'Ensure server.py and Ollama are running.';
        if (response.status === 404) {
          errorHint = 'Extraction endpoint not found — restart server.py.';
        } else if (response.status === 502) {
          errorHint = 'Ollama is unreachable — ensure Ollama is running and gemma3:1b is available.';
        }
        console.warn('[Memory Extractor] API failed with status:', response.status);
        setLastExtractionEvent(targetConversationId, {
          status: response.status === 404 ? 'unavailable' : 'failed',
          timestamp: new Date().toISOString(),
          httpStatus: response.status,
          addedCount: 0,
          supersededCount: 0,
          droppedCount: 0,
          rejectionReasonCounts: {},
        });
        return { ok: false, skipped: false, httpStatus: response.status, errorHint };
      }

      const data = await response.json();
      if (data && data.warning) {
        console.warn('[Memory Extractor] Warning:', data.warning);
      }

      const rawItems = data && Array.isArray(data.items) ? data.items : [];
      if (rawItems.length === 0) {
        setLastExtractionEvent(targetConversationId, {
          status: 'no_valid_memories',
          timestamp: new Date().toISOString(),
          httpStatus: response.status,
          addedCount: 0,
          supersededCount: 0,
          droppedCount: 0,
          rejectionReasonCounts: {},
        });
        return { ok: true, added: 0, superseded: 0, skipped: 0 };
      }

      // Epoch guard: never let an in-flight request repopulate memory after Clear all
      if (startEpoch !== personalMemoryEpoch) {
        console.warn('[Memory Extractor] Discarded stale result after personal memory was cleared.');
        setLastExtractionEvent(targetConversationId, {
          status: 'failed',
          timestamp: new Date().toISOString(),
          httpStatus: response.status,
          addedCount: 0,
          supersededCount: 0,
          droppedCount: rawItems.length,
          rejectionReasonCounts: { memory_cleared_during_extraction: rawItems.length },
        });
        return { ok: false, skipped: true, reason: 'memory_cleared_during_extraction' };
      }

      // Ensure source conversation still exists before committing
      const liveConv = conversations.find((c) => c.id === targetConversationId);
      if (!liveConv) {
        setLastExtractionEvent(targetConversationId, {
          status: 'failed',
          timestamp: new Date().toISOString(),
          httpStatus: response.status,
          addedCount: 0,
          supersededCount: 0,
          droppedCount: 0,
          rejectionReasonCounts: { conversation_removed: 1 },
        });
        return { ok: false, skipped: true };
      }

      const liveMsgIds = new Set(liveConv.messages.map((m) => m.id));
      const validated = [];
      for (const rawItem of rawItems) {
        const valid = validatePersonalMemoryCandidate(
          rawItem,
          sourceById,
          targetConversationId,
          recordRejection
        );
        if (valid && liveMsgIds.has(valid.sourceMessageId)) {
          validated.push(valid);
        } else if (valid) {
          recordRejection('source_message_missing');
        }
      }

      const stats = commitPersonalMemoryCandidates(validated);
      const extractionStatus =
        stats.added + stats.superseded > 0
          ? droppedCount > 0
            ? 'partial_success'
            : 'success'
          : 'no_valid_memories';

      setLastExtractionEvent(targetConversationId, {
        status: extractionStatus,
        timestamp: new Date().toISOString(),
        httpStatus: response.status,
        addedCount: stats.added,
        supersededCount: stats.superseded,
        droppedCount,
        rejectionReasonCounts,
      });

      if (stats.added > 0 || stats.superseded > 0) {
        console.log('[Memory Extractor] Committed:', stats);
        if (typeof memoryDialog !== 'undefined' && memoryDialog && memoryDialog.open) {
          renderMemoryManager();
        }
      }
      return { ok: true, ...stats };
    } catch (err) {
      console.warn('[Memory Extractor] Request error:', err);
      setLastExtractionEvent(targetConversationId, {
        status: 'unavailable',
        timestamp: new Date().toISOString(),
        httpStatus: null,
        addedCount: null,
        supersededCount: null,
        droppedCount: null,
        rejectionReasonCounts: {},
      });
      return {
        ok: false,
        skipped: false,
        errorHint: 'Could not reach server.py — ensure server.py and Ollama are running.',
      };
    } finally {
      extractingConversationIds.delete(targetConversationId);
    }
  }

  /* ========================================================================
     Conversation Memory Schema, Stable Message IDs & Persistence (Feature 4C)
     ======================================================================== */
  function createEmptyMemory() {
    return {
      summary: '',
      summaryMeta: {
        summarizedThroughMessageId: null,
        summarizedThroughSeq: 0,
        updatedAt: null,
        version: 1,
      },
      items: [],
      retrieval: {
        strategy: 'keyword',
        lastRetrievedMessageIds: [],
      },
    };
  }

  function sanitizeMemory(rawMemory, validMessages) {
    if (!rawMemory || typeof rawMemory !== 'object') {
      return createEmptyMemory();
    }

    const messageSeqById = new Map();
    for (const msg of validMessages) {
      messageSeqById.set(msg.id, msg.seq);
    }

    const summary = typeof rawMemory.summary === 'string' ? rawMemory.summary : '';

    const rawMeta =
      rawMemory.summaryMeta && typeof rawMemory.summaryMeta === 'object'
        ? rawMemory.summaryMeta
        : {};
    const rawAnchorId =
      typeof rawMeta.summarizedThroughMessageId === 'string' &&
      rawMeta.summarizedThroughMessageId.trim()
        ? rawMeta.summarizedThroughMessageId.trim()
        : null;
    const validAnchorId =
      rawAnchorId && messageSeqById.has(rawAnchorId) ? rawAnchorId : null;
    const validAnchorSeq = validAnchorId ? messageSeqById.get(validAnchorId) : 0;
    const updatedAt =
      validAnchorId && typeof rawMeta.updatedAt === 'string' && rawMeta.updatedAt.trim()
        ? rawMeta.updatedAt.trim()
        : null;
    const version =
      typeof rawMeta.version === 'number' &&
      Number.isInteger(rawMeta.version) &&
      rawMeta.version >= 1
        ? rawMeta.version
        : 1;

    const items = Array.isArray(rawMemory.items)
      ? rawMemory.items.filter((item) => item && typeof item === 'object')
      : [];

    const rawRetrieval =
      rawMemory.retrieval && typeof rawMemory.retrieval === 'object'
        ? rawMemory.retrieval
        : {};
    const strategy =
      typeof rawRetrieval.strategy === 'string' && rawRetrieval.strategy.trim()
        ? rawRetrieval.strategy.trim()
        : 'keyword';
    const lastRetrievedMessageIds = Array.isArray(rawRetrieval.lastRetrievedMessageIds)
      ? rawRetrieval.lastRetrievedMessageIds.filter(
          (id) => typeof id === 'string' && messageSeqById.has(id)
        )
      : [];

    return {
      summary,
      summaryMeta: {
        summarizedThroughMessageId: validAnchorId,
        summarizedThroughSeq: validAnchorSeq,
        updatedAt,
        version,
      },
      items,
      retrieval: {
        strategy,
        lastRetrievedMessageIds,
      },
    };
  }

  function generateMessageId() {
    messageSeq += 1;
    return `msg-${Date.now()}-${messageSeq}`;
  }

  function createMessageRecord(conversation, role, content) {
    if (
      typeof conversation.nextMessageSeq !== 'number' ||
      !Number.isInteger(conversation.nextMessageSeq) ||
      conversation.nextMessageSeq < 1
    ) {
      let maxSeq = 0;
      for (const m of conversation.messages) {
        if (m && typeof m.seq === 'number' && Number.isInteger(m.seq) && m.seq > maxSeq) {
          maxSeq = m.seq;
        }
      }
      conversation.nextMessageSeq = maxSeq + 1;
    }

    const seq = conversation.nextMessageSeq;
    conversation.nextMessageSeq = seq + 1;

    return {
      id: generateMessageId(),
      seq,
      role,
      content,
    };
  }

  /**
   * Deterministically and idempotently migrate a conversation's messages.
   * - Preserves original role, content, and array ordering.
   * - Preserves valid existing unique IDs and strictly increasing positive integer seq values.
   * - Repairs missing, duplicate, non-integer, or out-of-order IDs/seqs safely.
   */
  function migrateConversationMessages(convId, rawMessages, rawNextSeq) {
    const validMessages = [];
    const seenMsgIds = new Set();
    let lastSeq = 0;

    for (const msg of rawMessages) {
      if (!msg || typeof msg !== 'object') continue;
      if (
        (msg.role !== 'user' && msg.role !== 'assistant' && msg.role !== 'system') ||
        typeof msg.content !== 'string'
      ) {
        continue;
      }

      const rawSeq = msg.seq;
      const seqIsValid =
        typeof rawSeq === 'number' &&
        Number.isInteger(rawSeq) &&
        rawSeq > lastSeq;
      const seq = seqIsValid ? rawSeq : lastSeq + 1;
      lastSeq = seq;

      const rawId =
        typeof msg.id === 'string' && msg.id.trim() ? msg.id.trim() : null;
      let id;
      if (rawId && !seenMsgIds.has(rawId)) {
        id = rawId;
      } else {
        let candidate = `msg-legacy-${convId}-${seq}`;
        let attempt = 1;
        while (seenMsgIds.has(candidate)) {
          candidate = `msg-legacy-${convId}-${seq}-r${attempt}`;
          attempt += 1;
        }
        id = candidate;
      }

      seenMsgIds.add(id);

      // Keep global messageSeq ahead of any restored numeric suffix
      const seqMatch = id.match(/-(\d+)$/);
      if (seqMatch) {
        const num = Number(seqMatch[1]);
        if (Number.isFinite(num) && num > messageSeq) {
          messageSeq = num;
        }
      }

      validMessages.push({
        id,
        seq,
        role: msg.role,
        content: msg.content,
      });
    }

    const nextMessageSeq =
      typeof rawNextSeq === 'number' &&
      Number.isInteger(rawNextSeq) &&
      rawNextSeq > lastSeq
        ? rawNextSeq
        : lastSeq + 1;

    return { validMessages, nextMessageSeq };
  }

  function saveConversations() {
    try {
      const payload = {
        schemaVersion: SCHEMA_VERSION,
        activeConversationId,
        conversations: conversations.map((conv) => ({
          id: conv.id,
          title: conv.title,
          nextMessageSeq: conv.nextMessageSeq,
          messages: conv.messages.map((msg) => ({
            id: msg.id,
            seq: msg.seq,
            role: msg.role,
            content: msg.content,
          })),
          memory: sanitizeMemory(conv.memory, conv.messages),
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

      const { validMessages, nextMessageSeq } = migrateConversationMessages(
        item.id,
        item.messages,
        item.nextMessageSeq
      );

      const memory = sanitizeMemory(item.memory, validMessages);

      const title =
        typeof item.title === 'string' && item.title.trim()
          ? item.title.trim()
          : 'New chat';

      seenIds.add(item.id);
      validConversations.push({
        id: item.id,
        title,
        nextMessageSeq,
        messages: validMessages,
        memory,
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
      nextMessageSeq: 1,
      messages: [],
      memory: createEmptyMemory(),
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

    if (contextPreview) {
      const anchorSeq =
        active &&
        active.memory &&
        active.memory.summaryMeta &&
        typeof active.memory.summaryMeta.summarizedThroughSeq === 'number'
          ? active.memory.summaryMeta.summarizedThroughSeq
          : 0;
      const summaryParts = [];
      if (anchorSeq > 0) {
        summaryParts.push(
          `Summary active through seq ${anchorSeq} (${contextPreview.omittedMessageCount} archived).`
        );
      }
      if (active && summarizingConversationIds.has(active.id)) {
        summaryParts.push('Summarization in progress.');
      }
      if (contextPreview.overBudget) {
        summaryParts.push(
          `Est. adjusted input (~${formatTokenCount(contextPreview.breakdown.adjustedEstimated)}) exceeds safe budget (${formatTokenCount(contextPreview.budget.availableInputBudget)}); automatic recovery runs before sending.`
        );
      }
      if (summaryParts.length > 0) {
        captionText += ` ${summaryParts.join(' ')}`;
      }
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

    // Feature 4G-2: Render read-only observational diagnostics (zero extra AI calls)
    renderDiagnosticsSection(active);
  }

  function renderDiagnosticsSection(conversation) {
    if (!diagFreshness) return;
    const snap = getConversationDiagnostics(conversation);
    const fmt = (v) => (typeof v === 'number' && Number.isFinite(v) ? v.toLocaleString() : '—');

    diagFreshness.textContent = snap.freshness;
    diagValidation.textContent = snap.budget.validationStatus;
    diagTier.textContent = snap.budget.tier || '—';
    diagSafeBudget.textContent = fmt(snap.budget.availableInputBudget);
    diagReserveMargin.textContent =
      snap.budget.responseReserve !== null || snap.budget.safetyMargin !== null
        ? `${fmt(snap.budget.responseReserve)} / ${fmt(snap.budget.safetyMargin)}`
        : '—';
    diagSafetyFactor.textContent =
      snap.budget.estimationSafetyFactor !== null
        ? `${snap.budget.estimationSafetyFactor}×`
        : '—';
    diagRawAdjEst.textContent =
      snap.budget.rawEstimatedTokens !== null || snap.budget.adjustedEstimatedTokens !== null
        ? `${fmt(snap.budget.rawEstimatedTokens)} / ${fmt(snap.budget.adjustedEstimatedTokens)}`
        : '—';

    diagRecentArchived.textContent =
      snap.contextComposition.selectedMessageCount !== null ||
      snap.contextComposition.omittedMessageCount !== null
        ? `${fmt(snap.contextComposition.selectedMessageCount)} / ${fmt(snap.contextComposition.omittedMessageCount)}`
        : '—';
    diagPersonalInjected.textContent = fmt(snap.contextComposition.personalCount);
    diagConvInjected.textContent = fmt(snap.contextComposition.conversationCount);
    diagArchivedSrc.textContent = fmt(snap.contextComposition.archivedSourceCount);

    const sumShort =
      snap.contextComposition.summaryStatus === 'included_unverified_secondary'
        ? 'Included (secondary)'
        : snap.contextComposition.summaryStatus === 'skipped_focused_match'
          ? 'Skipped (match)'
          : snap.contextComposition.summaryStatus === 'none'
            ? 'None'
            : 'Unavailable';
    diagSummaryStatus.textContent = sumShort;

    diagDoneReason.textContent = snap.runtimeTelemetry.doneReason || 'Unavailable';
    diagRatio.textContent =
      snap.runtimeTelemetry.actualToEstimatedRatio !== null
        ? `${snap.runtimeTelemetry.actualToEstimatedRatio}×`
        : '—';

    diagGlobalPersonal.textContent =
      snap.globalPersonalMemory.activeSaved !== null
        ? `${fmt(snap.globalPersonalMemory.activeSaved)} / ${fmt(snap.globalPersonalMemory.totalSaved)}`
        : '—';

    const sumEv = snap.events.lastSummaryEvent;
    diagLastSummary.textContent = sumEv
      ? `${sumEv.status}${sumEv.anchorSeq !== null ? ` (seq ${sumEv.anchorSeq})` : ''}`
      : '—';

    const extEv = snap.events.lastExtractionEvent;
    if (extEv) {
      const counts =
        extEv.addedCount !== null
          ? ` (+${extEv.addedCount}/${extEv.supersededCount || 0}u/${extEv.droppedCount || 0}d)`
          : '';
      diagLastExtraction.textContent = `${extEv.status}${extEv.httpStatus ? ` ${extEv.httpStatus}` : ''}${counts}`;
      const reasonEntries = Object.entries(extEv.rejectionReasonCounts || {});
      diagRejectionCounts.textContent =
        reasonEntries.length > 0
          ? `Dropped: ${reasonEntries.map(([k, v]) => `${k}: ${v}`).join(', ')}`
          : '';
    } else {
      diagLastExtraction.textContent = '—';
      diagRejectionCounts.textContent = '';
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
    const clearedConversationId = active ? active.id : null;
    if (active) {
      active.messages = [];
      active.title = 'New chat';
      active.nextMessageSeq = 1;
      active.memory = createEmptyMemory();
      active.lastUsage = null;
      active.lastEstimate = null;
      active.lastContextReport = null;
      lastSummaryEvents.delete(active.id);
      lastExtractionEvents.delete(active.id);
      lastRuntimeMeta.delete(active.id);
      lastAttemptMeta.delete(active.id);
    }
    // Persist conversation clear first; provenance reconciles on reload if second write fails
    saveConversations();
    if (clearedConversationId) {
      markPersonalMemorySourceStatus(clearedConversationId, 'source_cleared');
    }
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

    // Build context via pure read-only builder and validate BEFORE sending
    const buildCandidate = () =>
      buildContextMessages({
        ...targetConversation,
        messages: [
          ...targetConversation.messages,
          {
            id: '__pending_user__',
            seq: targetConversation.nextMessageSeq || targetConversation.messages.length + 1,
            role: 'user',
            content: text,
          },
        ],
      });

    let contextResult = buildCandidate();

    // Bounded progress-driven pre-request summarization
    let recoveryStopReason = null;
    let totalSummarizedDuringRecovery = 0;

    if (contextResult.tier === 'prioritize' || contextResult.tier === 'urgent') {
      const isUrgent = contextResult.tier === 'urgent';
      const maxPasses = isUrgent ? MAX_URGENT_SUMMARY_PASSES : 1;

      for (let pass = 1; pass <= maxPasses; pass++) {
        const beforeTokens = contextResult.breakdown.adjustedEstimated;
        const anchorBefore =
          (targetConversation.memory &&
            targetConversation.memory.summaryMeta &&
            targetConversation.memory.summaryMeta.summarizedThroughSeq) ||
          0;

        const summaryOutcome = await runIncrementalSummarization(targetConversation, {
          urgent: isUrgent,
        });

        contextResult = buildCandidate();
        const afterTokens = contextResult.breakdown.adjustedEstimated;
        const anchorAfter =
          (targetConversation.memory &&
            targetConversation.memory.summaryMeta &&
            targetConversation.memory.summaryMeta.summarizedThroughSeq) ||
          0;

        let passStopReason = null;
        if (!summaryOutcome.ok) {
          passStopReason = summaryOutcome.reason;
        } else {
          totalSummarizedDuringRecovery += summaryOutcome.summarizedCount || 0;
          if (afterTokens >= beforeTokens) {
            passStopReason = 'no_progress';
          } else if (contextResult.fitsSafely && (isUrgent || contextResult.tier !== 'prioritize')) {
            passStopReason = 'fits_safely';
          } else if (pass === maxPasses) {
            passStopReason = 'pass_limit_reached';
          }
        }

        console.log('[Summarizer]', {
          pass,
          selectedCount: summaryOutcome.selectedCount || 0,
          beforeTokens,
          afterTokens,
          anchorBefore,
          anchorAfter,
          status: summaryOutcome.status,
          stopReason: passStopReason || 'continue',
        });

        setLastSummaryEvent(targetConversationId, {
          status: summaryOutcome.ok ? 'success' : summaryOutcome.skipped ? 'skipped' : 'failed',
          timestamp: new Date().toISOString(),
          anchorSeq: anchorAfter,
          lastSummarizedCount: summaryOutcome.ok ? summaryOutcome.summarizedCount || 0 : 0,
          lastStopReason: passStopReason || 'continue',
          beforeTokens,
          afterTokens,
        });

        if (passStopReason) {
          recoveryStopReason = passStopReason;
          break;
        }
      }
    }

    const isolatedMessages = contextResult.messages;
    targetConversation.lastContextReport = {
      ...contextResult,
      recoveryStopReason,
      totalSummarizedDuringRecovery,
    };

    // Pre-request estimate stored separately from actual Ollama usage
    targetConversation.lastEstimate = {
      estimatedTokens: contextResult.breakdown.totalEstimated,
      adjustedTokens: contextResult.breakdown.adjustedEstimated,
      isEstimate: true,
      numCtx: contextResult.budget.numCtx,
    };

    // Pre-request protection gate: do NOT silently send an oversized prompt
    diagnosticRequestSeq += 1;
    const currentRequestId = diagnosticRequestSeq;
    lastAttemptMeta.set(targetConversationId, {
      attemptedAt: new Date().toISOString(),
      completed: false,
      requestId: currentRequestId,
    });

    if (!contextResult.fitsSafely) {
      const reasonText = formatRecoveryReason(recoveryStopReason);
      console.warn('[Context Protection] Blocked oversized prompt before sending:', {
        conversationId: targetConversationId,
        rawEstimated: contextResult.breakdown.totalEstimated,
        adjustedEstimated: contextResult.breakdown.adjustedEstimated,
        availableInputBudget: contextResult.budget.availableInputBudget,
        safetyFactor: contextResult.budget.estimationSafetyFactor,
        totalSummarizedDuringRecovery,
        recoveryStopReason,
      });

      const noticeRow = createMessageRow(
        'assistant',
        `Context limit reached before sending (~${contextResult.breakdown.adjustedEstimated.toLocaleString()} adjusted est. tokens vs. ${contextResult.budget.availableInputBudget.toLocaleString()} safe input budget).\n\nReason: ${reasonText}\n\nYour message was kept in the input box and all existing conversation history was preserved.`
      );
      messagesList.appendChild(noticeRow.row);
      messageInput.value = text;
      resizeTextarea();
      scrollToBottom();
      renderContextMonitor();
      return;
    }

    isGenerating = true;
    messageInput.value = '';
    resizeTextarea();

    const userMsg = createMessageRow('user', text);
    messagesList.appendChild(userMsg.row);
    updateEmptyState();
    scrollToBottom();

    // Add user message only to the active conversation with stable ID & seq
    const createdUserMsg = createMessageRecord(targetConversation, 'user', text);
    targetConversation.messages.push(createdUserMsg);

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
        targetConversation.messages.push(
          createMessageRecord(targetConversation, 'assistant', assistantReply)
        );
        if (actualUsage) {
          targetConversation.lastUsage = actualUsage;
          lastRuntimeMeta.set(targetConversationId, {
            completedAt: new Date().toISOString(),
            rawEstimatedTokens: contextResult.breakdown.totalEstimated,
            requestId: currentRequestId,
          });
          recordEstimationObservation(
            contextResult.breakdown.totalEstimated,
            actualUsage.promptTokens
          );
        }
        lastAttemptMeta.set(targetConversationId, {
          attemptedAt: lastAttemptMeta.get(targetConversationId)?.attemptedAt || new Date().toISOString(),
          completed: true,
          requestId: currentRequestId,
        });
        saveConversations();

        // Proactive non-blocking summarization when entering the 65–74% prepare band
        const postReport = buildContextMessages(targetConversation);
        if (postReport.tier === 'prepare' || postReport.tier === 'prioritize') {
          runIncrementalSummarization(targetConversation, { urgent: false });
        }

        // Non-blocking personal memory extraction strictly from this user message
        runPersonalMemoryExtraction(targetConversation, [createdUserMsg]);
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

  memoryBtn.addEventListener('click', openMemoryDialog);
  closeMemoryBtn.addEventListener('click', closeMemoryDialog);
  memoryDialog.addEventListener('click', (event) => {
    if (event.target === memoryDialog) {
      closeMemoryDialog();
    }
  });
  memoryTabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      activeMemoryTab = btn.dataset.memoryTab === 'conversation' ? 'conversation' : 'personal';
      editingMemoryId = null;
      renderMemoryManager();
    });
  });
  memorySearchInput.addEventListener('input', renderMemoryManager);
  memoryStatusFilter.addEventListener('change', renderMemoryManager);
  clearPersonalMemoriesBtn.addEventListener('click', () => {
    if (personalMemory.items.length === 0) return;
    if (window.confirm('Delete all global personal memories? Conversation history will not be affected.')) {
      clearAllPersonalMemories();
      editingMemoryId = null;
      backfillLastSummary = '';
      renderMemoryManager();
      renderContextMonitor();
    }
  });
  if (backfillMemoriesBtn) {
    backfillMemoriesBtn.addEventListener('click', runHistoricalBackfill);
  }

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
    backfillCancelRequested = true;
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
  loadPersonalMemory();
  reconcilePersonalMemoryProvenance();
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
