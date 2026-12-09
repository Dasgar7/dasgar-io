// High-DPI Canvas Renderer for Dasgar.io
(function (root) {
  'use strict';

  const { CONFIG } = root.DasgarConfig;
  const { getSkinCanvas } = root.DasgarSkins;

  class GameRenderer {
    constructor(canvas, minimapCanvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.minimapCanvas = minimapCanvas;
      this.minimapCtx = minimapCanvas ? minimapCanvas.getContext('2d') : null;

      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);

      this.settings = {
        darkMode: true,
        showNames: true,
        showMass: true,
        showSkins: true,
        showGrid: true,
        wobble: true,
        hd: true,
        viewScale: 1,
      };

      this.resize();
    }

    setSettings(partial) {
      const hdChanged = partial.hd !== undefined && partial.hd !== this.settings.hd;
      Object.assign(this.settings, partial);
      if (hdChanged) this.resize();
    }

    resize() {
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      const nativeDpr = window.devicePixelRatio || 1;
      // HD renders up to 2x; low-graphics mode renders at 1x for smooth FPS on phones
      this.dpr = this.settings && this.settings.hd ? Math.min(nativeDpr, 2) : 1;
      this.canvas.width = Math.floor(this.width * this.dpr);
      this.canvas.height = Math.floor(this.height * this.dpr);
      this.canvas.style.width = `${this.width}px`;
      this.canvas.style.height = `${this.height}px`;
    }

    screenToWorld(sx, sy, camera) {
      const scale = camera.zoom * this._viewportScale();
      const wx = (sx - this.width / 2) / scale + camera.x;
      const wy = (sy - this.height / 2) / scale + camera.y;
      return { x: wx, y: wy };
    }

    // Area-based scale keeps the visible world roughly constant in both portrait and
    // landscape, so phones see a fair slice of the arena instead of a narrow strip.
    _viewportScale() {
      const area = this.width * this.height;
      return Math.max(0.42, Math.sqrt(area / (1360 * 820))) * (this.settings.viewScale || 1);
    }

    render(game) {
      const ctx = this.ctx;
      const cam = game.camera;
      const dark = this.settings.darkMode;

      ctx.save();
      ctx.scale(this.dpr, this.dpr);

      // Background
      ctx.fillStyle = dark ? '#0b1020' : '#f4f7fb';
      ctx.fillRect(0, 0, this.width, this.height);

      const scale = cam.zoom * this._viewportScale();
      const shakeX = cam.shake > 0.1 ? (Math.random() - 0.5) * cam.shake : 0;
      const shakeY = cam.shake > 0.1 ? (Math.random() - 0.5) * cam.shake : 0;

      // Visible world bounds for culling
      const halfW = this.width / (2 * scale) + 160;
      const halfH = this.height / (2 * scale) + 160;
      const minX = cam.x - halfW;
      const maxX = cam.x + halfW;
      const minY = cam.y - halfH;
      const maxY = cam.y + halfH;

      ctx.save();
      ctx.translate(this.width / 2 + shakeX, this.height / 2 + shakeY);
      ctx.scale(scale, scale);
      ctx.translate(-cam.x, -cam.y);

      // 1. Arena floor & grid
      this._drawArena(ctx, game.worldSize, minX, maxX, minY, maxY, dark);

      // 2. Pellets
      this._drawPellets(ctx, game.pellets, game.time, minX, maxX, minY, maxY);

      // 3. Ejected mass
      this._drawEjectedMass(ctx, game.ejectedMass, minX, maxX, minY, maxY);

      // 4. Particles (behind cells)
      this._drawParticles(ctx, game.particles);

      // 5. Sort cells & viruses by radius so smaller blobs can visually hide under viruses!
      const renderables = [];
      for (let i = 0; i < game.cells.length; i++) {
        const c = game.cells[i];
        if (c.x + c.renderRadius < minX || c.x - c.renderRadius > maxX || c.y + c.renderRadius < minY || c.y - c.renderRadius > maxY) {
          continue;
        }
        renderables.push({ type: 'cell', r: c.renderRadius, obj: c });
      }
      for (let i = 0; i < game.viruses.length; i++) {
        const v = game.viruses[i];
        if (v.x + v.radius + 16 < minX || v.x - v.radius - 16 > maxX || v.y + v.radius + 16 < minY || v.y - v.radius - 16 > maxY) {
          continue;
        }
        renderables.push({ type: 'virus', r: v.radius, obj: v });
      }
      for (let i = 0; i < game.motherCells.length; i++) {
        const mc = game.motherCells[i];
        if (mc.x + mc.radius + 16 < minX || mc.x - mc.radius - 16 > maxX || mc.y + mc.radius + 16 < minY || mc.y - mc.radius - 16 > maxY) {
          continue;
        }
        renderables.push({ type: 'mother', r: mc.radius, obj: mc });
      }

      renderables.sort((a, b) => a.r - b.r);

      for (let i = 0; i < renderables.length; i++) {
        const item = renderables[i];
        if (item.type === 'cell') {
          this._drawCell(ctx, item.obj, game.time, dark);
        } else if (item.type === 'virus') {
          this._drawVirus(ctx, item.obj, dark);
        } else {
          this._drawMotherCell(ctx, item.obj);
        }
      }

      // 6. Floating feedback texts
      this._drawFloatingTexts(ctx, game.floatingTexts);

      ctx.restore();
      ctx.restore();

      // 7. Minimap
      if (this.minimapCtx) {
        this._drawMinimap(game, dark);
      }
    }

    _drawArena(ctx, worldSize, minX, maxX, minY, maxY, dark) {
      // Slightly tinted outside void
      ctx.fillStyle = dark ? '#0f172a' : '#ffffff';
      ctx.fillRect(0, 0, worldSize, worldSize);

      if (this.settings.showGrid) {
        const step = CONFIG.GRID_STEP;
        const startX = Math.max(0, Math.floor(minX / step) * step);
        const endX = Math.min(worldSize, Math.ceil(maxX / step) * step);
        const startY = Math.max(0, Math.floor(minY / step) * step);
        const endY = Math.min(worldSize, Math.ceil(maxY / step) * step);

        ctx.beginPath();
        ctx.strokeStyle = dark ? 'rgba(148, 163, 184, 0.085)' : 'rgba(15, 23, 42, 0.075)';
        ctx.lineWidth = 1;

        for (let x = startX; x <= endX; x += step) {
          ctx.moveTo(x, Math.max(0, minY));
          ctx.lineTo(x, Math.min(worldSize, maxY));
        }
        for (let y = startY; y <= endY; y += step) {
          ctx.moveTo(Math.max(0, minX), y);
          ctx.lineTo(Math.min(worldSize, maxX), y);
        }
        ctx.stroke();
      }

      // Crisp arena border
      ctx.strokeStyle = dark ? 'rgba(99, 102, 241, 0.65)' : 'rgba(239, 68, 68, 0.55)';
      ctx.lineWidth = 8;
      ctx.strokeRect(0, 0, worldSize, worldSize);
    }

    _drawPellets(ctx, pellets, time, minX, maxX, minY, maxY) {
      for (let i = 0; i < pellets.length; i++) {
        const p = pellets[i];
        if (p.x < minX || p.x > maxX || p.y < minY || p.y > maxY) continue;
        const pulse = 1 + Math.sin(time * 3.4 + p.phase) * 0.08;
        const r = p.radius * pulse;

        ctx.fillStyle = p.color;
        ctx.beginPath();
        // Fast hexagonal/octagon-like or crisp circle
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    _drawEjectedMass(ctx, list, minX, maxX, minY, maxY) {
      for (let i = 0; i < list.length; i++) {
        const em = list[i];
        if (em.x + em.radius < minX || em.x - em.radius > maxX || em.y + em.radius < minY || em.y - em.radius > maxY) {
          continue;
        }
        ctx.beginPath();
        ctx.arc(em.x, em.y, em.radius, 0, Math.PI * 2);
        ctx.fillStyle = em.color;
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = em.strokeColor;
        ctx.stroke();
      }
    }

    _traceWobblyCellPath(ctx, cell, time) {
      const r = cell.renderRadius;
      if (!this.settings.wobble || r < 14) {
        ctx.beginPath();
        ctx.arc(cell.x, cell.y, r, 0, Math.PI * 2);
        return;
      }

      const n = cell.wobbleCount;
      const ptsX = new Float32Array(n);
      const ptsY = new Float32Array(n);
      const waveAmp = Math.min(2.6, r * 0.02);

      for (let i = 0; i < n; i++) {
        const angle = (i * Math.PI * 2) / n;
        const ambient =
          Math.sin(angle * 3 + time * 2.8 + cell.wobblePhase) * waveAmp * 0.65 +
          Math.cos(angle * 5 - time * 2.1 + cell.wobblePhase) * waveAmp * 0.35;
        const pr = Math.max(4, r + cell.wobbleOffsets[i] + ambient);
        ptsX[i] = cell.x + Math.cos(angle) * pr;
        ptsY[i] = cell.y + Math.sin(angle) * pr;
      }

      ctx.beginPath();
      const firstMidX = (ptsX[n - 1] + ptsX[0]) * 0.5;
      const firstMidY = (ptsY[n - 1] + ptsY[0]) * 0.5;
      ctx.moveTo(firstMidX, firstMidY);
      for (let i = 0; i < n; i++) {
        const next = (i + 1) % n;
        const midX = (ptsX[i] + ptsX[next]) * 0.5;
        const midY = (ptsY[i] + ptsY[next]) * 0.5;
        ctx.quadraticCurveTo(ptsX[i], ptsY[i], midX, midY);
      }
      ctx.closePath();
    }

    _drawCell(ctx, cell, time, dark) {
      const r = cell.renderRadius;

      ctx.save();
      this._traceWobblyCellPath(ctx, cell, time);

      // Subtle shadow for depth (skipped in low-graphics mode: shadowBlur is costly on mobile GPUs)
      if (this.settings.hd) {
        ctx.shadowColor = dark ? 'rgba(0, 0, 0, 0.45)' : 'rgba(15, 23, 42, 0.16)';
        ctx.shadowBlur = Math.min(18, r * 0.25);
      }

      const skinCanvas = this.settings.showSkins ? getSkinCanvas(cell.skin) : null;
      if (skinCanvas) {
        ctx.fillStyle = cell.color;
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.save();
        ctx.clip();
        ctx.drawImage(skinCanvas, cell.x - r * 1.08, cell.y - r * 1.08, r * 2.16, r * 2.16);
        ctx.restore();
      } else {
        ctx.fillStyle = cell.color;
        ctx.fill();
        ctx.shadowBlur = 0;

        // Soft top-left highlight for juicy glossy look
        const gloss = ctx.createRadialGradient(
          cell.x - r * 0.32,
          cell.y - r * 0.32,
          r * 0.05,
          cell.x,
          cell.y,
          r
        );
        gloss.addColorStop(0, 'rgba(255, 255, 255, 0.26)');
        gloss.addColorStop(0.55, 'rgba(255, 255, 255, 0.02)');
        gloss.addColorStop(1, 'rgba(0, 0, 0, 0.12)');
        ctx.fillStyle = gloss;
        ctx.fill();
      }

      // Crisp border
      const borderWidth = Math.max(2.5, Math.min(10, r * 0.085));
      ctx.lineWidth = borderWidth;
      ctx.strokeStyle = cell.strokeColor;
      ctx.stroke();
      ctx.restore();

      // Draw name & mass label
      if ((this.settings.showNames && cell.name) || this.settings.showMass) {
        const fontSize = Math.max(11, Math.min(r * 0.44, 52));
        if (fontSize >= 11) {
          ctx.save();
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.lineJoin = 'round';

          const drawName = Boolean(this.settings.showNames && cell.name);
          const drawMass = Boolean(this.settings.showMass && (r >= 28 || (!drawName && r >= 20)));
          const showBoth = drawName && drawMass;

          if (drawName) {
            ctx.font = `800 ${Math.round(fontSize)}px "Inter", system-ui, -apple-system, sans-serif`;
            ctx.lineWidth = Math.max(2.5, fontSize * 0.16);
            ctx.strokeStyle = 'rgba(0, 0, 0, 0.78)';
            ctx.fillStyle = '#ffffff';
            const ny = showBoth ? cell.y - fontSize * 0.34 : cell.y;
            ctx.strokeText(cell.name, cell.x, ny);
            ctx.fillText(cell.name, cell.x, ny);
          }

          if (drawMass) {
            const massFont = Math.max(10, Math.round(fontSize * 0.54));
            ctx.font = `700 ${massFont}px "Inter", system-ui, -apple-system, sans-serif`;
            ctx.lineWidth = Math.max(2, massFont * 0.18);
            ctx.strokeStyle = 'rgba(0, 0, 0, 0.72)';
            ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
            const my = showBoth ? cell.y + fontSize * 0.52 : cell.y;
            const massStr = `${Math.floor(cell.mass)}`;
            ctx.strokeText(massStr, cell.x, my);
            ctx.fillText(massStr, cell.x, my);
          }
          ctx.restore();
        }
      }
    }

    _drawVirus(ctx, virus, dark) {
      const spikes = 22;
      const scalePulse = 1 + virus.pulse * 0.12;
      const outerR = (virus.radius + 7) * scalePulse;
      const innerR = (virus.radius - 3) * scalePulse;

      ctx.save();
      ctx.translate(virus.x, virus.y);
      ctx.rotate(virus.rotation);

      ctx.beginPath();
      for (let i = 0; i < spikes * 2; i++) {
        const a = (i * Math.PI) / spikes;
        const rad = i % 2 === 0 ? outerR : innerR;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();

      ctx.fillStyle = dark ? 'rgba(34, 197, 94, 0.72)' : 'rgba(51, 224, 62, 0.78)';
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = dark ? '#15803d' : '#1fa82a';
      ctx.stroke();

      // Inner translucent ring
      ctx.beginPath();
      ctx.arc(0, 0, innerR * 0.72, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(187, 247, 208, 0.35)';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.restore();
    }

    _drawMotherCell(ctx, mc) {
      const spikes = 28;
      const outerR = mc.radius + 6;
      const innerR = mc.radius - 3;

      ctx.save();
      ctx.translate(mc.x, mc.y);
      ctx.rotate(mc.rotation);

      ctx.beginPath();
      for (let i = 0; i < spikes * 2; i++) {
        const a = (i * Math.PI) / spikes;
        const rad = i % 2 === 0 ? outerR : innerR;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();

      ctx.fillStyle = 'rgba(206, 99, 99, 0.85)';
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#991b1b';
      ctx.stroke();

      // Glowing core
      ctx.beginPath();
      ctx.arc(0, 0, innerR * 0.55, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(254, 202, 202, 0.32)';
      ctx.fill();

      ctx.restore();
    }

    _drawParticles(ctx, particles) {
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const alpha = Math.max(0, p.life / p.maxLife);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.4 + alpha * 0.6), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    _drawFloatingTexts(ctx, texts) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < texts.length; i++) {
        const t = texts[i];
        const alpha = Math.max(0, t.life / t.maxLife);
        ctx.globalAlpha = alpha;
        ctx.font = `800 ${t.size}px "Inter", system-ui, sans-serif`;
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.75)';
        ctx.fillStyle = t.color;
        ctx.strokeText(t.text, t.x, t.y);
        ctx.fillText(t.text, t.x, t.y);
      }
      ctx.restore();
    }

    _drawMinimap(game, dark) {
      const mCanvas = this.minimapCanvas;
      const ctx = this.minimapCtx;
      const w = mCanvas.width;
      const h = mCanvas.height;
      const scaleX = w / game.worldSize;
      const scaleY = h / game.worldSize;

      ctx.clearRect(0, 0, w, h);

      // Background
      ctx.fillStyle = dark ? 'rgba(15, 23, 42, 0.78)' : 'rgba(255, 255, 255, 0.85)';
      ctx.fillRect(0, 0, w, h);

      // Sector grid (5x5 like classic Agar.io)
      ctx.strokeStyle = dark ? 'rgba(148, 163, 184, 0.14)' : 'rgba(15, 23, 42, 0.1)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 5; i++) {
        ctx.beginPath();
        ctx.moveTo((w * i) / 5, 0);
        ctx.lineTo((w * i) / 5, h);
        ctx.moveTo(0, (h * i) / 5);
        ctx.lineTo(w, (h * i) / 5);
        ctx.stroke();
      }

      // Viruses as tiny green dots
      ctx.fillStyle = 'rgba(34, 197, 94, 0.55)';
      for (let i = 0; i < game.viruses.length; i++) {
        const v = game.viruses[i];
        ctx.beginPath();
        ctx.arc(v.x * scaleX, v.y * scaleY, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }

      // Mother cells as reddish dots
      ctx.fillStyle = '#ef4444';
      for (let i = 0; i < game.motherCells.length; i++) {
        const mc = game.motherCells[i];
        ctx.beginPath();
        ctx.arc(mc.x * scaleX, mc.y * scaleY, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Leader crown dot
      if (game.leaderboard.length > 0) {
        const leader = game.players.get(game.leaderboard[0].id);
        if (leader && leader.cells.length > 0 && leader.id !== game.humanPlayerId) {
          const lc = leader.cells[0];
          ctx.fillStyle = '#fbbf24';
          ctx.beginPath();
          ctx.arc(lc.x * scaleX, lc.y * scaleY, 3.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Human cells
      const human = game.getHumanPlayer();
      if (human && human.cells.length > 0) {
        for (let i = 0; i < human.cells.length; i++) {
          const c = human.cells[i];
          const r = Math.max(2.6, Math.min(7, c.radius * scaleX * 1.4));
          ctx.fillStyle = '#38bdf8';
          ctx.beginPath();
          ctx.arc(c.x * scaleX, c.y * scaleY, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
      } else {
        // Camera indicator in spectate mode
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(game.camera.x * scaleX, game.camera.y * scaleY, 4, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  root.DasgarRenderer = { GameRenderer };
})(window);
