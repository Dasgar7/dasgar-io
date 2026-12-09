// Core Dasgar.io game simulation engine
(function (root) {
  'use strict';

  const cfgModule =
    typeof module !== 'undefined' && module.exports
      ? require('./config')
      : root.DasgarConfig;
  const entModule =
    typeof module !== 'undefined' && module.exports
      ? require('./entities')
      : root.DasgarEntities;
  const aiModule =
    typeof module !== 'undefined' && module.exports
      ? require('./ai')
      : root.DasgarAI;

  const { CONFIG, massToRadius, mergeDuration, darkenHex } = cfgModule;
  const {
    SpatialHashGrid,
    Pellet,
    EjectedMass,
    Virus,
    MotherCell,
    Cell,
    Particle,
    FloatingText,
    canCellEat,
  } = entModule;
  const { BotBrain } = aiModule;

  let nextPlayerId = 1;

  class DasgarGame {
    constructor(sound = null) {
      this.sound = sound;
      this.worldSize = CONFIG.WORLD_SIZE;
      this.modeId = 'ffa';
      this.mode = CONFIG.MODES.ffa;

      this.players = new Map();
      this.cells = [];
      this.pellets = [];
      this.ejectedMass = [];
      this.viruses = [];
      this.motherCells = [];
      this.particles = [];
      this.floatingTexts = [];

      this.pelletGrid = new SpatialHashGrid(180);
      this.cellGrid = new SpatialHashGrid(260);

      this.humanPlayerId = null;
      this.state = 'menu'; // 'menu' | 'playing' | 'spectating' | 'gameover'
      this.time = 0;

      // Camera state
      this.camera = {
        x: this.worldSize / 2,
        y: this.worldSize / 2,
        zoom: 0.72,
        targetZoom: 0.72,
        shake: 0,
      };

      // Leaderboard & team stats cache
      this.leaderboard = [];
      this.teamShares = [0.33, 0.33, 0.34];
      this.humanRank = null;
      this.hudTimer = 0;

      // Match statistics for human player
      this.stats = this._emptyStats();
      this.onGameOver = null;

      this.resetWorld('ffa');
    }

    _emptyStats() {
      return {
        startTime: 0,
        timeSurvived: 0,
        peakMass: 0,
        highestRank: 999,
        cellsEaten: 0,
        pelletsEaten: 0,
        splits: 0,
        killedBy: '',
      };
    }

    resetWorld(modeId = this.modeId) {
      this.modeId = CONFIG.MODES[modeId] ? modeId : 'ffa';
      this.mode = CONFIG.MODES[this.modeId];

      this.players.clear();
      this.cells = [];
      this.pellets = [];
      this.ejectedMass = [];
      this.viruses = [];
      this.motherCells = [];
      this.particles = [];
      this.floatingTexts = [];
      this.humanPlayerId = null;
      this.time = 0;
      this.leaderboard = [];
      this.humanRank = null;

      // Populate pellets
      for (let i = 0; i < this.mode.pelletCount; i++) {
        this.spawnPellet();
      }

      // Populate viruses
      for (let i = 0; i < this.mode.virusCount; i++) {
        this.spawnVirus();
      }

      // Populate mother cells (Experimental / Turbo)
      for (let i = 0; i < this.mode.motherCellCount; i++) {
        this.spawnMotherCell();
      }

      // Populate AI bots with varied starting mass so the arena feels alive immediately
      const usedNames = new Set();
      for (let i = 0; i < this.mode.botCount; i++) {
        const startMass =
          i < 3
            ? 140 + Math.random() * 220
            : i < 9
            ? 55 + Math.random() * 95
            : CONFIG.START_MASS + Math.random() * 35;
        this.spawnBot(usedNames, startMass);
      }

      this._rebuildGrids();
      this._updateLeaderboard();
    }

    _pickSafePosition(radius = 60, avoidViruses = true) {
      const margin = Math.max(120, radius + 40);
      let bestX = margin + Math.random() * (this.worldSize - margin * 2);
      let bestY = margin + Math.random() * (this.worldSize - margin * 2);
      let bestClearance = -Infinity;

      for (let attempt = 0; attempt < 16; attempt++) {
        const x = margin + Math.random() * (this.worldSize - margin * 2);
        const y = margin + Math.random() * (this.worldSize - margin * 2);
        let minClearance = Infinity;

        for (let i = 0; i < this.cells.length; i++) {
          const c = this.cells[i];
          const d = Math.hypot(c.x - x, c.y - y) - c.radius - radius;
          if (d < minClearance) minClearance = d;
        }
        if (avoidViruses) {
          for (let i = 0; i < this.viruses.length; i++) {
            const v = this.viruses[i];
            const d = Math.hypot(v.x - x, v.y - y) - v.radius - radius;
            if (d < minClearance) minClearance = d;
          }
        }
        for (let i = 0; i < this.motherCells.length; i++) {
          const m = this.motherCells[i];
          const d = Math.hypot(m.x - x, m.y - y) - m.radius - radius;
          if (d < minClearance) minClearance = d;
        }

        if (minClearance > 220) return { x, y };
        if (minClearance > bestClearance) {
          bestClearance = minClearance;
          bestX = x;
          bestY = y;
        }
      }
      return { x: bestX, y: bestY };
    }

    spawnPellet(x, y, vx = 0, vy = 0, mass = null) {
      const px = x !== undefined ? x : 25 + Math.random() * (this.worldSize - 50);
      const py = y !== undefined ? y : 25 + Math.random() * (this.worldSize - 50);
      const m =
        mass !== null
          ? mass
          : CONFIG.PELLET_MIN_MASS +
            Math.random() * (CONFIG.PELLET_MAX_MASS - CONFIG.PELLET_MIN_MASS);
      const color =
        CONFIG.PELLET_COLORS[Math.floor(Math.random() * CONFIG.PELLET_COLORS.length)];
      const pellet = new Pellet(px, py, m, color);
      pellet.vx = vx;
      pellet.vy = vy;
      this.pellets.push(pellet);
      return pellet;
    }

    spawnVirus(x, y) {
      const pos =
        x !== undefined && y !== undefined
          ? { x, y }
          : this._pickSafePosition(massToRadius(CONFIG.VIRUS_MASS), true);
      const v = new Virus(pos.x, pos.y, CONFIG.VIRUS_MASS);
      this.viruses.push(v);
      return v;
    }

    spawnMotherCell() {
      const pos = this._pickSafePosition(massToRadius(CONFIG.MOTHER_CELL_MASS) + 80, true);
      const mc = new MotherCell(pos.x, pos.y);
      this.motherCells.push(mc);
      return mc;
    }

    _pickColorForTeam(team) {
      if (team !== null && CONFIG.TEAM_COLORS[team]) {
        return CONFIG.TEAM_COLORS[team];
      }
      return CONFIG.CELL_PALETTE[Math.floor(Math.random() * CONFIG.CELL_PALETTE.length)];
    }

    _pickBalancedTeam() {
      if (this.modeId !== 'teams') return null;
      const counts = [0, 0, 0];
      for (const p of this.players.values()) {
        if (p.team !== null && p.cells.length > 0) {
          counts[p.team]++;
        }
      }
      let best = 0;
      if (counts[1] < counts[best]) best = 1;
      if (counts[2] < counts[best]) best = 2;
      return best;
    }

    spawnBot(usedNames = null, startMass = CONFIG.START_MASS) {
      const id = nextPlayerId++;
      let name = CONFIG.BOT_NAMES[Math.floor(Math.random() * CONFIG.BOT_NAMES.length)];
      if (usedNames) {
        for (let tries = 0; tries < 10 && usedNames.has(name); tries++) {
          name = CONFIG.BOT_NAMES[Math.floor(Math.random() * CONFIG.BOT_NAMES.length)];
        }
        usedNames.add(name);
      }

      const team = this._pickBalancedTeam();
      const palette = this._pickColorForTeam(team);
      const skinList = CONFIG.SKINS;
      const skin =
        this.modeId !== 'teams' && Math.random() < 0.45
          ? skinList[1 + Math.floor(Math.random() * (skinList.length - 1))].id
          : 'none';

      const pos = this._pickSafePosition(massToRadius(startMass), true);
      const cell = new Cell({
        ownerId: id,
        name,
        x: pos.x,
        y: pos.y,
        mass: startMass,
        color: palette.fill,
        strokeColor: palette.stroke,
        skin,
        team,
        isBot: true,
      });

      const player = {
        id,
        name,
        isBot: true,
        color: palette.fill,
        strokeColor: palette.stroke,
        skin,
        team,
        cells: [cell],
        targetX: pos.x,
        targetY: pos.y,
        brain: new BotBrain(id),
        respawnTimer: 0,
      };

      this.players.set(id, player);
      this.cells.push(cell);
      return player;
    }

    spawnHuman({ name = 'Dasgar', skin = 'dasgar', color = null } = {}) {
      // Remove previous human if any
      if (this.humanPlayerId !== null) {
        this._removePlayerCells(this.humanPlayerId);
        this.players.delete(this.humanPlayerId);
      }

      const id = nextPlayerId++;
      const cleanName = (name || '').trim().slice(0, 18) || 'Unnamed Blob';
      const team = this._pickBalancedTeam();
      const chosenPalette =
        team !== null
          ? CONFIG.TEAM_COLORS[team]
          : color
          ? { fill: color, stroke: darkenHex(color) }
          : CONFIG.CELL_PALETTE[Math.floor(Math.random() * CONFIG.CELL_PALETTE.length)];

      const pos = this._pickSafePosition(massToRadius(CONFIG.START_MASS) + 30, true);
      const cell = new Cell({
        ownerId: id,
        name: cleanName,
        x: pos.x,
        y: pos.y,
        mass: CONFIG.START_MASS,
        color: chosenPalette.fill,
        strokeColor: chosenPalette.stroke,
        skin: team !== null ? 'none' : skin || 'none',
        team,
        isBot: false,
      });

      const player = {
        id,
        name: cleanName,
        isBot: false,
        color: chosenPalette.fill,
        strokeColor: chosenPalette.stroke,
        skin: team !== null ? 'none' : skin || 'none',
        team,
        cells: [cell],
        targetX: pos.x + 120,
        targetY: pos.y,
        speedMul: 1,
        brain: null,
        respawnTimer: 0,
      };

      this.players.set(id, player);
      this.cells.push(cell);
      this.humanPlayerId = id;
      this.state = 'playing';

      this.camera.x = pos.x;
      this.camera.y = pos.y;
      this.camera.zoom = 1.05;
      this.camera.targetZoom = 1.05;

      this.stats = this._emptyStats();
      this.stats.startTime = this.time;
      this.stats.peakMass = CONFIG.START_MASS;
      return player;
    }

    startSpectate() {
      if (this.humanPlayerId !== null) {
        this._removePlayerCells(this.humanPlayerId);
        this.players.delete(this.humanPlayerId);
        this.humanPlayerId = null;
      }
      this.state = 'spectating';
    }

    getHumanPlayer() {
      if (this.humanPlayerId === null) return null;
      return this.players.get(this.humanPlayerId) || null;
    }

    getPlayerTotalMass(player) {
      if (!player || !player.cells) return 0;
      let total = 0;
      for (let i = 0; i < player.cells.length; i++) {
        total += player.cells[i].mass;
      }
      return total;
    }

    setHumanTarget(worldX, worldY) {
      const human = this.getHumanPlayer();
      if (!human) return;
      human.targetX = worldX;
      human.targetY = worldY;
      human.speedMul = 1;
    }

    // Joystick steering: direction vector (any length) + magnitude in [0, 1].
    // Points the target far away in that direction so every cell travels in parallel,
    // and scales speed by the joystick deflection (analog control like Agar.io mobile).
    setHumanDirection(dx, dy, magnitude = 1) {
      const human = this.getHumanPlayer();
      if (!human || human.cells.length === 0) return;
      const len = Math.hypot(dx, dy);
      const mag = Math.max(0, Math.min(1, magnitude));
      if (len < 1e-6 || mag <= 0) {
        human.speedMul = 0;
        return;
      }
      let cx = 0;
      let cy = 0;
      let total = 0;
      for (let i = 0; i < human.cells.length; i++) {
        const c = human.cells[i];
        cx += c.x * c.mass;
        cy += c.y * c.mass;
        total += c.mass;
      }
      cx /= total;
      cy /= total;
      const reach = 1400;
      human.targetX = cx + (dx / len) * reach;
      human.targetY = cy + (dy / len) * reach;
      human.speedMul = mag;
    }

    splitHuman() {
      const human = this.getHumanPlayer();
      if (!human || this.state !== 'playing') return false;
      const didSplit = this.splitPlayer(human);
      if (didSplit) {
        this.stats.splits++;
        if (this.sound) this.sound.playSplit();
      }
      return didSplit;
    }

    ejectHuman() {
      const human = this.getHumanPlayer();
      if (!human || this.state !== 'playing') return false;
      const didEject = this.ejectPlayerMass(human);
      if (didEject && this.sound) {
        this.sound.playEject();
      }
      return didEject;
    }

    splitPlayer(player) {
      if (!player || player.cells.length === 0) return false;
      const maxCells = CONFIG.MAX_CELLS_PER_PLAYER;
      if (player.cells.length >= maxCells) return false;

      // Sort largest first so biggest cells split first if approaching cap
      const eligible = player.cells
        .filter((c) => c.mass >= CONFIG.MIN_SPLIT_MASS)
        .sort((a, b) => b.mass - a.mass);

      let splitCount = 0;
      for (let i = 0; i < eligible.length; i++) {
        if (player.cells.length >= maxCells) break;
        const parent = eligible[i];
        const halfMass = parent.mass * 0.5;
        parent.setMass(halfMass);

        const dx = player.targetX - parent.x;
        const dy = player.targetY - parent.y;
        const dist = Math.hypot(dx, dy);
        const angle = dist > 1 ? Math.atan2(dy, dx) : Math.random() * Math.PI * 2;
        const dirX = Math.cos(angle);
        const dirY = Math.sin(angle);

        const mergeT = mergeDuration(halfMass, this.mode.mergeScale);
        parent.mergeTimer = Math.max(parent.mergeTimer, mergeT);
        parent.impulseWobble(5);

        const spawnOffset = parent.radius * 0.72;
        const child = new Cell({
          ownerId: player.id,
          name: player.name,
          x: Math.max(20, Math.min(this.worldSize - 20, parent.x + dirX * spawnOffset)),
          y: Math.max(20, Math.min(this.worldSize - 20, parent.y + dirY * spawnOffset)),
          mass: halfMass,
          color: player.color,
          strokeColor: player.strokeColor,
          skin: player.skin,
          team: player.team,
          isBot: player.isBot,
          boostVx: dirX * CONFIG.SPLIT_BOOST,
          boostVy: dirY * CONFIG.SPLIT_BOOST,
          mergeTimer: mergeT,
        });
        child.impulseWobble(7);

        player.cells.push(child);
        this.cells.push(child);
        splitCount++;
      }

      return splitCount > 0;
    }

    ejectPlayerMass(player) {
      if (!player || player.cells.length === 0) return false;
      let ejectedCount = 0;

      for (let i = 0; i < player.cells.length; i++) {
        const cell = player.cells[i];
        if (cell.mass < CONFIG.MIN_EJECT_MASS) continue;

        const dx = player.targetX - cell.x;
        const dy = player.targetY - cell.y;
        const dist = Math.hypot(dx, dy);
        const angle = dist > 1 ? Math.atan2(dy, dx) : Math.random() * Math.PI * 2;
        const jitter = (Math.random() - 0.5) * 0.08;
        const dirX = Math.cos(angle + jitter);
        const dirY = Math.sin(angle + jitter);

        cell.addMass(-CONFIG.EJECT_COST);
        cell.impulseWobble(3);

        const startX = cell.x + dirX * (cell.radius + 4);
        const startY = cell.y + dirY * (cell.radius + 4);
        const blob = new EjectedMass(
          startX,
          startY,
          dirX * CONFIG.EJECT_BOOST,
          dirY * CONFIG.EJECT_BOOST,
          cell.color,
          cell.strokeColor,
          player.id,
          player.team,
          CONFIG.EJECT_MASS
        );
        this.ejectedMass.push(blob);
        ejectedCount++;
      }

      return ejectedCount > 0;
    }

    _removePlayerCells(playerId) {
      const player = this.players.get(playerId);
      if (player) {
        player.cells = [];
      }
      this.cells = this.cells.filter((c) => c.ownerId !== playerId);
    }

    _spawnBurstParticles(x, y, color, count = 12, speed = 220) {
      if (this.particles.length > 260) return;
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = speed * (0.4 + Math.random() * 0.8);
        const size = 3 + Math.random() * 5;
        const life = 0.35 + Math.random() * 0.35;
        this.particles.push(new Particle(x, y, Math.cos(a) * s, Math.sin(a) * s, color, size, life));
      }
    }

    _popCellOnVirus(cell, virus) {
      const player = this.players.get(cell.ownerId);
      if (!player) return;

      // Consume the virus mass boost
      cell.addMass(virus.mass * 0.65);
      this._spawnBurstParticles(virus.x, virus.y, '#4ade80', 18, 280);

      if (player.id === this.humanPlayerId) {
        this.camera.shake = Math.min(18, this.camera.shake + 12);
        if (this.sound) this.sound.playVirusPop();
        this.floatingTexts.push(new FloatingText(cell.x, cell.y - cell.radius, 'POP!', '#4ade80', 22));
      }

      // Split into pieces up to MAX_CELLS_PER_PLAYER
      const availableSlots = CONFIG.MAX_CELLS_PER_PLAYER - player.cells.length;
      if (availableSlots <= 0) return;

      const maxPieces = Math.min(availableSlots, Math.min(8, Math.floor(cell.mass / 24)));
      if (maxPieces <= 0) return;

      const pieceMass = Math.max(18, (cell.mass * 0.62) / maxPieces);
      cell.setMass(Math.max(20, cell.mass - pieceMass * maxPieces));
      const mergeT = mergeDuration(pieceMass, this.mode.mergeScale);
      cell.mergeTimer = Math.max(cell.mergeTimer, mergeT);
      cell.impulseWobble(9);

      for (let i = 0; i < maxPieces; i++) {
        const angle = (i * Math.PI * 2) / maxPieces + (Math.random() - 0.5) * 0.35;
        const speed = 380 + Math.random() * 260;
        const child = new Cell({
          ownerId: player.id,
          name: player.name,
          x: Math.max(20, Math.min(this.worldSize - 20, cell.x + Math.cos(angle) * cell.radius * 0.55)),
          y: Math.max(20, Math.min(this.worldSize - 20, cell.y + Math.sin(angle) * cell.radius * 0.55)),
          mass: pieceMass,
          color: player.color,
          strokeColor: player.strokeColor,
          skin: player.skin,
          team: player.team,
          isBot: player.isBot,
          boostVx: Math.cos(angle) * speed,
          boostVy: Math.sin(angle) * speed,
          mergeTimer: mergeT,
        });
        child.impulseWobble(8);
        player.cells.push(child);
        this.cells.push(child);
      }
    }

    _rebuildGrids() {
      this.pelletGrid.clear();
      for (let i = 0; i < this.pellets.length; i++) {
        this.pelletGrid.insert(this.pellets[i]);
      }

      this.cellGrid.clear();
      for (let i = 0; i < this.cells.length; i++) {
        this.cellGrid.insert(this.cells[i]);
      }
    }

    update(dt) {
      const clampedDt = Math.min(dt, 0.05);
      this.time += clampedDt;

      // 1. Update spatial grids for AI perception
      this._rebuildGrids();

      // 2. Update AI decisions & respawn dead bots
      for (const player of this.players.values()) {
        if (!player.isBot) continue;
        if (player.cells.length === 0) {
          player.respawnTimer -= clampedDt;
          if (player.respawnTimer <= 0) {
            const pos = this._pickSafePosition(massToRadius(CONFIG.START_MASS), true);
            const cell = new Cell({
              ownerId: player.id,
              name: player.name,
              x: pos.x,
              y: pos.y,
              mass: CONFIG.START_MASS + Math.random() * 14,
              color: player.color,
              strokeColor: player.strokeColor,
              skin: player.skin,
              team: player.team,
              isBot: true,
            });
            player.cells = [cell];
            this.cells.push(cell);
          }
        } else if (player.brain) {
          player.brain.update(clampedDt, player, this);
        }
      }

      // 3. Move all cells
      for (let i = 0; i < this.cells.length; i++) {
        const cell = this.cells[i];
        const owner = this.players.get(cell.ownerId);
        if (!owner) continue;
        const speedMul = owner.speedMul === undefined ? 1 : owner.speedMul;
        cell.update(
          clampedDt,
          owner.targetX,
          owner.targetY,
          this.worldSize,
          this.mode.speedScale * speedMul,
          this.mode.decayScale
        );
      }

      // 4. Resolve sibling cell collisions & re-merging
      const deadCellIds = new Set();
      for (const player of this.players.values()) {
        const pCells = player.cells;
        if (pCells.length <= 1) continue;

        for (let i = 0; i < pCells.length; i++) {
          const a = pCells[i];
          if (deadCellIds.has(a.id)) continue;
          for (let j = i + 1; j < pCells.length; j++) {
            const b = pCells[j];
            if (deadCellIds.has(b.id)) continue;

            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const dist = Math.hypot(dx, dy) || 0.001;
            const minDist = a.radius + b.radius;

            const canMerge = a.mergeTimer <= 0 && b.mergeTimer <= 0;
            if (canMerge) {
              // Gentle attraction when close and ready to merge
              if (dist < minDist * 1.15) {
                const pull = 75 * clampedDt;
                const nx = dx / dist;
                const ny = dy / dist;
                a.x += nx * pull;
                a.y += ny * pull;
                b.x -= nx * pull;
                b.y -= ny * pull;
              }
              if (dist < Math.max(a.radius, b.radius) * 0.72) {
                const big = a.mass >= b.mass ? a : b;
                const small = big === a ? b : a;
                big.addMass(small.mass);
                big.impulseWobble(4);
                deadCellIds.add(small.id);
                if (player.id === this.humanPlayerId && this.sound) {
                  this.sound.playMerge();
                }
              }
            } else if (dist < minDist && a.age > 0.14 && b.age > 0.14) {
              // Push apart sibling cells that cannot merge yet
              const overlap = (minDist - dist) * CONFIG.SELF_PUSH_STRENGTH;
              const nx = dx / dist;
              const ny = dy / dist;
              const totalM = a.mass + b.mass;
              const aShare = b.mass / totalM;
              const bShare = a.mass / totalM;
              a.x -= nx * overlap * aShare;
              a.y -= ny * overlap * aShare;
              b.x += nx * overlap * bShare;
              b.y += ny * overlap * bShare;
            }
          }
        }
      }

      // 5. Update pellets, ejected mass, viruses, mother cells
      for (let i = 0; i < this.pellets.length; i++) {
        this.pellets[i].update(clampedDt, this.worldSize);
      }
      for (let i = 0; i < this.ejectedMass.length; i++) {
        this.ejectedMass[i].update(clampedDt, this.worldSize);
      }
      for (let i = 0; i < this.viruses.length; i++) {
        this.viruses[i].update(clampedDt, this.worldSize);
      }
      for (let i = 0; i < this.motherCells.length; i++) {
        const mc = this.motherCells[i];
        mc.update(clampedDt);
        if (mc.spawnTimer <= 0) {
          mc.spawnTimer = 0.24 + Math.random() * 0.28;
          if (this.pellets.length < this.mode.pelletCount + 180) {
            const a = Math.random() * Math.PI * 2;
            const sx = mc.x + Math.cos(a) * (mc.radius + 6);
            const sy = mc.y + Math.sin(a) * (mc.radius + 6);
            this.spawnPellet(sx, sy, Math.cos(a) * (240 + Math.random() * 140), Math.sin(a) * (240 + Math.random() * 140), 2.4);
          }
        }
      }

      // Rebuild grids after movement for accurate collision resolution
      this._rebuildGrids();

      // 6. Cells eating pellets
      const eatenPelletIds = new Set();
      for (let i = 0; i < this.cells.length; i++) {
        const cell = this.cells[i];
        if (deadCellIds.has(cell.id)) continue;
        const nearby = this.pelletGrid.query(cell.x, cell.y, cell.radius + 14);
        for (let j = 0; j < nearby.length; j++) {
          const p = nearby[j];
          if (eatenPelletIds.has(p.id)) continue;
          const dx = p.x - cell.x;
          const dy = p.y - cell.y;
          const eatDist = cell.radius + p.radius * 0.35;
          if (dx * dx + dy * dy <= eatDist * eatDist) {
            eatenPelletIds.add(p.id);
            cell.addMass(p.mass);
            if (cell.ownerId === this.humanPlayerId) {
              this.stats.pelletsEaten++;
              if (this.sound) this.sound.playPellet();
            }
          }
        }
      }
      if (eatenPelletIds.size > 0) {
        this.pellets = this.pellets.filter((p) => !eatenPelletIds.has(p.id));
      }

      // 7. Ejected mass eaten by cells OR feeding viruses
      const consumedEjectIds = new Set();
      const newViruses = [];
      for (let i = 0; i < this.ejectedMass.length; i++) {
        const em = this.ejectedMass[i];

        // Check virus feeding first
        let fedVirus = false;
        for (let vIdx = 0; vIdx < this.viruses.length; vIdx++) {
          const v = this.viruses[vIdx];
          const dist = Math.hypot(em.x - v.x, em.y - v.y);
          if (dist < v.radius + em.radius * 0.5) {
            consumedEjectIds.add(em.id);
            v.setMass(v.mass + CONFIG.VIRUS_FEED_GAIN);
            v.pulse = 1;
            const speed = Math.hypot(em.vx, em.vy);
            if (speed > 5) {
              v.lastFeedAngle = Math.atan2(em.vy, em.vx);
            } else {
              v.lastFeedAngle = Math.atan2(v.y - em.y, v.x - em.x);
            }

            if (v.mass >= CONFIG.VIRUS_MAX_MASS) {
              v.setMass(CONFIG.VIRUS_MASS);
              const shot = new Virus(
                v.x + Math.cos(v.lastFeedAngle) * (v.radius + 10),
                v.y + Math.sin(v.lastFeedAngle) * (v.radius + 10),
                CONFIG.VIRUS_MASS
              );
              shot.vx = Math.cos(v.lastFeedAngle) * CONFIG.VIRUS_SHOOT_SPEED;
              shot.vy = Math.sin(v.lastFeedAngle) * CONFIG.VIRUS_SHOOT_SPEED;
              newViruses.push(shot);
              this._spawnBurstParticles(v.x, v.y, '#4ade80', 10, 180);
            }
            fedVirus = true;
            break;
          }
        }
        if (fedVirus) continue;

        // Check cell eating ejected mass
        const nearbyCells = this.cellGrid.query(em.x, em.y, 140);
        for (let cIdx = 0; cIdx < nearbyCells.length; cIdx++) {
          const cell = nearbyCells[cIdx];
          if (deadCellIds.has(cell.id)) continue;
          // Prevent immediately re-eating your own freshly ejected mass
          if (cell.ownerId === em.ownerId && em.age < 0.35) continue;
          const dist = Math.hypot(em.x - cell.x, em.y - cell.y);
          if (dist < cell.radius - em.radius * 0.25 && cell.mass > em.mass * 1.1) {
            consumedEjectIds.add(em.id);
            cell.addMass(em.mass);
            cell.impulseWobble(2.5);
            if (cell.ownerId === this.humanPlayerId && this.sound) {
              this.sound.playPellet();
            }
            break;
          }
        }
      }
      if (consumedEjectIds.size > 0) {
        this.ejectedMass = this.ejectedMass.filter((em) => !consumedEjectIds.has(em.id));
      }
      for (let i = 0; i < newViruses.length; i++) {
        if (this.viruses.length < this.mode.virusCount + 16) {
          this.viruses.push(newViruses[i]);
        }
      }

      // 8. Cell vs Cell eating (and Teams mode teammate bump)
      let humanKillerName = '';
      for (let i = 0; i < this.cells.length; i++) {
        const a = this.cells[i];
        if (deadCellIds.has(a.id)) continue;
        const nearby = this.cellGrid.query(a.x, a.y, a.radius * 1.45);
        for (let j = 0; j < nearby.length; j++) {
          const b = nearby[j];
          if (a.id === b.id || deadCellIds.has(b.id)) continue;
          if (a.ownerId === b.ownerId) continue;

          // Teams mode gentle collision between teammates
          if (a.team !== null && a.team === b.team) {
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const dist = Math.hypot(dx, dy) || 0.001;
            const minDist = a.radius + b.radius;
            if (dist < minDist) {
              const push = (minDist - dist) * 0.25;
              const nx = dx / dist;
              const ny = dy / dist;
              a.x -= nx * push;
              a.y -= ny * push;
              b.x += nx * push;
              b.y += ny * push;
            }
            continue;
          }

          if (canCellEat(a, b)) {
            deadCellIds.add(b.id);
            a.addMass(b.mass);
            a.impulseWobble(5.5);
            this._spawnBurstParticles(b.x, b.y, b.color, 10, 210);

            if (a.ownerId === this.humanPlayerId) {
              this.stats.cellsEaten++;
              this.camera.shake = Math.min(10, this.camera.shake + 4);
              if (this.sound) this.sound.playEatCell(b.mass);
              if (b.mass >= 20) {
                this.floatingTexts.push(
                  new FloatingText(b.x, b.y, `+${Math.round(b.mass)}`, '#fde047', 17)
                );
              }
            }
            if (b.ownerId === this.humanPlayerId) {
              humanKillerName = a.name || 'Unnamed Blob';
            }
          }
        }
      }

      // 9. Cell vs Virus interactions
      const poppedVirusIds = new Set();
      for (let i = 0; i < this.cells.length; i++) {
        const cell = this.cells[i];
        if (deadCellIds.has(cell.id)) continue;
        for (let vIdx = 0; vIdx < this.viruses.length; vIdx++) {
          const v = this.viruses[vIdx];
          if (poppedVirusIds.has(v.id)) continue;
          if (cell.mass >= v.mass * 1.15) {
            const dist = Math.hypot(cell.x - v.x, cell.y - v.y);
            if (dist < cell.radius - v.radius * 0.25) {
              poppedVirusIds.add(v.id);
              this._popCellOnVirus(cell, v);
              break;
            }
          }
        }
      }
      if (poppedVirusIds.size > 0) {
        this.viruses = this.viruses.filter((v) => !poppedVirusIds.has(v.id));
      }

      // 10. Cell vs Mother Cell interactions (Experimental mode)
      for (let i = 0; i < this.cells.length; i++) {
        const cell = this.cells[i];
        if (deadCellIds.has(cell.id)) continue;
        for (let mIdx = 0; mIdx < this.motherCells.length; mIdx++) {
          const mc = this.motherCells[mIdx];
          const dist = Math.hypot(cell.x - mc.x, cell.y - mc.y);
          if (dist < Math.max(mc.radius, cell.radius) * 0.82) {
            if (cell.mass < mc.mass * 0.92) {
              // Mother cell absorbs small reckless blobs
              deadCellIds.add(cell.id);
              this._spawnBurstParticles(cell.x, cell.y, '#c2410c', 12, 200);
              if (cell.ownerId === this.humanPlayerId) {
                humanKillerName = 'Mother Cell';
              }
            } else {
              // Huge cells pop on mother cells too
              this._popCellOnVirus(cell, mc);
            }
            break;
          }
        }
      }

      // 11. Remove dead cells & handle player deaths
      if (deadCellIds.size > 0) {
        this.cells = this.cells.filter((c) => !deadCellIds.has(c.id));
        for (const player of this.players.values()) {
          if (player.cells.length === 0) continue;
          player.cells = player.cells.filter((c) => !deadCellIds.has(c.id));
          if (player.cells.length === 0) {
            if (player.isBot) {
              player.respawnTimer = 2.0 + Math.random() * 2.5;
            } else if (player.id === this.humanPlayerId && this.state === 'playing') {
              this.state = 'gameover';
              this.stats.timeSurvived = Math.max(0, this.time - this.stats.startTime);
              this.stats.killedBy = humanKillerName || 'Another Blob';
              if (this.sound) this.sound.playDeath();
              if (typeof this.onGameOver === 'function') {
                this.onGameOver({ ...this.stats });
              }
            }
          }
        }
      }

      // 12. Maintain pellet & virus populations
      let spawnsThisTick = 0;
      while (this.pellets.length < this.mode.pelletCount && spawnsThisTick < 12) {
        this.spawnPellet();
        spawnsThisTick++;
      }
      if (this.viruses.length < this.mode.virusCount && Math.random() < clampedDt * 0.8) {
        this.spawnVirus();
      }

      // 13. Update visual particles & floating text
      for (let i = this.particles.length - 1; i >= 0; i--) {
        this.particles[i].update(clampedDt);
        if (this.particles[i].life <= 0) this.particles.splice(i, 1);
      }
      for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
        this.floatingTexts[i].update(clampedDt);
        if (this.floatingTexts[i].life <= 0) this.floatingTexts.splice(i, 1);
      }

      // 14. Update human live stats & leaderboard periodically
      const human = this.getHumanPlayer();
      if (human && this.state === 'playing' && human.cells.length > 0) {
        const mass = this.getPlayerTotalMass(human);
        if (mass > this.stats.peakMass) this.stats.peakMass = mass;
        this.stats.timeSurvived = this.time - this.stats.startTime;
      }

      this.hudTimer -= clampedDt;
      if (this.hudTimer <= 0) {
        this.hudTimer = 0.25;
        this._updateLeaderboard();
        if (this.humanRank !== null && this.humanRank < this.stats.highestRank) {
          this.stats.highestRank = this.humanRank;
        }
      }

      // 15. Smooth camera tracking
      this._updateCamera(clampedDt);
    }

    _updateLeaderboard() {
      const entries = [];
      const teamTotals = [0, 0, 0];

      for (const player of this.players.values()) {
        if (player.cells.length === 0) continue;
        const mass = this.getPlayerTotalMass(player);
        entries.push({
          id: player.id,
          name: player.name,
          mass,
          isHuman: player.id === this.humanPlayerId,
          team: player.team,
        });
        if (player.team !== null && teamTotals[player.team] !== undefined) {
          teamTotals[player.team] += mass;
        }
      }

      entries.sort((a, b) => b.mass - a.mass);
      this.leaderboard = entries.slice(0, 10);

      this.humanRank = null;
      if (this.humanPlayerId !== null) {
        const idx = entries.findIndex((e) => e.id === this.humanPlayerId);
        if (idx !== -1) this.humanRank = idx + 1;
      }

      const sumTeams = teamTotals[0] + teamTotals[1] + teamTotals[2];
      if (sumTeams > 0) {
        this.teamShares = [
          teamTotals[0] / sumTeams,
          teamTotals[1] / sumTeams,
          teamTotals[2] / sumTeams,
        ];
      }
    }

    _updateCamera(dt) {
      let targetX = this.camera.x;
      let targetY = this.camera.y;
      let targetZoom = 0.65;

      const human = this.getHumanPlayer();
      let trackedPlayer = null;
      if (this.state === 'playing' && human && human.cells.length > 0) {
        trackedPlayer = human;
      } else if (this.leaderboard.length > 0) {
        // Spectate / Menu background tracks the #1 leader!
        const leader = this.players.get(this.leaderboard[0].id);
        if (leader && leader.cells.length > 0) {
          trackedPlayer = leader;
        }
      }

      if (trackedPlayer && trackedPlayer.cells.length > 0) {
        let totalMass = 0;
        let cx = 0;
        let cy = 0;
        let minX = Infinity;
        let maxX = -Infinity;
        let minY = Infinity;
        let maxY = -Infinity;

        for (let i = 0; i < trackedPlayer.cells.length; i++) {
          const c = trackedPlayer.cells[i];
          totalMass += c.mass;
          cx += c.x * c.mass;
          cy += c.y * c.mass;
          minX = Math.min(minX, c.x - c.radius);
          maxX = Math.max(maxX, c.x + c.radius);
          minY = Math.min(minY, c.y - c.radius);
          maxY = Math.max(maxY, c.y + c.radius);
        }

        targetX = cx / totalMass;
        targetY = cy / totalMass;

        const spread = Math.max(maxX - minX, maxY - minY);
        const massZoom = 1 / Math.pow(Math.max(totalMass, 22) / 26, 0.25);
        const spreadZoom = 520 / Math.max(240, spread * 1.45);
        targetZoom = Math.max(0.28, Math.min(1.12, Math.min(massZoom, spreadZoom)));
      }

      const smoothPos = Math.min(1, dt * 6.5);
      const smoothZoom = Math.min(1, dt * 3.2);
      this.camera.x += (targetX - this.camera.x) * smoothPos;
      this.camera.y += (targetY - this.camera.y) * smoothPos;
      this.camera.zoom += (targetZoom - this.camera.zoom) * smoothZoom;
      this.camera.targetZoom = targetZoom;

      if (this.camera.shake > 0) {
        this.camera.shake = Math.max(0, this.camera.shake - dt * 28);
      }
    }
  }

  const exported = { DasgarGame };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.DasgarGameEngine = exported;
  }
})(typeof window !== 'undefined' ? window : globalThis);
