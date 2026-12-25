/* ==========================================================================
   교회학교 즐거운 나눔 이벤트 - Game 10: starlight.js (v2.0 Random 13-Star Edition)
   - 암호 난수로 54개 밤하늘 별 배치 -> 1초마다 1개씩 13초간 13별 완전 무작위 연결
   - 번호 별(+1~+6) 합산 = 당첨 번호 / 나머지 별은 선물·축복 모양(🎁👑🕯️🕊️🎵💛⛪)
   - 동방박사 3명 전진 + 베들레헴 큰 별 회전 광선 & 황금 빛기둥 피날레
   ========================================================================== */
(function () {
  'use strict';

  const rand = () => (window.SecureUtil ? window.SecureUtil.random() : Math.random());
  const randInt = max => (window.SecureUtil ? window.SecureUtil.randomInt(max) : Math.floor(Math.random() * max));
  const shuffle = arr => (window.SecureUtil ? window.SecureUtil.shuffle(arr) : arr.slice().sort(() => Math.random() - 0.5));

  const HARP_SCALE = [523.25, 587.33, 659.25, 698.46, 783.99, 880.00, 987.77, 1046.50, 1174.66, 1318.51];
  const GIFT_ICONS = ['🎁', '👑', '🕯️', '🕊️', '🎵', '💛', '⛪', '🌟'];
  const TOTAL_STARS = 13;

  let canvas = null, ctx = null, stageEl = null, viewW = 340, viewH = 440;
  let animId = null, finishTimer = null;
  let phase = 'ready', skyStars = [], pathNodes = [], dust = [], shootingStar = null;
  let connectedCount = 0, runningSum = 0, sumParts = [];
  let activeSegProg = 0, finaleStart = 0, magiProg = 0;
  let targetSlotIdx = -1, targetSlot = null;

  /* 13개 별에 번호별(합=targetNum) + 선물모양별 무작위 배분 (수학 100% 보장) */
  function buildNodePayloads(target) {
    const icons = shuffle(GIFT_ICONS.concat(GIFT_ICONS));
    if (!target || target.type === 'kkwang') {
      return Array.from({ length: TOTAL_STARS }, (_, i) => ({ kind: 'icon', icon: icons[i % icons.length], val: 0 }));
    }
    const num = Math.max(1, Math.min(60, Number(target.number) || 1));
    let count = num <= 3 ? num : (num <= 10 ? 3 + randInt(2) : (num <= 28 ? 5 + randInt(2) : 7 + randInt(3)));
    count = Math.max(1, Math.min(num, Math.min(9, count)));

    const vals = new Array(count).fill(1);
    let rem = num - count;
    while (rem > 0) {
      const i = randInt(count);
      if (vals[i] < 9) { vals[i]++; rem--; }
    }
    const shuffledVals = shuffle(vals);

    const slots = new Array(TOTAL_STARS).fill(null);
    const useLastClimax = rand() < 0.78;
    let vIdx = 0;
    if (useLastClimax) {
      slots[TOTAL_STARS - 1] = { kind: 'num', val: shuffledVals[vIdx++] };
    }
    const pool = shuffle(Array.from({ length: useLastClimax ? TOTAL_STARS - 1 : TOTAL_STARS }, (_, i) => i));
    while (vIdx < shuffledVals.length) {
      slots[pool[vIdx - (useLastClimax ? 1 : 0)]] = { kind: 'num', val: shuffledVals[vIdx] };
      vIdx++;
    }
    for (let i = 0; i < TOTAL_STARS; i++) {
      if (!slots[i]) slots[i] = { kind: 'icon', icon: icons[i % icons.length], val: 0 };
    }
    return slots;
  }

  function playStarSFX(type, step = 0) {
    const sfx = window.SoundFX;
    if (!sfx || typeof sfx.withRunningContext !== 'function') return;
    sfx.withRunningContext((c, bus) => {
      const now = c.currentTime;
      if (type === 'num_star') {
        const f = HARP_SCALE[step % HARP_SCALE.length];
        [1, 1.5, 2].forEach((mul, idx) => {
          const o = c.createOscillator(), g = c.createGain();
          o.type = idx === 0 ? 'triangle' : 'sine';
          o.frequency.setValueAtTime(f * mul, now + idx * 0.03);
          g.gain.setValueAtTime(0.001, now + idx * 0.03);
          g.gain.linearRampToValueAtTime(idx === 0 ? 0.30 : 0.16, now + idx * 0.03 + 0.01);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.55 + idx * 0.05);
          o.connect(g); g.connect(bus); o.start(now + idx * 0.03); o.stop(now + 0.65);
        });
      } else if (type === 'icon_star') {
        const f = HARP_SCALE[(step + 2) % HARP_SCALE.length];
        const o = c.createOscillator(), g = c.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(f, now);
        g.gain.setValueAtTime(0.001, now); g.gain.linearRampToValueAtTime(0.22, now + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
        o.connect(g); g.connect(bus); o.start(now); o.stop(now + 0.45);
      } else if (type === 'finale') {
        [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98].forEach((f, idx) => {
          const t = now + idx * 0.09, o1 = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain();
          o1.type = 'triangle'; o2.type = 'sine';
          o1.frequency.setValueAtTime(f, t); o2.frequency.setValueAtTime(f * 0.5, t);
          g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(0.26, t + 0.02);
          g.gain.exponentialRampToValueAtTime(0.001, t + 1.35);
          o1.connect(g); o2.connect(g); g.connect(bus); o1.start(t); o2.start(t); o1.stop(t + 1.4); o2.stop(t + 1.4);
        });
      }
    });
  }

  function ensureDOM() {
    canvas = document.getElementById('starlightCanvas');
    stageEl = document.getElementById('starlightStage');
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
    const el = document.getElementById('starlightStatusBadge');
    if (!el) return;
    el.textContent = text;
    el.classList.toggle('done', !!done);
  }

  function updateProgressUI(text) {
    const fill = document.getElementById('starlightPowerFill');
    const lbl = document.getElementById('starlightPowerLabel');
    const pct = Math.round((connectedCount / TOTAL_STARS) * 100);
    if (fill) fill.style.width = pct + '%';
    if (lbl) lbl.textContent = text || ('⭐ 연결 ' + connectedCount + ' / ' + TOTAL_STARS + '별 · 현재 합계: ' + runningSum + '번');
  }

  function spawnDust(x, y, cnt = 14, col = '#fde047') {
    for (let i = 0; i < cnt; i++) {
      if (dust.length > 140) dust.shift();
      const a = rand() * Math.PI * 2, sp = 0.8 + rand() * 3.6;
      dust.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: 1.6 + rand() * 3.0, col, alpha: 1 });
    }
  }

  /* 54개 밤하늘 별 완전 무작위 분포 (암호난수 기반) */
  function buildRandomSky() {
    skyStars = [];
    const cols = 9, rows = 6;
    const padX = Math.max(28, viewW * 0.08), topY = 48, botY = viewH - 86;
    const cellW = (viewW - padX * 2) / cols, cellH = (botY - topY) / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        skyStars.push({
          x: padX + c * cellW + (0.18 + rand() * 0.64) * cellW,
          y: topY + r * cellH + (0.18 + rand() * 0.64) * cellH,
          r: 1.2 + rand() * 2.1,
          ph: rand() * Math.PI * 2
        });
      }
    }
    dust = [];
    shootingStar = null;
  }

  /* 54개 별 중 할 때마다 전혀 다른 13개 무작위 별자리 경로 생성 */
  function buildRandomPath(payloads) {
    const pool = skyStars.map((s, idx) => ({ idx, x: s.x, y: s.y }));
    const used = new Set();
    const picked = [];
    let cur = pool[randInt(pool.length)];
    used.add(cur.idx); picked.push(cur);

    const minGap = Math.min(viewW, viewH) * 0.14;
    const idealMax = Math.min(viewW, viewH) * 0.44;
    for (let step = 1; step < TOTAL_STARS; step++) {
      const avail = pool.filter(p => !used.has(p.idx));
      const medium = avail.filter(p => { const d = Math.hypot(p.x - cur.x, p.y - cur.y); return d >= minGap && d <= idealMax; });
      const cands = medium.length >= 3 ? medium : avail;
      cur = cands[randInt(cands.length)];
      used.add(cur.idx); picked.push(cur);
    }
    pathNodes = picked.map((p, i) => ({
      x: p.x, y: p.y, kind: payloads[i].kind, val: payloads[i].val, icon: payloads[i].icon || '', pulse: 0
    }));
  }

  function drawEightStar(c, x, y, outR, inR, rot) {
    c.save(); c.translate(x, y); c.rotate(rot); c.beginPath();
    for (let i = 0; i < 16; i++) {
      const r = i % 2 === 0 ? (i % 4 === 0 ? outR : outR * 0.70) : inR, a = (i * Math.PI) / 8;
      if (i === 0) c.moveTo(Math.cos(a) * r, Math.sin(a) * r); else c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    c.closePath(); c.fill(); c.restore();
  }

  function drawScene(nowMs) {
    if (!ctx) return;
    const c = ctx, sc = Math.min(1.45, Math.max(0.95, Math.min(viewW, viewH) / 360));
    c.clearRect(0, 0, viewW, viewH);

    const sky = c.createLinearGradient(0, 0, 0, viewH);
    sky.addColorStop(0, '#04081d'); sky.addColorStop(0.55, '#111942'); sky.addColorStop(1, '#1e1b4b');
    c.fillStyle = sky; c.fillRect(0, 0, viewW, viewH);

    /* 은은한 오로라 은하수 */
    c.save(); c.globalAlpha = 0.16;
    const aur = c.createLinearGradient(0, 40, viewW, viewH * 0.6);
    aur.addColorStop(0, '#38bdf8'); aur.addColorStop(0.5, '#a855f7'); aur.addColorStop(1, '#fde047');
    c.fillStyle = aur;
    c.beginPath(); c.moveTo(0, viewH * 0.28);
    c.bezierCurveTo(viewW * 0.3, viewH * 0.10 + Math.sin(nowMs * 0.001) * 20, viewW * 0.7, viewH * 0.44, viewW, viewH * 0.20);
    c.lineTo(viewW, viewH * 0.48); c.lineTo(0, viewH * 0.54); c.closePath(); c.fill(); c.restore();

    /* 수많은 반짝이는 밤하늘 별들 */
    skyStars.forEach(s => {
      const a = 0.28 + Math.abs(Math.sin(nowMs * 0.0024 + s.ph)) * 0.72;
      c.save(); c.globalAlpha = a; c.fillStyle = '#fffbeb';
      c.beginPath(); c.arc(s.x, s.y, s.r * sc, 0, Math.PI * 2); c.fill(); c.restore();
    });

    if (!shootingStar && rand() < 0.012) {
      shootingStar = { x: viewW * (0.2 + rand() * 0.7), y: 20 + rand() * 70, vx: -6, vy: 3, alpha: 1 };
    }
    if (shootingStar) {
      const ss = shootingStar;
      c.save(); c.globalAlpha = ss.alpha; c.strokeStyle = '#fef08a'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(ss.x, ss.y); c.lineTo(ss.x - ss.vx * 6, ss.y - ss.vy * 6); c.stroke(); c.restore();
      ss.x += ss.vx; ss.y += ss.vy; ss.alpha -= 0.028;
      if (ss.alpha <= 0.02) shootingStar = null;
    }

    /* 유대 광야 사막 언덕 & 베들레헴 마구간 + 동방박사 3명 전진 */
    const hillY = viewH - 54;
    c.fillStyle = '#0f172a';
    c.beginPath(); c.moveTo(0, hillY + 12); c.quadraticCurveTo(viewW * 0.38, hillY - 18, viewW, hillY + 4); c.lineTo(viewW, viewH); c.lineTo(0, viewH); c.closePath(); c.fill();
    const vx = viewW - 46, vy = hillY - 2;
    c.fillStyle = '#1e293b'; c.fillRect(vx - 18, vy - 15, 36, 22);
    c.beginPath(); c.moveTo(vx - 22, vy - 15); c.lineTo(vx, vy - 30); c.lineTo(vx + 22, vy - 15); c.closePath(); c.fill();
    c.fillStyle = '#fde047'; c.shadowColor = '#ffd54f'; c.shadowBlur = 14; c.fillRect(vx - 4, vy - 8, 8, 10); c.shadowBlur = 0;
    magiProg += ((connectedCount / TOTAL_STARS) - magiProg) * 0.08;
    const baseMagiX = 26 + magiProg * (viewW - 144);
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = Math.round(19 * Math.min(1.25, sc)) + 'px sans-serif';
    for (let m = 0; m < 3; m++) c.fillText('🐪', baseMagiX + m * 24, hillY - 4 + Math.sin(nowMs * 0.006 + m) * 1.5);

    /* 무작위 13별 별자리 황금 선 연결 */
    if (connectedCount >= 2) {
      c.save(); c.strokeStyle = '#ffd54f'; c.shadowColor = '#fde047'; c.shadowBlur = 14; c.lineWidth = 2.8 * sc; c.lineCap = 'round'; c.lineJoin = 'round';
      c.beginPath(); c.moveTo(pathNodes[0].x, pathNodes[0].y);
      for (let i = 1; i < connectedCount; i++) c.lineTo(pathNodes[i].x, pathNodes[i].y);
      c.stroke(); c.restore();
    }

    /* 현재 다음 별로 날아가는 빛줄기 혜성 */
    if (phase === 'running' && connectedCount >= 1 && connectedCount < TOTAL_STARS && activeSegProg > 0) {
      const a = pathNodes[connectedCount - 1], b = pathNodes[connectedCount];
      const bx = a.x + (b.x - a.x) * activeSegProg, by = a.y + (b.y - a.y) * activeSegProg;
      c.save(); c.strokeStyle = '#fffbeb'; c.shadowColor = '#38bdf8'; c.shadowBlur = 14; c.lineWidth = 2.6 * sc;
      c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(bx, by); c.stroke();
      c.fillStyle = '#ffffff'; c.beginPath(); c.arc(bx, by, 5 * sc, 0, Math.PI * 2); c.fill(); c.restore();
    }

    /* 연결된 별들 (번호 별 + 선물/축복 모양 별) */
    for (let i = 0; i < connectedCount; i++) {
      const nd = pathNodes[i];
      if (nd.pulse > 0) nd.pulse = Math.max(0, nd.pulse - 0.035);
      const r = (nd.kind === 'num' ? 15.5 : 13.5) * sc + nd.pulse * 6;
      c.save();
      c.shadowColor = nd.kind === 'num' ? '#ffd54f' : '#38bdf8';
      c.shadowBlur = nd.kind === 'num' ? 20 : 14;
      c.fillStyle = nd.kind === 'num' ? '#ffd54f' : 'rgba(30, 41, 59, 0.92)';
      c.beginPath(); c.arc(nd.x, nd.y, r, 0, Math.PI * 2); c.fill();
      c.lineWidth = 2.2; c.strokeStyle = nd.kind === 'num' ? '#ffffff' : '#fde047'; c.stroke();
      c.shadowBlur = 0; c.textAlign = 'center'; c.textBaseline = 'middle';
      if (nd.kind === 'num') {
        c.fillStyle = '#3a0b1b'; c.font = '900 ' + Math.round(13.5 * sc) + 'px -apple-system, sans-serif';
        c.fillText('+' + nd.val, nd.x, nd.y + 0.5);
      } else {
        c.font = Math.round(15 * sc) + 'px sans-serif';
        c.fillText(nd.icon, nd.x, nd.y + 0.5);
      }
      c.restore();
    }

    /* 13별 완성 베들레헴 큰 별 피날레 */
    if (phase === 'finale') {
      const ft = Math.min(1, (nowMs - finaleStart) / 1300), ease = 1 - Math.pow(1 - ft, 3);
      const cx = viewW * 0.5, cy = viewH * 0.44;
      c.save(); c.globalAlpha = ease * 0.36;
      const beam = c.createLinearGradient(cx, cy, vx, vy);
      beam.addColorStop(0, '#fffbeb'); beam.addColorStop(0.6, '#ffd54f'); beam.addColorStop(1, 'rgba(255,213,79,0.05)');
      c.fillStyle = beam; c.beginPath(); c.moveTo(cx - 10, cy); c.lineTo(cx + 10, cy); c.lineTo(vx + 40, viewH); c.lineTo(vx - 40, viewH); c.closePath(); c.fill(); c.restore();
      c.save(); c.shadowColor = '#ffd54f'; c.shadowBlur = 34;
      c.fillStyle = 'rgba(255, 248, 220, ' + (0.25 + ease * 0.24).toFixed(2) + ')';
      drawEightStar(c, cx, cy, 86 * sc * ease, 26 * sc * ease, nowMs * 0.0009);
      c.fillStyle = '#fffbeb';
      drawEightStar(c, cx, cy, 58 * sc * ease, 18 * sc * ease, -nowMs * 0.0005);
      c.restore();
      if (ft > 0.42) {
        const ta = Math.min(1, (ft - 0.42) / 0.58), isBless = !targetSlot || targetSlot.type === 'kkwang';
        c.save(); c.globalAlpha = ta; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillStyle = '#3a0b1b'; c.font = '900 ' + Math.round((isBless ? 16 : 24) * sc) + 'px -apple-system, sans-serif';
        c.fillText(isBless ? '🌟 축복' : targetSlot.number + '번', cx, cy + 1); c.restore();
      }
    }

    for (let i = dust.length - 1; i >= 0; i--) {
      const d = dust[i]; d.x += d.vx; d.y += d.vy; d.alpha -= 0.025;
      if (d.alpha <= 0.02) { dust.splice(i, 1); continue; }
      c.save(); c.globalAlpha = d.alpha; c.fillStyle = d.col;
      c.beginPath(); c.arc(d.x, d.y, d.r, 0, Math.PI * 2); c.fill(); c.restore();
    }
  }

  function stopStarlightGame() {
    if (animId) { cancelAnimationFrame(animId); animId = null; }
    if (finishTimer) { clearTimeout(finishTimer); finishTimer = null; }
    phase = 'ready';
  }

  function prepareStarlightScreen() {
    stopStarlightGame();
    if (!resizeCanvas()) return;
    connectedCount = 0; runningSum = 0; sumParts = []; activeSegProg = 0; magiProg = 0; pathNodes = []; phase = 'ready';
    buildRandomSky();
    updateProgressUI('✨ 밀어서 13초 무작위 별자리 여행 시작!');
    setBadge('✨ 1초마다 무작위 별이 이어지며 번호가 합산돼요!', false);
    const loop = now => { drawScene(now); if (phase === 'ready') animId = requestAnimationFrame(loop); };
    animId = requestAnimationFrame(loop);
  }

  function startStarlightGame() {
    if (typeof isBusy !== 'undefined' && isBusy) return;
    if (typeof getTargetCandidates !== 'function' || typeof getRemainingGifts !== 'function') return;
    const candidates = getTargetCandidates();
    if (!candidates.length || getRemainingGifts().length === 0) return;
    stopStarlightGame(); resizeCanvas();
    isBusy = true;
    const backBtn = document.getElementById('starlightBackBtn'); if (backBtn) backBtn.disabled = true;
    if (window.VoiceStudio && typeof window.VoiceStudio.startGameBGM === 'function') window.VoiceStudio.startGameBGM('starlight', 15500);

    targetSlotIdx = candidates[randInt(candidates.length)];
    targetSlot = state.slots[targetSlotIdx];
    buildRandomSky();
    buildRandomPath(buildNodePayloads(targetSlot));
    connectedCount = 0; runningSum = 0; sumParts = []; activeSegProg = 0; magiProg = 0;
    phase = 'running';

    const startTime = performance.now();
    function revealStep(idx) {
      connectedCount = idx + 1;
      const nd = pathNodes[idx];
      nd.pulse = 1;
      if (nd.kind === 'num') {
        runningSum += nd.val;
        sumParts.push('+' + nd.val);
        playStarSFX('num_star', idx);
        spawnDust(nd.x, nd.y, 22, '#ffd54f');
        setBadge('✨ ' + connectedCount + '/13별: 숫자 +' + nd.val + ' 발견! (합계 ' + runningSum + '번)', false);
      } else {
        playStarSFX('icon_star', idx);
        spawnDust(nd.x, nd.y, 14, '#38bdf8');
        setBadge('✨ ' + connectedCount + '/13별: ' + nd.icon + ' 축복 별 연결! (합계 ' + runningSum + '번)', false);
      }
      const eq = sumParts.length ? ' (' + sumParts.join(' ') + ')' : '';
      updateProgressUI('⭐ ' + connectedCount + '/13별 · 현재 합계: ' + runningSum + '번' + eq);
    }

    revealStep(0);

    function animate(now) {
      const elapsed = now - startTime;
      if (phase === 'running') {
        const targetIdx = Math.min(TOTAL_STARS - 1, Math.floor(elapsed / 1000));
        const frac = (elapsed % 1000) / 1000;
        activeSegProg = Math.min(1, frac / 0.85);
        if (targetIdx >= connectedCount) {
          revealStep(targetIdx);
          if (connectedCount >= TOTAL_STARS) {
            phase = 'finale'; finaleStart = now; activeSegProg = 0;
            playStarSFX('finale');
            spawnDust(viewW * 0.5, viewH * 0.44, 46, '#ffd54f');
            spawnDust(viewW * 0.5, viewH * 0.44, 24, '#e0f2fe');
            const isBless = !targetSlot || targetSlot.type === 'kkwang';
            setBadge(isBless ? '🌟 13별 완성! 축복의 별빛이 가득해요! 💛' : '✨ 13별 완성! 최종 합계 ' + targetSlot.number + '번 당첨! ✨', true);
            updateProgressUI(isBless ? '🌟 축복의 별빛! 다음 기회에 더 큰 기쁨이!' : '🏆 최종 합계 ' + targetSlot.number + '번 확정!');
            if (window.VoiceStudio && typeof window.VoiceStudio.stopGameBGM === 'function') window.VoiceStudio.stopGameBGM(true);
            finishTimer = setTimeout(() => { finishTimer = null; if (typeof finishTurn === 'function') finishTurn(targetSlotIdx); }, 2500);
          }
        }
      }
      drawScene(now);
      if (phase === 'running' || (phase === 'finale' && now - finaleStart < 2550)) {
        animId = requestAnimationFrame(animate);
      } else {
        animId = null;
      }
    }
    animId = requestAnimationFrame(animate);
  }

  window.addEventListener('resize', () => {
    const scr = document.getElementById('screen-starlight');
    if (scr && scr.classList.contains('active') && !(typeof isBusy !== 'undefined' && isBusy)) prepareStarlightScreen();
  });

  window.prepareStarlightScreen = prepareStarlightScreen;
  window.startStarlightGame = startStarlightGame;
  window.stopStarlightGame = stopStarlightGame;
  window.StarlightEngine = { buildNodePayloads };

  window.PatchStarlightSelfCheck = function () {
    let mathOk = true;
    for (let n = 1; n <= 60; n++) {
      const arr = buildNodePayloads({ type: 'gift', number: n });
      const sum = arr.reduce((a, b) => a + (b.val || 0), 0);
      if (arr.length !== TOTAL_STARS || sum !== n) { mathOk = false; break; }
    }
    const kk = buildNodePayloads({ type: 'kkwang' });
    if (kk.length !== TOTAL_STARS || kk.some(x => x.val !== 0)) mathOk = false;
    const checks = [
      { id: 1, name: '13별 무작위 합산(1~30번 & 꽝) 수학 100% 검증', ok: mathOk },
      { id: 2, name: '베들레헴의 별 API 노출 확인', ok: (typeof prepareStarlightScreen === 'function' && typeof startStarlightGame === 'function') },
      { id: 3, name: '별자리 Canvas DOM 연결 확인', ok: ensureDOM() }
    ];
    const allOk = checks.every(x => x.ok);
    console.log(allOk ? '✅ [Game 10: starlight.js v2.0 자가검증 3/3 PASS]' : '⚠️ [starlight.js 오류]', checks);
    return { allOk, checks };
  };
})();
