// Procedural offscreen-cached vector skins for Dasgar.io
(function (root) {
  'use strict';

  const SKIN_SIZE = 256;
  const cache = new Map();

  function drawSkinToContext(ctx, skinId, size, baseColor) {
    const r = size / 2;
    ctx.save();
    ctx.translate(r, r);

    // Clip circle
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.clip();

    switch (skinId) {
      case 'dasgar': {
        const grad = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.1, 0, 0, r);
        grad.addColorStop(0, '#6366f1');
        grad.addColorStop(0.55, '#4338ca');
        grad.addColorStop(1, '#1e1b4b');
        ctx.fillStyle = grad;
        ctx.fillRect(-r, -r, size, size);

        // Subtle starburst
        ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
        for (let i = 0; i < 12; i++) {
          ctx.beginPath();
          ctx.moveTo(0, 0);
          const a1 = (i * Math.PI * 2) / 12;
          const a2 = a1 + Math.PI / 16;
          ctx.arc(0, 0, r, a1, a2);
          ctx.closePath();
          ctx.fill();
        }

        // Golden crown
        ctx.fillStyle = '#fbbf24';
        ctx.strokeStyle = '#92400e';
        ctx.lineWidth = r * 0.055;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(-r * 0.48, r * 0.25);
        ctx.lineTo(-r * 0.56, -r * 0.26);
        ctx.lineTo(-r * 0.22, -r * 0.02);
        ctx.lineTo(0, -r * 0.44);
        ctx.lineTo(r * 0.22, -r * 0.02);
        ctx.lineTo(r * 0.56, -r * 0.26);
        ctx.lineTo(r * 0.48, r * 0.25);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Crown jewels
        const jewels = [
          { x: 0, y: -r * 0.05, c: '#ef4444' },
          { x: -r * 0.28, y: r * 0.08, c: '#38bdf8' },
          { x: r * 0.28, y: r * 0.08, c: '#34d399' },
        ];
        jewels.forEach((j) => {
          ctx.beginPath();
          ctx.arc(j.x, j.y, r * 0.08, 0, Math.PI * 2);
          ctx.fillStyle = j.c;
          ctx.fill();
        });
        break;
      }

      case 'earth': {
        const ocean = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
        ocean.addColorStop(0, '#38bdf8');
        ocean.addColorStop(0.65, '#0284c7');
        ocean.addColorStop(1, '#075985');
        ctx.fillStyle = ocean;
        ctx.fillRect(-r, -r, size, size);

        // Continents
        ctx.fillStyle = '#22c55e';
        const blobs = [
          [-0.45, -0.35, 0.34, 0.22, -0.3],
          [-0.25, 0.22, 0.24, 0.34, 0.2],
          [0.32, -0.25, 0.36, 0.26, 0.15],
          [0.35, 0.32, 0.24, 0.18, -0.2],
          [0.05, -0.58, 0.22, 0.12, 0],
        ];
        blobs.forEach(([x, y, rx, ry, rot]) => {
          ctx.beginPath();
          ctx.ellipse(x * r, y * r, rx * r, ry * r, rot, 0, Math.PI * 2);
          ctx.fill();
        });

        // Soft cloud wisps
        ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
        ctx.beginPath();
        ctx.ellipse(-r * 0.15, -r * 0.1, r * 0.45, r * 0.11, -0.2, 0, Math.PI * 2);
        ctx.ellipse(r * 0.2, r * 0.45, r * 0.38, r * 0.09, 0.15, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'mars': {
        const marsGrad = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.1, 0, 0, r);
        marsGrad.addColorStop(0, '#fb923c');
        marsGrad.addColorStop(0.6, '#ea580c');
        marsGrad.addColorStop(1, '#9a3412');
        ctx.fillStyle = marsGrad;
        ctx.fillRect(-r, -r, size, size);

        const craters = [
          [-0.3, -0.2, 0.2],
          [0.35, 0.15, 0.25],
          [-0.1, 0.45, 0.14],
          [0.2, -0.45, 0.12],
          [-0.5, 0.25, 0.13],
        ];
        craters.forEach(([x, y, cr]) => {
          ctx.beginPath();
          ctx.arc(x * r, y * r, cr * r, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(124, 45, 18, 0.45)';
          ctx.fill();
          ctx.lineWidth = r * 0.03;
          ctx.strokeStyle = 'rgba(254, 215, 170, 0.25)';
          ctx.stroke();
        });
        break;
      }

      case 'galaxy': {
        const space = ctx.createRadialGradient(0, 0, r * 0.05, 0, 0, r);
        space.addColorStop(0, '#f0abfc');
        space.addColorStop(0.28, '#9333ea');
        space.addColorStop(0.65, '#1e1b4b');
        space.addColorStop(1, '#09090b');
        ctx.fillStyle = space;
        ctx.fillRect(-r, -r, size, size);

        // Spiral arms
        ctx.strokeStyle = 'rgba(192, 132, 252, 0.35)';
        ctx.lineWidth = r * 0.12;
        ctx.lineCap = 'round';
        for (let arm = 0; arm < 3; arm++) {
          ctx.beginPath();
          for (let t = 0; t < 3.4; t += 0.12) {
            const angle = t + (arm * Math.PI * 2) / 3;
            const dist = (t / 3.4) * r * 0.88;
            const px = Math.cos(angle) * dist;
            const py = Math.sin(angle) * dist;
            if (t === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();
        }

        // Stars
        for (let i = 0; i < 38; i++) {
          const a = i * 2.39996;
          const d = Math.sqrt(i / 38) * r * 0.92;
          ctx.fillStyle = i % 3 === 0 ? '#fde047' : '#ffffff';
          ctx.beginPath();
          ctx.arc(Math.cos(a) * d, Math.sin(a) * d, r * (0.015 + (i % 3) * 0.008), 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }

      case 'yinyang': {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(-r, -r, size, size);

        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(0, 0, r, -Math.PI / 2, Math.PI / 2);
        ctx.arc(0, r / 2, r / 2, Math.PI / 2, -Math.PI / 2, true);
        ctx.arc(0, -r / 2, r / 2, Math.PI / 2, -Math.PI / 2, false);
        ctx.fill();

        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(0, -r / 2, r * 0.16, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.arc(0, r / 2, r * 0.16, 0, Math.PI * 2);
        ctx.fill();
        break;
      }

      case 'biohazard': {
        ctx.fillStyle = '#facc15';
        ctx.fillRect(-r, -r, size, size);

        ctx.strokeStyle = '#18181b';
        ctx.lineWidth = r * 0.14;
        for (let i = 0; i < 3; i++) {
          const a = (i * Math.PI * 2) / 3 - Math.PI / 2;
          ctx.beginPath();
          ctx.arc(Math.cos(a) * r * 0.33, Math.sin(a) * r * 0.33, r * 0.32, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.22, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#18181b';
        ctx.lineWidth = r * 0.08;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.16, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }

      case 'target': {
        const rings = ['#ef4444', '#ffffff', '#ef4444', '#ffffff', '#ef4444'];
        rings.forEach((col, i) => {
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(0, 0, r * (1 - i * 0.2), 0, Math.PI * 2);
          ctx.fill();
        });
        break;
      }

      case 'neon': {
        ctx.fillStyle = '#090d16';
        ctx.fillRect(-r, -r, size, size);

        ctx.strokeStyle = '#22d3ee';
        ctx.lineWidth = r * 0.035;
        const step = r * 0.32;
        for (let p = -r; p <= r; p += step) {
          ctx.beginPath();
          ctx.moveTo(p, -r);
          ctx.lineTo(p, r);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(-r, p);
          ctx.lineTo(r, p);
          ctx.stroke();
        }

        ctx.strokeStyle = '#f472b6';
        ctx.lineWidth = r * 0.07;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.56, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }

      case 'lava': {
        const lava = ctx.createRadialGradient(0, 0, r * 0.05, 0, 0, r);
        lava.addColorStop(0, '#fef08a');
        lava.addColorStop(0.4, '#f97316');
        lava.addColorStop(0.8, '#b91c1c');
        lava.addColorStop(1, '#292524');
        ctx.fillStyle = lava;
        ctx.fillRect(-r, -r, size, size);

        // Dark basalt plates
        ctx.fillStyle = 'rgba(28, 25, 23, 0.72)';
        const plates = [
          [-0.45, -0.4, 0.35],
          [0.45, -0.35, 0.32],
          [-0.42, 0.42, 0.3],
          [0.44, 0.4, 0.34],
        ];
        plates.forEach(([x, y, pr]) => {
          ctx.beginPath();
          ctx.arc(x * r, y * r, pr * r, 0, Math.PI * 2);
          ctx.fill();
        });
        break;
      }

      case 'swirl': {
        ctx.fillStyle = '#1e1b4b';
        ctx.fillRect(-r, -r, size, size);
        const wedges = 12;
        for (let i = 0; i < wedges; i++) {
          ctx.fillStyle = i % 2 === 0 ? '#06b6d4' : '#ec4899';
          ctx.beginPath();
          ctx.moveTo(0, 0);
          for (let d = 0; d <= r; d += r * 0.08) {
            const a = (i * Math.PI * 2) / wedges + (d / r) * 2.6;
            ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d);
          }
          for (let d = r; d >= 0; d -= r * 0.08) {
            const a = ((i + 1) * Math.PI * 2) / wedges + (d / r) * 2.6;
            ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d);
          }
          ctx.closePath();
          ctx.fill();
        }
        break;
      }

      case 'checker': {
        const sq = size / 6;
        for (let row = 0; row < 6; row++) {
          for (let col = 0; col < 6; col++) {
            ctx.fillStyle = (row + col) % 2 === 0 ? '#18181b' : '#f8fafc';
            ctx.fillRect(-r + col * sq, -r + row * sq, sq + 1, sq + 1);
          }
        }
        break;
      }

      case 'smiley': {
        const grad = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.1, 0, 0, r);
        grad.addColorStop(0, '#fef08a');
        grad.addColorStop(0.7, '#facc15');
        grad.addColorStop(1, '#eab308');
        ctx.fillStyle = grad;
        ctx.fillRect(-r, -r, size, size);

        // Eyes
        ctx.fillStyle = '#1c1917';
        ctx.beginPath();
        ctx.ellipse(-r * 0.3, -r * 0.2, r * 0.11, r * 0.16, 0, 0, Math.PI * 2);
        ctx.ellipse(r * 0.3, -r * 0.2, r * 0.11, r * 0.16, 0, 0, Math.PI * 2);
        ctx.fill();

        // Eye shine
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(-r * 0.33, -r * 0.25, r * 0.04, 0, Math.PI * 2);
        ctx.arc(r * 0.27, -r * 0.25, r * 0.04, 0, Math.PI * 2);
        ctx.fill();

        // Rosy cheeks
        ctx.fillStyle = 'rgba(244, 63, 94, 0.35)';
        ctx.beginPath();
        ctx.ellipse(-r * 0.5, r * 0.08, r * 0.14, r * 0.08, 0, 0, Math.PI * 2);
        ctx.ellipse(r * 0.5, r * 0.08, r * 0.14, r * 0.08, 0, 0, Math.PI * 2);
        ctx.fill();

        // Smile
        ctx.strokeStyle = '#1c1917';
        ctx.lineWidth = r * 0.09;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, r * 0.05, r * 0.42, 0.2 * Math.PI, 0.8 * Math.PI);
        ctx.stroke();
        break;
      }

      case 'orb': {
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(-r, -r, size, r);
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(-r, 0, size, r);

        ctx.fillStyle = '#18181b';
        ctx.fillRect(-r, -r * 0.11, size, r * 0.22);

        ctx.beginPath();
        ctx.arc(0, 0, r * 0.32, 0, Math.PI * 2);
        ctx.fillStyle = '#18181b';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(0, 0, r * 0.2, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(0, 0, r * 0.1, 0, Math.PI * 2);
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = r * 0.04;
        ctx.stroke();
        break;
      }

      case 'rainbow': {
        const bands = ['#ef4444', '#f97316', '#facc15', '#22c55e', '#06b6d4', '#3b82f6', '#a855f7'];
        const bandH = size / bands.length;
        bands.forEach((col, i) => {
          ctx.fillStyle = col;
          ctx.fillRect(-r, -r + i * bandH, size, bandH + 2);
        });
        break;
      }

      case 'shiba': {
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(-r, -r, size, size);

        // Cream face mask
        ctx.fillStyle = '#fef3c7';
        ctx.beginPath();
        ctx.ellipse(0, r * 0.26, r * 0.68, r * 0.52, 0, 0, Math.PI * 2);
        ctx.fill();

        // Ears
        ctx.fillStyle = '#d97706';
        ctx.beginPath();
        ctx.moveTo(-r * 0.68, -r * 0.2);
        ctx.lineTo(-r * 0.54, -r * 0.78);
        ctx.lineTo(-r * 0.15, -r * 0.45);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(r * 0.68, -r * 0.2);
        ctx.lineTo(r * 0.54, -r * 0.78);
        ctx.lineTo(r * 0.15, -r * 0.45);
        ctx.closePath();
        ctx.fill();

        // Eyes
        ctx.fillStyle = '#1c1917';
        ctx.beginPath();
        ctx.arc(-r * 0.28, -r * 0.08, r * 0.1, 0, Math.PI * 2);
        ctx.arc(r * 0.28, -r * 0.08, r * 0.1, 0, Math.PI * 2);
        ctx.fill();

        // Eyebrows
        ctx.fillStyle = '#fef3c7';
        ctx.beginPath();
        ctx.arc(-r * 0.28, -r * 0.26, r * 0.07, 0, Math.PI * 2);
        ctx.arc(r * 0.28, -r * 0.26, r * 0.07, 0, Math.PI * 2);
        ctx.fill();

        // Nose
        ctx.fillStyle = '#1c1917';
        ctx.beginPath();
        ctx.ellipse(0, r * 0.14, r * 0.14, r * 0.09, 0, 0, Math.PI * 2);
        ctx.fill();

        // Mouth
        ctx.strokeStyle = '#1c1917';
        ctx.lineWidth = r * 0.055;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, r * 0.23);
        ctx.lineTo(0, r * 0.34);
        ctx.moveTo(-r * 0.18, r * 0.36);
        ctx.quadraticCurveTo(0, r * 0.46, r * 0.18, r * 0.36);
        ctx.stroke();
        break;
      }

      default: {
        ctx.fillStyle = baseColor || '#4361ee';
        ctx.fillRect(-r, -r, size, size);
      }
    }

    // Subtle specular highlight for depth
    const shine = ctx.createRadialGradient(-r * 0.32, -r * 0.32, r * 0.04, -r * 0.2, -r * 0.2, r * 0.85);
    shine.addColorStop(0, 'rgba(255,255,255,0.22)');
    shine.addColorStop(0.5, 'rgba(255,255,255,0.03)');
    shine.addColorStop(1, 'rgba(0,0,0,0.14)');
    ctx.fillStyle = shine;
    ctx.fillRect(-r, -r, size, size);

    ctx.restore();
  }

  function getSkinCanvas(skinId) {
    if (!skinId || skinId === 'none') return null;
    if (cache.has(skinId)) return cache.get(skinId);
    if (typeof document === 'undefined') return null;

    const canvas = document.createElement('canvas');
    canvas.width = SKIN_SIZE;
    canvas.height = SKIN_SIZE;
    const ctx = canvas.getContext('2d');
    drawSkinToContext(ctx, skinId, SKIN_SIZE);
    cache.set(skinId, canvas);
    return canvas;
  }

  function renderSkinPreview(canvas, skinId, baseColor) {
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawSkinToContext(ctx, skinId, canvas.width, baseColor);
  }

  const exported = {
    getSkinCanvas,
    renderSkinPreview,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exported;
  } else {
    root.DasgarSkins = exported;
  }
})(typeof window !== 'undefined' ? window : globalThis);
