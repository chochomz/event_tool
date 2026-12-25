/* ==========================================================================
   가족 나눔 이벤트 - Game 10: starlight.js (v1.0 Star of Bethlehem)
   - 동방박사 3명과 낙타 행렬 + 오로라 밤하늘 + 별똥별 + 1~8번 베들레헴 별자리
   - 손가락 드래그 / 순차 터치 / 하단 슬라이드 자동완성 모두 지원
   - 맑은 하프·천사 차임벨 상승 음계 + 큰 별 회전 광선 & 황금 빛기둥 피날레
   ========================================================================== */
(function () {
  'use strict';

  const rand = () => (window.SecureUtil ? window.SecureUtil.random() : Math.random());
  const randInt = max => (window.SecureUtil ? window.SecureUtil.randomInt(max) : Math.floor(Math.random() * max));
  const HARP_SCALE = [523.25, 587.33, 659.25, 698.46, 783.99, 880.00, 987.77, 1046.50];

  let canvas = null, ctx = null, stageEl = null, viewW = 340, viewH = 440;
  let animId = null, autoTimer = null, finishTimer = null, inputBound = false;
  let phase = 'idle', nextIdx = 0, targetSlotIdx = -1, targetSlot = null;
  let dragging = false, ptrX = 0, ptrY = 0, lastSparkAt = 0;
  let finaleStart = 0, magiProg = 0;
  let nodes = [], bgStars = [], dust = [], shootingStar = null;

  function playStarSFX(type, step = 0) {
    const sfx = window.SoundFX;
    if (!sfx || typeof sfx.withRunningContext !== 'function') return;
    sfx.withRunningContext((c, bus) => {
      const now = c.currentTime;
      if (type === 'note') {
        const f = HARP_SCALE[step % HARP_SCALE.length];
        [1, 2, 3].forEach((mul, idx) => {
          const o = c.createOscillator(), g = c.createGain();
          o.type = idx === 0 ? 'triangle' : 'sine';
          o.frequency.setValueAtTime(f * mul, now);
          const vol = idx === 0 ? 0.34 : (idx === 1 ? 0.16 : 0.07);
          const dur = idx === 0 ? 0.65 : 0.35;
          g.gain.setValueAtTime(0.001, now);
          g.gain.linearRampToValueAtTime(vol, now + 0.012);
          g.gain.exponentialRampToValueAtTime(0.001, now + dur);
          o.connect(g); g.connect(bus); o.start(now); o.stop(now + dur + 0.04);
        });
      } else if (type === 'sparkle') {
        const o = c.createOscillator(), g = c.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(1600 + rand() * 1400, now);
        g.gain.setValueAtTime(0.055, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        o.connect(g); g.connect(bus); o.start(now); o.stop(now + 0.10);
      } else if (type === 'finale') {
        [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98].forEach((f, idx) => {
          const t = now + idx * 0.095;
          const o1 = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain();
          o1.type = 'triangle'; o2.type = 'sine';
          o1.frequency.setValueAtTime(f, t); o2.frequency.setValueAtTime(f * 0.5, t);
          g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(0.26, t + 0.02);
          g.gain.exponentialRampToValueAtTime(0.001, t + 1.35);
          o1.connect(g); o2.connect(g); g.connect(bus);
          o1.start(t); o2.start(t); o1.stop(t + 1.4); o2.stop(t + 1.4);
        });
      }
    });
  }

  function setBadge(text, done = false) {
    const el = document.getElementById('starlightStatusBadge');
    if (!el) return;
    el.textContent = text;
    el.classList.toggle('done', !!done);
  }

  function updateProgressUI() {
    const fill = document.getElementById('starlightPowerFill');
    const lbl = document.getElementById('starlightPowerLabel');
    const pct = Math.round((nextIdx / 8) * 100);
    if (fill) fill.style.width = pct + '%';
    if (lbl) lbl.textContent = nextIdx >= 8 ? '✨ 베들레헴의 큰 별이 완성되었어요! ✨' : '⭐ 별자리 완성도 ' + nextIdx + ' / 8 (차례대로 이어주세요)';
  }

  function spawnDust(x, y, cnt = 12, col = '#fde047') {
    for (let i = 0; i < cnt; i++) {
      if (dust.length > 120) dust.shift();
      const a = rand() * Math.PI * 2, sp = 0.8 + rand() * 3.2;
      dust.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, r: 1.5 + rand() * 2.8, col, alpha: 1 });
    }
  }

  function buildConstellation() {
    const cx = viewW * 0.5, cy = viewH * 0.45;
    const rx = Math.min(viewW * 0.35, 126), ry = Math.min(viewH * 0.25, 114);
    const shape = [
      [0, -1.0], [0.58, -0.58], [1.0, 0], [0.58, 0.58],
      [0, 1.0], [-0.58, 0.58], [-1.0, 0], [-0.58, -0.58]
    ];
    nodes = shape.map((pt, i) => ({
      num: i + 1, x: cx + pt[0] * rx, y: cy + pt[1] * ry, connected: false, pulse: 0
    }));
    bgStars = Array.from({ length: 44 }, () => ({
      x: rand() * viewW, y: 24 + rand() * (viewH * 0.72), r: 0.9 + rand() * 1.8, ph: rand() * Math.PI * 2
    }));
    dust = [];
    shootingStar = null;
  }

  function ensureTargetPicked() {
    if (targetSlotIdx >= 0 && targetSlot) return true;
    if (typeof getTargetCandidates !== 'function' || typeof getRemainingGifts !== 'function') return false;
    const candidates = getTargetCandidates();
    if (!candidates.length || getRemainingGifts().length === 0) return false;
    targetSlotIdx = candidates[randInt(candidates.length)];
    targetSlot = state.slots[targetSlotIdx];
    isBusy = true;
    const backBtn = document.getElementById('starlightBackBtn');
    if (backBtn) backBtn.disabled = true;
    if (window.VoiceStudio && typeof window.VoiceStudio.startGameBGM === 'function') {
      window.VoiceStudio.startGameBGM('starlight', 0);
    }
    return true;
  }

  function connectNextNode() {
    if (phase === 'finale' || nextIdx >= nodes.length) return;
    if (nextIdx === 0 && !ensureTargetPicked()) return;
    phase = 'drawing';
    const nd = nodes[nextIdx];
    nd.connected = true;
    nd.pulse = 1;
    playStarSFX('note', nextIdx);
    spawnDust(nd.x, nd.y, 18, '#fde047');
    spawnDust(nd.x, nd.y, 10, '#ffffff');
    nextIdx++;
    updateProgressUI();
    if (nextIdx < nodes.length) {
      setBadge('✨ ' + nextIdx + '번 별 연결! 다음은 ' + (nextIdx + 1) + '번 별이에요!', false);
    } else {
      triggerFinale();
    }
  }

  function triggerFinale() {
    if (autoTimer) { clearInterval(autoTimer); autoTimer = null; }
    phase = 'finale';
    dragging = false;
    finaleStart = performance.now();
    playStarSFX('finale');
    const cx = viewW * 0.5, cy = viewH * 0.45;
    spawnDust(cx, cy, 42, '#ffd54f');
    spawnDust(cx, cy, 24, '#e0f2fe');
    const isBless = !targetSlot || targetSlot.type === 'kkwang';
    setBadge(isBless ? '🌟 축복의 별빛이 가득해요! 다음 차례에 더 큰 기쁨이! 💛' : '✨ 베들레헴의 별 완성! ' + targetSlot.number + '번 선물 공개! ✨', true);
    const sw = document.getElementById('starlightSwipe');
    if (sw) sw.classList.add('disabled');
    finishTimer = setTimeout(() => {
      finishTimer = null;
      if (window.VoiceStudio && typeof window.VoiceStudio.stopGameBGM === 'function') window.VoiceStudio.stopGameBGM(true);
      if (typeof finishTurn === 'function' && targetSlotIdx >= 0) finishTurn(targetSlotIdx);
    }, 3400);
  }

  function getCanvasPos(e) {
    const rect = canvas.getBoundingClientRect();
    const pt = (e.touches && e.touches[0]) ? e.touches[0] : e;
    return { x: pt.clientX - rect.left, y: pt.clientY - rect.top };
  }

  function checkHitNode(x, y) {
    if (phase === 'finale' || nextIdx >= nodes.length) return;
    const nd = nodes[nextIdx];
    if (Math.hypot(x - nd.x, y - nd.y) <= 36) connectNextNode();
  }

  function ensureDOM() {
    canvas = document.getElementById('starlightCanvas');
    stageEl = document.getElementById('starlightStage');
    if (canvas) ctx = canvas.getContext('2d');
    if (canvas && !inputBound) {
      inputBound = true;
      const onStart = e => {
        if (phase === 'finale') return;
        if (window.SoundFX) window.SoundFX.unlock();
        const p = getCanvasPos(e);
        dragging = true; ptrX = p.x; ptrY = p.y;
        checkHitNode(p.x, p.y);
      };
      const onMove = e => {
        if (!dragging || phase === 'finale') return;
        const p = getCanvasPos(e);
        ptrX = p.x; ptrY = p.y;
        const now = performance.now();
        if (now - lastSparkAt > 55) {
          lastSparkAt = now;
          spawnDust(p.x, p.y, 2, '#fef08a');
          if (nextIdx > 0) playStarSFX('sparkle');
        }
        checkHitNode(p.x, p.y);
      };
      const onEnd = () => { dragging = false; };
      canvas.addEventListener('touchstart', onStart, { passive: true });
      canvas.addEventListener('touchmove', e => { onMove(e); if (dragging) e.preventDefault(); }, { passive: false });
      canvas.addEventListener('touchend', onEnd);
      canvas.addEventListener('touchcancel', onEnd);
      canvas.addEventListener('mousedown', onStart);
      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onEnd);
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

  function drawEightPointStar(c, x, y, outerR, innerR, rot) {
    c.save(); c.translate(x, y); c.rotate(rot); c.beginPath();
    for (let i = 0; i < 16; i++) {
      const r = i % 2 === 0 ? (i % 4 === 0 ? outerR : outerR * 0.72) : innerR;
      const a = (i * Math.PI) / 8;
      if (i === 0) c.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    c.closePath(); c.fill(); c.restore();
  }

  function drawScene(nowMs) {
    if (!ctx) return;
    const c = ctx;
    c.clearRect(0, 0, viewW, viewH);

    /* 1) 깊은 밤하늘 & 오로라 빛띠 */
    const sky = c.createLinearGradient(0, 0, 0, viewH);
    sky.addColorStop(0, '#04081d'); sky.addColorStop(0.55, '#111942'); sky.addColorStop(1, '#1e1b4b');
    c.fillStyle = sky; c.fillRect(0, 0, viewW, viewH);

    c.save(); c.globalAlpha = 0.16;
    const aur = c.createLinearGradient(0, 40, viewW, viewH * 0.55);
    aur.addColorStop(0, '#38bdf8'); aur.addColorStop(0.5, '#a855f7'); aur.addColorStop(1, '#fde047');
    c.fillStyle = aur;
    c.beginPath(); c.moveTo(0, viewH * 0.28);
    c.bezierCurveTo(viewW * 0.3, viewH * 0.12 + Math.sin(nowMs * 0.001) * 18, viewW * 0.7, viewH * 0.42, viewW, viewH * 0.22);
    c.lineTo(viewW, viewH * 0.48); c.lineTo(0, viewH * 0.52); c.closePath(); c.fill(); c.restore();

    /* 2) 반짝이는 밤하늘 잔별 & 별똥별 */
    bgStars.forEach(s => {
      const a = 0.32 + Math.abs(Math.sin(nowMs * 0.002 + s.ph)) * 0.68;
      c.save(); c.globalAlpha = a; c.fillStyle = '#fffbeb';
      c.beginPath(); c.arc(s.x, s.y, s.r, 0, Math.PI * 2); c.fill(); c.restore();
    });
    if (!shootingStar && rand() < 0.008) {
      shootingStar = { x: viewW * (0.2 + rand() * 0.7), y: 20 + rand() * 70, vx: -5.5, vy: 2.8, alpha: 1 };
    }
    if (shootingStar) {
      const ss = shootingStar;
      c.save(); c.globalAlpha = ss.alpha; c.strokeStyle = '#fef08a'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(ss.x, ss.y); c.lineTo(ss.x - ss.vx * 6, ss.y - ss.vy * 6); c.stroke(); c.restore();
      ss.x += ss.vx; ss.y += ss.vy; ss.alpha -= 0.028;
      if (ss.alpha <= 0.02) shootingStar = null;
    }

    /* 3) 유대 광야 사막 능선 & 베들레헴 작은 마을 + 동방박사 3명 행렬 */
    const hillY = viewH - 54;
    c.fillStyle = '#0f172a';
    c.beginPath(); c.moveTo(0, hillY + 12); c.quadraticCurveTo(viewW * 0.38, hillY - 18, viewW, hillY + 4); c.lineTo(viewW, viewH); c.lineTo(0, viewH); c.closePath(); c.fill();

    /* 베들레헴 작은 마구간 실루엣 & 따뜻한 등불 */
    const vx = viewW - 44, vy = hillY - 2;
    c.fillStyle = '#1e293b'; c.fillRect(vx - 16, vy - 14, 32, 20);
    c.beginPath(); c.moveTo(vx - 20, vy - 14); c.lineTo(vx, vy - 28); c.lineTo(vx + 20, vy - 14); c.closePath(); c.fill();
    c.fillStyle = '#fde047'; c.shadowColor = '#ffd54f'; c.shadowBlur = 12;
    c.fillRect(vx - 4, vy - 8, 8, 10); c.shadowBlur = 0;

    /* 동방박사 3명과 낙타 행렬 (별을 이을수록 베들레헴으로 전진!) */
    magiProg += ((nextIdx / 8) - magiProg) * 0.08;
    const baseMagiX = 24 + magiProg * (viewW - 135);
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '19px sans-serif';
    for (let m = 0; m < 3; m++) {
      const mx = baseMagiX + m * 22, my = hillY - 4 + Math.sin(nowMs * 0.006 + m) * 1.5;
      c.fillText('🐪', mx, my);
    }

    /* 4) 연결된 황금 별자리 선 & 다음 별 가이드 */
    if (nextIdx > 1) {
      c.save(); c.strokeStyle = '#ffd54f'; c.shadowColor = '#fde047'; c.shadowBlur = 14; c.lineWidth = 3.2; c.lineCap = 'round';
      c.beginPath(); c.moveTo(nodes[0].x, nodes[0].y);
      for (let i = 1; i < nextIdx; i++) c.lineTo(nodes[i].x, nodes[i].y);
      if (phase === 'finale') c.closePath();
      c.stroke(); c.restore();
    }
    if (phase !== 'finale' && nextIdx > 0 && nextIdx < nodes.length) {
      const prev = nodes[nextIdx - 1], cur = nodes[nextIdx];
      c.save(); c.strokeStyle = 'rgba(254, 240, 138, 0.38)'; c.lineWidth = 2; c.setLineDash([5, 6]);
      c.beginPath(); c.moveTo(prev.x, prev.y); c.lineTo(cur.x, cur.y); c.stroke(); c.setLineDash([]); c.restore();
      if (dragging) {
        c.save(); c.strokeStyle = '#fff8dc'; c.shadowColor = '#ffd54f'; c.shadowBlur = 10; c.lineWidth = 2.6;
        c.beginPath(); c.moveTo(prev.x, prev.y); c.lineTo(ptrX, ptrY); c.stroke(); c.restore();
      }
    }

    /* 5) 1~8번 별 노드 그리기 */
    nodes.forEach((nd, idx) => {
      if (nd.pulse > 0) nd.pulse = Math.max(0, nd.pulse - 0.04);
      const isTarget = (phase !== 'finale' && idx === nextIdx);
      const r = nd.connected ? 13.5 : (isTarget ? 15 + Math.sin(nowMs * 0.01) * 2.5 : 11.5);
      c.save();
      if (isTarget) {
        c.strokeStyle = 'rgba(255, 213, 79, 0.72)'; c.lineWidth = 2;
        c.beginPath(); c.arc(nd.x, nd.y, r + 6 + Math.sin(nowMs * 0.012) * 3, 0, Math.PI * 2); c.stroke();
      }
      c.shadowColor = nd.connected ? '#ffd54f' : '#38bdf8'; c.shadowBlur = nd.connected ? 18 : 8;
      c.fillStyle = nd.connected ? '#ffd54f' : (isTarget ? '#fef08a' : 'rgba(30, 41, 59, 0.92)');
      c.beginPath(); c.arc(nd.x, nd.y, r, 0, Math.PI * 2); c.fill();
      c.lineWidth = 2; c.strokeStyle = nd.connected ? '#ffffff' : '#fde047'; c.stroke();
      c.shadowBlur = 0; c.fillStyle = nd.connected || isTarget ? '#3a0b1b' : '#fef08a';
      c.font = '900 12.5px -apple-system, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(String(nd.num), nd.x, nd.y + 0.5);
      c.restore();
    });

    /* 6) 베들레헴의 큰 별 피날레 (회전 광선 + 황금 빛기둥 + 결과 공개) */
    if (phase === 'finale') {
      const ft = Math.min(1, (nowMs - finaleStart) / 1400);
      const ease = 1 - Math.pow(1 - ft, 3);
      const cx = viewW * 0.5, cy = viewH * 0.45;

      /* 베들레헴 마을 위로 내려오는 황금 빛기둥(Star Beam) */
      c.save(); c.globalAlpha = ease * 0.34;
      const beam = c.createLinearGradient(cx, cy, vx, vy);
      beam.addColorStop(0, '#fffbeb'); beam.addColorStop(0.6, '#ffd54f'); beam.addColorStop(1, 'rgba(255,213,79,0.05)');
      c.fillStyle = beam;
      c.beginPath(); c.moveTo(cx - 8, cy); c.lineTo(cx + 8, cy); c.lineTo(vx + 36, viewH); c.lineTo(vx - 36, viewH); c.closePath(); c.fill(); c.restore();

      /* 찬란한 8각 베들레헴 큰 별 */
      c.save(); c.shadowColor = '#ffd54f'; c.shadowBlur = 32;
      c.fillStyle = 'rgba(255, 248, 220, ' + (0.25 + ease * 0.22).toFixed(2) + ')';
      drawEightPointStar(c, cx, cy, 78 * ease, 24 * ease, nowMs * 0.0008);
      c.fillStyle = '#fffbeb';
      drawEightPointStar(c, cx, cy, 52 * ease, 16 * ease, -nowMs * 0.0005);
      c.restore();

      /* 큰 별 중앙 신비로운 결과 문구 */
      if (ft > 0.45) {
        const ta = Math.min(1, (ft - 0.45) / 0.55);
        const isBless = !targetSlot || targetSlot.type === 'kkwang';
        c.save(); c.globalAlpha = ta; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillStyle = '#3a0b1b'; c.font = '900 ' + (isBless ? 15 : 22) + 'px -apple-system, sans-serif';
        c.fillText(isBless ? '🌟 축복' : targetSlot.number + '번', cx, cy + 1);
        c.restore();
      }
    }

    /* 7) 황금 별가루 파티클 */
    for (let i = dust.length - 1; i >= 0; i--) {
      const d = dust[i]; d.x += d.vx; d.y += d.vy; d.alpha -= 0.026;
      if (d.alpha <= 0.02) { dust.splice(i, 1); continue; }
      c.save(); c.globalAlpha = d.alpha; c.fillStyle = d.col;
      c.beginPath(); c.arc(d.x, d.y, d.r, 0, Math.PI * 2); c.fill(); c.restore();
    }
  }

  function stopStarlightGame() {
    if (animId) { cancelAnimationFrame(animId); animId = null; }
    if (autoTimer) { clearInterval(autoTimer); autoTimer = null; }
    if (finishTimer) { clearTimeout(finishTimer); finishTimer = null; }
    dragging = false;
    phase = 'idle';
  }

  function prepareStarlightScreen() {
    stopStarlightGame();
    if (!resizeCanvas()) return;
    nextIdx = 0; targetSlotIdx = -1; targetSlot = null; magiProg = 0; phase = 'ready';
    buildConstellation();
    updateProgressUI();
    setBadge('✨ 1번 별부터 손가락으로 차례대로 이어보세요!', false);
    const loop = now => {
      drawScene(now);
      if (phase !== 'idle') animId = requestAnimationFrame(loop);
    };
    animId = requestAnimationFrame(loop);
  }

  function startStarlightGame() {
    if (phase === 'finale' || autoTimer) return;
    if (!ensureTargetPicked()) return;
    setBadge('✨ 베들레헴의 별빛이 자동으로 이어지고 있어요!', false);
    connectNextNode();
    autoTimer = setInterval(() => {
      if (phase === 'finale' || nextIdx >= nodes.length) { clearInterval(autoTimer); autoTimer = null; return; }
      connectNextNode();
    }, 520);
  }

  window.addEventListener('resize', () => {
    const scr = document.getElementById('screen-starlight');
    if (scr && scr.classList.contains('active') && !(typeof isBusy !== 'undefined' && isBusy) && nextIdx === 0) prepareStarlightScreen();
  });

  window.prepareStarlightScreen = prepareStarlightScreen;
  window.startStarlightGame = startStarlightGame;
  window.stopStarlightGame = stopStarlightGame;

  window.PatchStarlightSelfCheck = function () {
    const checks = [
      { id: 1, name: '베들레헴의 별 API 노출 (prepare/start/stop)', ok: (typeof prepareStarlightScreen === 'function' && typeof startStarlightGame === 'function' && typeof stopStarlightGame === 'function') },
      { id: 2, name: '별자리 Canvas DOM 연결 확인', ok: ensureDOM() },
      { id: 3, name: '하프 8음계 배열 무결성 확인', ok: (HARP_SCALE.length === 8) }
    ];
    const allOk = checks.every(x => x.ok);
    console.log(allOk ? '✅ [Game 10: starlight.js 자가검증 3/3 PASS]' : '⚠️ [starlight.js 오류]', checks);
    return { allOk, checks };
  };
})();
