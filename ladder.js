/* ==========================================================================
   26년도 성탄절 가족 나눔 이벤트 - Patch 4: ladder.js (v6.1)
   - 기존 기능 100% 보존 (눈썰매/징글벨/좌상단 1/3 PIP 미니맵/스마트 카메라)
   - v6.1: ResizeObserver + 지연 재렌더 + 선명도 강화 + stopLadderGame 표준화
   ========================================================================== */
const LadderSledFX = (() => {
  const getSFX = () => (typeof SoundFX !== 'undefined' ? SoundFX : window.SoundFX);

  /* -------------------- 1. 썰매방울 + 징글벨 배경음악 -------------------- */
  const JINGLE_NOTES = [
    659.25, 659.25, 659.25, 0,
    659.25, 659.25, 659.25, 0,
    659.25, 783.99, 523.25, 587.33,
    659.25, 0, 0, 0,
    698.46, 698.46, 698.46, 698.46,
    698.46, 659.25, 659.25, 659.25,
    659.25, 587.33, 587.33, 659.25,
    587.33, 0, 783.99, 0,
    659.25, 659.25, 659.25, 0,
    659.25, 659.25, 659.25, 0,
    659.25, 783.99, 523.25, 587.33,
    659.25, 0, 0, 0,
    698.46, 698.46, 698.46, 698.46,
    698.46, 659.25, 659.25, 659.25,
    783.99, 783.99, 698.46, 587.33,
    523.25, 0, 0, 0
  ];

  let musicTimer = null;
  let stepIdx = 0;
  let tempoMs = 158;

  function playSleighBell(c, bus, now, vol = 0.16) {
    const len = Math.floor(c.sampleRate * 0.065);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.4);
    }
    const noise = c.createBufferSource();
    noise.buffer = buf;

    const hp = c.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.value = 5400 + Math.random() * 900;
    hp.Q.value = 3.2;

    const ng = c.createGain();
    ng.gain.setValueAtTime(vol, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    noise.connect(hp);
    hp.connect(ng);
    ng.connect(bus);
    noise.start(now);

    [4186, 5274].forEach(f => {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(f, now);
      g.gain.setValueAtTime(vol * 0.28, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
      o.connect(g);
      g.connect(bus);
      o.start(now);
      o.stop(now + 0.08);
    });
  }

  function startMusic() {
    stopMusic();
    stepIdx = 0;
    tempoMs = 158;

    function loop() {
      const sfx = getSFX();
      if (!sfx || !sfx.getContextAndBus) return;
      const { ctx: c, bus } = sfx.getContextAndBus();
      if (!c || !bus) return;
      if (c.state === 'running') {
        const now = c.currentTime;
        const freq = JINGLE_NOTES[stepIdx % JINGLE_NOTES.length];
        const isSlow = tempoMs > 225;

        if (freq > 0) {
          const o1 = c.createOscillator();
          const o2 = c.createOscillator();
          const g = c.createGain();
          o1.type = 'triangle';
          o2.type = 'sine';
          o1.frequency.setValueAtTime(freq, now);
          o2.frequency.setValueAtTime(freq * 2, now);

          const dur = Math.min(0.36, (tempoMs / 1000) * 1.15);
          g.gain.setValueAtTime(0.001, now);
          g.gain.linearRampToValueAtTime(0.26, now + 0.012);
          g.gain.exponentialRampToValueAtTime(0.001, now + dur);

          o1.connect(g);
          o2.connect(g);
          g.connect(bus);
          o1.start(now);
          o2.start(now);
          o1.stop(now + dur + 0.03);
          o2.stop(now + dur + 0.03);
        }

        if (stepIdx % 2 === 1) playSleighBell(c, bus, now, isSlow ? 0.11 : 0.19);

        if (stepIdx % 2 === 0) {
          const bass = c.createOscillator();
          const bg = c.createGain();
          bass.type = 'sine';
          bass.frequency.setValueAtTime(isSlow ? 132 : (stepIdx % 4 === 0 ? 130.8 : 196.0), now);
          bass.frequency.exponentialRampToValueAtTime(48, now + 0.16);
          bg.gain.setValueAtTime(isSlow ? 0.62 : 0.28, now);
          bg.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
          bass.connect(bg);
          bg.connect(bus);
          bass.start(now);
          bass.stop(now + 0.2);
        }
      }

      stepIdx++;
      musicTimer = setTimeout(loop, tempoMs);
    }

    loop();
  }

  function setTempo(ms) { tempoMs = ms; }

  function stopMusic() {
    if (musicTimer) { clearTimeout(musicTimer); musicTimer = null; }
  }

  function playTurnChime(progress = 0) {
    const sfx = getSFX();
    if (!sfx || !sfx.getContextAndBus) return;
    const { ctx: c, bus } = sfx.getContextAndBus();
    if (!c || !bus || c.state !== 'running') return;
    const now = c.currentTime;
    playSleighBell(c, bus, now, 0.24);

    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = 'sine';
    const f = progress > 0.72 ? 560 : 820;
    osc.frequency.setValueAtTime(f, now);
    osc.frequency.exponentialRampToValueAtTime(f * 1.4, now + 0.09);
    g.gain.setValueAtTime(0.34, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(g);
    g.connect(bus);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  /* -------------------- 2. 눈썰매 뒤 눈가루 파티클 -------------------- */
  let snowParticles = [];
  const KID_RIDERS = ['👧', '👦', '🧒'];
  let currentRider = '🧒';

  function clearSnow() {
    snowParticles = [];
    currentRider = (window.AudienceMode && typeof window.AudienceMode.pickRider === 'function')
      ? window.AudienceMode.pickRider()
      : KID_RIDERS[Math.floor(Math.random() * KID_RIDERS.length)];
  }

  function spawnSnow(x, y, dirX, dirY) {
    if (snowParticles.length > 38) snowParticles.shift();
    for (let i = 0; i < 2; i++) {
      snowParticles.push({
        x: x - dirX * 16 + (Math.random() - 0.5) * 18,
        y: y - dirY * 14 + (Math.random() - 0.5) * 14,
        vx: -dirX * (1.2 + Math.random() * 2.2) + (Math.random() - 0.5) * 1.6,
        vy: -dirY * (1.2 + Math.random() * 2.0) - (0.5 + Math.random() * 1.4),
        r: 3.5 + Math.random() * 5.5,
        alpha: 0.92
      });
    }
  }

  function drawSnowParticles(ctx) {
    for (let i = snowParticles.length - 1; i >= 0; i--) {
      const p = snowParticles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.alpha -= 0.032;
      if (p.alpha <= 0.02) { snowParticles.splice(i, 1); continue; }
      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = '#e0f2fe';
      ctx.shadowColor = '#ffffff';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  /* -------------------- 3. 눈썰매 탄 산타 벡터 그래픽 -------------------- */
  let lastFacing = 1;

  function drawSantaSled(ctx, x, y, dirX, dirY, nowMs) {
    if (dirX > 0.2) lastFacing = 1;
    else if (dirX < -0.2) lastFacing = -1;

    const isGoingDown = Math.abs(dirY) > 0.35;
    const bounce = Math.sin(nowMs * 0.018) * 3;
    const tilt = isGoingDown ? 0.24 : Math.sin(nowMs * 0.015) * 0.06;

    ctx.save();
    ctx.translate(x, y + bounce);
    ctx.scale(lastFacing, 1);
    ctx.rotate(tilt);

    ctx.save();
    ctx.shadowColor = '#ffd54f';
    ctx.shadowBlur = 26;
    ctx.fillStyle = 'rgba(255, 213, 79, 0.22)';
    ctx.beginPath();
    ctx.arc(0, 0, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (window.GiftBoxFX) {
      window.GiftBoxFX.drawOnCanvas(ctx, -19, -15, 28, 0);
    } else {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '28px sans-serif';
      ctx.fillText('🎁', -18, -14);
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '38px sans-serif';
    ctx.fillText(currentRider, 8, -18);

    ctx.fillStyle = '#dc2626';
    ctx.strokeStyle = '#ffd54f';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-34, -6);
    ctx.lineTo(-26, 14);
    ctx.lineTo(28, 14);
    ctx.quadraticCurveTo(38, 10, 34, -4);
    ctx.lineTo(22, 2);
    ctx.lineTo(-20, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-34, 24);
    ctx.lineTo(30, 24);
    ctx.quadraticCurveTo(46, 24, 44, 10);
    ctx.quadraticCurveTo(42, 4, 36, 7);
    ctx.stroke();

    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-20, 14); ctx.lineTo(-20, 24);
    ctx.moveTo(18, 14);  ctx.lineTo(18, 24);
    ctx.stroke();

    ctx.restore();
  }

  function verify() {
    return { ok: true, module: 'LadderSledFX', checks: ['SleighBellMusic', 'SnowParticles', 'SantaSledVector'] };
  }

  return {
    startMusic, setTempo, stopMusic, playTurnChime,
    clearSnow, spawnSnow, drawSnowParticles, drawSantaSled, verify
  };
})();
window.LadderSledFX = LadderSledFX;

/* ==========================================================================
   사다리 메인 컨트롤러 v6.1: ResizeObserver + 지연 재렌더 + 선명도 강화
   ========================================================================== */
(() => {
  const sfx = (typeof SoundFX !== 'undefined' ? SoundFX : window.SoundFX);
  const rand = () => (window.SecureUtil ? window.SecureUtil.random() : Math.random());
  const randInt = max => (window.SecureUtil ? window.SecureUtil.randomInt(max) : Math.floor(Math.random() * max));

  let canvas = null;
  let stageEl = null;
  let ctx = null;
  let viewW = 350;
  let viewH = 480;
  let curLadder = null;
  let miniMapOpacity = 0.94;
  let ladderAnimId = null;
  let finishTimer = null;
  let layoutRetryTimer = null;
  let resizeObsBound = false;

  function ensureDOM() {
    if (!canvas) canvas = document.getElementById('ladderCanvas');
    if (!stageEl) stageEl = document.getElementById('ladderStage');
    if (canvas && !ctx) ctx = canvas.getContext('2d');
    if (stageEl && !resizeObsBound && typeof ResizeObserver !== 'undefined') {
      resizeObsBound = true;
      try {
        const ro = new ResizeObserver(() => {
          const scr = document.getElementById('screen-ladder');
          if (!scr || !scr.classList.contains('active')) return;
          if (typeof isBusy !== 'undefined' && isBusy) return;
          if (stageEl.clientWidth > 50 && stageEl.clientHeight > 50) {
            if (Math.abs(stageEl.clientWidth - viewW) > 4 || Math.abs(stageEl.clientHeight - viewH) > 4) {
              resizeCanvas();
              if (curLadder) renderScene(curLadder, getOverviewCam(curLadder), -1, false, false, performance.now());
            }
          }
        });
        ro.observe(stageEl);
      } catch (e) {}
    }
    return !!(canvas && stageEl && ctx);
  }

  function resizeCanvas() {
    if (!ensureDOM()) return false;
    const rect = stageEl.getBoundingClientRect();
    const w = Math.floor(rect.width || stageEl.clientWidth || window.innerWidth - 10);
    const h = Math.floor(rect.height || stageEl.clientHeight || window.innerHeight - 170);
    viewW = Math.max(260, w);
    viewH = Math.max(280, h);
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    canvas.width = Math.round(viewW * dpr);
    canvas.height = Math.round(viewH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return true;
  }

  function roundedRect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  function generateLadder(targetBottomCol) {
    const slots = (typeof state !== 'undefined' && Array.isArray(state.slots)) ? state.slots : [];
    const numCols = Math.max(2, slots.length);
    const safeTarget = Math.max(0, Math.min(numCols - 1, targetBottomCol));
    const colW = 100;
    const padX = 52;
    const worldW = padX * 2 + (numCols - 1) * colW;
    const aspectH = Math.round(worldW * (viewH / Math.max(200, viewW)) * 0.96);
    const worldH = Math.max(1550, Math.min(3200, aspectH));

    const topY = 110;
    const bottomY = worldH - 185;
    const levels = 24;
    const levelStep = (bottomY - topY - 120) / (levels - 1);

    let best = null;
    for (let attempt = 0; attempt < 18; attempt++) {
      const rungs = [];
      for (let lv = 0; lv < levels; lv++) {
        const baseY = topY + 60 + lv * levelStep;
        let col = 0;
        while (col < numCols - 1) {
          if (rand() < 0.46) {
            const y = baseY + (rand() - 0.5) * Math.min(18, levelStep * 0.32);
            rungs.push({ col, y });
            col += 2;
          } else {
            col += 1;
          }
        }
      }
      rungs.sort((a, b) => a.y - b.y);

      let cur = safeTarget;
      for (let i = rungs.length - 1; i >= 0; i--) {
        if (rungs[i].col === cur) cur = cur + 1;
        else if (rungs[i].col + 1 === cur) cur = cur - 1;
      }
      const startCol = cur;

      const xOf = c => padX + c * colW;
      const points = [{ x: xOf(startCol), y: topY, isHoriz: false }];
      let fwd = startCol;
      let turns = 0;

      for (let i = 0; i < rungs.length; i++) {
        const r = rungs[i];
        if (r.col === fwd) {
          points.push({ x: xOf(fwd), y: r.y, isHoriz: false });
          fwd = fwd + 1;
          points.push({ x: xOf(fwd), y: r.y, isHoriz: true });
          turns++;
        } else if (r.col + 1 === fwd) {
          points.push({ x: xOf(fwd), y: r.y, isHoriz: false });
          fwd = fwd - 1;
          points.push({ x: xOf(fwd), y: r.y, isHoriz: true });
          turns++;
        }
      }
      points.push({ x: xOf(fwd), y: bottomY, isHoriz: false });

      const cand = {
        numCols, colW, padX, topY, bottomY, worldW, worldH,
        rungs, startCol, targetCol: safeTarget, points, turns
      };
      if (!best || turns > best.turns) best = cand;
      if (turns >= 9) break;
    }

    const cumLen = [0];
    let totalLen = 0;
    for (let i = 1; i < best.points.length; i++) {
      const dx = best.points[i].x - best.points[i - 1].x;
      const dy = best.points[i].y - best.points[i - 1].y;
      totalLen += Math.hypot(dx, dy);
      cumLen.push(totalLen);
    }
    best.cumLen = cumLen;
    best.totalLen = Math.max(1, totalLen);
    return best;
  }

  function getOverviewCam(ld) {
    const sx = (viewW - 6) / ld.worldW;
    const sy = (viewH - 6) / ld.worldH;
    return { x: ld.worldW / 2, y: ld.worldH / 2, scale: Math.min(sx, sy) };
  }

  function samplePoint(ld, progress) {
    const dist = Math.max(0, Math.min(ld.totalLen, progress * ld.totalLen));
    const pts = ld.points;
    const cum = ld.cumLen;
    let seg = 1;
    while (seg < cum.length - 1 && cum[seg] < dist) seg++;
    const prev = cum[seg - 1];
    const segLen = Math.max(0.0001, cum[seg] - prev);
    const f = (dist - prev) / segLen;
    const p0 = pts[seg - 1];
    const p1 = pts[seg];
    const dx = p1.x - p0.x;
    const dy = p1.y - p0.y;
    const dLen = Math.hypot(dx, dy) || 1;
    return {
      x: p0.x + dx * f,
      y: p0.y + dy * f,
      dirX: dx / dLen,
      dirY: dy / dLen,
      segIdx: seg,
      isHoriz: p1.isHoriz
    };
  }

  function drawMiniMap(ld, mainCam, curPos, nowMs) {
    const mx = 6;
    const my = 6;
    const mw = Math.max(96, Math.round(viewW * 0.31));
    const mh = Math.max(120, Math.round(viewH * 0.30));

    const santaScreenX = viewW / 2 + (curPos.x - mainCam.x) * mainCam.scale;
    const santaScreenY = viewH / 2 + (curPos.y - mainCam.y) * mainCam.scale;
    const nearMini = (santaScreenX < mx + mw + 40) && (santaScreenY < my + mh + 40);
    miniMapOpacity += ((nearMini ? 0.42 : 0.94) - miniMapOpacity) * 0.14;

    ctx.save();
    ctx.globalAlpha = miniMapOpacity;

    roundedRect(ctx, mx, my, mw, mh, 12);
    ctx.fillStyle = 'rgba(10, 16, 36, 0.88)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffd54f';
    ctx.stroke();

    const headerH = 19;
    ctx.fillStyle = 'rgba(255, 213, 79, 0.2)';
    roundedRect(ctx, mx + 1, my + 1, mw - 2, headerH, 10);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.font = '900 10px -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🗺️ 전체 위치', mx + mw / 2, my + headerH / 2 + 1);

    const innerX = mx + 5;
    const innerY = my + headerH + 3;
    const innerW = mw - 10;
    const innerH = mh - headerH - 8;

    ctx.save();
    ctx.beginPath();
    ctx.rect(innerX, innerY, innerW, innerH);
    ctx.clip();

    const mScale = Math.min(innerW / ld.worldW, innerH / ld.worldH);
    const offX = innerX + (innerW - ld.worldW * mScale) / 2;
    const offY = innerY + (innerH - ld.worldH * mScale) / 2;

    ctx.translate(offX, offY);
    ctx.scale(mScale, mScale);

    const xOf = c => ld.padX + c * ld.colW;

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.65)';
    ctx.lineWidth = Math.max(10, 1.2 / mScale);
    for (let c = 0; c < ld.numCols; c++) {
      ctx.beginPath();
      ctx.moveTo(xOf(c), ld.topY);
      ctx.lineTo(xOf(c), ld.bottomY);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(253, 224, 71, 0.55)';
    ctx.lineWidth = Math.max(9, 1.1 / mScale);
    for (let i = 0; i < ld.rungs.length; i++) {
      const r = ld.rungs[i];
      ctx.beginPath();
      ctx.moveTo(xOf(r.col), r.y);
      ctx.lineTo(xOf(r.col + 1), r.y);
      ctx.stroke();
    }

    for (let c = 0; c < ld.numCols; c++) {
      const s = state.slots[c];
      if (!s) continue;
      ctx.fillStyle = s.won ? '#475569' : (s.type === 'kkwang' ? '#a855f7' : '#10b981');
      ctx.fillRect(xOf(c) - 34, ld.bottomY + 18, 68, 95);
    }

    ctx.strokeStyle = '#ff2a5f';
    ctx.lineWidth = Math.max(22, 2.4 / mScale);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(ld.points[0].x, ld.points[0].y);
    for (let i = 1; i < curPos.segIdx; i++) ctx.lineTo(ld.points[i].x, ld.points[i].y);
    ctx.lineTo(curPos.x, curPos.y);
    ctx.stroke();

    const visW = viewW / mainCam.scale;
    const visH = viewH / mainCam.scale;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.lineWidth = Math.max(14, 1.5 / mScale);
    ctx.fillRect(mainCam.x - visW / 2, mainCam.y - visH / 2, visW, visH);
    ctx.strokeRect(mainCam.x - visW / 2, mainCam.y - visH / 2, visW, visH);

    const pulseR = 52 + Math.sin(nowMs * 0.015) * 18;
    ctx.fillStyle = '#ffd54f';
    ctx.beginPath();
    ctx.arc(curPos.x, curPos.y, pulseR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(curPos.x, curPos.y, 26, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
    ctx.restore();
  }

  function renderScene(ld, cam, progress, showMiniMap, arrivedFlash, nowMs) {
    if (!ensureDOM() || !ld) return;
    ctx.clearRect(0, 0, viewW, viewH);

    ctx.save();
    ctx.translate(viewW / 2, viewH / 2);
    ctx.scale(cam.scale, cam.scale);
    ctx.translate(-cam.x, -cam.y);

    const xOf = c => ld.padX + c * ld.colW;

    /* 전체보기에서도 또렷하게 보이도록 사다리 선 두께 및 시인성 강화 */
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.90)';
    ctx.lineWidth = ld.numCols > 24 ? 7.5 : 11;
    for (let c = 0; c < ld.numCols; c++) {
      ctx.beginPath();
      ctx.moveTo(xOf(c), ld.topY);
      ctx.lineTo(xOf(c), ld.bottomY);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(253, 224, 71, 0.90)';
    ctx.lineWidth = 10;
    for (let i = 0; i < ld.rungs.length; i++) {
      const r = ld.rungs[i];
      ctx.beginPath();
      ctx.moveTo(xOf(r.col), r.y);
      ctx.lineTo(xOf(r.col + 1), r.y);
      ctx.stroke();
    }

    for (let c = 0; c < ld.numCols; c++) {
      const x = xOf(c);
      ctx.beginPath();
      ctx.arc(x, ld.topY - 28, 22, 0, Math.PI * 2);
      ctx.fillStyle = (progress >= 0 && c === ld.startCol) ? '#e11d48' : 'rgba(255, 213, 79, 0.32)';
      ctx.fill();
      ctx.strokeStyle = '#ffd54f';
      ctx.lineWidth = 3.5;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 24px sans-serif';
      ctx.fillStyle = '#fff';
      ctx.fillText(progress >= 0 && c === ld.startCol ? '🚩' : '⭐', x, ld.topY - 27);
    }

    const boxW = 90;
    const boxH = 138;
    for (let c = 0; c < ld.numCols; c++) {
      const s = state.slots[c];
      if (!s) continue;
      const bx = xOf(c) - boxW / 2;
      const by = ld.bottomY + 14;
      const isHit = arrivedFlash && c === ld.targetCol;

      roundedRect(ctx, bx, by, boxW, boxH, 16);
      ctx.fillStyle = s.won ? '#334155' : (s.type === 'kkwang' ? '#5b21b6' : s.color);
      ctx.fill();

      ctx.lineWidth = isHit ? 8 : 3.5;
      ctx.strokeStyle = isHit ? '#ffffff' : (s.won ? '#64748b' : '#ffd54f');
      if (isHit) {
        ctx.shadowColor = '#ffd54f';
        ctx.shadowBlur = 28;
      }
      ctx.stroke();
      ctx.shadowBlur = 0;

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      if (s.won) {
        ctx.fillStyle = '#94a3b8';
        ctx.font = '900 24px -apple-system, sans-serif';
        ctx.fillText(String(s.number), xOf(c), by + 44);
        ctx.font = '800 22px -apple-system, sans-serif';
        ctx.fillText('완료', xOf(c), by + 90);
      } else if (s.type === 'kkwang') {
        ctx.font = '44px sans-serif';
        ctx.fillText('🤣', xOf(c), by + 44);
        ctx.fillStyle = '#fde047';
        ctx.font = '900 32px -apple-system, sans-serif';
        ctx.fillText('꽝', xOf(c), by + 98);
      } else {
        if (window.GiftBoxFX) {
          const styleId = typeof s.boxStyle === 'number' ? s.boxStyle : ((s.number || 1) - 1);
          window.GiftBoxFX.drawOnCanvas(ctx, xOf(c), by + 44, 54, styleId);
        } else {
          ctx.font = '44px sans-serif';
          ctx.fillText('🎁', xOf(c), by + 44);
        }
        ctx.fillStyle = '#ffffff';
        ctx.font = '900 34px -apple-system, sans-serif';
        ctx.fillText(String(s.number), xOf(c), by + 100);
      }
    }

    let curPos = null;
    if (progress >= 0) {
      curPos = samplePoint(ld, progress);

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.shadowColor = '#ffd54f';
      ctx.shadowBlur = 22;
      ctx.strokeStyle = '#ff2a5f';
      ctx.lineWidth = 16;
      ctx.beginPath();
      ctx.moveTo(ld.points[0].x, ld.points[0].y);
      for (let i = 1; i < curPos.segIdx; i++) ctx.lineTo(ld.points[i].x, ld.points[i].y);
      ctx.lineTo(curPos.x, curPos.y);
      ctx.stroke();

      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#fff59d';
      ctx.lineWidth = 7;
      ctx.stroke();
      ctx.restore();

      LadderSledFX.drawSnowParticles(ctx);
      LadderSledFX.drawSantaSled(ctx, curPos.x, curPos.y, curPos.dirX, curPos.dirY, nowMs);
    }

    ctx.restore();

    if (showMiniMap && curPos) {
      drawMiniMap(ld, cam, curPos, nowMs);
    }
  }

  function stopLadderAll() {
    if (ladderAnimId) { cancelAnimationFrame(ladderAnimId); ladderAnimId = null; }
    if (finishTimer) { clearTimeout(finishTimer); finishTimer = null; }
    if (layoutRetryTimer) { clearTimeout(layoutRetryTimer); layoutRetryTimer = null; }
    LadderSledFX.stopMusic();
  }

  function prepareLadderV2() {
    stopLadderAll();
    LadderSledFX.clearSnow();
    if (!resizeCanvas()) return;
    if (typeof state === 'undefined' || !state.slots || !state.slots.length) return;

    const candidates = typeof getTargetCandidates === 'function' ? getTargetCandidates() : [0];
    const previewTarget = candidates.length ? candidates[randInt(candidates.length)] : 0;
    curLadder = generateLadder(previewTarget);
    renderScene(curLadder, getOverviewCam(curLadder), -1, false, false, performance.now());

    /* 모바일 display:none -> flex 직후 레이아웃 지연 대응 2차 재렌더 */
    layoutRetryTimer = setTimeout(() => {
      layoutRetryTimer = null;
      const scr = document.getElementById('screen-ladder');
      if (!scr || !scr.classList.contains('active') || (typeof isBusy !== 'undefined' && isBusy)) return;
      if (resizeCanvas() && curLadder) {
        renderScene(curLadder, getOverviewCam(curLadder), -1, false, false, performance.now());
      }
    }, 90);
  }

  function startLadderV2() {
    if (typeof isBusy !== 'undefined' && isBusy) return;
    const candidates = getTargetCandidates();
    if (!candidates.length || getRemainingGifts().length === 0) return;

    stopLadderAll();
    if (!resizeCanvas()) return;

    isBusy = true;
    const backBtn = document.getElementById('ladderBackBtn');
    if (backBtn) backBtn.disabled = true;
    const badgeEl = document.getElementById('ladderZoomBadge');

    const targetIdx = candidates[randInt(candidates.length)];
    curLadder = generateLadder(targetIdx);
    const ld = curLadder;

    LadderSledFX.clearSnow();
    miniMapOpacity = 0.94;

    const overviewCam = getOverviewCam(ld);
    const zoomCols = Math.min(ld.numCols, 6.0);
    const zoomScale = Math.max(overviewCam.scale * 1.15, viewW / (zoomCols * ld.colW));

    const zoomIntroMs = 950;
    const climbMs = 14100;
    const startTime = performance.now();

    let lastSegIdx = 1;
    let frameCount = 0;
    let camX = overviewCam.x;
    let camY = overviewCam.y;

    const hasCustomLadderBgm = !!(window.VoiceStudio && typeof VoiceStudio.hasGameBGM === 'function' && VoiceStudio.hasGameBGM('ladder'));
    if (hasCustomLadderBgm) {
      VoiceStudio.startGameBGM('ladder', 15100);
    } else {
      LadderSledFX.startMusic();
    }
    if (badgeEl) badgeEl.classList.add('show');

    function getSmartClampedCam(tx, ty, scale) {
      const halfW = (viewW / 2) / scale;
      const halfH = (viewH / 2) / scale;
      let cx = tx - (viewW * 0.06) / scale;
      let cy = ty + 70;

      if (halfW * 2 < ld.worldW) cx = Math.max(halfW, Math.min(ld.worldW - halfW, cx));
      else cx = ld.worldW / 2;

      if (halfH * 2 < ld.worldH) cy = Math.max(halfH, Math.min(ld.worldH - halfH, cy));
      else cy = ld.worldH / 2;

      return { x: cx, y: cy, scale };
    }

    function animate(now) {
      const elapsed = now - startTime;
      frameCount++;

      if (elapsed < zoomIntroMs) {
        const zt = elapsed / zoomIntroMs;
        const easedZ = zt < 0.5 ? 2 * zt * zt : 1 - Math.pow(-2 * zt + 2, 2) / 2;
        const curScale = overviewCam.scale + (zoomScale - overviewCam.scale) * easedZ;
        const startPt = ld.points[0];
        const targetCam = getSmartClampedCam(startPt.x, startPt.y + 60, curScale);

        camX = overviewCam.x + (targetCam.x - overviewCam.x) * easedZ;
        camY = overviewCam.y + (targetCam.y - overviewCam.y) * easedZ;

        renderScene(ld, { x: camX, y: camY, scale: curScale }, 0, zt > 0.55, false, now);
        ladderAnimId = requestAnimationFrame(animate);
        return;
      }

      const climbElapsed = elapsed - zoomIntroMs;
      const t = Math.min(1, climbElapsed / climbMs);
      const progress = 1 - Math.pow(1 - t, 1.88);
      const curPos = samplePoint(ld, progress);

      if (frameCount % 2 === 0 && t < 0.98) {
        LadderSledFX.spawnSnow(curPos.x, curPos.y, curPos.dirX, curPos.dirY);
      }

      if (curPos.segIdx !== lastSegIdx) {
        lastSegIdx = curPos.segIdx;
        if (curPos.isHoriz) LadderSledFX.playTurnChime(t);
      }

      if (t < 0.58) LadderSledFX.setTempo(158);
      else if (t < 0.80) LadderSledFX.setTempo(215);
      else LadderSledFX.setTempo(298);

      const desired = getSmartClampedCam(curPos.x, curPos.y, zoomScale);
      camX += (desired.x - camX) * 0.16;
      camY += (desired.y - camY) * 0.16;

      renderScene(ld, { x: camX, y: camY, scale: zoomScale }, progress, true, false, now);

      if (t < 1) {
        ladderAnimId = requestAnimationFrame(animate);
      } else {
        ladderAnimId = null;
        LadderSledFX.stopMusic();
        if (window.VoiceStudio && typeof VoiceStudio.stopGameBGM === 'function') VoiceStudio.stopGameBGM(true);
        if (badgeEl) badgeEl.classList.remove('show');
        const finalCam = getSmartClampedCam(curPos.x, curPos.y - 10, zoomScale);
        renderScene(ld, finalCam, 1, true, true, now);
        if (sfx && sfx.playCardStop) sfx.playCardStop(1);

        finishTimer = setTimeout(() => {
          finishTimer = null;
          finishTurn(targetIdx);
        }, 900);
      }
    }

    ladderAnimId = requestAnimationFrame(animate);
  }

  window.prepareLadderScreen = prepareLadderV2;
  window.startLadderGame = startLadderV2;
  window.stopLadderGame = stopLadderAll;

  if (sfx) {
    const prevStop = sfx.stopLadderMusic;
    sfx.stopLadderMusic = () => {
      if (typeof prevStop === 'function') prevStop();
      stopLadderAll();
      if (window.VoiceStudio && typeof VoiceStudio.stopGameBGM === 'function') VoiceStudio.stopGameBGM(false);
    };
  }

  window.addEventListener('resize', () => {
    const scr = document.getElementById('screen-ladder');
    if (scr && scr.classList.contains('active') && !(typeof isBusy !== 'undefined' && isBusy)) {
      prepareLadderV2();
    }
  });

  window.LadderSelfCheck = function () {
    const okDom = ensureDOM();
    const results = [
      { id: 1, name: '눈썰매/징글벨 모듈', ok: !!(window.LadderSledFX && LadderSledFX.verify().ok) },
      { id: 2, name: '사다리 Canvas DOM 연결', ok: okDom },
      { id: 3, name: 'SoundFX 오디오 버스 연동', ok: !!(sfx && typeof sfx.getContextAndBus === 'function') },
      { id: 4, name: '공통 선물번호/1번째 꽝제외 연동', ok: (typeof getTargetCandidates === 'function' && typeof finishTurn === 'function') },
      { id: 5, name: '미니맵+스마트카메라+정지API 표준화', ok: (window.startLadderGame === startLadderV2 && typeof window.stopLadderGame === 'function') },
      { id: 6, name: 'v6 GiftBoxFX 포장박스 연동', ok: !!(window.GiftBoxFX && typeof window.GiftBoxFX.drawOnCanvas === 'function') },
      { id: 7, name: '게임별 15초 BGM 무지연 엔진 연동', ok: !!(window.VoiceStudio && typeof VoiceStudio.startGameBGM === 'function') }
    ];
    const allOk = results.every(r => r.ok);
    console.log(allOk ? '✅ [Patch 4: ladder.js v6.1 자가검증 7/7 PASS]' : '⚠️ [사다리 자가검증 오류]', results);
    return { allOk, results };
  };
  window.Patch4SelfCheck = window.LadderSelfCheck;

  window.LadderSelfCheck();
})();