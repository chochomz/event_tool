/* ==========================================================================
   가족 나눔 이벤트 - Game 9: fishing.js (v1.0 Gentle Lake Fishing)
   - 맑은 호수 + 수중 햇살 빛줄기 + 귀여운 아이 낚시꾼 + 탄성 낚싯대 물리
   - 슬라이드 힘조절 캐스팅 -> 입질 -> 릴 힘겨루기 -> 황금 대어 / 아기 거북이 인양
   ========================================================================== */
(function () {
  'use strict';

  const rand = () => (window.SecureUtil ? window.SecureUtil.random() : Math.random());
  const randInt = max => (window.SecureUtil ? window.SecureUtil.randomInt(max) : Math.floor(Math.random() * max));

  const ANGLERS = [
    { hat: '#f59e0b', vest: '#0ea5e9', hair: '#291711' },
    { hat: '#ec4899', vest: '#10b981', hair: '#3b2012' },
    { hat: '#38bdf8', vest: '#f97316', hair: '#1e1b18' }
  ];
  const FISH_COLORS = ['#fb7185', '#38bdf8', '#fbbf24', '#34d399', '#a78bfa', '#fb923c'];

  let canvas = null, ctx = null, stageEl = null, viewW = 340, viewH = 440;
  let animId = null, finishTimer = null, tapBound = false;
  let phase = 'ready', angler = ANGLERS[0], chargeRatio = 0, lastClickAt = 0;
  let tension = 0, shakeAmt = 0, tapBoost = 0;
  let fishes = [], bubbles = [], splashes = [], clouds = [];
  let bobber = { x: 180, y: 170, vy: 0, submerged: 0 };
  let catchObj = null;

  function playFishSFX(type, val = 1) {
    const sfx = window.SoundFX;
    if (!sfx || typeof sfx.withRunningContext !== 'function') return;
    sfx.withRunningContext((c, bus) => {
      const now = c.currentTime;
      if (type === 'click') {
        const o = c.createOscillator(), g = c.createGain();
        o.type = 'triangle'; o.frequency.setValueAtTime(520 + val * 480, now);
        g.gain.setValueAtTime(0.14, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
        o.connect(g); g.connect(bus); o.start(now); o.stop(now + 0.045);
      } else if (type === 'cast') {
        const len = Math.floor(c.sampleRate * 0.24), buf = c.createBuffer(1, len, c.sampleRate), ch = buf.getChannelData(0);
        for (let i = 0; i < len; i++) ch[i] = (rand() * 2 - 1) * Math.sin((i / len) * Math.PI);
        const src = c.createBufferSource(); src.buffer = buf;
        const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.setValueAtTime(420, now); bp.frequency.exponentialRampToValueAtTime(2200, now + 0.22);
        const g = c.createGain(); g.gain.setValueAtTime(0.32, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        src.connect(bp); bp.connect(g); g.connect(bus); src.start(now);
      } else if (type === 'plop') {
        const o = c.createOscillator(), g = c.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(280, now); o.frequency.exponentialRampToValueAtTime(640, now + 0.09); o.frequency.exponentialRampToValueAtTime(190, now + 0.19);
        g.gain.setValueAtTime(0.42, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        o.connect(g); g.connect(bus); o.start(now); o.stop(now + 0.24);
      } else if (type === 'nibble') {
        const o = c.createOscillator(), g = c.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(440, now); o.frequency.exponentialRampToValueAtTime(680, now + 0.06);
        g.gain.setValueAtTime(0.22, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
        o.connect(g); g.connect(bus); o.start(now); o.stop(now + 0.09);
      } else if (type === 'reel') {
        const o = c.createOscillator(), g = c.createGain();
        o.type = 'square'; o.frequency.setValueAtTime(760 + val * 320, now);
        g.gain.setValueAtTime(0.11, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.032);
        o.connect(g); g.connect(bus); o.start(now); o.stop(now + 0.038);
      } else if (type === 'splash') {
        const len = Math.floor(c.sampleRate * 0.48), buf = c.createBuffer(1, len, c.sampleRate), ch = buf.getChannelData(0);
        for (let i = 0; i < len; i++) ch[i] = (rand() * 2 - 1) * Math.pow(1 - i / len, 1.5);
        const src = c.createBufferSource(); src.buffer = buf;
        const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.setValueAtTime(1400, now); bp.frequency.exponentialRampToValueAtTime(460, now + 0.45);
        const g = c.createGain(); g.gain.setValueAtTime(0.52, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
        src.connect(bp); bp.connect(g); g.connect(bus); src.start(now);
      } else if (type === 'gentle_turtle') {
        [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
          const t = now + idx * 0.09, o = c.createOscillator(), g = c.createGain();
          o.type = 'sine'; o.frequency.setValueAtTime(f, t);
          g.gain.setValueAtTime(0.24, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
          o.connect(g); g.connect(bus); o.start(t); o.stop(t + 0.30);
        });
      } else if (type === 'big_catch') {
        [587.33, 739.99, 880.0, 1174.66].forEach((f, idx) => {
          const t = now + idx * 0.075, o = c.createOscillator(), g = c.createGain();
          o.type = 'triangle'; o.frequency.setValueAtTime(f, t);
          g.gain.setValueAtTime(0.30, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.36);
          o.connect(g); g.connect(bus); o.start(t); o.stop(t + 0.38);
        });
      }
    });
  }

  function ensureDOM() {
    canvas = document.getElementById('fishingCanvas');
    stageEl = document.getElementById('fishingStage');
    if (canvas) ctx = canvas.getContext('2d');
    if (canvas && !tapBound) {
      tapBound = true;
      const onTap = () => {
        if (phase === 'fight') {
          tapBoost = Math.min(1, tapBoost + 0.35);
          playFishSFX('reel', 1.2);
          spawnSplash(bobber.x, viewH * 0.40, 10, '#e0f2fe');
        }
      };
      canvas.addEventListener('touchstart', onTap, { passive: true });
      canvas.addEventListener('mousedown', onTap);
    }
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
    const el = document.getElementById('fishingStatusBadge');
    if (!el) return;
    el.textContent = text;
    el.classList.toggle('done', !!done);
  }

  function updatePowerUI(ratio, labelText) {
    const fill = document.getElementById('fishingPowerFill');
    const lbl = document.getElementById('fishingPowerLabel');
    const pct = Math.round(Math.max(0, Math.min(1, ratio)) * 100);
    if (fill) fill.style.width = pct + '%';
    if (lbl) lbl.textContent = labelText || (pct > 0 ? '🎣 던지기 파워 ' + pct + '%' : '🎣 슬라이드를 밀어 찌 던지기 힘 조절!');
  }

  function spawnSplash(x, y, cnt = 14, col = '#ffffff') {
    for (let i = 0; i < cnt; i++) {
      if (splashes.length > 90) splashes.shift();
      const a = -Math.PI * (0.15 + rand() * 0.70), sp = 2.2 + rand() * 5.2;
      splashes.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: 2.2 + rand() * 3.4, col, alpha: 0.95 });
    }
  }

  function initWorld() {
    const waterY = viewH * 0.40;
    clouds = [{ x: 40, y: 52, s: 0.9 }, { x: viewW * 0.62, y: 40, s: 1.1 }, { x: viewW * 0.85, y: 68, s: 0.75 }];
    bubbles = Array.from({ length: 16 }, () => ({ x: 20 + rand() * (viewW - 40), y: waterY + 20 + rand() * (viewH - waterY - 30), r: 1.8 + rand() * 3.2, vy: 0.35 + rand() * 0.65 }));
    splashes = [];
    const eligible = typeof getEligibleIndices === 'function' ? getEligibleIndices() : [];
    const sample = eligible.slice(0, 10);
    fishes = sample.map((slotIdx, i) => {
      const s = state.slots[slotIdx];
      const dir = i % 2 === 0 ? 1 : -1;
      return {
        slotIdx, slot: s, x: 30 + rand() * (viewW - 60), y: waterY + 42 + ((i + 0.5) / Math.max(1, sample.length)) * (viewH - waterY - 82),
        dir, speed: 0.55 + rand() * 0.75, col: FISH_COLORS[i % FISH_COLORS.length], sz: s.type === 'kkwang' ? 16 : (17 + rand() * 5)
      };
    });
    bobber = { x: viewW * 0.36, y: waterY - 26, vy: 0, submerged: 0 };
    catchObj = null;
  }

  function drawFish(c, f, nowMs) {
    c.save(); c.translate(f.x, f.y); c.scale(f.dir, 1);
    const wag = Math.sin(nowMs * 0.012 + f.slotIdx) * 0.22;
    if (f.slot.type === 'kkwang') {
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '24px sans-serif'; c.fillText('🐢', 0, 0);
    } else {
      c.fillStyle = f.col;
      c.beginPath(); c.ellipse(0, 0, f.sz, f.sz * 0.56, 0, 0, Math.PI * 2); c.fill();
      c.strokeStyle = 'rgba(255,255,255,0.65)'; c.lineWidth = 1.4; c.stroke();
      c.save(); c.translate(-f.sz * 0.92, 0); c.rotate(wag);
      c.beginPath(); c.moveTo(0, 0); c.lineTo(-9, -7); c.lineTo(-9, 7); c.closePath(); c.fill(); c.restore();
      c.fillStyle = '#0f172a'; c.beginPath(); c.arc(f.sz * 0.45, -2.5, 2.2, 0, Math.PI * 2); c.fill();
      c.scale(f.dir, 1); c.fillStyle = '#ffffff'; c.font = '900 10.5px -apple-system, sans-serif';
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(f.slot.number), 0, 1);
    }
    c.restore();
  }

  function drawAnglerAndRod(c, waterY, nowMs) {
    const dockY = waterY - 8;
    c.fillStyle = '#78350f'; c.fillRect(0, dockY, 96, 12);
    c.fillStyle = '#451a03'; c.fillRect(18, dockY + 12, 10, 42); c.fillRect(68, dockY + 12, 10, 42);
    c.fillStyle = '#b45309'; c.fillRect(0, dockY, 96, 4);

    const ax = 48, ay = dockY - 4;
    c.save(); c.translate(ax, ay);
    c.fillStyle = '#334155'; c.fillRect(-10, -14, 20, 14);
    c.fillStyle = angler.vest; c.beginPath(); c.roundRect(-12, -34, 24, 22, 6); c.fill();
    c.fillStyle = '#fde68a'; c.beginPath(); c.arc(0, -45, 11.5, 0, Math.PI * 2); c.fill();
    c.fillStyle = angler.hat; c.beginPath(); c.arc(0, -48, 12.5, Math.PI, 0); c.fill(); c.fillRect(-15, -49, 30, 3.5);
    c.fillStyle = '#0f172a'; c.beginPath(); c.arc(4, -44, 1.8, 0, Math.PI * 2); c.fill();
    c.restore();

    const handX = ax + 14, handY = ay - 22;
    const bend = phase === 'fight' ? (24 + tension * 34 + Math.sin(nowMs * 0.028) * 6) : (phase === 'ready' ? -chargeRatio * 26 : 0);
    const tipX = handX + 74 - chargeRatio * 28;
    const tipY = handY - 52 + bend;
    c.strokeStyle = '#fde047'; c.lineWidth = 3.2; c.lineCap = 'round';
    c.beginPath(); c.moveTo(handX, handY); c.quadraticCurveTo(handX + 42, handY - 46, tipX, tipY); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.78)'; c.lineWidth = 1.4;
    c.beginPath(); c.moveTo(tipX, tipY); c.lineTo(bobber.x, bobber.y + bobber.submerged * 18); c.stroke();
  }

  function drawScene(nowMs) {
    if (!ctx) return;
    const c = ctx, waterY = viewH * 0.40;
    c.clearRect(0, 0, viewW, viewH);
    c.save();
    if (shakeAmt > 0.2) c.translate((rand() - 0.5) * shakeAmt, (rand() - 0.5) * shakeAmt);

    const sky = c.createLinearGradient(0, 0, 0, waterY);
    sky.addColorStop(0, '#0284c7'); sky.addColorStop(0.65, '#38bdf8'); sky.addColorStop(1, '#bae6fd');
    c.fillStyle = sky; c.fillRect(0, 0, viewW, waterY);

    const sunG = c.createRadialGradient(viewW - 44, 52, 6, viewW - 44, 52, 48);
    sunG.addColorStop(0, '#fffbeb'); sunG.addColorStop(0.35, 'rgba(254,240,138,0.8)'); sunG.addColorStop(1, 'rgba(254,240,138,0)');
    c.fillStyle = sunG; c.beginPath(); c.arc(viewW - 44, 52, 48, 0, Math.PI * 2); c.fill();

    clouds.forEach(cl => {
      cl.x += 0.14 * cl.s; if (cl.x > viewW + 40) cl.x = -40;
      c.fillStyle = 'rgba(255,255,255,0.78)';
      c.beginPath(); c.arc(cl.x, cl.y, 13 * cl.s, 0, Math.PI * 2); c.arc(cl.x + 12 * cl.s, cl.y - 4, 15 * cl.s, 0, Math.PI * 2); c.arc(cl.x + 24 * cl.s, cl.y, 12 * cl.s, 0, Math.PI * 2); c.fill();
    });

    const sea = c.createLinearGradient(0, waterY, 0, viewH);
    sea.addColorStop(0, '#0ea5e9'); sea.addColorStop(0.45, '#0369a1'); sea.addColorStop(1, '#082f49');
    c.fillStyle = sea; c.fillRect(0, waterY, viewW, viewH - waterY);

    /* 수중 빛줄기(God Rays) */
    c.save(); c.fillStyle = 'rgba(186,230,253,0.08)';
    for (let i = 0; i < 4; i++) {
      const rx = 50 + i * (viewW * 0.24) + Math.sin(nowMs * 0.0008 + i) * 14;
      c.beginPath(); c.moveTo(rx, waterY); c.lineTo(rx + 28, waterY); c.lineTo(rx - 12, viewH); c.lineTo(rx - 44, viewH); c.closePath(); c.fill();
    }
    c.restore();

    /* 모래 바닥 & 흔들리는 수초 */
    c.fillStyle = '#0c4a6e'; c.fillRect(0, viewH - 20, viewW, 20);
    for (let i = 0; i < 6; i++) {
      const sx = 24 + i * ((viewW - 48) / 5), sway = Math.sin(nowMs * 0.002 + i) * 8;
      c.strokeStyle = 'rgba(16, 185, 129, 0.55)'; c.lineWidth = 4; c.lineCap = 'round';
      c.beginPath(); c.moveTo(sx, viewH); c.quadraticCurveTo(sx + sway, viewH - 24, sx + sway * 0.6, viewH - 46); c.stroke();
    }

    bubbles.forEach(b => {
      b.y -= b.vy; if (b.y < waterY + 6) { b.y = viewH - 16; b.x = 20 + rand() * (viewW - 40); }
      c.strokeStyle = 'rgba(224,242,254,0.48)'; c.lineWidth = 1.2;
      c.beginPath(); c.arc(b.x + Math.sin(nowMs * 0.003 + b.y * 0.05) * 3, b.y, b.r, 0, Math.PI * 2); c.stroke();
    });

    fishes.forEach(f => {
      f.x += f.dir * f.speed;
      if (f.x > viewW - 22) f.dir = -1; if (f.x < 22) f.dir = 1;
      drawFish(c, f, nowMs);
    });

    /* 3겹 파도 */
    for (let w = 0; w < 2; w++) {
      c.strokeStyle = w === 0 ? 'rgba(255,255,255,0.65)' : 'rgba(186,230,253,0.40)';
      c.lineWidth = 2.4; c.beginPath();
      for (let x = 0; x <= viewW; x += 14) {
        const wy = waterY + Math.sin(x * 0.04 + nowMs * 0.004 + w * 2) * (3.2 + w * 1.5);
        if (x === 0) c.moveTo(x, wy); else c.lineTo(x, wy);
      }
      c.stroke();
    }

    drawAnglerAndRod(c, waterY, nowMs);

    /* 빨간 낚시 찌 */
    if (phase !== 'caught') {
      const by = bobber.y + bobber.submerged * 18 + Math.sin(nowMs * 0.008) * 2;
      c.fillStyle = '#ef4444'; c.beginPath(); c.arc(bobber.x, by, 7, Math.PI, 0); c.fill();
      c.fillStyle = '#ffffff'; c.beginPath(); c.arc(bobber.x, by, 7, 0, Math.PI); c.fill();
      c.strokeStyle = '#0f172a'; c.lineWidth = 1.2; c.beginPath(); c.arc(bobber.x, by, 7, 0, Math.PI * 2); c.stroke();
    }

    /* 물보라 파티클 */
    for (let i = splashes.length - 1; i >= 0; i--) {
      const sp = splashes[i]; sp.x += sp.vx; sp.y += sp.vy; sp.vy += 0.22; sp.alpha -= 0.028;
      if (sp.alpha <= 0.02) { splashes.splice(i, 1); continue; }
      c.save(); c.globalAlpha = sp.alpha; c.fillStyle = sp.col; c.beginPath(); c.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2); c.fill(); c.restore();
    }

    /* 최종 낚아 올린 황금 대어 / 아기 거북이 점프 연출 */
    if (catchObj) {
      c.save(); c.translate(catchObj.x, catchObj.y); c.scale(catchObj.sc, catchObj.sc);
      c.shadowColor = '#ffd54f'; c.shadowBlur = 26;
      c.fillStyle = 'rgba(255, 248, 220, 0.28)'; c.beginPath(); c.arc(0, 0, 44, 0, Math.PI * 2); c.fill();
      c.shadowBlur = 0; c.textAlign = 'center'; c.textBaseline = 'middle';
      if (catchObj.isTurtle) {
        c.font = '52px sans-serif'; c.fillText('🐢', 0, -4);
        c.fillStyle = '#fef08a'; c.font = '900 14px -apple-system, sans-serif'; c.fillText('안녕! 다음에 또 만나!', 0, 32);
      } else {
        c.font = '50px sans-serif'; c.fillText('🐠', 0, -10);
        c.fillStyle = '#ffd54f'; c.font = '900 22px -apple-system, sans-serif'; c.fillText(catchObj.num + '번 대어!', 0, 26);
      }
      c.restore();
    }
    c.restore();
  }

  function setFishingCharge(ratio) {
    if (typeof isBusy !== 'undefined' && isBusy) return;
    chargeRatio = Math.max(0, Math.min(1, Number(ratio) || 0));
    updatePowerUI(chargeRatio);
    const now = performance.now();
    if (chargeRatio > 0.08 && now - lastClickAt > 95) { lastClickAt = now; playFishSFX('click', chargeRatio); }
    drawScene(now);
  }

  function stopFishingGame() {
    if (animId) { cancelAnimationFrame(animId); animId = null; }
    if (finishTimer) { clearTimeout(finishTimer); finishTimer = null; }
    phase = 'ready';
  }

  function prepareFishingScreen() {
    stopFishingGame();
    if (!resizeCanvas()) return;
    angler = ANGLERS[randInt(ANGLERS.length)];
    chargeRatio = 0; tension = 0; shakeAmt = 0; tapBoost = 0; phase = 'ready';
    initWorld(); updatePowerUI(0);
    setBadge('🎣 슬라이드 힘 조절로 찌를 던져 보세요!', false);
    const loop = now => {
      drawScene(now);
      if (phase === 'ready') animId = requestAnimationFrame(loop);
    };
    animId = requestAnimationFrame(loop);
  }

  function startFishingGame(power = 1) {
    if (typeof isBusy !== 'undefined' && isBusy) return;
    if (typeof getTargetCandidates !== 'function' || typeof getRemainingGifts !== 'function') return;
    const candidates = getTargetCandidates();
    if (!candidates.length || getRemainingGifts().length === 0) return;
    stopFishingGame(); resizeCanvas();
    isBusy = true;
    const backBtn = document.getElementById('fishingBackBtn'); if (backBtn) backBtn.disabled = true;
    if (window.VoiceStudio && typeof window.VoiceStudio.startGameBGM === 'function') window.VoiceStudio.startGameBGM('fishing', 15200);

    const targetSlotIdx = candidates[randInt(candidates.length)];
    const targetSlot = state.slots[targetSlotIdx];
    const isTurtle = targetSlot.type === 'kkwang';
    const castPow = Math.max(0.45, Math.min(1.45, Number(power) || Math.max(0.55, chargeRatio * 1.3)));
    chargeRatio = 0; tension = 0; shakeAmt = 0; tapBoost = 0; catchObj = null;
    const waterY = viewH * 0.40;
    const startX = 110, startY = waterY - 46;
    const landX = Math.min(viewW - 36, Math.max(135, 135 + castPow * (viewW - 190)));
    phase = 'cast';
    playFishSFX('cast');
    setBadge('🎣 휘익~ 낚싯줄을 힘껏 던졌습니다!', false);

    const startTime = performance.now();
    let plopDone = false, nib1 = false, nib2 = false, hitDone = false, caughtDone = false, lastReelAt = 0;

    function animate(now) {
      const elapsed = now - startTime;
      if (shakeAmt > 0.1) shakeAmt *= 0.88; else shakeAmt = 0;
      if (tapBoost > 0.01) tapBoost *= 0.94;

      if (elapsed < 1300) {
        const t = elapsed / 1300;
        bobber.x = startX + (landX - startX) * t;
        bobber.y = startY + (waterY - startY) * t - Math.sin(t * Math.PI) * 68;
        bobber.submerged = 0;
      } else if (elapsed < 4200) {
        if (!plopDone) { plopDone = true; phase = 'wait'; bobber.x = landX; bobber.y = waterY; playFishSFX('plop'); spawnSplash(landX, waterY, 16, '#e0f2fe'); setBadge('🌊 풍덩! 물고기가 다가오고 있어요...', false); }
        if (elapsed > 2200 && !nib1) { nib1 = true; bobber.submerged = 0.45; playFishSFX('nibble'); spawnSplash(landX, waterY, 6, '#bae6fd'); setBadge('👀 톡! 찌가 살짝 흔들렸어요!', false); }
        if (elapsed > 3200 && !nib2) { nib2 = true; bobber.submerged = 0.65; playFishSFX('nibble'); spawnSplash(landX, waterY, 8, '#bae6fd'); setBadge('💓 톡톡! 곧 입질이 올 것 같아요!', false); }
        bobber.submerged *= 0.93;
      } else if (elapsed < 12600) {
        if (!hitDone) { hitDone = true; phase = 'fight'; shakeAmt = 6; playFishSFX('splash'); spawnSplash(landX, waterY, 24, '#ffffff'); setBadge('⚡ HIT!! 대어가 물었어요! 화면을 톡톡 탭!', false); }
        const ft = (elapsed - 4200) / 8400;
        tension = Math.min(1, 0.38 + Math.abs(Math.sin(elapsed * 0.0055)) * 0.48 + tapBoost * 0.25);
        bobber.x = landX + Math.sin(elapsed * 0.013) * (36 * (1 - ft * 0.55));
        bobber.y = waterY;
        bobber.submerged = 0.72 + Math.sin(elapsed * 0.025) * 0.25;
        updatePowerUI(tension, '🔥 줄다리기 장력 ' + Math.round(tension * 100) + '% (화면 탭으로 응원!)');
        if (now - lastReelAt > (180 - tapBoost * 80)) { lastReelAt = now; playFishSFX('reel', tension); spawnSplash(bobber.x, waterY, 5, '#e0f2fe'); }
        if (ft > 0.65) setBadge('💪 거의 다 올라왔어요!! 조금만 더!!', false);
      } else {
        if (!caughtDone) {
          caughtDone = true; phase = 'caught'; shakeAmt = 7;
          playFishSFX('splash');
          playFishSFX(isTurtle ? 'gentle_turtle' : 'big_catch');
          spawnSplash(bobber.x, waterY, 34, '#fef08a');
          catchObj = { x: viewW * 0.5, y: waterY, sc: 0.4, isTurtle, num: targetSlot.number };
          setBadge(isTurtle ? '🐢 귀여운 아기 거북이 안녕! 다음엔 큰 선물이 올 거야! 💛' : '🎉 ' + targetSlot.number + '번 황금 대어 낚시 성공!! ✨', true);
        }
        const ct = Math.min(1, (elapsed - 12600) / 1400);
        const ease = 1 - Math.pow(1 - ct, 3);
        catchObj.y = waterY - ease * (waterY * 0.52);
        catchObj.sc = 0.45 + ease * 0.72;
      }

      drawScene(now);
      if (elapsed < 14300) { animId = requestAnimationFrame(animate); }
      else {
        animId = null;
        if (window.VoiceStudio && typeof window.VoiceStudio.stopGameBGM === 'function') window.VoiceStudio.stopGameBGM(true);
        finishTimer = setTimeout(() => { finishTimer = null; if (typeof finishTurn === 'function') finishTurn(targetSlotIdx); }, 850);
      }
    }
    animId = requestAnimationFrame(animate);
  }

  window.addEventListener('resize', () => {
    const scr = document.getElementById('screen-fishing');
    if (scr && scr.classList.contains('active') && !(typeof isBusy !== 'undefined' && isBusy)) prepareFishingScreen();
  });

  window.prepareFishingScreen = prepareFishingScreen;
  window.startFishingGame = startFishingGame;
  window.stopFishingGame = stopFishingGame;
  window.setFishingCharge = setFishingCharge;

  window.PatchFishingSelfCheck = function () {
    const checks = [
      { id: 1, name: '낚시 공개 API 노출 (prepare/start/stop/charge)', ok: (typeof prepareFishingScreen === 'function' && typeof startFishingGame === 'function' && typeof setFishingCharge === 'function') },
      { id: 2, name: '낚시 Canvas DOM 연결 확인', ok: ensureDOM() },
      { id: 3, name: 'SoundFX 오디오 연동 준비', ok: !!(window.SoundFX && typeof window.SoundFX.withRunningContext === 'function') }
    ];
    const allOk = checks.every(x => x.ok);
    console.log(allOk ? '✅ [Game 9: fishing.js 자가검증 3/3 PASS]' : '⚠️ [fishing.js 오류]', checks);
    return { allOk, checks };
  };
})();
