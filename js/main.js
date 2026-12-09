// Main UI controller, input handler, and animation loop for Dasgar.io
(function () {
  'use strict';

  const { CONFIG } = window.DasgarConfig;
  const { SoundManager } = window.DasgarSound;
  const { renderSkinPreview } = window.DasgarSkins;
  const { DasgarGame } = window.DasgarGameEngine;
  const { GameRenderer } = window.DasgarRenderer;

  const STORAGE_KEY = 'dasgar_io_prefs_v1';

  // Load saved preferences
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
    };
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaults;
      return { ...defaults, ...JSON.parse(raw) };
    } catch (_) {
      return defaults;
    }
  }

  function savePrefs(prefs) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch (_) {
      // ignore storage errors
    }
  }

  const prefs = loadPrefs();
  const sound = new SoundManager();
  sound.setEnabled(prefs.sound);

  // DOM Elements
  const canvas = document.getElementById('gameCanvas');
  const minimapCanvas = document.getElementById('minimapCanvas');
  const hud = document.getElementById('hud');
  const lobbyOverlay = document.getElementById('lobbyOverlay');
  const skinModal = document.getElementById('skinModal');
  const gameOverOverlay = document.getElementById('gameOverOverlay');

  const nicknameInput = document.getElementById('nicknameInput');
  const modePills = document.getElementById('modePills');
  const modeDescription = document.getElementById('modeDescription');
  const btnPlay = document.getElementById('btnPlay');
  const btnSpectate = document.getElementById('btnSpectate');
  const btnOpenSkins = document.getElementById('btnOpenSkins');
  const btnCloseSkins = document.getElementById('btnCloseSkins');
  const selectedSkinPreview = document.getElementById('selectedSkinPreview');
  const colorSwatches = document.getElementById('colorSwatches');
  const skinGrid = document.getElementById('skinGrid');

  const optDarkMode = document.getElementById('optDarkMode');
  const optSound = document.getElementById('optSound');
  const optShowMass = document.getElementById('optShowMass');
  const optShowNames = document.getElementById('optShowNames');
  const optShowSkins = document.getElementById('optShowSkins');
  const optWobble = document.getElementById('optWobble');

  const btnHudMenu = document.getElementById('btnHudMenu');
  const btnHudMute = document.getElementById('btnHudMute');
  const btnHudTheme = document.getElementById('btnHudTheme');
  const muteLabel = document.getElementById('muteLabel');
  const themeLabel = document.getElementById('themeLabel');
  const spectateBanner = document.getElementById('spectateBanner');
  const hudModeBadge = document.getElementById('hudModeBadge');
  const teamBar = document.getElementById('teamBar');
  const teamSeg0 = document.getElementById('teamSeg0');
  const teamSeg1 = document.getElementById('teamSeg1');
  const teamSeg2 = document.getElementById('teamSeg2');
  const leaderboardList = document.getElementById('leaderboardList');
  const scoreCard = document.getElementById('scoreCard');
  const hudMass = document.getElementById('hudMass');
  const hudRank = document.getElementById('hudRank');
  const hudCells = document.getElementById('hudCells');

  const mobileActions = document.getElementById('mobileActions');
  const btnMobileSplit = document.getElementById('btnMobileSplit');
  const btnMobileEject = document.getElementById('btnMobileEject');

  const killedByText = document.getElementById('killedByText');
  const statPeakMass = document.getElementById('statPeakMass');
  const statBestRank = document.getElementById('statBestRank');
  const statTime = document.getElementById('statTime');
  const statCellsEaten = document.getElementById('statCellsEaten');
  const btnPlayAgain = document.getElementById('btnPlayAgain');
  const btnBackToLobby = document.getElementById('btnBackToLobby');

  // Instantiate Engine & Renderer
  const game = new DasgarGame(sound);
  const renderer = new GameRenderer(canvas, minimapCanvas);

  // Sync settings to DOM & renderer
  function applyPrefs() {
    document.documentElement.setAttribute('data-theme', prefs.darkMode ? 'dark' : 'light');
    optDarkMode.checked = prefs.darkMode;
    optSound.checked = prefs.sound;
    optShowMass.checked = prefs.showMass;
    optShowNames.checked = prefs.showNames;
    optShowSkins.checked = prefs.showSkins;
    optWobble.checked = prefs.wobble;

    muteLabel.textContent = prefs.sound ? 'SFX: On' : 'SFX: Off';
    themeLabel.textContent = prefs.darkMode ? 'Dark' : 'Light';

    sound.setEnabled(prefs.sound);
    renderer.setSettings({
      darkMode: prefs.darkMode,
      showMass: prefs.showMass,
      showNames: prefs.showNames,
      showSkins: prefs.showSkins,
      wobble: prefs.wobble,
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

  // Build Skin & Color Picker
  function initSkinModal() {
    colorSwatches.innerHTML = '';
    CONFIG.CELL_PALETTE.forEach((pal) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'color-swatch' + (prefs.color === pal.fill ? ' active' : '');
      btn.style.background = pal.fill;
      btn.title = pal.fill;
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

  // Show/hide screens
  function showLobby() {
    lobbyOverlay.classList.remove('hidden');
    gameOverOverlay.classList.add('hidden');
    skinModal.classList.add('hidden');
    hud.classList.add('hidden');
    game.state = 'menu';
    nicknameInput.focus();
  }

  function startPlaying() {
    sound.init();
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

    lobbyOverlay.classList.add('hidden');
    gameOverOverlay.classList.add('hidden');
    skinModal.classList.add('hidden');
    hud.classList.remove('hidden');
    scoreCard.classList.remove('hidden');
    spectateBanner.classList.add('hidden');
  }

  function startSpectating() {
    sound.init();
    if (game.modeId !== prefs.mode) {
      game.resetWorld(prefs.mode);
    }
    game.startSpectate();
    lobbyOverlay.classList.add('hidden');
    gameOverOverlay.classList.add('hidden');
    hud.classList.remove('hidden');
    scoreCard.classList.add('hidden');
    spectateBanner.classList.remove('hidden');
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${m}:${rem < 10 ? '0' : ''}${rem}`;
  }

  game.onGameOver = (stats) => {
    killedByText.innerHTML = `Eliminated by <strong>${escapeHtml(stats.killedBy)}</strong>`;
    statPeakMass.textContent = Math.floor(stats.peakMass).toLocaleString();
    statBestRank.textContent = stats.highestRank < 999 ? `#${stats.highestRank}` : '—';
    statTime.textContent = formatTime(stats.timeSurvived);
    statCellsEaten.textContent = `${stats.cellsEaten}`;
    gameOverOverlay.classList.remove('hidden');
  };

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // Input state
  let pointerScreenX = window.innerWidth / 2;
  let pointerScreenY = window.innerHeight / 2;
  let pointerActive = false;
  let wKeyHeld = false;
  let ejectRepeatTimer = 0;

  window.addEventListener('resize', () => renderer.resize());

  canvas.addEventListener('mousemove', (e) => {
    pointerScreenX = e.clientX;
    pointerScreenY = e.clientY;
    pointerActive = true;
  });

  // Touch steering
  const isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  if (isTouchDevice) {
    mobileActions.classList.remove('hidden');
  }

  canvas.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length > 0) {
        pointerScreenX = e.touches[0].clientX;
        pointerScreenY = e.touches[0].clientY;
        pointerActive = true;
        mobileActions.classList.remove('hidden');
      }
    },
    { passive: true }
  );

  canvas.addEventListener(
    'touchmove',
    (e) => {
      if (e.touches.length > 0) {
        pointerScreenX = e.touches[0].clientX;
        pointerScreenY = e.touches[0].clientY;
        pointerActive = true;
      }
    },
    { passive: true }
  );

  btnMobileSplit.addEventListener('touchstart', (e) => {
    e.preventDefault();
    game.splitHuman();
  });
  btnMobileSplit.addEventListener('click', () => game.splitHuman());

  btnMobileEject.addEventListener('touchstart', (e) => {
    e.preventDefault();
    game.ejectHuman();
  });
  btnMobileEject.addEventListener('click', () => game.ejectHuman());

  // Keyboard controls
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

    if (e.code === 'Enter') {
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
      if (!e.repeat) {
        game.splitHuman();
      }
    } else if (e.code === 'KeyW') {
      e.preventDefault();
      if (!wKeyHeld) {
        wKeyHeld = true;
        game.ejectHuman();
        ejectRepeatTimer = 0.14;
      }
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'KeyW') {
      wKeyHeld = false;
    }
  });

  // UI Event Bindings
  btnPlay.addEventListener('click', startPlaying);
  btnPlayAgain.addEventListener('click', startPlaying);
  btnSpectate.addEventListener('click', startSpectating);
  btnBackToLobby.addEventListener('click', showLobby);
  btnHudMenu.addEventListener('click', showLobby);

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

  optDarkMode.addEventListener('change', () => {
    prefs.darkMode = optDarkMode.checked;
    applyPrefs();
  });
  optSound.addEventListener('change', () => {
    prefs.sound = optSound.checked;
    applyPrefs();
  });
  optShowMass.addEventListener('change', () => {
    prefs.showMass = optShowMass.checked;
    applyPrefs();
  });
  optShowNames.addEventListener('change', () => {
    prefs.showNames = optShowNames.checked;
    applyPrefs();
  });
  optShowSkins.addEventListener('change', () => {
    prefs.showSkins = optShowSkins.checked;
    applyPrefs();
  });
  optWobble.addEventListener('change', () => {
    prefs.wobble = optWobble.checked;
    applyPrefs();
  });

  btnHudMute.addEventListener('click', () => {
    prefs.sound = !prefs.sound;
    applyPrefs();
  });
  btnHudTheme.addEventListener('click', () => {
    prefs.darkMode = !prefs.darkMode;
    applyPrefs();
  });

  // HUD updater (throttled cleanly)
  let hudUiTimer = 0;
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

    const frag = document.createDocumentFragment();
    game.leaderboard.forEach((entry, idx) => {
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
    leaderboardList.innerHTML = '';
    leaderboardList.appendChild(frag);
  }

  // Initialize UI state
  nicknameInput.value = prefs.nickname || '';
  initSkinModal();
  selectMode(prefs.mode, true);
  applyPrefs();

  // Main Animation Loop
  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;

    // Continuous W eject when held
    if (wKeyHeld && game.state === 'playing') {
      ejectRepeatTimer -= dt;
      if (ejectRepeatTimer <= 0) {
        game.ejectHuman();
        ejectRepeatTimer = 0.12;
      }
    }

    // Update human aim target from cursor position
    if (game.state === 'playing' && pointerActive) {
      const worldPt = renderer.screenToWorld(pointerScreenX, pointerScreenY, game.camera);
      game.setHumanTarget(worldPt.x, worldPt.y);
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
