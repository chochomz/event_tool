/* ==========================================================================
   교회학교 즐거운 나눔 이벤트 - Game 9: fishing.js (v2.0 Dynamic Two-Hand Edition)
   - 아이가 두 손으로 낚싯대를 잡고 휨에 따라 몸 전체가 함께 움직이는 연동 애니메이션
   - 13초 4패턴 다이나믹 실랑이(좌우돌진 -> 1차점프 -> 심해잠수 -> 무지개 대인양)
   - 갈매기·수면윤슬·파문·무지개 물보라·아기거북이 따뜻한 격려 연출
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
  const RAINBOW = ['#fde047', '#38bdf8', '#fb7185', '#34d399', '#c084fc', '#ffffff'];

  let canvas = null, ctx = null, stageEl = null, viewW = 340, viewH = 440;
  let animId = null, finishTimer = null, tapBound = false;
  let phase = 'ready', angler = ANGLERS[0], chargeRatio = 0, lastClickAt = 0;
  let tension = 0, bodyLean = 0, rodBend = 0, shakeAmt = 0, tapBoost = 0, sweatAlpha = 0;
  let fishes = [], bubbles = [], splashes = [], ripples = [], clouds = [], gulls = [];
  let bobber = { x: 180, y: 170, submerged: 0 };
  let peekFish = null, catchObj = null, hitBannerAlpha = 0;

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
      } else if (type === 'hit') {
        [660, 990].forEach((f, idx) => {
          const t = now + idx * 0.06, o = c.createOscillator(), g = c.createGain();
          o.type = 'triangle'; o.frequency.setValueAtTime(f, t);
          g.gain.setValueAtTime(0.34, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
          o.connect(g); g.connect(bus); o.start(t); o.stop(t + 0.24);
        });
      } else if (type === 'reel') {
        const o = c.createOscillator(), g = c.createGain();
        o.type = 'square'; o.frequency.setValueAtTime(720 + val * 420, now);
        g.gain.setValueAtTime(0.11, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.032);
        o.connect(g); g.connect(bus); o.start(now); o.stop(now + 0.038);
      } else if (type === 'splash') {
        const len = Math.floor(c.sampleRate * 0.52), buf = c.createBuffer(1, len, c.sampleRate), ch = buf.getChannelData(0);
        for (let i = 0; i < len; i++) ch[i] = (rand() * 2 - 1) * Math.pow(1 - i / len, 1.45);
        const src = c.createBufferSource(); src.buffer = buf;
        const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.setValueAtTime(1500, now); bp.frequency.exponentialRampToValueAtTime(420, now + 0.48);
        const g = c.createGain(); g.gain.setValueAtTime(0.54, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
        src.connect(bp); bp.connect(g); g.connect(bus); src.start(now);
      } else if (type === 'gentle_turtle') {
        [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
          const t = now + idx * 0.09, o = c.createOscillator(), g = c.createGain();
          o.type = 'sine'; o.frequency.setValueAtTime(f, t);
          g.gain.setValueAtTime(0.24, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
          o.connect(g); g.connect(bus); o.start(t); o.stop(t + 0.30);
        });
      } else if (type === 'big_catch') {
        [587.33, 739.99, 880.0, 1174.66, 1479.98].forEach((f, idx) => {
          const t = now + idx * 0.068, o = c.createOscillator(), g = c.createGain();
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
          tapBoost = Math.min(1, tapBoost + 0.38);
          playFishSFX('reel', 1.35);
          spawnSplash(bobber.x, viewH * 0.42, 12, true);
          spawnRipple(bobber.x, viewH * 0.42);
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

  function spawnSplash(x, y, cnt = 14, rainbow = false) {
    for (let i = 0; i < cnt; i++) {
      if (splashes.length > 120) splashes.shift();
      const a = -Math.PI * (0.12 + rand() * 0.76), sp = 2.4 + rand() * 5.8;
      const col = rainbow ? RAINBOW[randInt(RAINBOW.length)] : (i % 2 === 0 ? '#ffffff' : '#bae6fd');
      splashes.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: 2.2 + rand() * 3.8, col, alpha: 0.96 });
    }
  }

  function spawnRipple(x, y) {
    if (ripples.length > 10) ripples.shift();
    ripples.push({ x, y, r: 6, maxR: 54, alpha: 0.85 });
  }

  function initWorld() {
    const waterY = viewH * 0.42;
    clouds = [{ x: 40, y: 46, s: 0.95 }, { x: viewW * 0.58, y: 36, s: 1.15 }, { x: viewW * 0.86, y: 64, s: 0.78 }];
    gulls = [{ x: viewW * 0.35, y: 58, sp: 0.42, ph: 0 }, { x: viewW * 0.72, y: 74, sp: 0.34, ph: 2.2 }];
    bubbles = Array.from({ length: 18 }, () => ({ x: 20 + rand() * (viewW - 40), y: waterY + 20 + rand() * (viewH - waterY - 30), r: 1.8 + rand() * 3.4, vy: 0.38 + rand() * 0.72 }));
    splashes = []; ripples = []; peekFish = null; catchObj = null; hitBannerAlpha = 0;
    const eligible = typeof getEligibleIndices === 'function' ? getEligibleIndices() : [];
    const sample = eligible.slice(0, 10);
    fishes = sample.map((slotIdx, i) => {
      const s = state.slots[slotIdx], dir = i % 2 === 0 ? 1 : -1;
      return { slotIdx, slot: s, x: 30 + rand() * (viewW - 60), y: waterY + 42 + ((i + 0.5) / Math.max(1, sample.length)) * (viewH - waterY - 78), dir, speed: 0.6 + rand() * 0.8, col: FISH_COLORS[i % FISH_COLORS.length], sz: s.type === 'kkwang' ? 16 : (17 + rand() * 5) };
    });
    bobber = { x: Math.min(viewW * 0.42, 180), y: waterY - 24, submerged: 0 };
  }

  function drawFish(c, f, nowMs) {
    c.save(); c.translate(f.x, f.y); c.scale(f.dir, 1);
    const wag = Math.sin(nowMs * 0.013 + f.slotIdx) * 0.25;
    if (f.slot.type === 'kkwang') {
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '24px sans-serif'; c.fillText('🐢', 0, 0);
    } else {
      c.fillStyle = f.col; c.beginPath(); c.ellipse(0, 0, f.sz, f.sz * 0.56, 0, 0, Math.PI * 2); c.fill();
      c.strokeStyle = 'rgba(255,255,255,0.68)'; c.lineWidth = 1.4; c.stroke();
      c.save(); c.translate(-f.sz * 0.92, 0); c.rotate(wag);
      c.beginPath(); c.moveTo(0, 0); c.lineTo(-9, -7); c.lineTo(-9, 7); c.closePath(); c.fill(); c.restore();
      c.fillStyle = '#0f172a'; c.beginPath(); c.arc(f.sz * 0.45, -2.5, 2.2, 0, Math.PI * 2); c.fill();
      c.scale(f.dir, 1); c.fillStyle = '#ffffff'; c.font = '900 10.5px -apple-system, sans-serif';
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(f.slot.number), 0, 1);
    }
    c.restore();
  }

  /* 두 손으로 낚싯대를 꽉 잡고 휘어짐에 따라 전신이 함께 움직이는 귀여운 아이 낚시꾼 */
  function drawTwoHandAnglerAndRod(c, waterY, nowMs) {
    const dockW = Math.min(132, viewW * 0.34);
    const dockY = waterY - 8;
    c.fillStyle = '#78350f'; c.fillRect(0, dockY, dockW, 13);
    c.fillStyle = '#451a03'; c.fillRect(20, dockY + 13, 11, 46); c.fillRect(dockW - 28, dockY + 13, 11, 46);
    c.fillStyle = '#d97706'; c.fillRect(0, dockY, dockW, 4);

    const baseX = dockW * 0.52, baseY = dockY - 2;
    const sc = Math.min(1.22, Math.max(0.95, viewW / 360));
    c.save(); c.translate(baseX, baseY); c.scale(sc, sc);

    /* 응원 황금 오라 (화면 탭 부스트 시) */
    if (tapBoost > 0.12) {
      c.save(); c.globalAlpha = tapBoost * 0.55; c.fillStyle = '#fde047'; c.shadowColor = '#ffd54f'; c.shadowBlur = 18;
      c.beginPath(); c.arc(0, -30, 34, 0, Math.PI * 2); c.fill(); c.restore();
    }

    /* 다리 (부두 위에서 단단히 버티는 자세) */
    c.strokeStyle = '#1e293b'; c.lineWidth = 7; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-6, -16); c.lineTo(-12, -2); c.moveTo(6, -16); c.lineTo(13, -2); c.stroke();
    c.fillStyle = '#f43f5e'; c.fillRect(-16, -4, 9, 4); c.fillRect(9, -4, 9, 4);

    /* 상체 + 머리 + 두 팔 + 낚싯대 손잡이가 bodyLean 각도로 일체 회전! */
    c.save();
    c.translate(0, -16);
    c.rotate(bodyLean);

    /* 조끼 상체 */
    c.fillStyle = angler.vest;
    c.beginPath(); c.roundRect(-13, -24, 26, 25, 7); c.fill();
    c.strokeStyle = '#ffffff'; c.lineWidth = 1.6; c.stroke();

    /* 머리 & 모자 */
    c.fillStyle = '#fde68a'; c.beginPath(); c.arc(0, -35, 12.5, 0, Math.PI * 2); c.fill();
    c.fillStyle = angler.hair; c.beginPath(); c.arc(-2, -37, 12.5, Math.PI * 0.75, Math.PI * 1.9); c.fill();
    c.fillStyle = angler.hat; c.beginPath(); c.arc(0, -39, 13.5, Math.PI, 0); c.fill(); c.fillRect(-16, -40, 33, 3.8);
    c.fillStyle = '#0f172a'; c.beginPath(); c.arc(5, -34, 1.9, 0, Math.PI * 2); c.fill();
    /* 힘쓰는 표정 입 & 땀방울 */
    c.strokeStyle = '#991b1b'; c.lineWidth = 1.6; c.beginPath();
    if (phase === 'fight') c.arc(6, -29, 2.8, Math.PI, 0); else c.arc(5, -30, 3.2, 0.1, Math.PI * 0.9);
    c.stroke();
    if (sweatAlpha > 0.1) {
      c.save(); c.globalAlpha = sweatAlpha; c.font = '13px sans-serif'; c.fillText('💦', -20, -42 + Math.sin(nowMs * 0.02) * 3); c.restore();
    }

    /* 두 손이 낚싯대 손잡이(grip1, grip2)를 꽉 잡고 함께 움직임! */
    const buttX = 6, buttY = -12;
    const grip1X = 16, grip1Y = -18;
    const grip2X = 25, grip2Y = -24;
    /* 뒤쪽 왼팔 */
    c.strokeStyle = '#fcd34d'; c.lineWidth = 5.5; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-4, -18); c.lineTo(grip2X, grip2Y); c.stroke();
    /* 앞쪽 오른팔 */
    c.strokeStyle = '#fde68a'; c.lineWidth = 6;
    c.beginPath(); c.moveTo(6, -16); c.lineTo(grip1X, grip1Y); c.stroke();

    /* 낚싯대 손잡이(코르크) + 릴 */
    c.strokeStyle = '#92400e'; c.lineWidth = 5;
    c.beginPath(); c.moveTo(buttX, buttY); c.lineTo(grip2X + 4, grip2Y - 2); c.stroke();
    c.fillStyle = '#cbd5e1'; c.beginPath(); c.arc(grip1X + 4, grip1Y + 4, 4.5, 0, Math.PI * 2); c.fill();
    /* 양손 주먹 */
    c.fillStyle = '#fde68a'; c.strokeStyle = '#b45309'; c.lineWidth = 1.1;
    c.beginPath(); c.arc(grip1X, grip1Y, 4.2, 0, Math.PI * 2); c.fill(); c.stroke();
    c.beginPath(); c.arc(grip2X, grip2Y, 4.2, 0, Math.PI * 2); c.fill(); c.stroke();

    /* 월드 좌표로 낚싯대 시작점 계산 후 탄성 U자 휨 낚싯대 그리기 */
    const cosL = Math.cos(bodyLean), sinL = Math.sin(bodyLean);
    const startLocalX = grip2X + 3, startLocalY = grip2Y - 2;
    const worldStartX = baseX + (startLocalX * cosL - startLocalY * sinL) * sc;
    const worldStartY = baseY + (-16 + startLocalX * sinL + startLocalY * cosL) * sc;
    c.restore();
    c.restore();

    const rodLen = Math.min(115, viewW * 0.28);
    const tipX = worldStartX + rodLen * 0.88 - chargeRatio * 26 + rodBend * 0.35;
    const tipY = worldStartY - rodLen * 0.62 + rodBend;
    const ctrlX = worldStartX + rodLen * 0.52;
    const ctrlY = worldStartY - rodLen * 0.72 + rodBend * 0.22;
    c.strokeStyle = '#fde047'; c.lineWidth = 3.4; c.lineCap = 'round';
    c.beginPath(); c.moveTo(worldStartX, worldStartY); c.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY); c.stroke();
    c.strokeStyle = phase === 'fight' && tension > 0.72 ? '#fef08a' : 'rgba(255,255,255,0.82)';
    c.lineWidth = phase === 'fight' ? 1.8 : 1.4;
    c.beginPath(); c.moveTo(tipX, tipY); c.lineTo(bobber.x, bobber.y + bobber.submerged * 18); c.stroke();
  }

  function drawScene(nowMs) {
    if (!ctx) return;
    const c = ctx, waterY = viewH * 0.42;
    c.clearRect(0, 0, viewW, viewH);
    c.save();
    if (shakeAmt > 0.2) c.translate((rand() - 0.5) * shakeAmt, (rand() - 0.5) * shakeAmt);

    const sky = c.createLinearGradient(0, 0, 0, waterY);
    sky.addColorStop(0, '#0284c7'); sky.addColorStop(0.6, '#38bdf8'); sky.addColorStop(1, '#e0f2fe');
    c.fillStyle = sky; c.fillRect(0, 0, viewW, waterY);

    const sunG = c.createRadialGradient(viewW - 48, 50, 6, viewW - 48, 50, 56);
    sunG.addColorStop(0, '#fffbeb'); sunG.addColorStop(0.35, 'rgba(254,240,138,0.85)'); sunG.addColorStop(1, 'rgba(254,240,138,0)');
    c.fillStyle = sunG; c.beginPath(); c.arc(viewW - 48, 50, 56, 0, Math.PI * 2); c.fill();

    clouds.forEach(cl => {
      cl.x += 0.14 * cl.s; if (cl.x > viewW + 44) cl.x = -44;
      c.fillStyle = 'rgba(255,255,255,0.82)';
      c.beginPath(); c.arc(cl.x, cl.y, 13 * cl.s, 0, Math.PI * 2); c.arc(cl.x + 12 * cl.s, cl.y - 4, 15 * cl.s, 0, Math.PI * 2); c.arc(cl.x + 24 * cl.s, cl.y, 12 * cl.s, 0, Math.PI * 2); c.fill();
    });

    /* 날아가는 갈매기 2마리 */
    c.strokeStyle = 'rgba(15, 23, 42, 0.55)'; c.lineWidth = 1.8;
    gulls.forEach(g => {
      g.x += g.sp; if (g.x > viewW + 24) g.x = -24;
      const flap = Math.sin(nowMs * 0.008 + g.ph) * 4;
      c.beginPath(); c.moveTo(g.x - 8, g.y + flap); c.quadraticCurveTo(g.x - 4, g.y - 4, g.x, g.y); c.quadraticCurveTo(g.x + 4, g.y - 4, g.x + 8, g.y + flap); c.stroke();
    });

    const sea = c.createLinearGradient(0, waterY, 0, viewH);
    sea.addColorStop(0, '#0ea5e9'); sea.addColorStop(0.42, '#0369a1'); sea.addColorStop(1, '#082f49');
    c.fillStyle = sea; c.fillRect(0, waterY, viewW, viewH - waterY);

    c.save(); c.fillStyle = 'rgba(186,230,253,0.09)';
    for (let i = 0; i < 4; i++) {
      const rx = 50 + i * (viewW * 0.24) + Math.sin(nowMs * 0.0009 + i) * 16;
      c.beginPath(); c.moveTo(rx, waterY); c.lineTo(rx + 32, waterY); c.lineTo(rx - 14, viewH); c.lineTo(rx - 48, viewH); c.closePath(); c.fill();
    }
    c.restore();

    c.fillStyle = '#0c4a6e'; c.fillRect(0, viewH - 20, viewW, 20);
    for (let i = 0; i < 7; i++) {
      const sx = 24 + i * ((viewW - 48) / 6), sway = Math.sin(nowMs * 0.0022 + i) * 9;
      c.strokeStyle = 'rgba(16, 185, 129, 0.58)'; c.lineWidth = 4; c.lineCap = 'round';
      c.beginPath(); c.moveTo(sx, viewH); c.quadraticCurveTo(sx + sway, viewH - 24, sx + sway * 0.6, viewH - 48); c.stroke();
    }

    bubbles.forEach(b => {
      b.y -= b.vy; if (b.y < waterY + 6) { b.y = viewH - 16; b.x = 20 + rand() * (viewW - 40); }
      c.strokeStyle = 'rgba(224,242,254,0.52)'; c.lineWidth = 1.2;
      c.beginPath(); c.arc(b.x + Math.sin(nowMs * 0.003 + b.y * 0.05) * 3, b.y, b.r, 0, Math.PI * 2); c.stroke();
    });

    fishes.forEach(f => { f.x += f.dir * f.speed; if (f.x > viewW - 22) f.dir = -1; if (f.x < 22) f.dir = 1; drawFish(c, f, nowMs); });

    /* 수면 윤슬 반짝임 & 2겹 파도 */
    for (let i = 0; i < 6; i++) {
      const sx = ((i * 71 + nowMs * 0.02) % (viewW - 40)) + 20;
      c.fillStyle = 'rgba(255,255,255,' + (0.25 + Math.abs(Math.sin(nowMs * 0.004 + i)) * 0.45).toFixed(2) + ')';
      c.fillRect(sx, waterY + 4 + (i % 3) * 6, 14, 2);
    }
    for (let w = 0; w < 2; w++) {
      c.strokeStyle = w === 0 ? 'rgba(255,255,255,0.72)' : 'rgba(186,230,253,0.42)'; c.lineWidth = 2.4; c.beginPath();
      for (let x = 0; x <= viewW; x += 14) {
        const wy = waterY + Math.sin(x * 0.04 + nowMs * 0.0045 + w * 2) * (3.2 + w * 1.6);
        if (x === 0) c.moveTo(x, wy); else c.lineTo(x, wy);
      }
      c.stroke();
    }

    /* 원형 수면 파문(Ripples) */
    for (let i = ripples.length - 1; i >= 0; i--) {
      const rp = ripples[i]; rp.r += 1.6; rp.alpha -= 0.03;
      if (rp.alpha <= 0.02 || rp.r > rp.maxR) { ripples.splice(i, 1); continue; }
      c.save(); c.globalAlpha = rp.alpha; c.strokeStyle = '#ffffff'; c.lineWidth = 1.8;
      c.beginPath(); c.ellipse(rp.x, rp.y, rp.r, rp.r * 0.28, 0, 0, Math.PI * 2); c.stroke(); c.restore();
    }

    /* 2막: 수면 위로 반쯤 튀어오르는 대어 점프 예고 */
    if (peekFish && peekFish.alpha > 0.02) {
      c.save(); c.globalAlpha = peekFish.alpha; c.translate(peekFish.x, peekFish.y); c.rotate(peekFish.rot);
      c.shadowColor = '#ffd54f'; c.shadowBlur = 18; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.font = '44px sans-serif'; c.fillText(peekFish.emoji, 0, 0); c.restore();
    }

    drawTwoHandAnglerAndRod(c, waterY, nowMs);

    if (phase !== 'caught') {
      const by = bobber.y + bobber.submerged * 18 + Math.sin(nowMs * 0.009) * 2;
      c.fillStyle = '#ef4444'; c.beginPath(); c.arc(bobber.x, by, 7.5, Math.PI, 0); c.fill();
      c.fillStyle = '#ffffff'; c.beginPath(); c.arc(bobber.x, by, 7.5, 0, Math.PI); c.fill();
      c.strokeStyle = '#0f172a'; c.lineWidth = 1.2; c.beginPath(); c.arc(bobber.x, by, 7.5, 0, Math.PI * 2); c.stroke();
    }

    for (let i = splashes.length - 1; i >= 0; i--) {
      const sp = splashes[i]; sp.x += sp.vx; sp.y += sp.vy; sp.vy += 0.21; sp.alpha -= 0.026;
      if (sp.alpha <= 0.02) { splashes.splice(i, 1); continue; }
      c.save(); c.globalAlpha = sp.alpha; c.fillStyle = sp.col; c.beginPath(); c.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2); c.fill(); c.restore();
    }

    if (hitBannerAlpha > 0.02) {
      c.save(); c.globalAlpha = hitBannerAlpha; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.shadowColor = '#f43f5e'; c.shadowBlur = 20; c.fillStyle = '#ffd54f'; c.font = '900 32px -apple-system, sans-serif';
      c.fillText('⚡ BIG HIT!! ⚡', viewW * 0.5, viewH * 0.28); c.restore();
    }

    if (catchObj) {
      c.save(); c.translate(catchObj.x, catchObj.y); c.rotate(catchObj.rot); c.scale(catchObj.sc, catchObj.sc);
      c.shadowColor = '#ffd54f'; c.shadowBlur = 30;
      c.fillStyle = 'rgba(255, 248, 220, 0.30)'; c.beginPath(); c.arc(0, 0, 48, 0, Math.PI * 2); c.fill();
      c.shadowBlur = 0; c.textAlign = 'center'; c.textBaseline = 'middle';
      if (catchObj.isTurtle) {
        c.font = '56px sans-serif'; c.fillText('🐢', 0, -6);
        c.fillStyle = '#fef08a'; c.font = '900 14px -apple-system, sans-serif'; c.fillText('안녕! 다음에 또 만나! 💛', 0, 34);
      } else {
        c.font = '54px sans-serif'; c.fillText('🐠', 0, -10);
        c.fillStyle = '#ffd54f'; c.font = '900 24px -apple-system, sans-serif'; c.fillText(catchObj.num + '번 대어!', 0, 28);
      }
      c.restore();
    }
    c.restore();
  }

  function setFishingCharge(ratio) {
    if (typeof isBusy !== 'undefined' && isBusy) return;
    chargeRatio = Math.max(0, Math.min(1, Number(ratio) || 0));
    bodyLean = -chargeRatio * 0.34;
    rodBend = -chargeRatio * 18;
    updatePowerUI(chargeRatio);
    const now = performance.now();
    if (chargeRatio > 0.08 && now - lastClickAt > 95) { lastClickAt = now; playFishSFX('click', chargeRatio); }
    drawScene(now);
  }

  function stopFishingGame() {
    if (animId) { cancelAnimationFrame(animId); animId = null; }
    if (finishTimer) { clearTimeout(finishTimer); finishTimer = null; }
    phase = 'ready'; bodyLean = 0; rodBend = 0;
  }

  function prepareFishingScreen() {
    stopFishingGame();
    if (!resizeCanvas()) return;
    const baseA = ANGLERS[randInt(ANGLERS.length)];
    const hPalF = (window.AudienceMode && typeof window.AudienceMode.getHairPalette === 'function') ? window.AudienceMode.getHairPalette() : null;
    angler = Object.assign({}, baseA, hPalF ? { hair: hPalF[randInt(hPalF.length)] } : {});
    chargeRatio = 0; tension = 0; bodyLean = 0; rodBend = 0; shakeAmt = 0; tapBoost = 0; sweatAlpha = 0; phase = 'ready';
    initWorld(); updatePowerUI(0);
    setBadge('🎣 슬라이드 힘 조절로 찌를 던져 보세요!', false);
    const loop = now => { drawScene(now); if (phase === 'ready') animId = requestAnimationFrame(loop); };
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
    if (window.VoiceStudio && typeof window.VoiceStudio.startGameBGM === 'function') window.VoiceStudio.startGameBGM('fishing', 15600);

    const targetSlotIdx = candidates[randInt(candidates.length)];
    const targetSlot = state.slots[targetSlotIdx];
    const isTurtle = targetSlot.type === 'kkwang';
    const castPow = Math.max(0.45, Math.min(1.45, Number(power) || Math.max(0.55, chargeRatio * 1.3)));
    chargeRatio = 0; tension = 0; shakeAmt = 0; tapBoost = 0; sweatAlpha = 0; catchObj = null; peekFish = null;
    const waterY = viewH * 0.42;
    const startX = Math.min(130, viewW * 0.34), startY = waterY - 50;
    const landX = Math.min(viewW - 42, Math.max(startX + 45, startX + 45 + castPow * (viewW - startX - 95)));
    phase = 'cast'; playFishSFX('cast');
    setBadge('🎣 휘익~ 두 손으로 힘껏 던졌습니다!', false);

    const startTime = performance.now();
    let plopDone = false, hitDone = false, jump1Done = false, caughtDone = false, lastReelAt = 0;

    function animate(now) {
      const elapsed = now - startTime;
      if (shakeAmt > 0.1) shakeAmt *= 0.88; else shakeAmt = 0;
      if (tapBoost > 0.01) tapBoost *= 0.94;
      if (hitBannerAlpha > 0.01) hitBannerAlpha = Math.max(0, hitBannerAlpha - 0.025);

      if (elapsed < 1150) {
        const t = elapsed / 1150;
        bodyLean = -0.32 + t * 0.56;
        rodBend = -12 + t * 20;
        bobber.x = startX + (landX - startX) * t;
        bobber.y = startY + (waterY - startY) * t - Math.sin(t * Math.PI) * 76;
        bobber.submerged = 0;
      } else if (elapsed < 2250) {
        if (!plopDone) { plopDone = true; phase = 'wait'; bobber.x = landX; bobber.y = waterY; playFishSFX('plop'); spawnSplash(landX, waterY, 18, false); spawnRipple(landX, waterY); setBadge('🌊 풍덩! 커다란 그림자가 다가와요!', false); }
        bodyLean *= 0.90; rodBend *= 0.90;
      } else if (elapsed < 15200) {
        /* 13초 4패턴 다이나믹 실랑이 */
        const fightMs = elapsed - 2250;
        const ft = fightMs / 12950;
        if (!hitDone) { hitDone = true; phase = 'fight'; hitBannerAlpha = 1; shakeAmt = 7; playFishSFX('hit'); playFishSFX('splash'); spawnSplash(landX, waterY, 26, true); spawnRipple(landX, waterY); }

        let pullWave = 0;
        if (fightMs < 3200) {
          /* 1막: 좌우 급돌진 */
          pullWave = Math.sin(fightMs * 0.0075);
          bobber.x = landX + Math.sin(fightMs * 0.0085) * Math.min(72, viewW * 0.20);
          tension = 0.52 + Math.abs(pullWave) * 0.34;
          setBadge('⚡ 1막: 대어가 좌우로 질주해요! (화면 탭 응원!)', false);
        } else if (fightMs < 6300) {
          /* 2막: 수면 1차 꼬리 점프 예고! */
          const jt = (fightMs - 3200) / 3100;
          pullWave = Math.sin(fightMs * 0.011);
          bobber.x = landX + Math.cos(fightMs * 0.006) * 44;
          tension = 0.62 + Math.abs(pullWave) * 0.30;
          if (jt > 0.25 && jt < 0.72) {
            if (!jump1Done) { jump1Done = true; shakeAmt = 6; playFishSFX('splash'); spawnSplash(bobber.x, waterY, 28, true); spawnRipple(bobber.x, waterY); }
            const jh = Math.sin(((jt - 0.25) / 0.47) * Math.PI);
            peekFish = { x: bobber.x, y: waterY + 12 - jh * 62, rot: (jt - 0.48) * 1.4, alpha: Math.min(1, jh * 1.6), emoji: isTurtle ? '🐢' : '🐠' };
          } else { peekFish = null; }
          setBadge('🌊 2막: 우와!! 물 위로 살짝 뛰어올랐어요!!', false);
        } else if (fightMs < 9900) {
          /* 3막: 심해 잠수 최대 U자 휨 & 아이 전신 뒤로 버팀! */
          peekFish = null;
          pullWave = -0.75 + Math.sin(fightMs * 0.014) * 0.35;
          bobber.x = landX + Math.sin(fightMs * 0.015) * 28;
          tension = Math.min(1, 0.78 + Math.abs(Math.sin(fightMs * 0.012)) * 0.20 + tapBoost * 0.15);
          sweatAlpha = 0.95;
          setBadge('💪 3막: 심해로 버티는 중! 두 손 꽉 잡고 힘내라!!', false);
        } else {
          /* 4막: 최후 폭풍 릴링 (낚싯대 당기며 끌려옴!) */
          const lt = (fightMs - 9900) / 3050;
          pullWave = -0.88 - lt * 0.20 + Math.sin(fightMs * 0.018) * 0.22;
          bobber.x = landX + (viewW * 0.5 - landX) * lt + Math.sin(fightMs * 0.02) * 18 * (1 - lt);
          tension = Math.min(1, 0.72 + lt * 0.26);
          sweatAlpha = 0.85 * (1 - lt);
          setBadge('🔥 4막: 거의 다 올라왔어요!! 마지막 힘내라!!', false);
        }

        /* 낚싯대 휨 & 아이 몸 전체 연동 물리! */
        const targetRodBend = 26 + tension * 52 + Math.sin(fightMs * 0.022) * 7;
        const targetLean = pullWave * 0.34 - tapBoost * 0.18;
        rodBend += (targetRodBend - rodBend) * 0.18;
        bodyLean += (targetLean - bodyLean) * 0.16;
        bobber.y = waterY;
        bobber.submerged = 0.68 + tension * 0.32;
        updatePowerUI(tension, '💪 실랑이 ' + Math.min(13, Math.ceil(fightMs / 1000)) + '/13초 · 장력 ' + Math.round(tension * 100) + '%');

        if (now - lastReelAt > (175 - tapBoost * 75)) {
          lastReelAt = now;
          playFishSFX('reel', tension);
          spawnSplash(bobber.x, waterY, 7, tension > 0.78);
          if (rand() < 0.45) spawnRipple(bobber.x, waterY);
        }
      } else {
        if (!caughtDone) {
          caughtDone = true; phase = 'caught'; shakeAmt = 8; sweatAlpha = 0; peekFish = null;
          bodyLean = -0.30; rodBend = -8;
          playFishSFX('splash');
          playFishSFX(isTurtle ? 'gentle_turtle' : 'big_catch');
          spawnSplash(viewW * 0.5, waterY, 44, true);
          spawnRipple(viewW * 0.5, waterY);
          catchObj = { x: viewW * 0.5, y: waterY, sc: 0.4, rot: -0.4, isTurtle, num: targetSlot.number };
          setBadge(isTurtle ? '🐢 귀여운 아기 거북이 안녕! 다음엔 큰 선물이 올 거야! 💛' : '🎉 ' + targetSlot.number + '번 황금 대어 낚시 성공!! ✨', true);
        }
        const ct = Math.min(1, (elapsed - 15200) / 1400);
        const ease = 1 - Math.pow(1 - ct, 3);
        catchObj.y = waterY - ease * (waterY * 0.54);
        catchObj.sc = 0.48 + ease * 0.78;
        catchObj.rot = Math.sin(ct * Math.PI * 2) * 0.18 * (1 - ct);
      }

      drawScene(now);
      if (elapsed < 16800) { animId = requestAnimationFrame(animate); }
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
      { id: 1, name: '낚시 v2.0 공개 API 노출 확인', ok: (typeof prepareFishingScreen === 'function' && typeof startFishingGame === 'function' && typeof setFishingCharge === 'function') },
      { id: 2, name: '낚시 Canvas DOM 연결 확인', ok: ensureDOM() },
      { id: 3, name: '양손+몸 연동 렌더러 탑재 확인', ok: (typeof drawTwoHandAnglerAndRod === 'function') }
    ];
    const allOk = checks.every(x => x.ok);
    console.log(allOk ? '✅ [Game 9: fishing.js v2.0 자가검증 3/3 PASS]' : '⚠️ [fishing.js 오류]', checks);
    return { allOk, checks };
  };
})();
