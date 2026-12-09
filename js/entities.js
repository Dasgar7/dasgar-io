// Core entities, physics helpers, and spatial hashing for Dasgar.io
(function (root) {
  'use strict';

  const cfgModule =
    typeof module !== 'undefined' && module.exports
      ? require('./config')
      : root.DasgarConfig;

  const { CONFIG, massToRadius, cellSpeed, darkenHex } = cfgModule;

  let nextId = 1;
  function uid() {
    return nextId++;
  }

  class SpatialHashGrid {
    constructor(cellSize = CONFIG.SPATIAL_CELL_SIZE) {
      this.cellSize = cellSize;
      this.buckets = new Map();
    }

    clear() {
      this.buckets.clear();
    }

    _key(cx, cy) {
      return `${cx},${cy}`;
    }

    insert(entity) {
      const r = entity.radius || 8;
      const minX = Math.floor((entity.x - r) / this.cellSize);
      const maxX = Math.floor((entity.x + r) / this.cellSize);
      const minY = Math.floor((entity.y - r) / this.cellSize);
      const maxY = Math.floor((entity.y + r) / this.cellSize);

      for (let cx = minX; cx <= maxX; cx++) {
        for (let cy = minY; cy <= maxY; cy++) {
          const k = this._key(cx, cy);
          let bucket = this.buckets.get(k);
          if (!bucket) {
            bucket = [];
            this.buckets.set(k, bucket);
          }
          bucket.push(entity);
        }
      }
    }

    query(x, y, range) {
      const minX = Math.floor((x - range) / this.cellSize);
      const maxX = Math.floor((x + range) / this.cellSize);
      const minY = Math.floor((y - range) / this.cellSize);
      const maxY = Math.floor((y + range) / this.cellSize);
      const seen = new Set();
      const result = [];

      for (let cx = minX; cx <= maxX; cx++) {
        for (let cy = minY; cy <= maxY; cy++) {
          const bucket = this.buckets.get(this._key(cx, cy));
          if (!bucket) continue;
          for (let i = 0; i < bucket.length; i++) {
            const item = bucket[i];
            if (!seen.has(item.id)) {
              seen.add(item.id);
              result.push(item);
            }
          }
        }
      }
      return result;
    }
  }

  class Pellet {
    constructor(x, y, mass, color) {
      this.id = uid();
      this.x = x;
      this.y = y;
      this.mass = mass;
      this.radius = massToRadius(mass) * 0.92;
      this.color = color;
      this.phase = Math.random() * Math.PI * 2;
      this.vx = 0;
      this.vy = 0;
    }

    update(dt, worldSize) {
      if (Math.abs(this.vx) > 0.5 || Math.abs(this.vy) > 0.5) {
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        const drag = Math.exp(-5.5 * dt);
        this.vx *= drag;
        this.vy *= drag;
        this.x = Math.max(12, Math.min(worldSize - 12, this.x));
        this.y = Math.max(12, Math.min(worldSize - 12, this.y));
      }
    }
  }

  class EjectedMass {
    constructor(x, y, vx, vy, color, strokeColor, ownerId, team = null, mass = CONFIG.EJECT_MASS) {
      this.id = uid();
      this.x = x;
      this.y = y;
      this.vx = vx;
      this.vy = vy;
      this.color = color;
      this.strokeColor = strokeColor || darkenHex(color);
      this.ownerId = ownerId;
      this.team = team;
      this.mass = mass;
      this.radius = massToRadius(mass);
      this.age = 0;
    }

    update(dt, worldSize) {
      this.age += dt;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      const drag = Math.exp(-CONFIG.BOOST_DECAY * dt);
      this.vx *= drag;
      this.vy *= drag;

      // Soft bounce off arena boundaries
      if (this.x < this.radius) {
        this.x = this.radius;
        this.vx = Math.abs(this.vx) * 0.5;
      } else if (this.x > worldSize - this.radius) {
        this.x = worldSize - this.radius;
        this.vx = -Math.abs(this.vx) * 0.5;
      }
      if (this.y < this.radius) {
        this.y = this.radius;
        this.vy = Math.abs(this.vy) * 0.5;
      } else if (this.y > worldSize - this.radius) {
        this.y = worldSize - this.radius;
        this.vy = -Math.abs(this.vy) * 0.5;
      }
    }
  }

  class Virus {
    constructor(x, y, mass = CONFIG.VIRUS_MASS) {
      this.id = uid();
      this.x = x;
      this.y = y;
      this.mass = mass;
      this.radius = massToRadius(mass);
      this.vx = 0;
      this.vy = 0;
      this.lastFeedAngle = 0;
      this.rotation = Math.random() * Math.PI * 2;
      this.pulse = 0;
    }

    setMass(mass) {
      this.mass = mass;
      this.radius = massToRadius(mass);
    }

    update(dt, worldSize) {
      this.rotation += dt * 0.22;
      if (this.pulse > 0) {
        this.pulse = Math.max(0, this.pulse - dt * 3.5);
      }
      if (Math.abs(this.vx) > 0.5 || Math.abs(this.vy) > 0.5) {
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        const drag = Math.exp(-4.2 * dt);
        this.vx *= drag;
        this.vy *= drag;

        const pad = this.radius + 10;
        if (this.x < pad) {
          this.x = pad;
          this.vx = Math.abs(this.vx) * 0.6;
        } else if (this.x > worldSize - pad) {
          this.x = worldSize - pad;
          this.vx = -Math.abs(this.vx) * 0.6;
        }
        if (this.y < pad) {
          this.y = pad;
          this.vy = Math.abs(this.vy) * 0.6;
        } else if (this.y > worldSize - pad) {
          this.y = worldSize - pad;
          this.vy = -Math.abs(this.vy) * 0.6;
        }
      }
    }
  }

  class MotherCell {
    constructor(x, y) {
      this.id = uid();
      this.x = x;
      this.y = y;
      this.mass = CONFIG.MOTHER_CELL_MASS;
      this.radius = massToRadius(this.mass);
      this.spawnTimer = 0.2 + Math.random() * 0.4;
      this.rotation = Math.random() * Math.PI * 2;
    }

    update(dt) {
      this.rotation -= dt * 0.3;
      this.spawnTimer -= dt;
    }
  }

  class Cell {
    constructor(opts) {
      this.id = uid();
      this.ownerId = opts.ownerId;
      this.name = opts.name || '';
      this.x = opts.x;
      this.y = opts.y;
      this.mass = opts.mass || CONFIG.START_MASS;
      this.radius = massToRadius(this.mass);
      this.renderRadius = this.radius;
      this.color = opts.color || '#4361ee';
      this.strokeColor = opts.strokeColor || darkenHex(this.color);
      this.skin = opts.skin || 'none';
      this.team = opts.team !== undefined ? opts.team : null;
      this.isBot = Boolean(opts.isBot);

      // Velocity / impulse
      this.vx = 0;
      this.vy = 0;
      this.boostVx = opts.boostVx || 0;
      this.boostVy = opts.boostVy || 0;

      // Merge timer (> 0 means cannot re-merge with sibling cells yet)
      this.mergeTimer = opts.mergeTimer || 0;
      this.age = 0;

      // Wobble vertices for organic jelly outline
      this.wobbleCount = 24;
      this.wobbleOffsets = new Float32Array(this.wobbleCount);
      this.wobbleVel = new Float32Array(this.wobbleCount);
      this.wobblePhase = Math.random() * Math.PI * 2;
    }

    setMass(mass) {
      this.mass = Math.max(10, mass);
      this.radius = massToRadius(this.mass);
    }

    addMass(delta) {
      this.setMass(this.mass + delta);
    }

    impulseWobble(amount = 4) {
      for (let i = 0; i < this.wobbleCount; i++) {
        this.wobbleVel[i] += (Math.random() - 0.5) * amount * 12;
      }
    }

    update(dt, targetX, targetY, worldSize, speedScale = 1, decayScale = 1) {
      this.age += dt;
      if (this.mergeTimer > 0) {
        this.mergeTimer = Math.max(0, this.mergeTimer - dt);
      }

      // Mass decay for large cells
      if (this.mass > CONFIG.MASS_DECAY_THRESHOLD) {
        const excess = this.mass - CONFIG.MASS_DECAY_THRESHOLD;
        const loss = excess * CONFIG.MASS_DECAY_RATE * decayScale * dt;
        this.setMass(this.mass - loss);
      }

      // Movement toward target
      const dx = targetX - this.x;
      const dy = targetY - this.y;
      const dist = Math.hypot(dx, dy);
      const maxSpeed = cellSpeed(this.mass, speedScale);

      if (dist > 1) {
        // Gentle ramp when cursor is right inside the cell
        const speedFactor = Math.min(1, dist / Math.max(35, this.radius * 0.75));
        const desiredVx = (dx / dist) * maxSpeed * speedFactor;
        const desiredVy = (dy / dist) * maxSpeed * speedFactor;
        const accel = Math.min(1, dt * 11);
        this.vx += (desiredVx - this.vx) * accel;
        this.vy += (desiredVy - this.vy) * accel;
      } else {
        this.vx *= Math.exp(-8 * dt);
        this.vy *= Math.exp(-8 * dt);
      }

      // Apply boost impulse (from splitting or virus explosion)
      const boostDrag = Math.exp(-CONFIG.BOOST_DECAY * dt);
      this.boostVx *= boostDrag;
      this.boostVy *= boostDrag;
      if (Math.hypot(this.boostVx, this.boostVy) < 1) {
        this.boostVx = 0;
        this.boostVy = 0;
      }

      this.x += (this.vx + this.boostVx) * dt;
      this.y += (this.vy + this.boostVy) * dt;

      // Clamp to arena boundaries
      const pad = Math.min(this.radius * 0.35, 36);
      if (this.x < pad) {
        this.x = pad;
        this.boostVx = Math.max(0, this.boostVx);
      } else if (this.x > worldSize - pad) {
        this.x = worldSize - pad;
        this.boostVx = Math.min(0, this.boostVx);
      }
      if (this.y < pad) {
        this.y = pad;
        this.boostVy = Math.max(0, this.boostVy);
      } else if (this.y > worldSize - pad) {
        this.y = worldSize - pad;
        this.boostVy = Math.min(0, this.boostVy);
      }

      // Smooth visual radius interpolation
      this.renderRadius += (this.radius - this.renderRadius) * Math.min(1, dt * 14);

      // Update jelly wobble spring simulation
      const stiffness = 36;
      const damping = 5.5;
      const n = this.wobbleCount;
      for (let i = 0; i < n; i++) {
        const prev = this.wobbleOffsets[(i - 1 + n) % n];
        const next = this.wobbleOffsets[(i + 1) % n];
        const cur = this.wobbleOffsets[i];
        const neighborAvg = (prev + next) * 0.5;
        const force = -stiffness * cur + 18 * (neighborAvg - cur);
        this.wobbleVel[i] += force * dt;
        this.wobbleVel[i] *= Math.exp(-damping * dt);
        this.wobbleOffsets[i] += this.wobbleVel[i] * dt;
        // Clamp extreme deformation
        const maxDef = this.radius * 0.14;
        if (this.wobbleOffsets[i] > maxDef) this.wobbleOffsets[i] = maxDef;
        if (this.wobbleOffsets[i] < -maxDef) this.wobbleOffsets[i] = -maxDef;
      }
    }
  }

  class Particle {
    constructor(x, y, vx, vy, color, size, life) {
      this.x = x;
      this.y = y;
      this.vx = vx;
      this.vy = vy;
      this.color = color;
      this.size = size;
      this.life = life;
      this.maxLife = life;
    }

    update(dt) {
      this.life -= dt;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      const drag = Math.exp(-4.5 * dt);
      this.vx *= drag;
      this.vy *= drag;
    }
  }

  class FloatingText {
    constructor(x, y, text, color = '#ffffff', size = 18) {
      this.x = x;
      this.y = y;
      this.text = text;
      this.color = color;
      this.size = size;
      this.life = 1.1;
      this.maxLife = 1.1;
    }

    update(dt) {
      this.life -= dt;
      this.y -= 34 * dt;
    }
  }

  function canCellEat(predator, prey) {
    if (predator.ownerId === prey.ownerId) return false;
    if (predator.team !== null && predator.team === prey.team) return false;
    if (predator.mass < prey.mass * CONFIG.EAT_MASS_RATIO) return false;
    const dist = Math.hypot(predator.x - prey.x, predator.y - prey.y);
    return dist < predator.radius - prey.radius * CONFIG.EAT_OVERLAP_FACTOR;
  }

  const exported = {
    SpatialHashGrid,
    Pellet,
    EjectedMass,
    Virus,
    MotherCell,
    Cell,
    Particle,
    FloatingText,
    canCellEat,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.DasgarEntities = exported;
  }
})(typeof window !== 'undefined' ? window : globalThis);
