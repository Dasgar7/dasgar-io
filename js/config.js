// Dasgar.io configuration, constants, palettes, and skin definitions
(function (root) {
  'use strict';

  const CONFIG = {
    WORLD_SIZE: 4600,
    GRID_STEP: 55,
    SPATIAL_CELL_SIZE: 220,

    // Cell physics
    START_MASS: 24,
    MIN_SPLIT_MASS: 35,
    MIN_EJECT_MASS: 34,
    EJECT_COST: 16,
    EJECT_MASS: 13,
    MAX_CELLS_PER_PLAYER: 16,
    EAT_MASS_RATIO: 1.18,
    EAT_OVERLAP_FACTOR: 0.38,
    MASS_RADIUS_SCALE: 24, // radius = sqrt(mass * scale)
    BASE_SPEED: 620,
    SPEED_EXPONENT: -0.36,
    MIN_SPEED: 78,
    MAX_SPEED: 370,
    MASS_DECAY_THRESHOLD: 110,
    MASS_DECAY_RATE: 0.0022, // fraction per second above threshold
    MERGE_BASE_SECONDS: 11,
    MERGE_MASS_FACTOR: 0.018,
    SPLIT_BOOST: 740,
    EJECT_BOOST: 780,
    BOOST_DECAY: 4.8,
    SELF_PUSH_STRENGTH: 0.55,

    // World entities
    PELLET_COUNT: 720,
    PELLET_MIN_MASS: 1.0,
    PELLET_MAX_MASS: 2.6,
    VIRUS_COUNT: 24,
    VIRUS_MASS: 100,
    VIRUS_MAX_MASS: 185,
    VIRUS_FEED_GAIN: 13,
    VIRUS_SHOOT_SPEED: 760,
    MOTHER_CELL_COUNT: 5,
    MOTHER_CELL_MASS: 145,
    BOT_COUNT: 24,

    // Modes overrides
    MODES: {
      ffa: {
        id: 'ffa',
        name: 'FFA',
        description: 'Classic Free-For-All — eat everyone and climb to #1.',
        pelletCount: 720,
        virusCount: 24,
        motherCellCount: 0,
        botCount: 24,
        mergeScale: 1.0,
        speedScale: 1.0,
        decayScale: 1.0,
      },
      teams: {
        id: 'teams',
        name: 'Teams',
        description: 'Red vs Green vs Blue — feed allies and dominate the arena.',
        pelletCount: 700,
        virusCount: 22,
        motherCellCount: 0,
        botCount: 27,
        mergeScale: 1.0,
        speedScale: 1.0,
        decayScale: 1.0,
      },
      experimental: {
        id: 'experimental',
        name: 'Experimental',
        description: 'Spawning Mother Cells spray pellets and eat careless blobs.',
        pelletCount: 620,
        virusCount: 18,
        motherCellCount: 6,
        botCount: 24,
        mergeScale: 0.95,
        speedScale: 1.04,
        decayScale: 1.0,
      },
      turbo: {
        id: 'turbo',
        name: 'Turbo',
        description: 'Fast movement, rapid merges, extra food, and high-octane splits.',
        pelletCount: 920,
        virusCount: 30,
        motherCellCount: 2,
        botCount: 26,
        mergeScale: 0.45,
        speedScale: 1.25,
        decayScale: 1.4,
      },
    },

    TEAM_COLORS: [
      { id: 0, name: 'Red', fill: '#ef4444', stroke: '#b91c1c' },
      { id: 1, name: 'Green', fill: '#22c55e', stroke: '#15803d' },
      { id: 2, name: 'Blue', fill: '#3b82f6', stroke: '#1d4ed8' },
    ],

    CELL_PALETTE: [
      { fill: '#ff4d6d', stroke: '#c9184a' },
      { fill: '#ff7b00', stroke: '#cc5803' },
      { fill: '#ffd166', stroke: '#d99b16' },
      { fill: '#06d6a0', stroke: '#049b73' },
      { fill: '#118ab2', stroke: '#0a5e7a' },
      { fill: '#4361ee', stroke: '#2c41b5' },
      { fill: '#9b5de5', stroke: '#6c34b5' },
      { fill: '#f15bb5', stroke: '#bd2b83' },
      { fill: '#00bbf9', stroke: '#0086b3' },
      { fill: '#8ac926', stroke: '#5d8c14' },
      { fill: '#ff595e', stroke: '#c93338' },
      { fill: '#2ec4b6', stroke: '#1c8c82' },
    ],

    PELLET_COLORS: [
      '#ff4d6d', '#ff7b00', '#ffbe0b', '#06d6a0', '#00bbf9',
      '#4361ee', '#9b5de5', '#f15bb5', '#8ac926', '#2ec4b6',
    ],

    SKINS: [
      { id: 'none', name: 'Classic' },
      { id: 'dasgar', name: 'Dasgar Crown' },
      { id: 'earth', name: 'Earth' },
      { id: 'mars', name: 'Mars' },
      { id: 'galaxy', name: 'Galaxy' },
      { id: 'yinyang', name: 'Yin-Yang' },
      { id: 'biohazard', name: 'Biohazard' },
      { id: 'target', name: 'Bullseye' },
      { id: 'neon', name: 'Neon Grid' },
      { id: 'lava', name: 'Magma' },
      { id: 'swirl', name: 'Hypno Swirl' },
      { id: 'checker', name: 'Checkered' },
      { id: 'smiley', name: 'Smiley' },
      { id: 'orb', name: 'Capture Orb' },
      { id: 'rainbow', name: 'Prismatic' },
      { id: 'shiba', name: 'Doge' },
    ],

    BOT_NAMES: [
      'DasgarBot', 'BlobKing', 'SplitLord', 'CellEater', 'MassHunter',
      'VirusBait', 'Mitochondria', 'AmoebaPro', 'OrbitX', 'Chompzilla',
      'TinyTerror', 'GigaBlob', 'SudoEat', 'PetriDish', 'Wobble',
      'NovaCell', 'ApexBlob', 'SnackTime', 'MicroWave', 'Nucleus',
      'SwallowAll', 'Quasar', 'HyperSplit', 'ZeroMercy', 'PixelPuff',
      'TurboGulp', 'Bloop', 'JellyBoss', 'Cosmos', 'Cytoplasm',
      'Fission', 'Osmosis', 'Bubblegum', 'Vortex', 'Kraken', 'KawaiiBlob',
    ],
  };

  function massToRadius(mass) {
    return Math.sqrt(Math.max(mass, 1) * CONFIG.MASS_RADIUS_SCALE);
  }

  function cellSpeed(mass, speedScale = 1) {
    const raw = CONFIG.BASE_SPEED * Math.pow(Math.max(mass, 10), CONFIG.SPEED_EXPONENT);
    return Math.max(CONFIG.MIN_SPEED, Math.min(CONFIG.MAX_SPEED, raw)) * speedScale;
  }

  function mergeDuration(mass, mergeScale = 1) {
    return (CONFIG.MERGE_BASE_SECONDS + mass * CONFIG.MERGE_MASS_FACTOR) * mergeScale;
  }

  function darkenHex(hex, factor = 0.76) {
    const clean = hex.replace('#', '');
    const num = parseInt(clean, 16);
    const r = Math.max(0, Math.floor(((num >> 16) & 255) * factor));
    const g = Math.max(0, Math.floor(((num >> 8) & 255) * factor));
    const b = Math.max(0, Math.floor((num & 255) * factor));
    return `rgb(${r}, ${g}, ${b})`;
  }

  const exported = {
    CONFIG,
    massToRadius,
    cellSpeed,
    mergeDuration,
    darkenHex,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.DasgarConfig = exported;
  }
})(typeof window !== 'undefined' ? window : globalThis);
