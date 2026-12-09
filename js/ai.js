// Smart AI bot controller for Dasgar.io
(function (root) {
  'use strict';

  const cfgModule =
    typeof module !== 'undefined' && module.exports
      ? require('./config')
      : root.DasgarConfig;

  const { CONFIG } = cfgModule;

  class BotBrain {
    constructor(playerId) {
      this.playerId = playerId;
      this.personality = Math.random(); // 0 = cautious, 1 = aggressive hunter
      this.targetX = Math.random() * CONFIG.WORLD_SIZE;
      this.targetY = Math.random() * CONFIG.WORLD_SIZE;
      this.wanderTimer = 0;
      this.decisionTimer = Math.random() * 0.15;
      this.splitCooldown = 1.5 + Math.random() * 2;
      this.ejectCooldown = 1 + Math.random() * 2;
    }

    update(dt, player, game) {
      const cells = player.cells;
      if (!cells || cells.length === 0) return;

      this.decisionTimer -= dt;
      this.wanderTimer -= dt;
      this.splitCooldown = Math.max(0, this.splitCooldown - dt);
      this.ejectCooldown = Math.max(0, this.ejectCooldown - dt);

      if (this.decisionTimer > 0) {
        player.targetX = this.targetX;
        player.targetY = this.targetY;
        return;
      }
      this.decisionTimer = 0.12 + Math.random() * 0.08;

      // Compute center of mass and largest/smallest cell
      let totalMass = 0;
      let cx = 0;
      let cy = 0;
      let largest = cells[0];
      let smallest = cells[0];
      for (let i = 0; i < cells.length; i++) {
        const c = cells[i];
        totalMass += c.mass;
        cx += c.x * c.mass;
        cy += c.y * c.mass;
        if (c.mass > largest.mass) largest = c;
        if (c.mass < smallest.mass) smallest = c;
      }
      cx /= totalMass;
      cy /= totalMass;

      const vision = Math.min(920, 380 + largest.radius * 4.5);

      // Steering forces
      let threatX = 0;
      let threatY = 0;
      let threatWeight = 0;

      let bestPrey = null;
      let bestPreyScore = -Infinity;

      // Inspect nearby cells
      const nearbyCells = game.cellGrid.query(cx, cy, vision);
      for (let i = 0; i < nearbyCells.length; i++) {
        const other = nearbyCells[i];
        if (other.ownerId === player.id) continue;
        if (player.team !== null && other.team === player.team) continue;

        const dx = other.x - cx;
        const dy = other.y - cy;
        const dist = Math.hypot(dx, dy) || 1;
        const surfaceDist = Math.max(1, dist - other.radius - largest.radius);

        // Is other a threat to any of our cells?
        if (other.mass >= smallest.mass * CONFIG.EAT_MASS_RATIO) {
          const danger = (other.mass / smallest.mass) / (surfaceDist + 45);
          if (surfaceDist < 340 + other.radius) {
            threatX -= (dx / dist) * danger * 900;
            threatY -= (dy / dist) * danger * 900;
            threatWeight += danger;
          }
        }

        // Is other appetizing prey for our largest cell?
        if (largest.mass >= other.mass * CONFIG.EAT_MASS_RATIO) {
          const score = (other.mass * (1.2 + this.personality * 0.8)) / (dist + 60);
          if (score > bestPreyScore) {
            bestPreyScore = score;
            bestPrey = { cell: other, dist };
          }
        }
      }

      // Avoid viruses if our largest cell would pop on them
      for (let i = 0; i < game.viruses.length; i++) {
        const v = game.viruses[i];
        if (largest.mass > v.mass * 1.12) {
          const dx = v.x - cx;
          const dy = v.y - cy;
          const dist = Math.hypot(dx, dy) || 1;
          const safeDist = largest.radius + v.radius + 90;
          if (dist < safeDist) {
            const push = (safeDist - dist) / safeDist;
            threatX -= (dx / dist) * push * 520;
            threatY -= (dy / dist) * push * 520;
            threatWeight += push * 1.4;
          }
        }
      }

      // Avoid Mother Cells when close
      for (let i = 0; i < game.motherCells.length; i++) {
        const m = game.motherCells[i];
        const dx = m.x - cx;
        const dy = m.y - cy;
        const dist = Math.hypot(dx, dy) || 1;
        const safeDist = largest.radius + m.radius + 80;
        if (dist < safeDist) {
          const push = (safeDist - dist) / safeDist;
          threatX -= (dx / dist) * push * 480;
          threatY -= (dy / dist) * push * 480;
          threatWeight += push * 1.2;
        }
      }

      // Gently steer away from arena corners/walls when fleeing
      const wallMargin = 220;
      if (cx < wallMargin) threatX += (wallMargin - cx) * 1.4;
      if (cx > game.worldSize - wallMargin) threatX -= (cx - (game.worldSize - wallMargin)) * 1.4;
      if (cy < wallMargin) threatY += (wallMargin - cy) * 1.4;
      if (cy > game.worldSize - wallMargin) threatY -= (cy - (game.worldSize - wallMargin)) * 1.4;

      // Priority 1: Flee from immediate danger
      if (threatWeight > 0.35) {
        const len = Math.hypot(threatX, threatY) || 1;
        this.targetX = Math.max(40, Math.min(game.worldSize - 40, cx + (threatX / len) * 420));
        this.targetY = Math.max(40, Math.min(game.worldSize - 40, cy + (threatY / len) * 420));
        player.targetX = this.targetX;
        player.targetY = this.targetY;
        return;
      }

      // Priority 2: Hunt tasty prey (and occasionally split-kill!)
      if (bestPrey && bestPreyScore > 0.08) {
        const target = bestPrey.cell;
        // Lead target slightly
        this.targetX = target.x + target.vx * 0.22;
        this.targetY = target.y + target.vy * 0.22;
        player.targetX = this.targetX;
        player.targetY = this.targetY;

        // Consider a tactical split-kill!
        const canSplitKill =
          this.splitCooldown <= 0 &&
          cells.length <= 4 &&
          largest.mass >= CONFIG.MIN_SPLIT_MASS * 2.2 &&
          largest.mass * 0.5 >= target.mass * CONFIG.EAT_MASS_RATIO &&
          target.mass >= 24 &&
          bestPrey.dist > largest.radius * 1.3 &&
          bestPrey.dist < largest.radius * 3.8 + 130 &&
          Math.random() < 0.22 + this.personality * 0.28;

        if (canSplitKill) {
          game.splitPlayer(player);
          this.splitCooldown = 3.5 + Math.random() * 4;
        }
        return;
      }

      // Priority 3: Grab nearby ejected mass or rich pellets
      let bestFood = null;
      let bestFoodScore = -Infinity;

      for (let i = 0; i < game.ejectedMass.length; i++) {
        const em = game.ejectedMass[i];
        const dist = Math.hypot(em.x - cx, em.y - cy);
        if (dist < vision) {
          const score = (em.mass * 4.2) / (dist + 30);
          if (score > bestFoodScore) {
            bestFoodScore = score;
            bestFood = em;
          }
        }
      }

      const nearbyPellets = game.pelletGrid.query(cx, cy, Math.min(vision, 460));
      for (let i = 0; i < nearbyPellets.length; i++) {
        const p = nearbyPellets[i];
        const dist = Math.hypot(p.x - cx, p.y - cy);
        const score = p.mass / (dist + 24);
        if (score > bestFoodScore) {
          bestFoodScore = score;
          bestFood = p;
        }
      }

      if (bestFood) {
        this.targetX = bestFood.x;
        this.targetY = bestFood.y;
      } else if (this.wanderTimer <= 0 || Math.hypot(this.targetX - cx, this.targetY - cy) < 120) {
        const pad = 350;
        this.targetX = pad + Math.random() * (game.worldSize - pad * 2);
        this.targetY = pad + Math.random() * (game.worldSize - pad * 2);
        this.wanderTimer = 3 + Math.random() * 4;
      }

      player.targetX = this.targetX;
      player.targetY = this.targetY;
    }
  }

  const exported = { BotBrain };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.DasgarAI = exported;
  }
})(typeof window !== 'undefined' ? window : globalThis);
