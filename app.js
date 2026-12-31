'use strict';

// Global move counter read by site.js canApplyUpdate()
var count = 0;

(() => {
  const E = MancalaEngine;
  const AI = MancalaAI;
  const P2P = MancalaP2P;
  const CLASSICS = MancalaClassics.getItems();

  const STORAGE_KEY = 'mancala:state:v1';
  const LANG_KEY = 'mancala:lang';
  const THEME_KEY = 'mancala:theme';
  const BG_KEY = 'mancala:bgTheme';
  const BG_CUSTOM_KEY = 'mancala:bgCustom';
  const SCHEMA_VERSION = 1;

  // R163: Eye-care background + functional chrome palettes (preset + custom luminance-adaptive hex)
  const BG_PRESETS = {
    warm: { bg: '#f4f1e8', surface: '#fbf9f4', surface2: '#ece7da', ink: '#2c2a26', muted: '#5c574e', line: '#d8d1c2', accent: '#38574a', accentHover: '#2c463b', danger: '#a03333', dark: false },
    parchment: { bg: '#dfd9cb', surface: '#e8e2d5', surface2: '#d5cebe', ink: '#27231e', muted: '#524b41', line: '#c4bba8', accent: '#355245', accentHover: '#284035', danger: '#a82622', dark: false },
    sage: { bg: '#d3dfd4', surface: '#dfe9e0', surface2: '#c8d6c9', ink: '#1e2820', muted: '#465448', line: '#b4c6b6', accent: '#2c5540', accentHover: '#224231', danger: '#a42622', dark: false },
    slate: { bg: '#d4dce3', surface: '#e0e7ed', surface2: '#c8d2dc', ink: '#1d252d', muted: '#47535f', line: '#b2beca', accent: '#2b4f6e', accentHover: '#213d55', danger: '#a42622', dark: false },
    walnut: { bg: '#231f1b', surface: '#2e2923', surface2: '#3a332b', ink: '#f3ece0', muted: '#c2b6a3', line: '#4d443a', accent: '#7da68d', accentHover: '#6a937a', danger: '#ff8c82', dark: true },
    charcoal: { bg: '#161918', surface: '#202523', surface2: '#2a312e', ink: '#eef1ed', muted: '#b1bbb5', line: '#3b4440', accent: '#7bb396', accentHover: '#689f82', danger: '#ff8c82', dark: true }
  };

  function hexToRgb(hex) {
    const clean = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
    if (!clean) return null;
    const n = parseInt(clean[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgbToHex(r, g, b) {
    const clamp = v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
    return '#' + clamp(r) + clamp(g) + clamp(b);
  }
  function relLum([r, g, b]) {
    const f = c => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  }
  function deriveCustomPalette(hex) {
    const rgb = hexToRgb(hex) || [244, 241, 232];
    const dark = relLum(rgb) < 0.32;
    const sh = d => rgbToHex(rgb[0] + d, rgb[1] + d, rgb[2] + d);
    return {
      bg: rgbToHex(...rgb),
      surface: sh(dark ? 14 : 11),
      surface2: sh(dark ? 26 : -14),
      line: sh(dark ? 44 : -32),
      ink: dark ? '#f2f0eb' : '#1f1d1a',
      muted: dark ? '#c2beb5' : '#4a4640',
      accent: dark ? '#7cb396' : '#2f5242',
      accentHover: dark ? '#699f83' : '#233f32',
      danger: dark ? '#ff8c82' : '#a82622',
      dark
    };
  }
  function applyBgTheme(themeKey, customHex) {
    const p = themeKey === 'custom' ? deriveCustomPalette(customHex) : (BG_PRESETS[themeKey] || BG_PRESETS.warm);
    const root = document.documentElement.style;
    root.setProperty('--bg', p.bg);
    root.setProperty('--surface', p.surface);
    root.setProperty('--surface-2', p.surface2);
    root.setProperty('--ink', p.ink);
    root.setProperty('--muted', p.muted);
    root.setProperty('--line', p.line);
    root.setProperty('--border', p.line);
    root.setProperty('--accent', p.accent);
    root.setProperty('--accent-hover', p.accentHover);
    root.setProperty('--danger', p.danger);
    root.setProperty('--danger-bg', p.dark ? '#4c2623' : '#f9ecea');
    root.setProperty('--danger-fg', p.dark ? '#ffb5ad' : '#7c1f1f');
    root.setProperty('--exact-bg', p.dark ? '#23382c' : '#e5efe9');
    root.setProperty('--exact-fg', p.dark ? '#a8dfc0' : '#214536');
    root.setProperty('--exact-border', p.dark ? '#4f7a62' : '#b8d3c5');
    root.setProperty('--p2p-bg', p.dark ? '#23382c' : '#eef3f0');
    root.setProperty('--p2p-border', p.dark ? '#4f7a62' : '#c2d4ca');
    root.setProperty('--pie-bg', p.dark ? '#3d301d' : '#fbf2de');
    root.setProperty('--pie-border', p.dark ? '#695232' : '#e6cb93');
    root.setProperty('--result-bg', p.dark ? '#3d301d' : '#fbf3e2');
    root.setProperty('--result-border', p.dark ? '#695232' : '#d9be83');
    root.setProperty('--error-bg', p.dark ? '#33201e' : '#f9ecea');
    root.setProperty('--error-fg', p.dark ? '#ffb5ad' : '#6b2020');
    root.setProperty('--error-border', p.dark ? '#6e3e3a' : '#dfb7b2');
    document.body.dataset.bgDark = p.dark ? '1' : '0';
    for (const sw of document.querySelectorAll('.bg-swatch')) {
      sw.setAttribute('aria-checked', sw.dataset.bgTheme === themeKey ? 'true' : 'false');
    }
    const picker = document.getElementById('bgColorPicker');
    if (picker) {
      picker.value = themeKey === 'custom' && /^#[0-9a-f]{6}$/i.test(customHex || '') ? customHex : p.bg;
    }
  }
  const CANONICAL_URL = 'https://peterkuo.github.io/mancala/';

  // Application State
  let lang = 'en';
  let mode = 'ai'; // 'ai' | 'local' | 'online' | 'spectator' | 'study' | 'setup'
  let aiLevel = 4;
  let humanSide = E.SOUTH;
  let evalEnabled = false;
  let evalStrength = 6;
  let animEnabled = true;
  let boardTheme = 'wood';
  let boardFlipped = false;
  let assistMode = 'off'; // 'off' | 'both' | 'south' | 'north'
  let newGameConfirmTimer = null;

  let rules = E.normalizeRules(E.DEFAULT_RULES);
  let startState = null; // non-null if custom endgame or study start
  let gameState = E.createInitialState(rules);
  let redoStack = []; // moves for Forward (↷ 前進)
  let viewPly = null; // null = live tip; integer = inspecting historical ply
  let resignedBy = null; // E.SOUTH | E.NORTH | null
  let isAnimating = false;
  let aiTimer = null;
  let latestEval = null; // array of evaluated moves for currently displayed state

  // Study Mode state
  let studyItem = null;
  let studyStep = 0;
  let studyAutoTimer = null;
  let studyGuessMode = false;
  let studyEvalPausedByGuess = false;
  let studyCat = 'all';
  let returnStudySnapshot = null;

  // Endgame Setup state
  let setupDelta = 1;
  let setupPits = E.createInitialState(rules).pits.slice();
  let setupTurn = E.SOUTH;

  // Online P2P state
  let p2pSession = null;
  let p2pRole = null; // 'host' | 'guest'
  let p2pHostSide = E.SOUTH;
  let p2pMatchId = '';
  let p2pConnected = false;
  let p2pSpectators = 0;
  let pendingAssistReq = null;

  // DOM helpers
  const $ = id => document.getElementById(id);
  const t = key => (messages[lang] && messages[lang][key]) || messages.en[key] || key;

  function showToast(text, anchorEl) {
    const toast = $('appToast');
    if (!toast) return;
    toast.textContent = text;
    try {
      if (toast.matches(':popover-open')) toast.hidePopover();
      toast.showPopover();
    } catch {
      toast.style.display = 'block';
    }
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let x = vw / 2 - 90;
    let y = 72;
    if (anchorEl && anchorEl.getBoundingClientRect) {
      const r = anchorEl.getBoundingClientRect();
      x = Math.max(12, Math.min(vw - 220, r.left));
      y = r.bottom + 8;
      if (y > vh - 56) y = Math.max(12, r.top - 48);
    }
    toast.style.left = Math.round(x) + 'px';
    toast.style.top = Math.round(y) + 'px';
    clearTimeout(toast._timer);
    clearTimeout(toast._hideTimer);
    toast.classList.add('visible');
    toast._timer = setTimeout(() => {
      toast.classList.remove('visible');
      toast._hideTimer = setTimeout(() => {
        try { toast.hidePopover(); } catch { toast.style.display = 'none'; }
      }, 240);
    }, 1800);
  }

  // Language setup
  function initLanguage() {
    const urlLang = new URLSearchParams(location.search).get('lang');
    const saved = safeGetStorage(LANG_KEY);
    if (urlLang && matchLanguage(urlLang)) {
      lang = matchLanguage(urlLang);
    } else if (saved && messages[saved]) {
      lang = saved;
    } else {
      lang = detectLanguage(navigator.languages, navigator.language);
    }

    const sel = $('language');
    sel.innerHTML = '';
    const autoOpt = document.createElement('option');
    autoOpt.value = 'auto';
    autoOpt.textContent = t('auto');
    sel.appendChild(autoOpt);
    for (const [code, label] of Object.entries(languageNames)) {
      const opt = document.createElement('option');
      opt.value = code;
      opt.textContent = label;
      sel.appendChild(opt);
    }
    sel.value = saved && messages[saved] ? saved : 'auto';
    applyTranslations();
  }

  function applyTranslations() {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.title = t('title');
    const appleTitle = document.querySelector('meta[name="apple-mobile-web-app-title"]');
    if (appleTitle) appleTitle.setAttribute('content', t('title'));

    for (const el of document.querySelectorAll('[data-text]')) {
      const key = el.dataset.text;
      if (key && messages[lang] && messages[lang][key]) {
        el.textContent = messages[lang][key];
      }
    }
    const autoOpt = $('language')?.querySelector('option[value="auto"]');
    if (autoOpt) autoOpt.textContent = t('auto');

    $('helpRulesContent').innerHTML = t('helpRulesHtml');
    $('roomCodeInput').placeholder = t('roomCodePlaceholder');
    $('studySearch').placeholder = t('studySearchPlaceholder');
    $('ioImportInput').placeholder = t('ioImportPlaceholder');
    if ($('shareBtn')) { $('shareBtn').setAttribute('aria-label', t('share')); $('shareBtn').title = t('share'); }
    if ($('helpBtn')) { $('helpBtn').setAttribute('aria-label', t('help')); $('helpBtn').title = t('help'); }
    if ($('levelSelect')) $('levelSelect').setAttribute('aria-label', t('level'));
    if ($('language')) $('language').setAttribute('aria-label', t('language'));
    if ($('evalStrength')) $('evalStrength').setAttribute('aria-label', t('evalStrength'));
    for (const btn of document.querySelectorAll('.close-dialog')) btn.setAttribute('aria-label', t('close'));
    $('version').textContent = typeof RELEASE !== 'undefined' ? RELEASE : 'v001';
    renderAll();
  }

  function safeGetStorage(k) {
    try { return localStorage.getItem(k); } catch { return null; }
  }
  function safeSetStorage(k, v) {
    try { localStorage.setItem(k, v); } catch {}
  }
  function safeRemoveStorage(k) {
    try { localStorage.removeItem(k); } catch {}
  }

  function saveStateToStorage() {
    if (mode === 'online' || mode === 'spectator' || mode === 'study' || mode === 'setup') return;
    const payload = {
      schemaVersion: SCHEMA_VERSION,
      mode,
      aiLevel,
      humanSide,
      evalStrength,
      animEnabled,
      assistMode,
      rules,
      startFen: startState ? E.encodePosition(startState) : null,
      moves: gameState.moves
    };
    safeSetStorage(STORAGE_KEY, JSON.stringify(payload));
  }

  function loadStateFromStorage() {
    const raw = safeGetStorage(STORAGE_KEY);
    if (!raw) return false;
    try {
      const p = JSON.parse(raw);
      if (!p || typeof p !== 'object') {
        safeRemoveStorage(STORAGE_KEY);
        return false;
      }
      if (p.schemaVersion !== undefined && (!Number.isInteger(p.schemaVersion) || p.schemaVersion > SCHEMA_VERSION)) {
        return false;
      }
      if (p.mode === 'ai' || p.mode === 'local') mode = p.mode;
      if (Number.isInteger(p.aiLevel) && p.aiLevel >= 1 && p.aiLevel <= 6) aiLevel = p.aiLevel;
      if (p.humanSide === E.SOUTH || p.humanSide === E.NORTH) humanSide = p.humanSide;
      if (Number.isInteger(p.evalStrength) && p.evalStrength >= 4 && p.evalStrength <= 6) evalStrength = p.evalStrength;
      if (typeof p.animEnabled === 'boolean') animEnabled = p.animEnabled;
      if (P2P.VALID_ASSIST.includes(p.assistMode)) assistMode = p.assistMode;
      rules = E.normalizeRules(p.rules);
      startState = p.startFen ? E.decodePosition(p.startFen) : null;
      const replayed = E.replayMoves(Array.isArray(p.moves) ? p.moves : [], rules, startState);
      if (replayed) {
        gameState = replayed;
        return true;
      }
      safeRemoveStorage(STORAGE_KEY);
    } catch {
      safeRemoveStorage(STORAGE_KEY);
    }
    return false;
  }

  // Return the state currently displayed on the board (live, history ply, setup, or study)
  function getDisplayedState() {
    if (mode === 'setup') {
      return {
        pits: setupPits.slice(),
        turn: setupTurn,
        ply: 0,
        rules,
        finished: false,
        winner: E.DRAW,
        lastMove: null,
        moves: []
      };
    }
    if (viewPly !== null && viewPly >= 0 && viewPly < gameState.ply) {
      const snap = gameState.history[viewPly];
      return {
        pits: snap.pits.slice(),
        turn: snap.turn,
        ply: snap.ply,
        turnIndex: snap.turnIndex,
        pieUsed: snap.pieUsed,
        rules: gameState.rules,
        finished: false,
        winner: E.DRAW,
        lastMove: snap.lastMove,
        moves: gameState.moves.slice(0, viewPly)
      };
    }
    return gameState;
  }

  function ruleSummaryLabel(r) {
    const parts = [`(${6},${r.seeds})`];
    if (r.sow === 'avalanche') parts.push('Avalanche');
    else if (r.capture === 'always') parts.push(lang === 'zh-TW' ? '空洞必收' : 'AlwaysCap');
    if (r.pieRule) parts.push('Pie');
    return 'Kalah ' + parts.join(' · ');
  }

  function getMyOnlineSide() {
    if (mode !== 'online') return null;
    return p2pRole === 'host' ? p2pHostSide : E.otherPlayer(p2pHostSide);
  }

  function isHumanTurn(st) {
    if (st.finished || resignedBy || isAnimating) return false;
    if (mode === 'spectator') return false;
    if (mode === 'study') return studyGuessMode;
    if (mode === 'setup') return false;
    if (mode === 'ai') return st.turn === humanSide;
    if (mode === 'local') return true;
    if (mode === 'online') return p2pConnected && st.turn === getMyOnlineSide();
    return false;
  }

  function isEvalAllowedNow() {
    if (!evalEnabled) return false;
    if (mode === 'setup') return false;
    if (mode === 'local' || mode === 'online') {
      if (assistMode === 'off') return false;
      const st = getDisplayedState();
      if (assistMode === 'south' && st.turn !== E.SOUTH) return false;
      if (assistMode === 'north' && st.turn !== E.NORTH) return false;
      if (mode === 'online') {
        const mySide = getMyOnlineSide();
        if (assistMode === 'south' && mySide !== E.SOUTH) return false;
        if (assistMode === 'north' && mySide !== E.NORTH) return false;
      }
    }
    return true;
  }

  function computeEvalIfNeeded() {
    latestEval = null;
    if (!isEvalAllowedNow()) return;
    const st = getDisplayedState();
    if (st.finished || resignedBy) return;
    const oppLevel = (mode === 'ai' && st.turn === humanSide) ? aiLevel : null;
    latestEval = AI.evaluateMoves(st, evalStrength, { opponentLevel: oppLevel });
  }

  function formatEvalTag(item) {
    if (item.exact) {
      if (item.seedDiff > 0) return t('exactWin') + item.seedDiff;
      if (item.seedDiff < 0) return t('exactLoss') + Math.abs(item.seedDiff);
      return t('exactDraw');
    }
    return Math.round(item.winProb * 100) + '%';
  }

  // Render seeds inside a pit/store
  function renderSeedCloud(pitIdx, seedCount) {
    const el = $('cloud-' + pitIdx);
    if (!el) return;
    const visualCount = Math.min(seedCount, pitIdx === 6 || pitIdx === 13 ? 18 : 12);
    if (el.childElementCount === visualCount) return;
    el.innerHTML = '';
    for (let i = 0; i < visualCount; i++) {
      const gem = document.createElement('span');
      gem.className = 'seed-gem seed-c' + ((pitIdx + i) % 4);
      el.appendChild(gem);
    }
  }

  function clearMovePreview() {
    for (let i = 0; i < 14; i++) {
      const el = $('pit-' + i);
      if (el) el.classList.remove('preview-land', 'preview-extra', 'preview-capture');
    }
  }

  function showMovePreview(pitIdx) {
    clearMovePreview();
    if (isAnimating || mode === 'setup') return;
    if (pitIdx === 6 || pitIdx === 13) return;
    const st = getDisplayedState();
    if (!isHumanTurn(st)) return;
    const isSouthPit = pitIdx < 6;
    if ((st.turn === E.SOUTH && !isSouthPit) || (st.turn === E.NORTH && isSouthPit)) return;
    if (st.pits[pitIdx] <= 0) return;
    const moveOffset = isSouthPit ? pitIdx : pitIdx - 7;
    const preview = E.applyMove(st, moveOffset, { recordTrace: false });
    if (!preview || !preview.lastMove) return;
    const lm = preview.lastMove;
    const endEl = $('pit-' + lm.endPit);
    if (lm.extraTurn && endEl) {
      endEl.classList.add('preview-extra');
    } else if (endEl) {
      endEl.classList.add('preview-land');
    }
    if (lm.captured > 0 && lm.endPit !== 6 && lm.endPit !== 13) {
      const oppEl = $('pit-' + (12 - lm.endPit));
      const storeEl = $('pit-' + (st.turn === E.SOUTH ? E.SOUTH_STORE : E.NORTH_STORE));
      if (oppEl) oppEl.classList.add('preview-capture');
      if (storeEl) storeEl.classList.add('preview-capture');
    }
  }

  function clearNewGameConfirm() {
    if (newGameConfirmTimer) {
      clearTimeout(newGameConfirmTimer);
      newGameConfirmTimer = null;
    }
    const btn = $('newGameBtn');
    if (btn) {
      btn.classList.remove('confirm-danger');
      const sp = btn.querySelector('[data-text]');
      if (sp) sp.textContent = t('newGame');
    }
  }

  function renderBoard(overridePits, animHitPit, captureFlashPits) {
    const st = getDisplayedState();
    const pits = overridePits || st.pits;
    const wrap = $('boardWrap');
    const isFlipped = mode === 'local' && boardFlipped;
    wrap.className = 'board-wrap theme-' + boardTheme + (mode === 'setup' ? ' setup-mode' : '') + (isFlipped ? ' flipped' : '');

    const canClick = !overridePits && isHumanTurn(st);
    const evalMap = new Map();
    let bestScore = -Infinity;
    let anyExact = false;
    let topExactDiff = null;
    if (!overridePits && latestEval && latestEval.length > 0) {
      for (const item of latestEval) {
        evalMap.set(item.move, item);
        if (item.score > bestScore) bestScore = item.score;
        if (item.exact) {
          anyExact = true;
          if (item.best || topExactDiff === null) topExactDiff = item.seedDiff;
        }
      }
    }

    const exactBanner = $('exactBanner');
    exactBanner.hidden = !anyExact;
    if (anyExact) {
      if (topExactDiff > 0) exactBanner.textContent = t('exactSolvedLead').replace('{n}', String(topExactDiff));
      else if (topExactDiff < 0) exactBanner.textContent = t('exactSolvedBehind').replace('{n}', String(Math.abs(topExactDiff)));
      else exactBanner.textContent = t('exactSolvedDraw');
    }

    for (let i = 0; i < 14; i++) {
      const btn = $('pit-' + i);
      const cnt = $('cnt-' + i);
      if (!btn || !cnt) continue;
      cnt.textContent = String(pits[i]);
      renderSeedCloud(i, pits[i]);

      btn.classList.remove('playable', 'last-move', 'anim-hit', 'capture-flash', 'eval-best', 'preview-land', 'preview-extra', 'preview-capture');

      if (animHitPit === i) btn.classList.add('anim-hit');
      if (captureFlashPits && captureFlashPits.includes(i)) btn.classList.add('capture-flash');

      if (!overridePits && st.lastMove && (st.lastMove.absPit === i || st.lastMove.endPit === i)) {
        btn.classList.add('last-move');
      }

      if (i !== 6 && i !== 13) {
        const evalEl = $('eval-' + i);
        const isSouthPit = i < 6;
        const moveOffset = isSouthPit ? i : i - 7;
        const belongsToTurn = (st.turn === E.SOUTH && isSouthPit) || (st.turn === E.NORTH && !isSouthPit);

        if (canClick && belongsToTurn && pits[i] > 0) {
          btn.classList.add('playable');
        }

        if (evalEl) {
          if (belongsToTurn && evalMap.has(moveOffset)) {
            const ev = evalMap.get(moveOffset);
            evalEl.textContent = formatEvalTag(ev);
            evalEl.className = 'eval-tag' + (ev.best ? ' best' : (bestScore - ev.score > 400 ? ' bad' : ''));
            if (ev.best) btn.classList.add('eval-best');
          } else {
            evalEl.textContent = '';
            evalEl.className = 'eval-tag';
          }
        }
      }
    }

    // Pie Rule swap bar
    const pieAvail = !overridePits && mode !== 'setup' && E.canPieSwap(st) && canClick;
    $('pieBar').hidden = !pieAvail;
    if (pieAvail) {
      const pieEv = evalMap.get(E.PIE_SWAP);
      $('pieEvalTag').textContent = pieEv ? `${t('eval')}: ${formatEvalTag(pieEv)}` : '';
    }

    // Scores
    $('southScore').textContent = String(pits[E.SOUTH_STORE]);
    $('northScore').textContent = String(pits[E.NORTH_STORE]);
  }

  function renderStatusAndControls() {
    const st = getDisplayedState();
    count = gameState.ply;

    // Mode badge
    const modeKeys = {
      ai: 'modeAi',
      local: 'modeLocal',
      online: 'modeOnline',
      spectator: 'modeSpectator',
      study: 'modeStudy',
      setup: 'modeSetup'
    };
    $('modeBadge').textContent = t(modeKeys[mode] || 'modeAi');
    $('levelSelect').value = String(aiLevel);
    $('levelSelect').disabled = mode === 'online' || mode === 'spectator';
    $('evalStrength').value = String(evalStrength);
    $('evalStrength').hidden = !evalEnabled;
    const evalGroup = $('evalStrength').closest('.eval-group');
    if (evalGroup) evalGroup.classList.toggle('eval-off', !evalEnabled);

    if (mode !== 'local') boardFlipped = false;
    const swapSpan = $('swapBtn').querySelector('[data-text]');
    if (swapSpan) swapSpan.textContent = mode === 'local' ? t('flipBoard') : t('swapSides');

    // Side labels
    if (mode === 'ai') {
      $('southLabel').textContent = humanSide === E.SOUTH ? t('you') : t('computer');
      $('northLabel').textContent = humanSide === E.NORTH ? t('you') : t('computer');
    } else if (mode === 'online') {
      const mySide = getMyOnlineSide();
      $('southLabel').textContent = mySide === E.SOUTH ? t('you') : t('south');
      $('northLabel').textContent = mySide === E.NORTH ? t('you') : t('north');
    } else {
      $('southLabel').textContent = t('south');
      $('northLabel').textContent = t('north');
    }

    // Turn / Result status
    const statusEl = $('turnStatus');
    if (mode === 'setup') {
      statusEl.textContent = t('modeSetup');
    } else if (resignedBy === E.SOUTH) {
      statusEl.textContent = t('resignedSouth');
    } else if (resignedBy === E.NORTH) {
      statusEl.textContent = t('resignedNorth');
    } else if (st.finished) {
      statusEl.textContent = st.winner === E.SOUTH ? t('winSouth') : st.winner === E.NORTH ? t('winNorth') : t('drawGame');
    } else if (viewPly !== null) {
      statusEl.textContent = `${t('viewingHistory')} #${viewPly}`;
    } else {
      let msg = st.turn === E.SOUTH ? t('turnSouth') : t('turnNorth');
      if (st.lastMove && st.lastMove.extraTurn) msg += ' · ' + t('extraTurn');
      else if (st.lastMove && st.lastMove.captured > 0) msg += ` · ${t('capturedMsg')} +${st.lastMove.captured}`;
      statusEl.textContent = msg;
    }

    $('rulePill').textContent = ruleSummaryLabel(st.rules);
    $('animToggleBtn').textContent = animEnabled ? t('animOn') : t('animOff');

    for (const btn of document.querySelectorAll('.theme-btn')) {
      btn.classList.toggle('active', btn.dataset.theme === boardTheme);
    }

    // Buttons enable/disable
    const lockedByOnline = mode === 'spectator' || isAnimating;
    $('undoBtn').disabled = lockedByOnline || mode === 'setup' || mode === 'study' || (viewPly !== null ? viewPly === 0 : gameState.ply === 0);
    $('forwardBtn').disabled = lockedByOnline || mode === 'setup' || mode === 'study' || (viewPly === null && redoStack.length === 0);
    $('swapBtn').disabled = mode === 'online' || mode === 'spectator' || mode === 'setup' || mode === 'study' || isAnimating;
    $('aiMoveBtn').disabled = lockedByOnline || mode === 'online' || mode === 'setup' || mode === 'study' || st.finished || Boolean(resignedBy);
    $('evalBtn').classList.toggle('active', evalEnabled);
    $('evalBtn').disabled = mode === 'study' && studyGuessMode;
    syncEvalBar(st);

    // Sub-panels
    $('setupBar').hidden = mode !== 'setup';
    $('studyBar').hidden = mode !== 'study';
    $('returnStudyWrap').hidden = !returnStudySnapshot || mode === 'study';

    const showResultBar = mode !== 'setup' && mode !== 'study' && (gameState.finished || Boolean(resignedBy)) && viewPly === null;
    if ($('resultBar')) {
      $('resultBar').hidden = !showResultBar;
      if (showResultBar) {
        $('resultBarText').textContent = `${statusEl.textContent} (${gameState.pits[E.SOUTH_STORE]} : ${gameState.pits[E.NORTH_STORE]})`;
      }
    }

    if (mode === 'setup') {
      $('setupDeltaBtn').textContent = setupDelta > 0 ? t('setupAdd') : t('setupSub');
      $('setupTurnBtn').textContent = `${t('setupTurnLabel')}: ${setupTurn === E.SOUTH ? t('south') : t('north')}`;
      $('setupTotalCount').textContent = String(E.totalSeeds(setupPits));
    }

    if (mode === 'study' && studyItem) {
      $('studyTitle').textContent = studyItem.title[lang] || studyItem.title.en;
      $('studySummary').textContent = studyItem.summary[lang] || studyItem.summary.en;
      $('studyProgress').textContent = `${studyStep} / ${studyItem.moves.length}`;
      $('studyAutoBtn').textContent = studyAutoTimer ? t('studyPause') : t('studyPlay');
      $('studyGuessBtn').classList.toggle('active', studyGuessMode);
    }

    // Eval summary card
    const evalBox = $('evalSummary');
    if (latestEval && latestEval.length > 0) {
      const top = latestEval[0];
      const tok = E.formatMoveToken(st.turn, top.move);
      const label = formatEvalTag(top);
      const exactNote = top.exact ? ` · ${t('exactSolved')}` : '';
      evalBox.textContent = `◎ ${t('eval')}: ${tok} (${label})${exactNote}`;
      evalBox.hidden = false;
    } else {
      evalBox.hidden = true;
    }

    // Move list
    renderMoveList();
  }

  function syncEvalBar(st) {
    const bar = $('evalBar');
    const fill = $('evalBarFill');
    if (!bar || !fill) return;
    const show = evalEnabled && latestEval && latestEval.length > 0 && !(mode === 'study' && studyGuessMode) && mode !== 'setup' && !st.finished && !resignedBy;
    bar.hidden = !show;
    if (!show) return;
    const top = latestEval[0];
    const sidePct = typeof top.winProb === 'number' ? Math.max(1, Math.min(99, Math.round(top.winProb * 100))) : 50;
    const southPct = st.turn === E.SOUTH ? sidePct : (100 - sidePct);
    fill.style.width = `${southPct}%`;
    const lbl = t('evalBarLabel').replace('{pct}', String(southPct));
    bar.setAttribute('title', lbl);
    bar.setAttribute('aria-label', lbl);
  }

  function renderMoveList() {
    const list = $('moveList');
    $('moveCountBadge').textContent = String(gameState.moves.length);
    list.innerHTML = '';
    if (gameState.moves.length === 0) {
      const emp = document.createElement('div');
      emp.className = 'move-empty';
      emp.textContent = t('movesEmpty');
      list.appendChild(emp);
      return;
    }
    let cur = startState ? E.cloneState(startState) : E.createInitialState(gameState.rules);
    const activePly = viewPly !== null ? viewPly : gameState.ply;
    for (let i = 0; i < gameState.moves.length; i++) {
      const mv = gameState.moves[i];
      const p = cur.turn;
      const next = E.applyMove(cur, mv);
      if (!next) break;
      const tok = E.formatMoveToken(p, mv, next.lastMove);
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `move-chip ${p === E.SOUTH ? 'south' : 'north'}${activePly === i + 1 ? ' active' : ''}`;
      chip.textContent = `${i + 1}. ${tok}` + (next.lastMove.extraTurn ? ' · ' + t('extraTurn') : '');
      chip.onclick = () => {
        if (isAnimating) return;
        viewPly = (i + 1 === gameState.ply) ? null : i + 1;
        renderAll();
      };
      list.appendChild(chip);
      cur = next;
    }
    list.scrollTop = list.scrollHeight;
  }

  function renderAll() {
    computeEvalIfNeeded();
    renderBoard();
    renderStatusAndControls();
  }

  // Smooth step-by-step sowing animation; AI & Eval strictly execute AFTER animation lands!
  function animateAndCommitMove(baseState, move, onDone) {
    const nextState = E.applyMove(baseState, move, { recordTrace: animEnabled });
    if (!nextState) return;

    const commit = () => {
      isAnimating = false;
      gameState = nextState;
      viewPly = null;
      redoStack = [];
      saveStateToStorage();
      renderAll();
      if (onDone) onDone(nextState);
    };

    const reduceMotion = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const trace = nextState.lastMove && nextState.lastMove.trace;
    if (!animEnabled || reduceMotion || !trace || trace.length === 0) {
      commit();
      return;
    }

    isAnimating = true;
    renderStatusAndControls();
    const simPits = baseState.pits.slice();
    const stepDelay = trace.length > 20 ? 45 : 70;
    let idx = 0;

    function step() {
      if (idx >= trace.length) {
        commit();
        return;
      }
      const ev = trace[idx++];
      if (ev.type === 'pickup') {
        simPits[ev.pit] = 0;
        renderBoard(simPits, ev.pit, null);
      } else if (ev.type === 'drop') {
        simPits[ev.pit] = ev.count;
        renderBoard(simPits, ev.pit, null);
      } else if (ev.type === 'capture') {
        simPits[ev.pit] = 0;
        simPits[ev.oppPit] = 0;
        simPits[ev.store] += ev.count;
        renderBoard(simPits, ev.store, [ev.pit, ev.oppPit, ev.store]);
      } else if (ev.type === 'sweep') {
        renderBoard(nextState.pits, -1, null);
      }
      setTimeout(step, stepDelay);
    }
    step();
  }

  function scheduleAiIfNeeded() {
    clearTimeout(aiTimer);
    if (mode !== 'ai' || isAnimating || viewPly !== null || gameState.finished || resignedBy) return;
    if (gameState.turn === humanSide) return;
    aiTimer = setTimeout(() => {
      if (mode !== 'ai' || isAnimating || viewPly !== null || gameState.finished || resignedBy) return;
      if (gameState.turn === humanSide) return;
      const chosen = AI.chooseMove(gameState, aiLevel);
      if (!chosen) return;
      animateAndCommitMove(gameState, chosen.move, () => {
        scheduleAiIfNeeded();
      });
    }, 180);
  }

  function executePlayerMove(move) {
    if (isAnimating) return;
    clearNewGameConfirm();
    clearMovePreview();

    // Study guess mode check
    if (mode === 'study' && studyItem && studyGuessMode) {
      if (studyStep >= studyItem.moves.length) return;
      const expected = studyItem.moves[studyStep];
      if (move === expected) {
        showToast(t('guessCorrect'), $('boardWrap'));
        stepStudy(1);
      } else {
        showToast(t('guessWrong'), $('boardWrap'));
      }
      return;
    }

    // If inspecting history in AI/Local mode, branch from that ply!
    let base = gameState;
    if (viewPly !== null && (mode === 'ai' || mode === 'local')) {
      base = E.replayMoves(gameState.moves.slice(0, viewPly), gameState.rules, startState);
      if (!base) return;
      viewPly = null;
      resignedBy = null;
    }

    if (!E.isLegalMove(base, move)) return;

    if (mode === 'online') {
      const seq = base.ply;
      const player = base.turn;
      animateAndCommitMove(base, move, next => {
        const pkt = {
          type: 'move',
          seq,
          player,
          move,
          rulesKey: E.rulesKey(next.rules),
          matchId: p2pMatchId
        };
        if (p2pSession) {
          p2pSession.send(pkt);
          if (p2pRole === 'host') broadcastSpectators();
        }
      });
      return;
    }

    animateAndCommitMove(base, move, () => {
      if (mode === 'ai') scheduleAiIfNeeded();
    });
  }

  // Undo & Forward
  function doUndo() {
    if (isAnimating || mode === 'spectator' || mode === 'setup' || mode === 'study') return;
    clearTimeout(aiTimer);
    if (viewPly !== null) {
      viewPly = Math.max(0, viewPly - 1);
      renderAll();
      return;
    }
    if (gameState.ply === 0) return;

    if (mode === 'online') {
      const seq = gameState.ply;
      const prev = E.undoMove(gameState);
      if (!prev) return;
      redoStack.push(gameState.moves[gameState.moves.length - 1]);
      gameState = prev;
      resignedBy = null;
      if (p2pSession) {
        p2pSession.send({ type: 'undo', seq, matchId: p2pMatchId });
        if (p2pRole === 'host') broadcastSpectators();
      }
      renderAll();
      return;
    }

    // In AI mode, step back to human's turn if possible
    const popped = [];
    let cur = gameState;
    while (cur.ply > 0) {
      const lastMv = cur.moves[cur.moves.length - 1];
      const prev = E.undoMove(cur);
      if (!prev) break;
      popped.push(lastMv);
      cur = prev;
      if (mode !== 'ai' || cur.turn === humanSide) break;
    }
    for (const mv of popped) redoStack.push(mv);
    gameState = cur;
    resignedBy = null;
    saveStateToStorage();
    renderAll();
  }

  function doForward() {
    if (isAnimating || mode === 'spectator' || mode === 'setup' || mode === 'study') return;
    clearTimeout(aiTimer);
    if (viewPly !== null) {
      viewPly++;
      if (viewPly >= gameState.ply) viewPly = null;
      renderAll();
      return;
    }
    if (redoStack.length === 0) return;
    const mv = redoStack.pop();
    const next = E.applyMove(gameState, mv);
    if (!next) return;
    gameState = next;
    saveStateToStorage();
    renderAll();
  }

  function startNewGame(customStart) {
    clearNewGameConfirm();
    clearMovePreview();
    clearTimeout(aiTimer);
    stopStudyAuto();
    resignedBy = null;
    viewPly = null;
    redoStack = [];
    if (mode === 'study' || mode === 'setup') mode = 'ai';
    if (customStart) {
      startState = E.cloneState(customStart);
      rules = E.normalizeRules(customStart.rules);
      gameState = E.cloneState(customStart);
    } else {
      startState = null;
      gameState = E.createInitialState(rules);
    }
    if (mode === 'online' && p2pSession) {
      p2pMatchId = 'm_' + Date.now().toString(36);
      p2pSession.send({
        type: 'newGame',
        hostSide: p2pHostSide,
        rules,
        startFen: startState ? E.encodePosition(startState) : null,
        assistMode,
        matchId: p2pMatchId
      });
      if (p2pRole === 'host') broadcastSpectators();
    }
    saveStateToStorage();
    renderAll();
    if (mode === 'ai') scheduleAiIfNeeded();
  }

  // Study Mode
  function renderStudyCatalog() {
    const q = ($('studySearch').value || '').trim().toLowerCase();
    const list = $('studyList');
    list.innerHTML = '';
    const filtered = CLASSICS.filter(item => {
      if (studyCat !== 'all' && item.category !== studyCat) return false;
      if (!q) return true;
      const title = (item.title[lang] || item.title.en).toLowerCase();
      const sum = (item.summary[lang] || item.summary.en).toLowerCase();
      return title.includes(q) || sum.includes(q) || item.id.includes(q);
    });
    for (const item of filtered) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'study-item';
      const title = document.createElement('div');
      title.className = 'study-item-title';
      title.textContent = item.title[lang] || item.title.en;
      const desc = document.createElement('div');
      desc.className = 'study-item-desc';
      desc.textContent = `${ruleSummaryLabel(item.rules)} · ${item.summary[lang] || item.summary.en}`;
      btn.appendChild(title);
      btn.appendChild(desc);
      btn.onclick = () => {
        $('studyDialog').close();
        enterStudy(item, 0);
      };
      list.appendChild(btn);
    }
  }

  function enterStudy(item, stepIdx) {
    clearTimeout(aiTimer);
    stopStudyAuto();
    closeP2P();
    mode = 'study';
    studyItem = item;
    studyStep = Math.max(0, Math.min(stepIdx || 0, item.moves.length));
    studyGuessMode = false;
    returnStudySnapshot = null;
    rules = E.normalizeRules(item.rules);
    startState = E.cloneState(item.startState);
    gameState = E.replayMoves(item.moves.slice(0, studyStep), rules, startState);
    viewPly = null;
    resignedBy = null;
    renderAll();
  }

  function stepStudy(delta) {
    if (mode !== 'study' || !studyItem) return;
    const nextStep = Math.max(0, Math.min(studyItem.moves.length, studyStep + delta));
    studyStep = nextStep;
    gameState = E.replayMoves(studyItem.moves.slice(0, studyStep), rules, startState);
    viewPly = null;
    renderAll();
  }

  function stopStudyAuto() {
    if (studyAutoTimer) {
      clearInterval(studyAutoTimer);
      studyAutoTimer = null;
    }
  }

  // Endgame Setup Mode
  function enterSetup() {
    clearTimeout(aiTimer);
    stopStudyAuto();
    closeP2P();
    mode = 'setup';
    setupDelta = 1;
    setupPits = gameState.pits.slice();
    setupTurn = gameState.turn;
    viewPly = null;
    resignedBy = null;
    renderAll();
  }

  // Share & QR (R053: native Web Share API with clean-URL clipboard fallback)
  function getCleanBaseUrl() {
    if (location.protocol === 'https:' || location.protocol === 'http:') {
      if (location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
        return location.origin + location.pathname;
      }
      if (mode === 'online' && p2pSession) {
        return location.origin + location.pathname;
      }
    }
    return CANONICAL_URL;
  }

  function buildShareUrl() {
    const base = getCleanBaseUrl();
    if (mode === 'online' && p2pSession) {
      return `${base}?room=${encodeURIComponent(p2pSession.roomCode)}`;
    }
    const st = getDisplayedState();
    const fen = E.encodePosition(st);
    return `${base}#fen=${encodeURIComponent(fen)}`;
  }

  function getResultShareUrl() {
    return buildShareUrl();
  }

  function renderQrInto(el, text) {
    if (!el || typeof QrEncode !== 'function') return;
    try {
      el.innerHTML = QrEncode(text, 'svg', { ecc: 'medium', border: 2 });
    } catch {
      el.textContent = '';
    }
  }

  function openShareDialog(anchorEl) {
    const url = buildShareUrl();
    $('shareUrlInput').value = url;
    $('shareCopyLinkBtn').textContent = (mode === 'online' && p2pSession) ? t('shareCopyRoom') : t('shareCopyLink');
    renderQrInto($('shareQrSvg'), url);
    $('shareDialog').showModal();
  }

  async function copyText(str, anchorEl) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(str);
        showToast(t('copied'), anchorEl);
        return true;
      }
    } catch { /* fall through to textarea copy */ }
    try {
      const ta = document.createElement('textarea');
      ta.value = str;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand && document.execCommand('copy');
      ta.remove();
      if (ok) {
        showToast(t('copied'), anchorEl);
        return true;
      }
    } catch {}
    showToast(t('copyFailed'), anchorEl);
    return false;
  }

  async function shareViaNativeOrCopy(url, text, anchorEl) {
    const cleanUrl = url || CANONICAL_URL;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: t('title'), text: text || t('shareSiteText'), url: cleanUrl });
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }
    await copyText(cleanUrl, anchorEl);
  }

  // Save / Load (#ioDialog)
  function openIoDialog() {
    const st = getDisplayedState();
    $('ioPosOutput').value = E.encodePosition(st);
    $('ioRecOutput').value = E.exportRecord(st, startState);
    $('ioImportInput').value = '';
    $('ioDialog').showModal();
  }

  function downloadRecordTxt(anchorEl) {
    const st = getDisplayedState();
    const content = E.exportRecord(st, startState);
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.setAttribute('href', url);
    a.setAttribute('download', `mancala-${E.rulesKey(st.rules)}.txt`);
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(t('ioDownload'), anchorEl);
  }

  // Online P2P helpers
  function closeP2P() {
    if (p2pSession) {
      p2pSession.close();
      p2pSession = null;
    }
    p2pConnected = false;
    p2pRole = null;
    p2pSpectators = 0;
    $('p2pBanner').hidden = true;
    $('roomQrWrap').hidden = true;
  }

  function updateP2PBanner(text) {
    $('p2pBanner').hidden = false;
    $('p2pStatusText').textContent = text;
    const specEl = $('p2pSpecBadge');
    if (p2pSpectators > 0) {
      specEl.textContent = `${t('spectatorsCount')}: ${p2pSpectators}`;
      specEl.hidden = false;
    } else {
      specEl.hidden = true;
    }
    $('p2pResignBtn').hidden = mode !== 'online' || !p2pConnected || gameState.finished || Boolean(resignedBy);
  }

  function broadcastSpectators() {
    if (!p2pSession || p2pRole !== 'host') return;
    p2pSession.sendToSpectators({
      type: 'sync',
      moves: gameState.moves,
      rules: gameState.rules,
      startFen: startState ? E.encodePosition(startState) : null,
      hostSide: p2pHostSide,
      assistMode,
      spectator: true,
      matchId: p2pMatchId
    });
  }

  function handleIncomingP2P(packet) {
    const remoteSide = p2pRole === 'host' ? E.otherPlayer(p2pHostSide) : p2pHostSide;
    const res = P2P.validatePacket(gameState, packet, {
      expectedRemotePlayer: mode === 'online' ? remoteSide : null,
      matchId: p2pMatchId
    }, E);
    if (!res.ok) return;

    if (res.kind === 'move') {
      animateAndCommitMove(gameState, res.move, () => {
        if (p2pRole === 'host') broadcastSpectators();
      });
    } else if (res.kind === 'sync') {
      if (res.spectator) mode = 'spectator';
      p2pHostSide = res.hostSide;
      rules = res.rules;
      startState = res.startState;
      gameState = res.state;
      assistMode = res.assistMode;
      p2pMatchId = res.matchId || p2pMatchId;
      resignedBy = null;
      viewPly = null;
      redoStack = [];
      updateP2PBanner(mode === 'spectator' ? t('p2pSpectating') : `${t('p2pConnected')} (#${p2pSession.roomCode})`);
      renderAll();
    } else if (res.kind === 'newGame') {
      p2pHostSide = res.hostSide;
      rules = res.rules;
      startState = res.startState;
      gameState = res.state;
      if (res.assistMode) assistMode = res.assistMode;
      p2pMatchId = res.matchId || p2pMatchId;
      resignedBy = null;
      viewPly = null;
      redoStack = [];
      renderAll();
    } else if (res.kind === 'undo') {
      gameState = res.state;
      resignedBy = null;
      renderAll();
    } else if (res.kind === 'resign') {
      resignedBy = res.loser;
      renderAll();
    } else if (res.kind === 'assist_req') {
      pendingAssistReq = res;
      const assistLabels = { off: t('assistOff'), both: t('assistBoth'), south: t('assistSouth'), north: t('assistNorth') };
      $('assistReqTarget').textContent = assistLabels[res.assistMode] || res.assistMode;
      $('assistReqDialog').showModal();
    } else if (res.kind === 'assist_res') {
      // Auto-close waiting dialog when opponent responds!
      if ($('assistWaitDialog').open) $('assistWaitDialog').close();
      if (res.accept) {
        assistMode = res.assistMode;
        $('optAssist').value = assistMode;
        showToast(t('assistAccepted'), $('modeBtn'));
        renderAll();
      } else {
        $('optAssist').value = assistMode;
        showToast(t('assistDeclined'), $('modeBtn'));
      }
    }
  }

  function startOnlineRoom(role, code) {
    closeP2P();
    clearTimeout(aiTimer);
    stopStudyAuto();
    mode = 'online';
    p2pRole = role;
    p2pHostSide = E.SOUTH;
    p2pMatchId = 'm_' + Date.now().toString(36);
    resignedBy = null;
    viewPly = null;

    const callbacks = {
      onStatus(status, detail) {
        if (status === 'waiting') {
          updateP2PBanner(`${t('p2pWaiting')} (#${code})`);
        } else if (status === 'connecting' || status === 'signaling') {
          updateP2PBanner(`${t('p2pConnecting')} (#${code})`);
        } else if (status === 'connected') {
          p2pConnected = true;
          updateP2PBanner(`${t('p2pConnected')} (#${code})`);
          if (role === 'host') {
            p2pSession.send({
              type: 'sync',
              moves: gameState.moves,
              rules: gameState.rules,
              startFen: startState ? E.encodePosition(startState) : null,
              hostSide: p2pHostSide,
              assistMode,
              spectator: false,
              matchId: p2pMatchId
            });
          }
          renderAll();
        } else if (status === 'disconnected') {
          p2pConnected = false;
          // Strictly distinguish local offline vs peer disconnect (never blame opponent when local is offline)
          const msg = !navigator.onLine ? t('p2pLocalOffline') : t('p2pDisconnected');
          updateP2PBanner(msg);
          renderAll();
        } else if (status === 'error') {
          p2pConnected = false;
          updateP2PBanner(`${t('p2pError')} (${detail || ''})`);
          renderAll();
        }
      },
      onHeartbeatStale() {
        updateP2PBanner(!navigator.onLine ? t('p2pLocalOffline') : t('p2pPeerTimeout'));
      },
      onHeartbeatOk() {
        if (p2pConnected) updateP2PBanner(`${t('p2pConnected')} (#${code})`);
      },
      onMessage(pkt) {
        handleIncomingP2P(pkt);
      },
      onSpectator(ev, count, sendOne) {
        p2pSpectators = count;
        if (ev === 'joined' && sendOne) {
          sendOne({
            type: 'sync',
            moves: gameState.moves,
            rules: gameState.rules,
            startFen: startState ? E.encodePosition(startState) : null,
            hostSide: p2pHostSide,
            assistMode,
            spectator: true,
            matchId: p2pMatchId
          });
        }
        updateP2PBanner(`${t('p2pConnected')} (#${code})`);
      }
    };

    p2pSession = role === 'host'
      ? P2P.createRoom('mancala', code, callbacks)
      : P2P.joinRoom('mancala', code, callbacks);

    if (role === 'host') {
      const roomUrl = `${location.origin}${location.pathname}?room=${encodeURIComponent(code)}`;
      $('roomCodeDisplay').textContent = code;
      renderQrInto($('roomQrSvg'), roomUrl);
      $('roomQrWrap').hidden = false;
    }
    renderAll();
  }

  // Sync Mode dialog form values
  function syncModeDialog() {
    $('optSeeds').value = String(rules.seeds);
    $('optSow').value = rules.sow;
    $('optCapture').value = rules.capture;
    $('optCapture').disabled = rules.sow === 'avalanche';
    $('optPie').value = rules.pieRule ? '1' : '0';
    $('optAssist').value = assistMode;
    for (const btn of document.querySelectorAll('.mode-opt')) {
      btn.classList.toggle('active', btn.dataset.mode === mode);
    }
  }

  // Bind Events
  function bindEvents() {
    // Pits & Stores clicks + hover/focus landing preview
    for (let i = 0; i < 14; i++) {
      const el = $('pit-' + i);
      if (!el) continue;
      if (i !== 6 && i !== 13) {
        el.addEventListener('pointerenter', () => showMovePreview(i));
        el.addEventListener('pointerleave', clearMovePreview);
        el.addEventListener('focus', () => showMovePreview(i));
        el.addEventListener('blur', clearMovePreview);
      }
      el.addEventListener('click', () => {
        if (mode === 'setup') {
          setupPits[i] = Math.max(0, Math.min(99, setupPits[i] + setupDelta));
          renderAll();
          return;
        }
        if (i === 6 || i === 13) return;
        const st = getDisplayedState();
        if (!isHumanTurn(st)) return;
        const isSouthPit = i < 6;
        if ((st.turn === E.SOUTH && !isSouthPit) || (st.turn === E.NORTH && isSouthPit)) return;
        const moveOffset = isSouthPit ? i : i - 7;
        executePlayerMove(moveOffset);
      });
    }

    $('pieSwapBtn').addEventListener('click', () => {
      executePlayerMove(E.PIE_SWAP);
    });

    $('levelSelect').addEventListener('change', e => {
      aiLevel = Number(e.target.value) || 4;
      saveStateToStorage();
      renderAll();
    });

    $('language').addEventListener('change', e => {
      const val = e.target.value;
      if (val === 'auto') {
        safeRemoveStorage(LANG_KEY);
        lang = detectLanguage(navigator.languages, navigator.language);
      } else if (messages[val]) {
        safeSetStorage(LANG_KEY, val);
        lang = val;
      }
      applyTranslations();
    });

    $('shareBtn').addEventListener('click', e => openShareDialog(e.currentTarget));
    $('helpBtn').addEventListener('click', () => $('helpDialog').showModal());
    $('rulePill').addEventListener('click', () => { syncModeDialog(); $('modeDialog').showModal(); });
    $('modeBtn').addEventListener('click', () => { syncModeDialog(); $('modeDialog').showModal(); });

    $('undoBtn').addEventListener('click', doUndo);
    $('forwardBtn').addEventListener('click', doForward);
    $('swapBtn').addEventListener('click', () => {
      if (mode === 'ai') {
        humanSide = E.otherPlayer(humanSide);
        saveStateToStorage();
        renderAll();
        scheduleAiIfNeeded();
      } else if (mode === 'local') {
        boardFlipped = !boardFlipped;
        renderAll();
        showToast(boardFlipped ? t('boardFlippedNorth') : t('boardFlippedSouth'), $('swapBtn'));
      }
    });

    $('evalBtn').addEventListener('click', () => {
      evalEnabled = !evalEnabled;
      renderAll();
    });

    $('evalStrength').addEventListener('change', e => {
      evalStrength = Number(e.target.value) || 6;
      saveStateToStorage();
      renderAll();
    });

    $('newGameBtn').addEventListener('click', () => {
      const needsConfirm = mode !== 'setup' && mode !== 'study' && gameState.ply >= 4 && !gameState.finished && !resignedBy;
      if (needsConfirm && !newGameConfirmTimer) {
        const btn = $('newGameBtn');
        btn.classList.add('confirm-danger');
        const sp = btn.querySelector('[data-text]');
        if (sp) sp.textContent = t('confirmNewGame');
        showToast(t('confirmNewGameToast'), btn);
        newGameConfirmTimer = setTimeout(clearNewGameConfirm, 4000);
        return;
      }
      startNewGame(null);
    });

    $('aiMoveBtn').addEventListener('click', () => {
      const st = getDisplayedState();
      if (st.finished || resignedBy || isAnimating) return;
      const chosen = AI.chooseMove(st, mode === 'ai' ? aiLevel : evalStrength);
      if (chosen) executePlayerMove(chosen.move);
    });

    $('studyBtn').addEventListener('click', () => {
      renderStudyCatalog();
      $('studyDialog').showModal();
    });

    $('setupBtn').addEventListener('click', enterSetup);
    $('ioBtn').addEventListener('click', openIoDialog);

    $('animToggleBtn').addEventListener('click', () => {
      animEnabled = !animEnabled;
      saveStateToStorage();
      renderAll();
    });

    for (const btn of document.querySelectorAll('.theme-btn')) {
      btn.addEventListener('click', () => {
        boardTheme = btn.dataset.theme;
        safeSetStorage(THEME_KEY, boardTheme);
        renderAll();
      });
    }

    // Mode dialog
    for (const btn of document.querySelectorAll('.mode-opt')) {
      btn.addEventListener('click', () => {
        const m = btn.dataset.mode;
        $('modeDialog').close();
        if (m === 'study') {
          renderStudyCatalog();
          $('studyDialog').showModal();
        } else if (m === 'setup') {
          enterSetup();
        } else {
          closeP2P();
          mode = m;
          saveStateToStorage();
          renderAll();
          if (mode === 'ai') scheduleAiIfNeeded();
        }
      });
    }

    for (const btn of document.querySelectorAll('.preset-btn')) {
      btn.addEventListener('click', () => {
        const p = E.RULE_PRESETS[btn.dataset.preset];
        if (!p) return;
        rules = E.normalizeRules(p);
        syncModeDialog();
      });
    }

    $('optSow').addEventListener('change', () => {
      $('optCapture').disabled = $('optSow').value === 'avalanche';
    });

    $('optAssist').addEventListener('change', e => {
      const want = e.target.value;
      if (mode === 'online' && p2pConnected && p2pSession) {
        p2pSession.send({ type: 'assist_req', assistMode: want, reqId: String(Date.now()) });
        $('modeDialog').close();
        $('assistWaitDialog').showModal();
      } else {
        assistMode = want;
        saveStateToStorage();
        renderAll();
      }
    });

    $('applyRulesBtn').addEventListener('click', () => {
      rules = E.normalizeRules({
        seeds: Number($('optSeeds').value),
        sow: $('optSow').value,
        capture: $('optCapture').value,
        pieRule: $('optPie').value === '1'
      });
      if (mode !== 'online') assistMode = $('optAssist').value;
      $('modeDialog').close();
      startNewGame(null);
    });

    // Online room buttons
    $('createRoomBtn').addEventListener('click', () => {
      const code = P2P.generateRoomCode();
      startOnlineRoom('host', code);
    });

    $('joinRoomBtn').addEventListener('click', () => {
      const code = P2P.sanitizeRoomCode($('roomCodeInput').value);
      if (code.length < 4) {
        showToast(t('roomCodePlaceholder'), $('joinRoomBtn'));
        return;
      }
      $('modeDialog').close();
      startOnlineRoom('guest', code);
    });

    $('p2pLeaveBtn').addEventListener('click', () => {
      closeP2P();
      mode = 'ai';
      renderAll();
    });

    let resignArmed = false;
    let resignArmTimer = null;
    const resetResignArm = () => {
      resignArmed = false;
      if (resignArmTimer) { clearTimeout(resignArmTimer); resignArmTimer = null; }
      $('p2pResignBtn').textContent = t('resign');
    };
    $('p2pResignBtn').addEventListener('click', () => {
      if (mode !== 'online' || !p2pConnected || !p2pSession) return;
      if (!resignArmed) {
        resignArmed = true;
        $('p2pResignBtn').textContent = t('resignConfirm');
        resignArmTimer = setTimeout(resetResignArm, 3000);
        return;
      }
      resetResignArm();
      const mySide = getMyOnlineSide();
      resignedBy = mySide;
      p2pSession.send({ type: 'resign', player: mySide, matchId: p2pMatchId });
      renderAll();
    });

    $('assistAcceptBtn').addEventListener('click', () => {
      $('assistReqDialog').close();
      if (!pendingAssistReq || !p2pSession) return;
      assistMode = pendingAssistReq.assistMode;
      p2pSession.send({ type: 'assist_res', accept: true, assistMode, reqId: pendingAssistReq.reqId });
      pendingAssistReq = null;
      showToast(t('assistAccepted'), $('modeBtn'));
      renderAll();
    });

    $('assistDeclineBtn').addEventListener('click', () => {
      $('assistReqDialog').close();
      if (!pendingAssistReq || !p2pSession) return;
      p2pSession.send({ type: 'assist_res', accept: false, assistMode: pendingAssistReq.assistMode, reqId: pendingAssistReq.reqId });
      pendingAssistReq = null;
    });

    // Study controls
    $('studySearch').addEventListener('input', renderStudyCatalog);
    for (const btn of document.querySelectorAll('.cat-btn')) {
      btn.addEventListener('click', () => {
        studyCat = btn.dataset.cat;
        for (const b of document.querySelectorAll('.cat-btn')) b.classList.toggle('active', b === btn);
        renderStudyCatalog();
      });
    }
    $('studyFirstBtn').addEventListener('click', () => { stopStudyAuto(); stepStudy(-999); });
    $('studyPrevBtn').addEventListener('click', () => { stopStudyAuto(); stepStudy(-1); });
    $('studyNextBtn').addEventListener('click', () => { stopStudyAuto(); stepStudy(1); });
    $('studyLastBtn').addEventListener('click', () => { stopStudyAuto(); stepStudy(999); });
    $('studyAutoBtn').addEventListener('click', () => {
      if (studyAutoTimer) {
        stopStudyAuto();
        renderStatusAndControls();
      } else {
        studyAutoTimer = setInterval(() => {
          if (!studyItem || studyStep >= studyItem.moves.length) {
            stopStudyAuto();
            renderStatusAndControls();
            return;
          }
          stepStudy(1);
        }, 1100);
        renderStatusAndControls();
      }
    });
    $('studyGuessBtn').addEventListener('click', () => {
      studyGuessMode = !studyGuessMode;
      if (studyGuessMode && evalEnabled) {
        studyEvalPausedByGuess = true;
        evalEnabled = false;
        latestEval = null;
      } else if (!studyGuessMode && studyEvalPausedByGuess) {
        evalEnabled = true;
        studyEvalPausedByGuess = false;
      }
      renderAll();
    });
    $('studyTakeoverBtn').addEventListener('click', () => {
      stopStudyAuto();
      if (studyEvalPausedByGuess) { evalEnabled = true; studyEvalPausedByGuess = false; }
      studyGuessMode = false;
      returnStudySnapshot = { item: studyItem, step: studyStep };
      const curPos = E.cloneState(gameState);
      mode = 'ai';
      startState = E.createCustomState(curPos.pits, curPos.turn, curPos.rules, { pieAvailable: E.canPieSwap(curPos) });
      gameState = E.cloneState(startState);
      humanSide = gameState.turn;
      viewPly = null;
      redoStack = [];
      renderAll();
    });
    $('returnStudyBtn').addEventListener('click', () => {
      if (!returnStudySnapshot) return;
      const snap = returnStudySnapshot;
      enterStudy(snap.item, snap.step);
    });

    // Setup controls
    $('setupDeltaBtn').addEventListener('click', () => {
      setupDelta = setupDelta > 0 ? -1 : 1;
      renderStatusAndControls();
    });
    $('setupResetStdBtn').addEventListener('click', () => {
      setupPits = E.createInitialState(rules).pits.slice();
      setupTurn = E.SOUTH;
      renderAll();
    });
    $('setupClearBtn').addEventListener('click', () => {
      setupPits = new Array(14).fill(0);
      renderAll();
    });
    $('setupTurnBtn').addEventListener('click', () => {
      setupTurn = E.otherPlayer(setupTurn);
      renderAll();
    });
    $('setupStartBtn').addEventListener('click', () => {
      const custom = E.createCustomState(setupPits, setupTurn, rules);
      if (!custom) return;
      mode = 'ai';
      humanSide = custom.turn;
      startNewGame(custom);
    });
    $('setupShareBtn').addEventListener('click', e => openShareDialog(e.currentTarget));

    // IO dialog
    $('ioCopyPosBtn').addEventListener('click', e => copyText($('ioPosOutput').value, e.currentTarget));
    $('ioCopyRecBtn').addEventListener('click', e => copyText($('ioRecOutput').value, e.currentTarget));
    $('ioDownloadBtn').addEventListener('click', e => downloadRecordTxt(e.currentTarget));
    $('ioImportBtn').addEventListener('click', e => {
      const parsed = E.importRecord($('ioImportInput').value);
      if (!parsed) {
        showToast(t('ioImportErr'), e.currentTarget);
        return;
      }
      closeP2P();
      stopStudyAuto();
      mode = 'ai';
      rules = parsed.rules;
      startState = parsed.startState;
      gameState = parsed.state;
      humanSide = gameState.turn;
      viewPly = null;
      redoStack = [];
      resignedBy = null;
      saveStateToStorage();
      $('ioDialog').close();
      renderAll();
      showToast(t('ioImportOk'), $('ioBtn'));
    });

    // Share dialog & R053 high-motivation result share
    $('shareNativeBtn').addEventListener('click', e => {
      const shareUrl = $('shareUrlInput').value || buildShareUrl();
      const ruleTag = ruleSummaryLabel(gameState.rules);
      const text = (gameState.finished || resignedBy)
        ? `${t('shareResultText')} ${ruleTag} (${gameState.pits[E.SOUTH_STORE]}:${gameState.pits[E.NORTH_STORE]})`
        : t('shareSiteText');
      shareViaNativeOrCopy(shareUrl, text, e.currentTarget);
    });
    $('shareCopyLinkBtn').addEventListener('click', e => copyText($('shareUrlInput').value, e.currentTarget));
    $('shareCopyRecBtn').addEventListener('click', e => {
      const st = getDisplayedState();
      copyText(E.exportRecord(st, startState), e.currentTarget);
    });
    if ($('resultShareBtn')) {
      $('resultShareBtn').addEventListener('click', e => {
        const ruleTag = ruleSummaryLabel(gameState.rules);
        const text = `${t('shareResultText')} ${ruleTag} (${gameState.pits[E.SOUTH_STORE]}:${gameState.pits[E.NORTH_STORE]})`;
        shareViaNativeOrCopy(getResultShareUrl(), text, e.currentTarget);
      });
    }
    if ($('resultNewBtn')) {
      $('resultNewBtn').addEventListener('click', () => startNewGame(null));
    }

    // Error escape hatch buttons
    if ($('errorResetBtn')) {
      $('errorResetBtn').addEventListener('click', () => {
        safeRemoveStorage(STORAGE_KEY);
        safeRemoveStorage(LANG_KEY);
        safeRemoveStorage(THEME_KEY);
        safeRemoveStorage(BG_KEY);
        safeRemoveStorage(BG_CUSTOM_KEY);
        history.go(0);
      });
    }
    if ($('errorReloadBtn')) {
      $('errorReloadBtn').addEventListener('click', () => history.go(0));
    }

    // Unified keyboard shortcuts (? help, Esc close dialog/toast; Ctrl/Cmd+S handled by download.js)
    document.addEventListener('keydown', e => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = (e.target && e.target.tagName) || '';
      const editable = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target && e.target.isContentEditable);
      if (e.key === 'Escape') {
        const toast = $('appToast');
        if (toast) {
          toast.classList.remove('visible');
          try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
        }
        return;
      }
      if (e.key === '?' && !editable) {
        const openDlg = document.querySelector('dialog[open]');
        if (!openDlg) {
          e.preventDefault();
          $('helpDialog').showModal();
        }
        return;
      }
      if (!editable && !document.querySelector('dialog[open]')) {
        if (e.key >= '1' && e.key <= '6') {
          const st = getDisplayedState();
          if (isHumanTurn(st)) {
            const moveOffset = Number(e.key) - 1;
            if (E.isLegalMove(st, moveOffset)) {
              e.preventDefault();
              executePlayerMove(moveOffset);
            }
          }
        } else if (e.key === 'ArrowLeft') {
          if (mode === 'study') {
            e.preventDefault();
            stopStudyAuto();
            stepStudy(-1);
          } else if (!$('undoBtn').disabled) {
            e.preventDefault();
            doUndo();
          }
        } else if (e.key === 'ArrowRight') {
          if (mode === 'study') {
            e.preventDefault();
            stopStudyAuto();
            stepStudy(1);
          } else if (!$('forwardBtn').disabled) {
            e.preventDefault();
            doForward();
          }
        }
      }
    });

    // Close dialog buttons
    for (const btn of document.querySelectorAll('.close-dialog')) {
      btn.addEventListener('click', () => {
        const dlg = btn.closest('dialog');
        if (dlg && dlg.open) dlg.close();
      });
    }
  }

  // Handle URL deep links (?room=XXXX or #fen=...)
  function applyUrlParams() {
    const params = new URLSearchParams(location.search);
    const room = P2P.sanitizeRoomCode(params.get('room'));
    if (room && room.length >= 4) {
      startOnlineRoom('guest', room);
      return true;
    }
    const hash = location.hash ? location.hash.slice(1) : '';
    if (hash) {
      const hp = new URLSearchParams(hash);
      const fen = hp.get('fen');
      if (fen) {
        const decoded = E.decodePosition(fen);
        if (decoded) {
          rules = decoded.rules;
          startState = E.cloneState(decoded);
          gameState = E.cloneState(decoded);
          humanSide = decoded.turn;
          return true;
        }
      }
    }
    return false;
  }

  // Global defensive error escape hatch
  function showGlobalErrorBanner() {
    const banner = $('errorBanner');
    if (banner) banner.hidden = false;
  }
  window.addEventListener('error', e => {
    if (e && e.target && e.target !== window && (e.target.tagName === 'IMG' || e.target.tagName === 'LINK')) return;
    if (e && typeof e.message === 'string' && /ResizeObserver loop/i.test(e.message)) return;
    showGlobalErrorBanner();
  });
  window.addEventListener('unhandledrejection', e => {
    const msg = e && e.reason ? String(e.reason.message || e.reason) : '';
    if (/ResizeObserver loop/i.test(msg)) return;
    showGlobalErrorBanner();
  });

  // Bootstrap
  const otherAppsLink = $('moreApps');
  if (otherAppsLink) otherAppsLink.setAttribute('href', 'https://peterkuo.github.io/webApps/');
  const savedTheme = safeGetStorage(THEME_KEY);
  if (['wood', 'sage', 'slate'].includes(savedTheme)) boardTheme = savedTheme;
  let savedBg = safeGetStorage(BG_KEY) || 'warm';
  let savedBgCustom = safeGetStorage(BG_CUSTOM_KEY) || '#f4f1e8';
  if (savedBg !== 'custom' && !Object.hasOwn(BG_PRESETS, savedBg)) savedBg = 'warm';
  if (!/^#[0-9a-f]{6}$/i.test(savedBgCustom)) savedBgCustom = '#f4f1e8';
  applyBgTheme(savedBg, savedBgCustom);
  for (const sw of document.querySelectorAll('.bg-swatch')) {
    sw.addEventListener('click', () => {
      savedBg = sw.dataset.bgTheme;
      safeSetStorage(BG_KEY, savedBg);
      applyBgTheme(savedBg, savedBgCustom);
    });
  }
  const bgPicker = $('bgColorPicker');
  if (bgPicker) {
    bgPicker.addEventListener('input', () => {
      savedBg = 'custom';
      savedBgCustom = bgPicker.value;
      safeSetStorage(BG_KEY, 'custom');
      safeSetStorage(BG_CUSTOM_KEY, savedBgCustom);
      applyBgTheme('custom', savedBgCustom);
    });
  }
  loadStateFromStorage();
  bindEvents();
  initLanguage();
  applyUrlParams();
  renderAll();
})();
