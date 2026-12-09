// Main UI controller, input handler (mouse, keyboard, multi-touch), and animation loop for Dasgar.io
(function () {
  'use strict';

  const { CONFIG } = window.DasgarConfig;
  const { SoundManager } = window.DasgarSound;
  const { renderSkinPreview } = window.DasgarSkins;
  const { DasgarGame } = window.DasgarGameEngine;
  const { GameRenderer } = window.DasgarRenderer;

  const STORAGE_KEY = 'dasgar_io_prefs_v1';

  // ---------- Device detection ----------
  let isTouchDevice =
    (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0;
  const isIOS =
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isStandalone =
    (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
    (window.matchMedia && window.matchMedia('(display-mode: fullscreen)').matches) ||
    navigator.standalone === true;

  document.documentElement.classList.toggle('touch', isTouchDevice);

  function enableTouchMode() {
    if (isTouchDevice) return;
    isTouchDevice = true;
    document.documentElement.classList.add('touch');
    controlStyleRow.classList.remove('hidden');
    hapticsToggle.classList.remove('hidden');
    if (game.state === 'playing') {
      mobileActions.classList.remove('hidden');
      syncJoystickDock();
    }
  }

  // ---------- Preferences ----------
  function loadPrefs() {
    const defaults = {
      nickname: '',
      mode: 'ffa',
      skin: 'dasgar',
      color: CONFIG.CELL_PALETTE[5].fill,
      darkMode: true,
      sound: true,
      showMass: true,
      showNames: true,
      showSkins: true,
      wobble: true,
      hd: !isTouchDevice, // phones default to the faster renderer
      haptics: true,
      controlStyle: 'joystick',
      bestMass: 0,
      seenTouchTutorial: false,
    };
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaults;
      return { ...defaults, ...JSON.parse(raw) };
    } catch (_) {
      return defaults;
    }
  }

  function savePrefs(p) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
    } catch (_) {
      // ignore storage errors (private mode etc.)
    }
  }

  const prefs = loadPrefs();
  const sound = new SoundManager();
  sound.setEnabled(prefs.sound);

  // ---------- Haptics ----------
  function haptic(pattern) {
    if (!prefs.haptics || !isTouchDevice) return;
    if (navigator.vibrate) {
      try {
        navigator.vibrate(pattern);
      } catch (_) {
        // ignore
      }
    }
  }

  // Feedback bridge: the engine calls these hooks; we add sound + vibration.
  const feedback = {
    playPellet: () => sound.playPellet(),
    playEatCell: (mass) => {
      sound.playEatCell(mass);
      haptic(18);
    },
    playSplit: () => {
      sound.playSplit();
      haptic(12);
    },
    playEject: () => {
      sound.playEject();
      haptic(6);
    },
    playVirusPop: () => {
      sound.playVirusPop();
      haptic([30, 30, 40]);
    },
    playMerge: () => sound.playMerge(),
    playDeath: () => {
      sound.playDeath();
      haptic([60, 40, 120]);
    },
  };

  // ---------- DOM ----------
  const $ = (id) => document.getElementById(id);
  const canvas = $('gameCanvas');
  const minimapCanvas = $('minimapCanvas');
  const hud = $('hud');
  const lobbyOverlay = $('lobbyOverlay');
  const skinModal = $('skinModal');
  const gameOverOverlay = $('gameOverOverlay');

  const nicknameInput = $('nicknameInput');
  const modePills = $('modePills');
  const modeDescription = $('modeDescription');
  const btnPlay = $('btnPlay');
  const btnSpectate = $('btnSpectate');
  const btnOpenSkins = $('btnOpenSkins');
  const btnCloseSkins = $('btnCloseSkins');
  const selectedSkinPreview = $('selectedSkinPreview');
  const colorSwatches = $('colorSwatches');
  const skinGrid = $('skinGrid');
  const settingsPanel = $('settingsPanel');
  const controlStyleRow = $('controlStyleRow');
  const controlStyleEl = $('controlStyle');
  const hapticsToggle = $('hapticsToggle');
  const installRow = $('installRow');
  const btnInstall = $('btnInstall');
  const iosInstallHint = $('iosInstallHint');

  const optDarkMode = $('optDarkMode');
  const optSound = $('optSound');
  const optShowMass = $('optShowMass');
  const optShowNames = $('optShowNames');
  const optShowSkins = $('optShowSkins');
  const optWobble = $('optWobble');
  const optHd = $('optHd');
  const optHaptics = $('optHaptics');

  const btnHudMenu = $('btnHudMenu');
  const btnHudMute = $('btnHudMute');
  const btnHudTheme = $('btnHudTheme');
  const btnHudFullscreen = $('btnHudFullscreen');
  const muteLabel = $('muteLabel');
  const muteIcon = $('muteIcon');
  const themeLabel = $('themeLabel');
  const themeIcon = $('themeIcon');
  const spectateBanner = $('spectateBanner');
  const hudModeBadge = $('hudModeBadge');
  const teamBar = $('teamBar');
  const teamSeg0 = $('teamSeg0');
  const teamSeg1 = $('teamSeg1');
  const teamSeg2 = $('teamSeg2');
  const leaderboardCard = $('leaderboardCard');
  const leaderboardList = $('leaderboardList');
  const leaderboardMore = $('leaderboardMore');
  const scoreCard = $('scoreCard');
  const hudMass = $('hudMass');
  const hudRank = $('hudRank');
  const hudCells = $('hudCells');
  const touchToast = $('touchToast');

  const joystickEl = $('joystick');
  const joystickBase = joystickEl.querySelector('.joystick-base');
  const joystickKnob = $('joystickKnob');
  const mobileActions = $('mobileActions');
  const btnMobileSplit = $('btnMobileSplit');
  const btnMobileEject = $('btnMobileEject');

  const killedByText = $('killedByText');
  const statPeakMass = $('statPeakMass');
  const statBestRank = $('statBestRank');
  const statTime = $('statTime');
  const statCellsEaten = $('statCellsEaten');
  const statBest = $('statBest');
  const bestScoreText = $('bestScoreText');
  const btnPlayAgain = $('btnPlayAgain');
  const btnBackToLobby = $('btnBackToLobby');

  // ---------- Engine & Renderer ----------
  const game = new DasgarGame(feedback);
  const renderer = new GameRenderer(canvas, minimapCanvas);

  function applyPrefs() {
    document.documentElement.setAttribute('data-theme', prefs.darkMode ? 'dark' : 'light');
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) themeMeta.setAttribute('content', prefs.darkMode ? '#0b1020' : '#f4f7fb');

    optDarkMode.checked = prefs.darkMode;
    optSound.checked = prefs.sound;
    optShowMass.checked = prefs.showMass;
    optShowNames.checked = prefs.showNames;
    optShowSkins.checked = prefs.showSkins;
    optWobble.checked = prefs.wobble;
    optHd.checked = prefs.hd;
    optHaptics.checked = prefs.haptics;

    muteLabel.textContent = prefs.sound ? 'SFX: On' : 'SFX: Off';
    muteIcon.textContent = prefs.sound ? '🔊' : '🔇';
    themeLabel.textContent = prefs.darkMode ? 'Dark' : 'Light';
    themeIcon.textContent = prefs.darkMode ? '🌙' : '☀️';

    controlStyleEl.querySelectorAll('.seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.style === prefs.controlStyle);
    });

    sound.setEnabled(prefs.sound);
    renderer.setSettings({
      darkMode: prefs.darkMode,
      showMass: prefs.showMass,
      showNames: prefs.showNames,
      showSkins: prefs.showSkins,
      wobble: prefs.wobble,
      hd: prefs.hd,
      // Phones show a closer camera so blobs and text stay readable on small screens
      viewScale: isTouchDevice ? 1.35 : 1,
    });
    renderSkinPreview(selectedSkinPreview, prefs.skin, prefs.color);
    savePrefs(prefs);
  }

  function selectMode(modeId, rebuildWorld = true) {
    if (!CONFIG.MODES[modeId]) modeId = 'ffa';
    prefs.mode = modeId;
    const mode = CONFIG.MODES[modeId];
    modeDescription.textContent = mode.description;
    hudModeBadge.textContent = mode.name;

    modePills.querySelectorAll('.mode-pill').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.mode === modeId);
    });
    teamBar.classList.toggle('hidden', modeId !== 'teams');

    if (rebuildWorld && game.modeId !== modeId) {
      game.resetWorld(modeId);
    }
    savePrefs(prefs);
  }

  // ---------- Skin & Color Picker ----------
  function initSkinModal() {
    colorSwatches.innerHTML = '';
    CONFIG.CELL_PALETTE.forEach((pal) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'color-swatch' + (prefs.color === pal.fill ? ' active' : '');
      btn.style.background = pal.fill;
      btn.title = pal.fill;
      btn.setAttribute('aria-label', `Color ${pal.fill}`);
      btn.addEventListener('click', () => {
        prefs.color = pal.fill;
        prefs.skin = 'none';
        updateSkinSelectionUI();
        applyPrefs();
      });
      colorSwatches.appendChild(btn);
    });

    skinGrid.innerHTML = '';
    CONFIG.SKINS.forEach((sk) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'skin-option' + (prefs.skin === sk.id ? ' active' : '');
      btn.dataset.skin = sk.id;

      const c = document.createElement('canvas');
      c.width = 96;
      c.height = 96;
      renderSkinPreview(c, sk.id, prefs.color);

      const label = document.createElement('span');
      label.textContent = sk.name;

      btn.appendChild(c);
      btn.appendChild(label);
      btn.addEventListener('click', () => {
        prefs.skin = sk.id;
        updateSkinSelectionUI();
        applyPrefs();
        skinModal.classList.add('hidden');
      });
      skinGrid.appendChild(btn);
    });
  }

  function updateSkinSelectionUI() {
    colorSwatches.querySelectorAll('.color-swatch').forEach((el) => {
      el.classList.toggle('active', el.title === prefs.color);
    });
    skinGrid.querySelectorAll('.skin-option').forEach((el) => {
      el.classList.toggle('active', el.dataset.skin === prefs.skin);
      if (el.dataset.skin === 'none') {
        const cv = el.querySelector('canvas');
        if (cv) renderSkinPreview(cv, 'none', prefs.color);
      }
    });
  }

  // ---------- Fullscreen ----------
  const docEl = document.documentElement;
  const canFullscreen = Boolean(docEl.requestFullscreen || docEl.webkitRequestFullscreen);

  function isFullscreen() {
    return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
  }

  function toggleFullscreen() {
    try {
      if (isFullscreen()) {
        (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      } else {
        const req = docEl.requestFullscreen || docEl.webkitRequestFullscreen;
        const result = req.call(docEl, { navigationUI: 'hide' });
        if (result && result.catch) result.catch(() => {});
      }
    } catch (_) {
      // Fullscreen may be blocked; ignore
    }
  }

  if (canFullscreen && !isStandalone) {
    btnHudFullscreen.classList.remove('hidden');
  }

  function getJoystickDockPos() {
    const compact = window.innerHeight <= 500;
    const x = compact ? 92 : 98;
    const y = window.innerHeight - (compact ? 84 : 106);
    return { x, y };
  }

  function syncJoystickDock() {
    const shouldDock =
      game.state === 'playing' && isTouchDevice && prefs.controlStyle === 'joystick';
    if (!shouldDock) {
      joystickEl.classList.add('hidden');
      joystickEl.classList.remove('active');
      return;
    }
    if (!joy.active) {
      const dock = getJoystickDockPos();
      joy.baseX = dock.x;
      joy.baseY = dock.y;
      placeJoystick();
      joystickKnob.style.transform = 'translate(0px, 0px)';
      joystickEl.classList.remove('active');
    }
    joystickEl.classList.remove('hidden');
  }

  // ---------- Screens ----------
  function resetTouchState() {
    joy.active = false;
    joy.pointerId = null;
    joy.hasDir = false;
    joy.mag = 0;
    joystickEl.classList.remove('active');
    joystickKnob.style.transform = 'translate(0px, 0px)';
    joystickEl.classList.add('hidden');
    followPointerId = null;
    ejectHeldTouch = false;
    btnMobileEject.classList.remove('pressed');
    btnMobileSplit.classList.remove('pressed');
  }

  function showLobby() {
    lobbyOverlay.classList.remove('hidden');
    gameOverOverlay.classList.add('hidden');
    skinModal.classList.add('hidden');
    hud.classList.add('hidden');
    touchToast.classList.add('hidden');
    game.state = 'menu';
    resetTouchState();
    // Don't pop the on-screen keyboard on phones
    if (!isTouchDevice) nicknameInput.focus();
  }

  let toastTimer = null;
  function showTouchTutorial() {
    if (!isTouchDevice || prefs.seenTouchTutorial) return;
    touchToast.classList.remove('hidden', 'fade');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      touchToast.classList.add('fade');
      toastTimer = setTimeout(() => touchToast.classList.add('hidden'), 650);
    }, 3800);
  }

  function dismissTouchTutorial() {
    if (prefs.seenTouchTutorial || touchToast.classList.contains('hidden')) return;
    prefs.seenTouchTutorial = true;
    savePrefs(prefs);
    touchToast.classList.add('fade');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => touchToast.classList.add('hidden'), 650);
  }

  function startPlaying() {
    sound.init();
    nicknameInput.blur();
    prefs.nickname = nicknameInput.value.trim();
    savePrefs(prefs);

    if (game.modeId !== prefs.mode) {
      game.resetWorld(prefs.mode);
    }

    game.spawnHuman({
      name: prefs.nickname || 'Dasgar',
      skin: prefs.skin,
      color: prefs.color,
    });
    resetTouchState();

    lobbyOverlay.classList.add('hidden');
    gameOverOverlay.classList.add('hidden');
    skinModal.classList.add('hidden');
    hud.classList.remove('hidden');
    scoreCard.classList.remove('hidden');
    spectateBanner.classList.add('hidden');
    mobileActions.classList.toggle('hidden', !isTouchDevice);
    syncJoystickDock();
    showTouchTutorial();
  }

  function startSpectating() {
    sound.init();
    if (game.modeId !== prefs.mode) {
      game.resetWorld(prefs.mode);
    }
    game.startSpectate();
    resetTouchState();
    lobbyOverlay.classList.add('hidden');
    gameOverOverlay.classList.add('hidden');
    hud.classList.remove('hidden');
    scoreCard.classList.add('hidden');
    mobileActions.classList.add('hidden');
    spectateBanner.classList.remove('hidden');
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}:${rem < 10 ? '0' : ''}${rem}`;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  game.onGameOver = (stats) => {
    resetTouchState();
    const peak = Math.floor(stats.peakMass);
    const isNewBest = peak > (prefs.bestMass || 0);
    if (isNewBest) {
      prefs.bestMass = peak;
      savePrefs(prefs);
    }
    killedByText.innerHTML = `Eliminated by <strong>${escapeHtml(stats.killedBy)}</strong>`;
    statPeakMass.textContent = peak.toLocaleString();
    statBestRank.textContent = stats.highestRank < 999 ? `#${stats.highestRank}` : '—';
    statTime.textContent = formatTime(stats.timeSurvived);
    statCellsEaten.textContent = `${stats.cellsEaten}`;
    statBest.textContent = Math.floor(prefs.bestMass).toLocaleString();
    bestScoreText.classList.toggle('new-best', isNewBest);
    mobileActions.classList.add('hidden');
    gameOverOverlay.classList.remove('hidden');
  };

  // ---------- Input state ----------
  let pointerScreenX = window.innerWidth / 2;
  let pointerScreenY = window.innerHeight / 2;
  let pointerActive = false; // mouse or follow-finger has set a target
  let followPointerId = null;
  let ejectHeldKey = false;
  let ejectHeldTouch = false;
  let ejectRepeatTimer = 0;

  const JOY_RADIUS = 62;
  const JOY_DEADZONE = 0.12;
  const joy = {
    active: false,
    pointerId: null,
    baseX: 0,
    baseY: 0,
    dirX: 1,
    dirY: 0,
    mag: 0,
    hasDir: false,
  };

  function placeJoystick() {
    joystickEl.style.transform = `translate(${joy.baseX}px, ${joy.baseY}px)`;
  }

  function updateJoystick(x, y) {
    let dx = x - joy.baseX;
    let dy = y - joy.baseY;
    let dist = Math.hypot(dx, dy);

    // Floating base: if the thumb drags far past the rim, the base follows it
    const maxTravel = JOY_RADIUS * 1.35;
    if (dist > maxTravel) {
      const excess = dist - maxTravel;
      joy.baseX += (dx / dist) * excess;
      joy.baseY += (dy / dist) * excess;
      dx = x - joy.baseX;
      dy = y - joy.baseY;
      dist = Math.hypot(dx, dy);
      placeJoystick();
    }

    const clamped = Math.min(dist, JOY_RADIUS);
    const kx = dist > 0 ? (dx / dist) * clamped : 0;
    const ky = dist > 0 ? (dy / dist) * clamped : 0;
    joystickKnob.style.transform = `translate(${kx}px, ${ky}px)`;

    const rawMag = Math.min(1, dist / JOY_RADIUS);
    if (rawMag > JOY_DEADZONE) {
      joy.dirX = dx / dist;
      joy.dirY = dy / dist;
      // Re-map so speed ramps smoothly from the edge of the deadzone
      joy.mag = Math.min(1, (rawMag - JOY_DEADZONE) / (1 - JOY_DEADZONE) * 1.15);
      joy.hasDir = true;
      dismissTouchTutorial();
    } else {
      joy.mag = 0;
    }
  }

  window.addEventListener('resize', () => {
    renderer.resize();
    syncJoystickDock();
  });
  window.addEventListener('orientationchange', () =>
    setTimeout(() => {
      renderer.resize();
      syncJoystickDock();
    }, 120)
  );

  function startJoystickPointer(e, useCurrentDock) {
    if (joy.active) return; // one steering thumb at a time
    joy.active = true;
    joy.pointerId = e.pointerId;
    if (useCurrentDock) {
      const dock = getJoystickDockPos();
      joy.baseX = dock.x;
      joy.baseY = dock.y;
      placeJoystick();
      updateJoystick(e.clientX, e.clientY);
    } else {
      joy.baseX = e.clientX;
      joy.baseY = e.clientY;
      joy.mag = 0;
      placeJoystick();
      joystickKnob.style.transform = 'translate(0px, 0px)';
    }
    joystickEl.classList.remove('hidden');
    joystickEl.classList.add('active');
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch (_) {
      // ignore
    }
  }

  // Pressing directly on the docked joystick pad anchors from its center immediately
  joystickBase.addEventListener('pointerdown', (e) => {
    sound.init();
    e.preventDefault();
    e.stopPropagation();
    if (e.pointerType !== 'mouse') enableTouchMode();
    if (game.state !== 'playing') return;
    startJoystickPointer(e, true);
  });
  joystickBase.addEventListener('pointermove', (e) => {
    if (joy.active && e.pointerId === joy.pointerId) {
      updateJoystick(e.clientX, e.clientY);
    }
  });
  joystickBase.addEventListener('pointerup', endPointer);
  joystickBase.addEventListener('pointercancel', endPointer);

  // Pointer events unify mouse, touch, and pen with proper multi-touch ids
  canvas.addEventListener('pointerdown', (e) => {
    sound.init();
    if (e.pointerType === 'mouse') {
      pointerScreenX = e.clientX;
      pointerScreenY = e.clientY;
      pointerActive = true;
      joy.hasDir = false;
      return;
    }
    enableTouchMode();
    e.preventDefault();
    if (game.state !== 'playing') return;

    if (prefs.controlStyle === 'joystick') {
      startJoystickPointer(e, false);
    } else if (followPointerId === null) {
      followPointerId = e.pointerId;
      pointerScreenX = e.clientX;
      pointerScreenY = e.clientY;
      pointerActive = true;
      joy.hasDir = false;
      dismissTouchTutorial();
      try {
        canvas.setPointerCapture(e.pointerId);
      } catch (_) {
        // ignore
      }
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') {
      pointerScreenX = e.clientX;
      pointerScreenY = e.clientY;
      pointerActive = true;
      joy.hasDir = false;
      return;
    }
    if (joy.active && e.pointerId === joy.pointerId) {
      updateJoystick(e.clientX, e.clientY);
    } else if (e.pointerId === followPointerId) {
      pointerScreenX = e.clientX;
      pointerScreenY = e.clientY;
    }
  });

  function endPointer(e) {
    if (joy.active && e.pointerId === joy.pointerId) {
      joy.active = false;
      joy.pointerId = null;
      joystickEl.classList.remove('active');
      syncJoystickDock();
      // Like Agar.io mobile, the blob keeps drifting in the last direction.
    }
    if (e.pointerId === followPointerId) {
      followPointerId = null;
    }
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);

  // Block iOS long-press magnifier / double-tap zoom / pinch on the game surface
  canvas.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
  canvas.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('contextmenu', (e) => {
    if (e.target === canvas || (e.target.closest && e.target.closest('.mobile-actions'))) e.preventDefault();
  });

  // ---------- Thumb buttons (multi-touch friendly) ----------
  function bindActionButton(btn, onPress, onRelease) {
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      sound.init();
      btn.classList.add('pressed');
      try {
        btn.setPointerCapture(e.pointerId);
      } catch (_) {
        // ignore
      }
      onPress();
    });
    const release = () => {
      btn.classList.remove('pressed');
      if (onRelease) onRelease();
    };
    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointercancel', release);
    btn.addEventListener('lostpointercapture', release);
  }

  bindActionButton(btnMobileSplit, () => {
    game.splitHuman();
    dismissTouchTutorial();
  });

  bindActionButton(
    btnMobileEject,
    () => {
      ejectHeldTouch = true;
      game.ejectHuman();
      ejectRepeatTimer = 0.16;
      dismissTouchTutorial();
    },
    () => {
      ejectHeldTouch = false;
    }
  );

  // ---------- Keyboard ----------
  window.addEventListener('keydown', (e) => {
    const typingInInput = document.activeElement === nicknameInput;

    if (e.code === 'Escape') {
      if (!skinModal.classList.contains('hidden')) {
        skinModal.classList.add('hidden');
      } else if (game.state === 'playing' || game.state === 'spectating' || game.state === 'gameover') {
        showLobby();
      }
      return;
    }

    if (e.code === 'Enter' || e.key === 'Enter') {
      if (!lobbyOverlay.classList.contains('hidden') && skinModal.classList.contains('hidden')) {
        startPlaying();
      } else if (!gameOverOverlay.classList.contains('hidden')) {
        startPlaying();
      }
      return;
    }

    if (typingInInput || game.state !== 'playing') return;

    if (e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat) game.splitHuman();
    } else if (e.code === 'KeyW') {
      e.preventDefault();
      if (!ejectHeldKey) {
        ejectHeldKey = true;
        game.ejectHuman();
        ejectRepeatTimer = 0.14;
      }
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'KeyW') ejectHeldKey = false;
  });

  // ---------- UI bindings ----------
  btnPlay.addEventListener('click', startPlaying);
  btnPlayAgain.addEventListener('click', startPlaying);
  btnSpectate.addEventListener('click', startSpectating);
  btnBackToLobby.addEventListener('click', showLobby);
  btnHudMenu.addEventListener('click', showLobby);
  btnHudFullscreen.addEventListener('click', toggleFullscreen);

  btnOpenSkins.addEventListener('click', () => {
    updateSkinSelectionUI();
    skinModal.classList.remove('hidden');
  });
  btnCloseSkins.addEventListener('click', () => skinModal.classList.add('hidden'));
  skinModal.addEventListener('click', (e) => {
    if (e.target === skinModal) skinModal.classList.add('hidden');
  });

  modePills.addEventListener('click', (e) => {
    const btn = e.target.closest('.mode-pill');
    if (!btn) return;
    selectMode(btn.dataset.mode, true);
  });

  controlStyleEl.addEventListener('click', (e) => {
    const btn = e.target.closest('.seg-btn');
    if (!btn) return;
    prefs.controlStyle = btn.dataset.style === 'follow' ? 'follow' : 'joystick';
    applyPrefs();
    syncJoystickDock();
  });

  const toggleBindings = [
    [optDarkMode, 'darkMode'],
    [optSound, 'sound'],
    [optShowMass, 'showMass'],
    [optShowNames, 'showNames'],
    [optShowSkins, 'showSkins'],
    [optWobble, 'wobble'],
    [optHd, 'hd'],
    [optHaptics, 'haptics'],
  ];
  toggleBindings.forEach(([el, key]) => {
    el.addEventListener('change', () => {
      prefs[key] = el.checked;
      applyPrefs();
      if (key === 'haptics' && el.checked) haptic(20);
    });
  });

  btnHudMute.addEventListener('click', () => {
    prefs.sound = !prefs.sound;
    applyPrefs();
  });
  btnHudTheme.addEventListener('click', () => {
    prefs.darkMode = !prefs.darkMode;
    applyPrefs();
  });

  let leaderboardExpanded = false;
  leaderboardCard.addEventListener('click', () => {
    if (!isTouchDevice) return;
    leaderboardExpanded = !leaderboardExpanded;
    updateHUD();
  });

  // ---------- PWA: install prompt + service worker ----------
  let deferredInstallPrompt = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    installRow.classList.remove('hidden');
  });
  btnInstall.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    try {
      await deferredInstallPrompt.userChoice;
    } catch (_) {
      // ignore
    }
    deferredInstallPrompt = null;
    installRow.classList.add('hidden');
  });
  window.addEventListener('appinstalled', () => installRow.classList.add('hidden'));

  if (isIOS && !isStandalone) {
    iosInstallHint.classList.remove('hidden');
  }

  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    });
  }

  // ---------- HUD ----------
  function updateHUD() {
    const human = game.getHumanPlayer();
    if (human && game.state === 'playing') {
      const mass = Math.floor(game.getPlayerTotalMass(human));
      hudMass.textContent = mass.toLocaleString();
      hudRank.textContent = game.humanRank ? `#${game.humanRank}` : '—';
      hudCells.textContent = `${human.cells.length}`;
    }

    if (game.modeId === 'teams') {
      teamSeg0.style.width = `${(game.teamShares[0] * 100).toFixed(1)}%`;
      teamSeg1.style.width = `${(game.teamShares[1] * 100).toFixed(1)}%`;
      teamSeg2.style.width = `${(game.teamShares[2] * 100).toFixed(1)}%`;
    }

    const limit = isTouchDevice && !leaderboardExpanded ? 5 : 10;
    const entries = game.leaderboard.slice(0, limit);
    const frag = document.createDocumentFragment();
    entries.forEach((entry, idx) => {
      const li = document.createElement('li');
      if (entry.isHuman) li.classList.add('is-human');
      if (idx === 0) li.classList.add('is-leader');

      const nameSpan = document.createElement('span');
      nameSpan.className = 'lb-name';
      nameSpan.textContent = `${idx + 1}. ${entry.name}`;

      const massSpan = document.createElement('span');
      massSpan.className = 'lb-mass';
      massSpan.textContent = Math.floor(entry.mass).toLocaleString();

      li.appendChild(nameSpan);
      li.appendChild(massSpan);
      frag.appendChild(li);
    });

    // On phones, always show your own rank even if you're outside the top 5
    if (limit < 10 && game.humanRank && game.humanRank > limit && human) {
      const li = document.createElement('li');
      li.classList.add('is-human');
      const nameSpan = document.createElement('span');
      nameSpan.className = 'lb-name';
      nameSpan.textContent = `${game.humanRank}. ${human.name}`;
      const massSpan = document.createElement('span');
      massSpan.className = 'lb-mass';
      massSpan.textContent = Math.floor(game.getPlayerTotalMass(human)).toLocaleString();
      li.appendChild(nameSpan);
      li.appendChild(massSpan);
      frag.appendChild(li);
    }

    leaderboardList.innerHTML = '';
    leaderboardList.appendChild(frag);
    leaderboardMore.textContent = leaderboardExpanded ? 'Tap to collapse' : 'Tap to expand';
  }

  // ---------- Init ----------
  nicknameInput.value = prefs.nickname || '';
  if (isTouchDevice) {
    settingsPanel.removeAttribute('open'); // keep the lobby compact on phones
  } else {
    controlStyleRow.classList.add('hidden');
    hapticsToggle.classList.add('hidden');
  }
  initSkinModal();
  selectMode(prefs.mode, true);
  applyPrefs();

  // ---------- Main loop ----------
  let hudUiTimer = 0;
  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    if (game.state === 'playing') {
      // Held eject (W key or touch button)
      if (ejectHeldKey || ejectHeldTouch) {
        ejectRepeatTimer -= dt;
        if (ejectRepeatTimer <= 0) {
          game.ejectHuman();
          ejectRepeatTimer = 0.12;
        }
      }

      if (joy.hasDir) {
        // Analog joystick steering; magnitude scales speed
        game.setHumanDirection(joy.dirX, joy.dirY, joy.mag);
      } else if (pointerActive) {
        const worldPt = renderer.screenToWorld(pointerScreenX, pointerScreenY, game.camera);
        game.setHumanTarget(worldPt.x, worldPt.y);
      }
    }

    game.update(dt);
    renderer.render(game);

    hudUiTimer -= dt;
    if (hudUiTimer <= 0) {
      hudUiTimer = 0.2;
      updateHUD();
    }

    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
})();
