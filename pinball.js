/* ==========================================================================
   가족 나눔 이벤트 - Game 7: pinball.js (v1.0 Neon Arcade Edition)
   - 일반 네온 아케이드 핀볼 (실시간 슬라이드 힘조절 스프링 플런저 발사)
   - 대형 LED 범퍼 + 금속 핀 + 듀얼 자동 플리퍼 + 스파크/충격파/화면진동
   - 설정된 선물 개수(4~30) + 꽝 전체 포켓 표시 (완료 번호는 강철 셔터 차단)
   ========================================================================== */
(function () {
  'use strict';

  const rand = () => (window.SecureUtil ? window.SecureUtil.random() : Math.random());
  const randInt = max => (window.SecureUtil ? window.SecureUtil.randomInt(max) : Math.floor(Math.random() * max));

  const BUMPER_PALETTE = [
    { main: '#f43f5e', glow: '#fb7185', rim: '#ffe4e6' },
    { main: '#06b6d4', glow: '#38bdf8', rim: '#cffafe' },
    { main: '#f59e0b', glow: '#fde047', rim: '#fef9c3' }
  ];

  let canvas = null;
  let ctx = null;
  let stageEl = null;
  let viewW = 340;
  let viewH = 440;
  let animId = null;
  let finishTimer = null;

  let chargeRatio = 0;
  let lastChargeSoundAt = 0;
  let comboCount = 0;
  let shakeAmt = 0;
  let jackpotFlash = 0;

  let bumpers = [];
  let pegs = [];
  let pockets = [];
  let sparks = [];
  let rings = [];
  let trail = [];
  let flippers = { leftAng: 0.42, rightAng: -0.42, leftKick: 0, rightKick: 0 };
  let ball = null;
  let board = null;

  function playPinballSFX(type, val = 1) {
    const sfx = window.SoundFX;
    if (!sfx || typeof sfx.withRunningContext !== 'function') return;
    sfx.withRunningContext((c, bus) => {
      const now = c.currentTime;
      if (type === 'charge') {
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = 'sawtooth';
        const f = 190 + val * 420;
        o.frequency.setValueAtTime(f, now);
        o.frequency.exponentialRampToValueAtTime(f * 1.18, now + 0.035);
        g.gain.setValueAtTime(0.11, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.042);
        o.connect(g); g.connect(bus);
        o.start(now); o.stop(now + 0.048);
      } else if (type === 'launch') {
        const o1 = c.createOscillator();
        const g1 = c.createGain();
        o1.type = 'triangle';
        o1.frequency.setValueAtTime(140, now);
        o1.frequency.exponentialRampToValueAtTime(520 + val * 260, now + 0.14);
        o1.frequency.exponentialRampToValueAtTime(190, now + 0.28);
        g1.gain.setValueAtTime(0.55, now);
        g1.gain.exponentialRampToValueAtTime(0.001, now + 0.30);
        o1.connect(g1); g1.connect(bus);
        o1.start(now); o1.stop(now + 0.32);
        const o2 = c.createOscillator();
        const g2 = c.createGain();
        o2.type = 'sine';
        o2.frequency.setValueAtTime(180, now);
        o2.frequency.exponentialRampToValueAtTime(48, now + 0.15);
        g2.gain.setValueAtTime(0.65, now);
        g2.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        o2.connect(g2); g2.connect(bus);
        o2.start(now); o2.stop(now + 0.20);
      } else if (type === 'bumper') {
        const punch = c.createOscillator();
        const pg = c.createGain();
        punch.type = 'sine';
        punch.frequency.setValueAtTime(220, now);
        punch.frequency.exponentialRampToValueAtTime(58, now + 0.09);
        pg.gain.setValueAtTime(0.58, now);
        pg.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        punch.connect(pg); pg.connect(bus);
        punch.start(now); punch.stop(now + 0.12);
        const mul = Math.min(1.65, 1 + (val % 8) * 0.08);
        [784, 1174.66, 1568].forEach((freq, idx) => {
          const o = c.createOscillator();
          const g = c.createGain();
          o.type = idx === 0 ? 'triangle' : 'sine';
          o.frequency.setValueAtTime(freq * mul, now + idx * 0.014);
          g.gain.setValueAtTime(idx === 0 ? 0.28 : 0.18, now + idx * 0.014);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.22 + idx * 0.03);
          o.connect(g); g.connect(bus);
          o.start(now + idx * 0.014); o.stop(now + 0.27);
        });
      } else if (type === 'peg') {
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = 'sine';
        const f = 1350 + rand() * 850;
        o.frequency.setValueAtTime(f, now);
        o.frequency.exponentialRampToValueAtTime(f * 0.86, now + 0.055);
        const vol = Math.max(0.12, Math.min(0.36, val * 0.3));
        g.gain.setValueAtTime(vol, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
        o.connect(g); g.connect(bus);
        o.start(now); o.stop(now + 0.07);
      } else if (type === 'flipper') {
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = 'square';
        o.frequency.setValueAtTime(340, now);
        o.frequency.exponentialRampToValueAtTime(95, now + 0.06);
        g.gain.setValueAtTime(0.32, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
        o.connect(g); g.connect(bus);
        o.start(now); o.stop(now + 0.08);
      } else if (type === 'shutter') {
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(620, now);
        o.frequency.exponentialRampToValueAtTime(280, now + 0.08);
        g.gain.setValueAtTime(0.26, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        o.connect(g); g.connect(bus);
        o.start(now); o.stop(now + 0.1);
      } else if (type === 'jackpot') {
        [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, idx) => {
          const t = now + idx * 0.065;
          const o = c.createOscillator();
          const g = c.createGain();
          o.type = 'triangle';
          o.frequency.setValueAtTime(f, t);
          g.gain.setValueAtTime(0.32, t);
          g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
          o.connect(g); g.connect(bus);
          o.start(t); o.stop(t + 0.35);
        });
      }
    });
  }

  function ensureDOM() {
    canvas = document.getElementById('pinballCanvas');
    stageEl = document.getElementById('pinballStage');
    if (canvas) ctx = canvas.getContext('2d');
    return !!(canvas && ctx && stageEl);
  }

  function resizeCanvas() {
    if (!ensureDOM()) return false;
    viewW = Math.max(260, stageEl.clientWidth);
    viewH = Math.max(320, stageEl.clientHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    canvas.width = Math.round(viewW * dpr);
    canvas.height = Math.round(viewH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return true;
  }

  function setBadge(text, done = false) {
    const el = document.getElementById('pinballStatusBadge');
    if (!el) return;
    el.textContent = text;
    el.classList.toggle('done', !!done);
  }

  function updatePowerUI(ratio) {
    const fill = document.getElementById('pinballPowerFill');
    const lbl = document.getElementById('pinballPowerLabel');
    const pct = Math.round(Math.max(0, Math.min(1, ratio)) * 100);
    if (fill) fill.style.width = pct + '%';
    if (lbl) lbl.textContent = pct > 0 ? '⚡ 발사 파워 ' + pct + '%' : '⚡ 슬라이드를 밀어 발사 파워 조절!';
  }

  function roundRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  function spawnBurst(x, y, color, count = 14) {
    for (let i = 0; i < count; i++) {
      if (sparks.length > 110) sparks.shift();
      const a = rand() * Math.PI * 2;
      const sp = 1.6 + rand() * 4.8;
      sparks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: 2 + rand() * 3, color, alpha: 1 });
    }
  }

  function spawnRing(x, y, color, maxR = 46) {
    if (rings.length > 16) rings.shift();
    rings.push({ x, y, r: 8, maxR, color, alpha: 0.95 });
  }

  function buildLayout(forceTargetIdx = -1) {
    const allSlots = (typeof state !== 'undefined' && Array.isArray(state.slots)) ? state.slots : [];
    let pickIndices = allSlots.map((_, idx) => idx);
    if (pickIndices.length > 20) {
      const active = pickIndices.filter(i => allSlots[i].type === 'kkwang' || !allSlots[i].won);
      const base = active.length >= 12 ? active : pickIndices;
      const shuf = window.SecureUtil ? window.SecureUtil.shuffle(base) : base.slice().sort(() => Math.random() - 0.5);
      if (forceTargetIdx >= 0) {
        const rest = shuf.filter(i => i !== forceTargetIdx).slice(0, 19);
        pickIndices = [forceTargetIdx].concat(rest).sort((a, b) => a - b);
      } else {
        pickIndices = shuf.slice(0, 20).sort((a, b) => a - b);
      }
    }
    const total = pickIndices.length;
    const laneW = 30, playLeft = 10, playRight = viewW - laneW - 12, playW = playRight - playLeft, topY = 38;
    const pocketRows = total <= 7 ? 1 : (total <= 14 ? 2 : 3);
    const pocketRowH = pocketRows <= 2 ? 42 : 34;
    const pocketAreaH = pocketRows * pocketRowH + 10;
    const pocketTopY = viewH - pocketAreaH - 6;
    const flipperY = pocketTopY - 22;
    board = { playLeft, playRight, playW, laneW, laneX: viewW - laneW * 0.5 - 6, topY, pocketTopY, pocketAreaH, flipperY };
    const cx = playLeft + playW * 0.5;
    const bSpan = Math.min(playW * 0.28, 138);
    const bY1 = topY + Math.max(54, (flipperY - topY) * 0.25);
    const bY2 = topY + Math.max(108, (flipperY - topY) * 0.45);
    const bR = Math.max(18, Math.min(36, playW * 0.082));
    bumpers = [
      { x: cx - bSpan, y: bY1, r: bR, hit: 0, pal: BUMPER_PALETTE[0], pts: 100 },
      { x: cx + bSpan, y: bY1, r: bR, hit: 0, pal: BUMPER_PALETTE[1], pts: 100 },
      { x: cx, y: bY2, r: bR * 1.08, hit: 0, pal: BUMPER_PALETTE[2], pts: 200 }
    ];
    pegs = [];
    const pegTop = bY2 + bR + 22, pegBot = flipperY - 26, pegRowCnt = pegBot - pegTop > 72 ? 3 : 2;
    for (let row = 0; row < pegRowCnt; row++) {
      const cols = row % 2 === 0 ? 5 : 4;
      const py = pegTop + (pegRowCnt > 1 ? (row / (pegRowCnt - 1)) * (pegBot - pegTop) : (pegBot - pegTop) * 0.5);
      const stepX = (playW - 36) / Math.max(1, cols - 1);
      const startX = playLeft + 18 + (row % 2 === 1 ? stepX * 0.14 : 0);
      const realStep = row % 2 === 1 ? (playW - 36 - stepX * 0.28) / Math.max(1, cols - 1) : stepX;
      for (let col = 0; col < cols; col++) pegs.push({ x: startX + col * realStep, y: py, r: 4.8, hit: 0 });
    }
    pockets = [];
    if (total > 0) {
      const cols = Math.ceil(total / pocketRows), cellW = (playW - 8) / cols;
      for (let i = 0; i < total; i++) {
        const sIdx = pickIndices[i], r = Math.floor(i / cols), c = i % cols;
        const px = playLeft + 4 + c * cellW, py = pocketTopY + 4 + r * pocketRowH;
        pockets.push({ slotIdx: sIdx, slot: allSlots[sIdx], x: px + 2, y: py + 2, w: cellW - 4, h: pocketRowH - 4, cx: px + cellW * 0.5, cy: py + pocketRowH * 0.5, hit: 0, wonGlow: 0 });
      }
    }
    ball = { x: board.laneX, y: viewH - 54, vx: 0, vy: 0, r: 9.5, phase: 'ready' };
  }

  function drawScene(nowMs) {
    if (!ctx || !board) return;
    const c = ctx;
    c.clearRect(0, 0, viewW, viewH);
    c.save();
    if (shakeAmt > 0.2) c.translate((rand() - 0.5) * shakeAmt, (rand() - 0.5) * shakeAmt);
    const bg = c.createLinearGradient(0, 0, 0, viewH);
    bg.addColorStop(0, '#0b1026');
    bg.addColorStop(0.55, '#131836');
    bg.addColorStop(1, '#090d1f');
    c.fillStyle = bg;
    c.fillRect(0, 0, viewW, viewH);
    c.strokeStyle = 'rgba(56, 189, 248, 0.06)';
    c.lineWidth = 1;
    for (let x = 20; x < viewW; x += 24) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, viewH); c.stroke(); }
    for (let y = 24; y < viewH; y += 24) { c.beginPath(); c.moveTo(0, y); c.lineTo(viewW, y); c.stroke(); }
    c.save();
    c.strokeStyle = '#38bdf8';
    c.shadowColor = '#38bdf8';
    c.shadowBlur = 10;
    c.lineWidth = 3;
    roundRect(c, 5, 5, viewW - 10, viewH - 10, 18);
    c.stroke();
    c.restore();
    c.strokeStyle = 'rgba(244, 63, 94, 0.85)';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(board.playRight + 4, 58);
    c.lineTo(board.playRight + 4, viewH - 8);
    c.stroke();
    c.strokeStyle = 'rgba(253, 224, 71, 0.55)';
    c.lineWidth = 2.5;
    c.beginPath();
    c.moveTo(board.playRight + 4, 58);
    c.quadraticCurveTo(board.playRight + 4, 14, viewW - 14, 14);
    c.stroke();
    const plungerRestY = viewH - 42;
    const plungerTopY = plungerRestY + chargeRatio * 34;
    const springBotY = viewH - 12;
    c.strokeStyle = chargeRatio > 0.65 ? '#f43f5e' : '#38bdf8';
    c.lineWidth = 2.4;
    c.beginPath();
    for (let i = 0; i <= 7; i++) {
      const sy = plungerTopY + 8 + ((springBotY - (plungerTopY + 8)) * (i / 7));
      const sx = board.laneX + (i % 2 === 0 ? -7 : 7);
      if (i === 0) c.moveTo(board.laneX, plungerTopY + 8);
      else c.lineTo(sx, sy);
    }
    c.stroke();
    roundRect(c, board.laneX - 10, plungerTopY, 20, 10, 3);
    c.fillStyle = chargeRatio > 0.7 ? '#f43f5e' : '#ffd54f';
    c.fill();
    bumpers.forEach(b => {
      const pulse = 1 + b.hit * 0.24;
      c.save();
      c.translate(b.x, b.y);
      c.scale(pulse, pulse);
      c.shadowColor = b.pal.glow;
      c.shadowBlur = 12 + b.hit * 24;
      const g = c.createRadialGradient(-4, -4, 3, 0, 0, b.r);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.42, b.pal.glow);
      g.addColorStop(1, b.pal.main);
      c.beginPath();
      c.arc(0, 0, b.r, 0, Math.PI * 2);
      c.fillStyle = g;
      c.fill();
      c.lineWidth = 3;
      c.strokeStyle = b.hit > 0.2 ? '#ffffff' : b.pal.rim;
      c.stroke();
      c.shadowBlur = 0;
      c.fillStyle = '#0f172a';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = '900 11px -apple-system, sans-serif';
      c.fillText('★', 0, 0.5);
      c.restore();
    });
    pegs.forEach(p => {
      c.save();
      c.beginPath();
      c.arc(p.x, p.y, p.r + p.hit * 2.5, 0, Math.PI * 2);
      c.fillStyle = p.hit > 0.15 ? '#fde047' : '#cbd5e1';
      if (p.hit > 0.15) { c.shadowColor = '#fde047'; c.shadowBlur = 12; }
      c.fill();
      c.lineWidth = 1.5;
      c.strokeStyle = '#38bdf8';
      c.stroke();
      c.restore();
    });
    const fLen = Math.min(54, board.playW * 0.22);
    const lfX = board.playLeft + 18;
    const rfX = board.playRight - 18;
    const fY = board.flipperY;
    function drawFlipper(px, py, ang, dir) {
      c.save();
      c.translate(px, py);
      c.rotate(ang);
      c.shadowColor = '#f43f5e';
      c.shadowBlur = 10;
      c.strokeStyle = '#fda4af';
      c.lineWidth = 9;
      c.lineCap = 'round';
      c.beginPath(); c.moveTo(0, 0); c.lineTo(dir * fLen, 0); c.stroke();
      c.strokeStyle = '#ffffff'; c.lineWidth = 3; c.stroke();
      c.beginPath(); c.arc(0, 0, 6, 0, Math.PI * 2); c.fillStyle = '#ffd54f'; c.fill();
      c.restore();
    }
    drawFlipper(lfX, fY, flippers.leftAng, 1);
    drawFlipper(rfX, fY, flippers.rightAng, -1);
    pockets.forEach(pk => {
      const s = pk.slot;
      const isClosed = s.type === 'gift' && s.won;
      c.save();
      roundRect(c, pk.x, pk.y, pk.w, pk.h, 7);
      if (isClosed) {
        c.fillStyle = '#1e293b'; c.fill();
        c.strokeStyle = '#475569'; c.lineWidth = 1.4; c.stroke();
        c.strokeStyle = 'rgba(148,163,184,0.35)';
        c.beginPath(); c.moveTo(pk.x + 4, pk.y + 4); c.lineTo(pk.x + pk.w - 4, pk.y + pk.h - 4); c.stroke();
      } else {
        c.fillStyle = pk.wonGlow > 0 ? '#ffd54f' : (s.type === 'kkwang' ? '#5b21b6' : s.color);
        if (pk.wonGlow > 0 || pk.hit > 0.1) { c.shadowColor = '#ffd54f'; c.shadowBlur = 16; }
        c.fill();
        c.lineWidth = pk.wonGlow > 0 ? 2.8 : 1.5;
        c.strokeStyle = pk.wonGlow > 0 ? '#ffffff' : 'rgba(255,213,79,0.75)';
        c.stroke();
      }
      c.shadowBlur = 0;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      const fs = Math.max(10, Math.min(14, Math.floor(pk.h * 0.44)));
      c.font = '900 ' + fs + 'px -apple-system, sans-serif';
      if (isClosed) { c.fillStyle = '#64748b'; c.fillText(String(s.number), pk.cx, pk.cy); }
      else if (s.type === 'kkwang') { c.fillStyle = pk.wonGlow > 0 ? '#3a0b1b' : '#fde047'; c.fillText('꽝', pk.cx, pk.cy); }
      else { c.fillStyle = pk.wonGlow > 0 ? '#3a0b1b' : '#ffffff'; c.fillText(String(s.number), pk.cx, pk.cy); }
      c.restore();
    });
    for (let i = rings.length - 1; i >= 0; i--) {
      const rg = rings[i];
      rg.r += 2.6; rg.alpha -= 0.055;
      if (rg.alpha <= 0.02 || rg.r > rg.maxR) { rings.splice(i, 1); continue; }
      c.save(); c.globalAlpha = rg.alpha; c.strokeStyle = rg.color; c.lineWidth = 2.6;
      c.beginPath(); c.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2); c.stroke(); c.restore();
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const sp = sparks[i];
      sp.x += sp.vx; sp.y += sp.vy; sp.vy += 0.12; sp.alpha -= 0.036;
      if (sp.alpha <= 0.02) { sparks.splice(i, 1); continue; }
      c.save(); c.globalAlpha = sp.alpha; c.fillStyle = sp.color;
      c.beginPath(); c.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2); c.fill(); c.restore();
    }
    for (let i = 0; i < trail.length; i++) {
      const tr = trail[i];
      const a = (i + 1) / trail.length;
      c.save(); c.globalAlpha = a * 0.48; c.fillStyle = '#38bdf8';
      c.beginPath(); c.arc(tr.x, tr.y, ball.r * (0.35 + a * 0.55), 0, Math.PI * 2); c.fill(); c.restore();
    }
    if (ball) {
      c.save(); c.shadowColor = '#38bdf8'; c.shadowBlur = 14;
      const bgBall = c.createRadialGradient(ball.x - 3, ball.y - 3, 1.5, ball.x, ball.y, ball.r);
      bgBall.addColorStop(0, '#ffffff'); bgBall.addColorStop(0.55, '#bae6fd'); bgBall.addColorStop(1, '#0284c7');
      c.beginPath(); c.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2); c.fillStyle = bgBall; c.fill(); c.restore();
    }
    if (jackpotFlash > 0.01) {
      c.fillStyle = 'rgba(255, 248, 220, ' + jackpotFlash.toFixed(3) + ')';
      c.fillRect(0, 0, viewW, viewH);
    }
    c.restore();
  }

  function setPinballCharge(ratio) {
    if (typeof isBusy !== 'undefined' && isBusy) return;
    chargeRatio = Math.max(0, Math.min(1, Number(ratio) || 0));
    if (ball && ball.phase === 'ready' && board) {
      ball.x = board.laneX;
      ball.y = (viewH - 54) + chargeRatio * 34;
    }
    updatePowerUI(chargeRatio);
    const now = performance.now();
    if (chargeRatio > 0.08 && now - lastChargeSoundAt > 95) {
      lastChargeSoundAt = now;
      playPinballSFX('charge', chargeRatio);
    }
    drawScene(now);
  }

  function stopPinballGame() {
    if (animId) { cancelAnimationFrame(animId); animId = null; }
    if (finishTimer) { clearTimeout(finishTimer); finishTimer = null; }
  }

  function preparePinballScreen() {
    stopPinballGame();
    if (!resizeCanvas()) return;
    chargeRatio = 0; comboCount = 0; shakeAmt = 0; jackpotFlash = 0;
    sparks = []; rings = []; trail = [];
    flippers = { leftAng: 0.42, rightAng: -0.42, leftKick: 0, rightKick: 0 };
    buildLayout();
    updatePowerUI(0);
    setBadge('🎯 슬라이드 힘 조절로 핀볼 발사!', false);
    drawScene(performance.now());
  }

  function startPinballGame(power = 1) {
    if (typeof isBusy !== 'undefined' && isBusy) return;
    if (typeof getTargetCandidates !== 'function' || typeof getRemainingGifts !== 'function') return;
    const candidates = getTargetCandidates();
    if (!candidates.length || getRemainingGifts().length === 0) return;
    stopPinballGame();
    resizeCanvas();
    const targetSlotIdx = candidates[randInt(candidates.length)];
    buildLayout(targetSlotIdx);
    isBusy = true;
    const backBtn = document.getElementById('pinballBackBtn');
    if (backBtn) backBtn.disabled = true;
    if (window.VoiceStudio && typeof window.VoiceStudio.startGameBGM === 'function') {
      window.VoiceStudio.startGameBGM('pinball', 15200);
    }
    const targetPocket = pockets.find(p => p.slotIdx === targetSlotIdx) || pockets[0];
    const launchPower = Math.max(0.45, Math.min(1.5, Number(power) || Math.max(0.55, chargeRatio * 1.35)));
    chargeRatio = 0;
    updatePowerUI(Math.min(1, launchPower / 1.4));
    comboCount = 0; shakeAmt = 6; jackpotFlash = 0;
    sparks = []; rings = []; trail = [];
    ball.x = board.laneX; ball.y = viewH - 50; ball.vx = 0;
    ball.vy = -(13.5 + launchPower * 5.2);
    ball.phase = 'launch';
    playPinballSFX('launch', launchPower);
    spawnBurst(ball.x, ball.y, '#ffd54f', 16);
    setBadge('🚀 파워 발사!! 네온 핀볼 질주!', false);
    const startTime = performance.now();
    let lastNow = startTime;
    let settled = false;
    let whirlStart = 0;
    function animate(now) {
      const dt = Math.min(1.75, Math.max(0.6, (now - lastNow) / 16.67));
      lastNow = now;
      const elapsed = now - startTime;
      if (shakeAmt > 0.1) shakeAmt *= Math.pow(0.84, dt); else shakeAmt = 0;
      if (jackpotFlash > 0.01) jackpotFlash = Math.max(0, jackpotFlash - 0.04 * dt);
      bumpers.forEach(b => { if (b.hit > 0) b.hit = Math.max(0, b.hit - 0.08 * dt); });
      pegs.forEach(p => { if (p.hit > 0) p.hit = Math.max(0, p.hit - 0.08 * dt); });
      pockets.forEach(pk => { if (pk.hit > 0) pk.hit = Math.max(0, pk.hit - 0.07 * dt); });
      if (flippers.leftKick > 0) { flippers.leftKick = Math.max(0, flippers.leftKick - 0.12 * dt); flippers.leftAng = 0.42 - flippers.leftKick * 0.92; } else flippers.leftAng = 0.42;
      if (flippers.rightKick > 0) { flippers.rightKick = Math.max(0, flippers.rightKick - 0.12 * dt); flippers.rightAng = -0.42 + flippers.rightKick * 0.92; } else flippers.rightAng = -0.42;
      if (ball.phase === 'launch') {
        ball.y += ball.vy * dt; ball.vy += 0.16 * dt;
        if (ball.y <= 26) {
          ball.y = 26; ball.phase = 'play';
          ball.vx = -(4.8 + launchPower * 3.1 + (rand() - 0.5) * 2.2);
          ball.vy = 1.2 + rand() * 1.8;
          playPinballSFX('peg', 1.1);
          spawnBurst(ball.x, ball.y, '#38bdf8', 12);
        }
      } else if (ball.phase === 'play') {
        const isFinalPhase = elapsed >= 10600;
        ball.vy += (isFinalPhase ? 0.24 : 0.28) * dt;
        ball.x += ball.vx * dt; ball.y += ball.vy * dt;
        if (ball.x < board.playLeft + ball.r) { ball.x = board.playLeft + ball.r; ball.vx = Math.abs(ball.vx) * 0.88 + 0.6; playPinballSFX('peg', 0.65); }
        if (ball.x > board.playRight - ball.r) { ball.x = board.playRight - ball.r; ball.vx = -Math.abs(ball.vx) * 0.88 - 0.6; playPinballSFX('peg', 0.65); }
        if (ball.y < 16 + ball.r) { ball.y = 16 + ball.r; ball.vy = Math.abs(ball.vy) * 0.85; playPinballSFX('peg', 0.7); }
        bumpers.forEach(b => {
          const dx = ball.x - b.x, dy = ball.y - b.y, dist = Math.hypot(dx, dy) || 1, minD = b.r + ball.r;
          if (dist < minD) {
            const nx = dx / dist, ny = dy / dist;
            ball.x = b.x + nx * (minD + 1); ball.y = b.y + ny * (minD + 1);
            const kick = isFinalPhase ? 6.2 : (8.6 + rand() * 2.4);
            ball.vx = nx * kick + (rand() - 0.5) * 1.8; ball.vy = ny * kick;
            b.hit = 1; comboCount++; shakeAmt = 5.5;
            playPinballSFX('bumper', comboCount);
            spawnBurst(b.x + nx * b.r, b.y + ny * b.r, b.pal.glow, 16);
            spawnRing(b.x, b.y, b.pal.glow, b.r * 2.2);
            setBadge('⚡ ' + comboCount + ' COMBO!! 네온 범퍼 히트!', false);
          }
        });
        pegs.forEach(p => {
          const dx = ball.x - p.x, dy = ball.y - p.y, dist = Math.hypot(dx, dy) || 1, minD = p.r + ball.r;
          if (dist < minD) {
            const nx = dx / dist, ny = dy / dist;
            ball.x = p.x + nx * (minD + 0.6); ball.y = p.y + ny * (minD + 0.6);
            const spd = Math.max(3.6, Math.min(8.5, Math.hypot(ball.vx, ball.vy) * 0.92));
            ball.vx = nx * spd + (rand() - 0.5) * 1.4; ball.vy = ny * spd; p.hit = 1;
            playPinballSFX('peg', spd / 7); spawnBurst(p.x, p.y, '#fde047', 6);
          }
        });
        if (!isFinalPhase && ball.y >= board.flipperY - ball.r - 4) {
          ball.y = board.flipperY - ball.r - 4;
          const isLeft = ball.x < (board.playLeft + board.playW * 0.5);
          if (isLeft) flippers.leftKick = 1; else flippers.rightKick = 1;
          ball.vy = -(11.2 + rand() * 3.4); ball.vx = (isLeft ? 1 : -1) * (2.2 + rand() * 4.4);
          shakeAmt = 4.2; playPinballSFX('flipper', 1);
          spawnBurst(ball.x, ball.y + 6, '#fda4af', 14); spawnRing(ball.x, ball.y + 6, '#f43f5e', 38);
          setBadge('🔥 자동 플리퍼 강타! 재상승!!', false);
        }
        if (isFinalPhase) {
          setBadge('🎯 목표 포켓으로 하강 중!!', false);
          const dxT = targetPocket.cx - ball.x, dyT = targetPocket.cy - ball.y;
          ball.vx += dxT * 0.012 * dt; ball.vx *= Math.pow(0.95, dt);
          if (ball.y > board.pocketTopY - 6) { ball.vy += dyT * 0.014 * dt; ball.vy *= Math.pow(0.94, dt); }
          pockets.forEach(pk => {
            if (pk.slot.type === 'gift' && pk.slot.won && Math.hypot(ball.x - pk.cx, ball.y - pk.cy) < 16) { pk.hit = 1; playPinballSFX('shutter', 1); }
          });
          if (Math.hypot(targetPocket.cx - ball.x, targetPocket.cy - ball.y) < 20 || elapsed >= 13400) {
            ball.phase = 'whirl'; whirlStart = now; targetPocket.wonGlow = 1;
          }
        }
        const curSpd = Math.hypot(ball.vx, ball.vy);
        if (curSpd > 14.5) { ball.vx = (ball.vx / curSpd) * 14.5; ball.vy = (ball.vy / curSpd) * 14.5; }
      } else if (ball.phase === 'whirl') {
        const wt = Math.min(1, (now - whirlStart) / 950);
        const rad = (1 - wt) * 18, ang = wt * Math.PI * 6;
        ball.x = targetPocket.cx + Math.cos(ang) * rad;
        ball.y = targetPocket.cy + Math.sin(ang) * rad;
        targetPocket.wonGlow = 1;
        if (wt >= 1 && !settled) {
          settled = true; ball.x = targetPocket.cx; ball.y = targetPocket.cy;
          jackpotFlash = 0.85; shakeAmt = 7; playPinballSFX('jackpot', 1);
          spawnBurst(targetPocket.cx, targetPocket.cy, '#ffd54f', 32);
          spawnRing(targetPocket.cx, targetPocket.cy, '#ffd54f', 76);
          setBadge(targetPocket.slot.type === 'kkwang' ? '🤣 꽝 포켓 골인!' : '🎉 ' + targetPocket.slot.number + '번 선물 포켓 골인!', true);
        }
      }
      trail.push({ x: ball.x, y: ball.y });
      if (trail.length > 14) trail.shift();
      drawScene(now);
      if (!settled && elapsed < 15100) { animId = requestAnimationFrame(animate); }
      else {
        animId = null;
        if (window.VoiceStudio && typeof window.VoiceStudio.stopGameBGM === 'function') window.VoiceStudio.stopGameBGM(true);
        finishTimer = setTimeout(() => { finishTimer = null; if (typeof finishTurn === 'function') finishTurn(targetSlotIdx); }, 850);
      }
    }
    animId = requestAnimationFrame(animate);
  }

  window.addEventListener('resize', () => {
    const scr = document.getElementById('screen-pinball');
    if (scr && scr.classList.contains('active') && !(typeof isBusy !== 'undefined' && isBusy)) preparePinballScreen();
  });

  window.preparePinballScreen = preparePinballScreen;
  window.startPinballGame = startPinballGame;
  window.stopPinballGame = stopPinballGame;
  window.setPinballCharge = setPinballCharge;

  window.PatchPinballSelfCheck = function () {
    const checks = [
      { id: 1, name: '핀볼 공개 API 노출 (prepare/start/stop/charge)', ok: (typeof preparePinballScreen === 'function' && typeof startPinballGame === 'function' && typeof setPinballCharge === 'function') },
      { id: 2, name: '핀볼 Canvas DOM 연결 확인', ok: ensureDOM() },
      { id: 3, name: 'SoundFX 오디오 연동 준비', ok: !!(window.SoundFX && typeof window.SoundFX.withRunningContext === 'function') }
    ];
    const allOk = checks.every(x => x.ok);
    console.log(allOk ? '✅ [Game 7: pinball.js 자가검증 3/3 PASS]' : '⚠️ [pinball.js 오류]', checks);
    return { allOk, checks };
  };
})();
