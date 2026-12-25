/* ==========================================================================
   26년도 성탄절 가족 나눔 이벤트 - Game 5: claw.js (v1.0)
   - 크리스마스 인형뽑기 (산타 크레인 머신 + 16종 밀봉 선물박스 + 15초 밀당)
   - 약 65% 확률 1차 훼이크 낙하 반전 + 배출구 앞 초긴장 흔들림 연출
   ========================================================================== */
(function () {
  'use strict';

  const rand = () => (window.SecureUtil ? window.SecureUtil.random() : Math.random());
  const randInt = max => (window.SecureUtil ? window.SecureUtil.randomInt(max) : Math.floor(Math.random() * max));
  const shuffle = arr => (window.SecureUtil ? window.SecureUtil.shuffle(arr) : arr.slice().sort(() => Math.random() - 0.5));

  let canvas = null;
  let ctx = null;
  let stageEl = null;
  let viewW = 340;
  let viewH = 440;
  let animId = null;
  let finishTimer = null;

  let pileItems = [];
  let clawState = {
    x: 170, y: 74, open: 1, swing: 0,
    grabbedIdx: -1, chuteFlash: 0
  };

  /* -------------------- 크레인 전용 효과음 -------------------- */
  function playClawSFX(type) {
    const sfx = window.SoundFX;
    if (!sfx || !sfx.getContextAndBus) return;
    const { ctx: c, bus } = sfx.getContextAndBus();
    if (!c || !bus) return;
    const now = c.currentTime;

    if (type === 'grab') {
      /* 집게 찰칵! */
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'square';
      o.frequency.setValueAtTime(520, now);
      o.frequency.exponentialRampToValueAtTime(980, now + 0.06);
      g.gain.setValueAtTime(0.24, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      o.connect(g); g.connect(bus);
      o.start(now); o.stop(now + 0.1);
    } else if (type === 'drop') {
      /* 훼이크 미끄러짐 "띠용~ 툭!" */
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(480, now);
      o.frequency.exponentialRampToValueAtTime(125, now + 0.34);
      g.gain.setValueAtTime(0.32, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
      o.connect(g); g.connect(bus);
      o.start(now); o.stop(now + 0.4);
    } else if (type === 'heart') {
      /* 아슬아슬 심장박동 쿵! */
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(125, now);
      o.frequency.exponentialRampToValueAtTime(46, now + 0.22);
      g.gain.setValueAtTime(0.55, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      o.connect(g); g.connect(bus);
      o.start(now); o.stop(now + 0.28);
    } else if (type === 'goal') {
      /* 배출구 골인 딩동! */
      [784, 1046.5].forEach((f, idx) => {
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(f, now + idx * 0.11);
        g.gain.setValueAtTime(0.36, now + idx * 0.11);
        g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.11 + 0.35);
        o.connect(g); g.connect(bus);
        o.start(now + idx * 0.11); o.stop(now + idx * 0.11 + 0.38);
      });
    }
  }

  function ensureDOM() {
    canvas = document.getElementById('clawCanvas');
    stageEl = document.getElementById('clawStage');
    if (canvas) ctx = canvas.getContext('2d');
    return !!(canvas && ctx && stageEl);
  }

  function resizeCanvas() {
    if (!ensureDOM()) return;
    viewW = Math.max(260, stageEl.clientWidth);
    viewH = Math.max(300, stageEl.clientHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(viewW * dpr);
    canvas.height = Math.round(viewH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function setBadge(text, done = false) {
    const el = document.getElementById('clawStatusBadge');
    if (!el) return;
    el.textContent = text;
    el.classList.toggle('done', !!done);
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

  function getLayoutMetrics() {
    const railY = 58;
    const floorY = viewH - 22;
    const chuteW = Math.max(76, Math.round(viewW * 0.24));
    const chuteX = 10;
    const chuteY = floorY - 96;
    const playLeft = chuteX + chuteW + 18;
    const playRight = viewW - 22;
    return { railY, floorY, chuteX, chuteY, chuteW, chuteH: 96, playLeft, playRight };
  }

  /* 남은 선물 + 꽝을 배출구 오른쪽 바닥에 수북이 배치 */
  function buildPile(forceTopSlotIdx = -1) {
    const m = getLayoutMetrics();
    const eligible = typeof getEligibleIndices === 'function' ? getEligibleIndices() : [];
    let shuffled = shuffle(eligible);
    if (shuffled.length > 18) {
      if (forceTopSlotIdx >= 0) {
        const others = shuffled.filter(i => i !== forceTopSlotIdx).slice(0, 17);
        shuffled = shuffle(others);
        shuffled.push(forceTopSlotIdx);
      } else {
        shuffled = shuffled.slice(0, 18);
      }
    } else if (forceTopSlotIdx >= 0) {
      const pos = shuffled.indexOf(forceTopSlotIdx);
      if (pos >= 0) { shuffled.splice(pos, 1); shuffled.push(forceTopSlotIdx); }
    }
    const total = shuffled.length;
    if (!total) { pileItems = []; return; }

    const areaW = Math.max(120, m.playRight - m.playLeft);
    const cols = Math.max(3, Math.min(5, Math.ceil(total / 3)));
    const boxSize = Math.max(36, Math.min(54, Math.floor((areaW / cols) * 0.92)));
    const stepX = cols > 1 ? (areaW - boxSize) / (cols - 1) : 0;

    pileItems = shuffled.map((slotIdx, i) => {
      const row = Math.floor(i / cols);
      const col = i % cols;
      const stagger = (row % 2 === 1) ? stepX * 0.34 : 0;
      const baseX = m.playLeft + boxSize * 0.5 + col * stepX + stagger + (rand() - 0.5) * 8;
      const x = Math.max(m.playLeft + boxSize * 0.45, Math.min(m.playRight - boxSize * 0.45, baseX));
      const y = m.floorY - boxSize * 0.5 - row * (boxSize * 0.68) + (rand() - 0.5) * 4;
      const slot = state.slots[slotIdx];
      return {
        slotIdx,
        slot,
        x, y,
        homeX: x, homeY: y,
        size: boxSize,
        rot: (rand() - 0.5) * 0.24,
        falling: false,
        inChute: false,
        vy: 0
      };
    });
  }

  function drawItem(c, item, isGrabbed) {
    const s = item.slot;
    const sz = item.size;
    c.save();
    c.translate(item.x, item.y);
    c.rotate(item.rot);

    if (isGrabbed) {
      c.shadowColor = '#ffd54f';
      c.shadowBlur = 16;
    }

    if (s.type === 'kkwang') {
      /* 보라빛 투명 꽝 캡슐 */
      const r = sz * 0.48;
      const grad = c.createRadialGradient(-r * 0.3, -r * 0.3, 3, 0, 0, r);
      grad.addColorStop(0, '#c084fc');
      grad.addColorStop(0.65, '#6d28d9');
      grad.addColorStop(1, '#3b0764');
      c.beginPath();
      c.arc(0, 0, r, 0, Math.PI * 2);
      c.fillStyle = grad;
      c.fill();
      c.lineWidth = 2.4;
      c.strokeStyle = '#fde047';
      c.stroke();

      c.shadowBlur = 0;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = `${Math.round(sz * 0.40)}px sans-serif`;
      c.fillText('🤣', 0, -sz * 0.10);
      c.fillStyle = '#fef08a';
      c.font = `900 ${Math.round(sz * 0.25)}px -apple-system, sans-serif`;
      c.fillText('꽝', 0, sz * 0.24);
    } else {
      /* 16종 밀봉 포장 선물박스 + 하단 번호 배지 */
      if (window.GiftBoxFX) {
        window.GiftBoxFX.drawOnCanvas(c, 0, -2, sz * 1.02, s.boxStyle);
      } else {
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.font = `${Math.round(sz * 0.8)}px sans-serif`;
        c.fillText('🎁', 0, 0);
      }
      c.shadowBlur = 0;
      const badgeW = sz * 0.56;
      const badgeH = sz * 0.36;
      roundRect(c, -badgeW / 2, sz * 0.08, badgeW, badgeH, 6);
      c.fillStyle = 'rgba(15, 23, 42, 0.86)';
      c.fill();
      c.lineWidth = 1.4;
      c.strokeStyle = '#ffd54f';
      c.stroke();

      c.fillStyle = '#ffffff';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = `900 ${Math.max(11, Math.round(sz * 0.27))}px -apple-system, sans-serif`;
      c.fillText(String(s.number), 0, sz * 0.26);
    }
    c.restore();
  }

  function drawMachine(nowMs) {
    if (!ctx) return;
    const c = ctx;
    const m = getLayoutMetrics();
    c.clearRect(0, 0, viewW, viewH);

    /* 1) 내부 아케이드 배경 + 유리 반사 대각선 */
    const bg = c.createLinearGradient(0, 0, 0, viewH);
    bg.addColorStop(0, '#1e1038');
    bg.addColorStop(0.65, '#0f172a');
    bg.addColorStop(1, '#1c0f24');
    c.fillStyle = bg;
    c.fillRect(0, 0, viewW, viewH);

    c.save();
    c.fillStyle = 'rgba(255, 255, 255, 0.035)';
    c.beginPath();
    c.moveTo(viewW * 0.18, 0);
    c.lineTo(viewW * 0.42, 0);
    c.lineTo(viewW * 0.14, viewH);
    c.lineTo(-viewW * 0.10, viewH);
    c.closePath();
    c.fill();
    c.restore();

    /* 2) 상단 네온 전구 띠 */
    const bulbCount = 14;
    const phase = Math.floor(nowMs / 360) % 2;
    const bulbColors = ['#f43f5e', '#ffd54f', '#10b981', '#38bdf8'];
    for (let i = 0; i < bulbCount; i++) {
      const bx = 14 + ((viewW - 28) / (bulbCount - 1)) * i;
      const lit = (i % 2 === phase);
      c.beginPath();
      c.arc(bx, 14, lit ? 4.5 : 3.2, 0, Math.PI * 2);
      c.fillStyle = bulbColors[i % bulbColors.length];
      c.globalAlpha = lit ? 1 : 0.35;
      c.fill();
    }
    c.globalAlpha = 1;

    /* 3) 상단 크레인 금속 레일 */
    c.fillStyle = '#475569';
    c.fillRect(10, m.railY - 5, viewW - 20, 10);
    c.fillStyle = '#94a3b8';
    c.fillRect(10, m.railY - 3, viewW - 20, 3);

    /* 4) 바닥 & 배출구 구분선 */
    c.fillStyle = '#334155';
    c.fillRect(0, m.floorY, viewW, viewH - m.floorY);
    c.fillStyle = '#ffd54f';
    c.fillRect(0, m.floorY, viewW, 3);

    /* 배출구(CHUTE) 유리칸 */
    c.save();
    roundRect(c, m.chuteX, m.chuteY, m.chuteW, m.chuteH, 10);
    c.fillStyle = clawState.chuteFlash > 0
      ? `rgba(255, 213, 79, ${0.22 + clawState.chuteFlash * 0.55})`
      : 'rgba(15, 23, 42, 0.78)';
    c.fill();
    c.lineWidth = 2.6;
    c.strokeStyle = clawState.chuteFlash > 0 ? '#ffffff' : '#ffd54f';
    c.stroke();

    /* 배출구 상단 안내 라벨 */
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = '#fef08a';
    c.font = '900 12px -apple-system, sans-serif';
    c.fillText('🎁 배출구', m.chuteX + m.chuteW / 2, m.chuteY + 18);
    c.font = '900 18px sans-serif';
    c.fillStyle = 'rgba(255, 213, 79, 0.55)';
    c.fillText('▼', m.chuteX + m.chuteW / 2, m.chuteY + 42);
    c.restore();

    /* 5) 바닥에 쌓인 아이템 그리기 (잡힌 아이템은 나중에 집게와 함께 그림) */
    for (let i = 0; i < pileItems.length; i++) {
      if (i === clawState.grabbedIdx) continue;
      drawItem(c, pileItems[i], false);
    }

    /* 6) 크레인 트롤리 + 와이어 + 3발 집게 */
    const cx = clawState.x;
    const cy = clawState.y;

    /* 트롤리 카트 */
    roundRect(c, cx - 22, m.railY - 12, 44, 22, 6);
    c.fillStyle = '#be123c';
    c.fill();
    c.lineWidth = 2;
    c.strokeStyle = '#ffd54f';
    c.stroke();

    /* 와이어 줄 */
    c.strokeStyle = '#e2e8f0';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(cx, m.railY + 10);
    c.lineTo(cx, cy);
    c.stroke();

    /* 집게 본체 & 3발 갈고리 (진자 흔들림 swing 반영) */
    c.save();
    c.translate(cx, cy);
    c.rotate(clawState.swing);

    const openAngle = 0.22 + clawState.open * 0.52;
    const armLen = 30;

    /* 좌측 갈고리 */
    c.strokeStyle = '#cbd5e1';
    c.lineWidth = 4.5;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(-6, 4);
    c.lineTo(-6 - Math.sin(openAngle) * armLen, 4 + Math.cos(openAngle) * armLen * 0.72);
    c.lineTo(-8 - Math.sin(openAngle) * (armLen * 0.55), 4 + armLen * 1.15);
    c.stroke();

    /* 우측 갈고리 */
    c.beginPath();
    c.moveTo(6, 4);
    c.lineTo(6 + Math.sin(openAngle) * armLen, 4 + Math.cos(openAngle) * armLen * 0.72);
    c.lineTo(8 + Math.sin(openAngle) * (armLen * 0.55), 4 + armLen * 1.15);
    c.stroke();

    /* 중앙 3번째 갈고리 */
    c.strokeStyle = '#94a3b8';
    c.lineWidth = 3.2;
    c.beginPath();
    c.moveTo(0, 4);
    c.lineTo(0, 4 + armLen * 0.95);
    c.stroke();

    /* 집게 헤드 너트 */
    c.beginPath();
    c.arc(0, 2, 10, 0, Math.PI * 2);
    c.fillStyle = '#ffd54f';
    c.fill();
    c.lineWidth = 2;
    c.strokeStyle = '#7f1d1d';
    c.stroke();

    /* 잡힌 아이템을 집게 끝에 매달아 함께 흔들리게 그리기 */
    if (clawState.grabbedIdx >= 0 && pileItems[clawState.grabbedIdx]) {
      const gItem = pileItems[clawState.grabbedIdx];
      c.save();
      c.translate(0, 32);
      const fakeCopy = {
        slot: gItem.slot,
        x: 0, y: 0,
        size: gItem.size * 1.05,
        rot: clawState.swing * 0.65
      };
      drawItem(c, fakeCopy, true);
      c.restore();
    }

    c.restore();
  }

  function stopClawGame() {
    if (animId) { cancelAnimationFrame(animId); animId = null; }
    if (finishTimer) { clearTimeout(finishTimer); finishTimer = null; }
  }

  function prepareClawScreen() {
    stopClawGame();
    resizeCanvas();
    const m = getLayoutMetrics();
    buildPile(-1);
    clawState = {
      x: (m.playLeft + m.playRight) * 0.5,
      y: m.railY + 26,
      open: 0.85,
      swing: 0,
      grabbedIdx: -1,
      chuteFlash: 0
    };
    setBadge('🪝 크레인 준비 완료! 밀어서 뽑기!', false);
    drawMachine(performance.now());
  }

  function lerp(a, b, t) { return a + (b - a) * Math.max(0, Math.min(1, t)); }
  function easeInOut(t) { t = Math.max(0, Math.min(1, t)); return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }

  function startClawGame() {
    if (typeof isBusy !== 'undefined' && isBusy) return;
    if (typeof getTargetCandidates !== 'function' || typeof getRemainingGifts !== 'function') return;
    const candidates = getTargetCandidates();
    if (!candidates.length || getRemainingGifts().length === 0) return;

    stopClawGame();
    resizeCanvas();

    isBusy = true;
    const backBtn = document.getElementById('clawBackBtn');
    if (backBtn) backBtn.disabled = true;

    if (window.VoiceStudio && typeof window.VoiceStudio.startGameBGM === 'function') {
      window.VoiceStudio.startGameBGM('claw', 15200);
    }

    const targetSlotIdx = candidates[randInt(candidates.length)];
    buildPile(targetSlotIdx);

    const targetItemIdx = pileItems.findIndex(p => p.slotIdx === targetSlotIdx);
    const otherIndices = shuffle(pileItems.map((_, idx) => idx).filter(idx => idx !== targetItemIdx));
    const rPick = rand();
    let scenario = 'direct';
    if (otherIndices.length >= 2 && rPick < 0.26) scenario = 'fake2';
    else if (otherIndices.length >= 1 && rPick < 0.54) scenario = 'fake1';
    else if (rPick < 0.78) scenario = 'teeter';

    const fake1Idx = otherIndices.length >= 1 ? otherIndices[0] : -1;
    const fake2Idx = otherIndices.length >= 2 ? otherIndices[1] : fake1Idx;
    const m = getLayoutMetrics();
    const topRestY = m.railY + 28;
    const chuteDropX = m.chuteX + m.chuteW * 0.5;
    const targetItem = pileItems[targetItemIdx];
    const fake1 = fake1Idx >= 0 ? pileItems[fake1Idx] : null;
    const fake2 = fake2Idx >= 0 ? pileItems[fake2Idx] : null;

    const startTime = performance.now();
    const startX = clawState.x;
    let f1Grab = false, f1Drop = false, f2Grab = false, f2Drop = false, realGrabPlayed = false, goalPlayed = false;
    let lastHeartMs = 0, lastTickMs = 0;
    clawState.grabbedIdx = -1;
    clawState.chuteFlash = 0;

    function dropToChute() {
      clawState.x = chuteDropX; clawState.y = topRestY; clawState.swing *= 0.85;
      clawState.open = Math.min(0.95, clawState.open + 0.12);
      if (!goalPlayed) {
        goalPlayed = true; clawState.grabbedIdx = -1; clawState.chuteFlash = 1.0;
        targetItem.x = chuteDropX; targetItem.y = topRestY + 34; targetItem.rot = 0;
        targetItem.vy = 2; targetItem.inChute = true; targetItem.falling = true;
        playClawSFX('goal');
        setBadge(targetItem.slot.type === 'kkwang' ? '🍀 아슬아슬 행운 캡슐 골인!' : '🎉 ' + targetItem.slot.number + '번 선물 뽑기 성공!', true);
      }
    }

    function animate(now) {
      const elapsed = now - startTime;
      pileItems.forEach(it => {
        if (it.falling) {
          it.vy += 0.62; it.y += it.vy;
          if (it.inChute) {
            const bottomChute = m.floorY - it.size * 0.48;
            if (it.y >= bottomChute) { it.y = bottomChute; it.vy = 0; it.falling = false; }
          } else if (it.y >= it.homeY) {
            it.y = it.homeY; it.vy = 0; it.falling = false;
            if (window.SoundFX) window.SoundFX.playDiceBounce(0.6);
          }
        }
      });
      if (clawState.chuteFlash > 0) clawState.chuteFlash = Math.max(0, clawState.chuteFlash - 0.035);

      if (scenario === 'fake2' && fake1 && fake2) {
        /* ===== 패턴 C: 2번 연속 미끄러짐!! 3차 대역전 기적 성공 (15초) ===== */
        if (elapsed < 1300) {
          const t = easeInOut(elapsed / 1300);
          clawState.x = lerp(startX, fake1.x, t); clawState.y = topRestY; clawState.open = 0.92; clawState.swing = Math.sin(elapsed * 0.01) * 0.08;
          if (now - lastTickMs > 240 && window.SoundFX) { lastTickMs = now; window.SoundFX.playTick(1.05, 0.2); }
          setBadge('🪝 1차 탐색! 빠르게 이동 중...', false);
        } else if (elapsed < 2100) {
          clawState.x = fake1.x; clawState.y = lerp(topRestY, fake1.y - 26, easeInOut((elapsed - 1300) / 800)); clawState.open = 0.65; clawState.swing = 0;
        } else if (elapsed < 2500) {
          const t = (elapsed - 2100) / 400; clawState.open = lerp(0.65, 0.06, t);
          if (!f1Grab && t > 0.4) { f1Grab = true; clawState.grabbedIdx = fake1Idx; playClawSFX('grab'); }
          setBadge('⚡ 1차 찰칵! 잡았다?!', false);
        } else if (elapsed < 3600) {
          const t = easeInOut((elapsed - 2500) / 1100); clawState.y = lerp(fake1.y - 26, topRestY + 52, t); clawState.swing = Math.sin(elapsed * 0.03) * 0.34;
          if (t > 0.72 && !f1Drop) { f1Drop = true; clawState.grabbedIdx = -1; clawState.open = 0.75; fake1.x = clawState.x; fake1.y = clawState.y + 30; fake1.vy = 1.5; fake1.falling = true; playClawSFX('drop'); }
          setBadge(f1Drop ? '😱 아이쿠! 1차 미끄러졌다!!' : '⬆️ 들어 올리는 중...', false);
        } else if (elapsed < 4900) {
          const t = easeInOut((elapsed - 3600) / 1300); clawState.x = lerp(fake1.x, fake2.x, t); clawState.y = lerp(topRestY + 52, topRestY, Math.min(1, t * 2)); clawState.open = 0.92;
          setBadge('🔥 2차 재도전! 이번엔 꼭!!', false);
        } else if (elapsed < 5700) {
          clawState.x = fake2.x; clawState.y = lerp(topRestY, fake2.y - 26, easeInOut((elapsed - 4900) / 800)); clawState.open = 0.65; clawState.swing = 0;
        } else if (elapsed < 6100) {
          const t = (elapsed - 5700) / 400; clawState.open = lerp(0.65, 0.06, t);
          if (!f2Grab && t > 0.4) { f2Grab = true; clawState.grabbedIdx = fake2Idx; playClawSFX('grab'); }
          setBadge('🪝 2차 성공?! 들어 올린다!!', false);
        } else if (elapsed < 7500) {
          const t = easeInOut((elapsed - 6100) / 1400);
          clawState.y = lerp(fake2.y - 26, topRestY + 18, Math.min(1, t * 1.4));
          clawState.x = lerp(fake2.x, lerp(fake2.x, chuteDropX, 0.35), t);
          clawState.swing = Math.sin(elapsed * 0.035) * 0.40;
          if (t > 0.75 && !f2Drop) { f2Drop = true; clawState.grabbedIdx = -1; clawState.open = 0.80; fake2.x = clawState.x; fake2.y = clawState.y + 30; fake2.vy = 1.8; fake2.falling = true; playClawSFX('drop'); }
          setBadge(f2Drop ? '😭 헉!! 두 번 연속 미끄러졌다!!' : '⬆️ 이번엔 되나?!', false);
        } else if (elapsed < 8900) {
          const t = easeInOut((elapsed - 7500) / 1400); clawState.x = lerp(clawState.x, targetItem.x, t); clawState.y = topRestY; clawState.open = 0.92;
          if (now - lastTickMs > 200 && window.SoundFX) { lastTickMs = now; window.SoundFX.playTick(1.28, 0.24); }
          setBadge('⚡ 최후의 3차 기적 도전!!', false);
        } else if (elapsed < 9800) {
          clawState.x = targetItem.x; clawState.y = lerp(topRestY, targetItem.y - 26, easeInOut((elapsed - 8900) / 900)); clawState.open = 0.62; clawState.swing = 0;
        } else if (elapsed < 10300) {
          const t = (elapsed - 9800) / 500; clawState.open = lerp(0.62, 0.04, t);
          if (!realGrabPlayed && t > 0.4) { realGrabPlayed = true; clawState.grabbedIdx = targetItemIdx; playClawSFX('grab'); }
          setBadge('🔥 3차에 꽉 잡았다!! 기적이다!!', false);
        } else if (elapsed < 11600) {
          clawState.y = lerp(targetItem.y - 26, topRestY, easeInOut((elapsed - 10300) / 1300)); clawState.swing = Math.sin(elapsed * 0.018) * 0.16;
        } else if (elapsed < 14000) {
          const t = easeInOut((elapsed - 11600) / 2400); clawState.x = lerp(targetItem.x, chuteDropX, t); clawState.y = topRestY; clawState.swing = Math.sin(elapsed * 0.016) * 0.22;
          if (now - lastHeartMs > 540) { lastHeartMs = now; playClawSFX('heart'); }
          setBadge('💓 3차 대역전! 배출구로 간다!!', false);
        } else { dropToChute(); }
      } else if (scenario === 'fake1' && fake1) {
        /* ===== 패턴 B: 1회 훼이크 미끄러짐 후 2차 재도전 성공 (15초) ===== */
        if (elapsed < 2200) {
          const t = easeInOut(elapsed / 2200);
          clawState.x = lerp(startX, fake1.x, t) + Math.sin(t * Math.PI * 2.5) * 42 * (1 - t); clawState.y = topRestY; clawState.open = 0.9; clawState.swing = Math.sin(elapsed * 0.01) * 0.08;
          if (now - lastTickMs > 260 && window.SoundFX) { lastTickMs = now; window.SoundFX.playTick(1.05, 0.2); }
          setBadge('🪝 선물박스 탐색 중...', false);
        } else if (elapsed < 3400) {
          clawState.x = fake1.x; clawState.y = lerp(topRestY, fake1.y - 26, easeInOut((elapsed - 2200) / 1200)); clawState.open = 0.65; clawState.swing = 0;
        } else if (elapsed < 4000) {
          const t = (elapsed - 3400) / 600; clawState.open = lerp(0.65, 0.08, t);
          if (!f1Grab && t > 0.45) { f1Grab = true; clawState.grabbedIdx = fake1Idx; playClawSFX('grab'); }
          setBadge('⚡ 앗! 하나 집었다?!', false);
        } else if (elapsed < 5300) {
          const t = easeInOut((elapsed - 4000) / 1300); clawState.y = lerp(fake1.y - 26, topRestY + 55, t); clawState.swing = Math.sin(elapsed * 0.028) * 0.34;
          if (t > 0.78 && !f1Drop) { f1Drop = true; clawState.grabbedIdx = -1; clawState.open = 0.72; fake1.x = clawState.x; fake1.y = clawState.y + 30; fake1.vy = 1.5; fake1.falling = true; playClawSFX('drop'); }
          setBadge(f1Drop ? '😱 아이쿠! 미끄러졌다!!' : '⬆️ 들어 올리는 중...', false);
        } else if (elapsed < 7200) {
          const t = easeInOut((elapsed - 5300) / 1900); clawState.x = lerp(fake1.x, targetItem.x, t); clawState.y = lerp(topRestY + 55, topRestY, Math.min(1, t * 2)); clawState.open = 0.92;
          if (now - lastTickMs > 240 && window.SoundFX) { lastTickMs = now; window.SoundFX.playTick(1.2, 0.22); }
          setBadge('🔥 재도전! 진짜 목표 조준!', false);
        } else if (elapsed < 8600) {
          clawState.x = targetItem.x; clawState.y = lerp(topRestY, targetItem.y - 26, easeInOut((elapsed - 7200) / 1400)); clawState.open = 0.6; clawState.swing = 0;
        } else if (elapsed < 9200) {
          const t = (elapsed - 8600) / 600; clawState.open = lerp(0.6, 0.05, t);
          if (!realGrabPlayed && t > 0.45) { realGrabPlayed = true; clawState.grabbedIdx = targetItemIdx; playClawSFX('grab'); }
          setBadge('🪝 꽉 잡았다!! 천천히 인양!', false);
        } else if (elapsed < 10700) {
          clawState.y = lerp(targetItem.y - 26, topRestY, easeInOut((elapsed - 9200) / 1500)); clawState.swing = Math.sin(elapsed * 0.016) * 0.18;
        } else if (elapsed < 13800) {
          const t = easeInOut((elapsed - 10700) / 3100); clawState.x = lerp(targetItem.x, chuteDropX, t); clawState.y = topRestY; clawState.swing = Math.sin(elapsed * 0.015) * (0.28 - t * 0.10);
          if (now - lastHeartMs > 620) { lastHeartMs = now; playClawSFX('heart'); }
          setBadge('💓 아슬아슬! 떨어지지 마 제발!!', false);
        } else { dropToChute(); }
      } else if (scenario === 'teeter') {
        /* ===== 패턴 D: 단번에 잡았으나 배출구 문턱 초긴장 떨림 반전 (15초) ===== */
        if (elapsed < 3100) {
          const t = easeInOut(elapsed / 3100); clawState.x = lerp(startX, targetItem.x, t); clawState.y = topRestY; clawState.open = 0.92;
          if (now - lastTickMs > 260 && window.SoundFX) { lastTickMs = now; window.SoundFX.playTick(1.1, 0.22); }
          setBadge('🪝 목표 포착! 단번에 간다!', false);
        } else if (elapsed < 4900) {
          clawState.x = targetItem.x; clawState.y = lerp(topRestY, targetItem.y - 26, easeInOut((elapsed - 3100) / 1800)); clawState.open = 0.62; clawState.swing = 0;
        } else if (elapsed < 5500) {
          const t = (elapsed - 4900) / 600; clawState.open = lerp(0.62, 0.05, t);
          if (!realGrabPlayed && t > 0.45) { realGrabPlayed = true; clawState.grabbedIdx = targetItemIdx; playClawSFX('grab'); }
          setBadge('⚡ 한 방에 찰칵!! 잡았다!!', false);
        } else if (elapsed < 7200) {
          clawState.y = lerp(targetItem.y - 26, topRestY, easeInOut((elapsed - 5500) / 1700)); clawState.swing = Math.sin(elapsed * 0.018) * 0.20;
        } else if (elapsed < 10400) {
          const t = easeInOut((elapsed - 7200) / 3200); clawState.x = lerp(targetItem.x, chuteDropX + 26, t); clawState.y = topRestY; clawState.swing = Math.sin(elapsed * 0.016) * 0.24;
          setBadge('🚀 배출구 코앞까지 왔다!!', false);
        } else if (elapsed < 13800) {
          const t = (elapsed - 10400) / 3400;
          clawState.x = lerp(chuteDropX + 26, chuteDropX, t);
          clawState.y = topRestY + Math.sin(elapsed * 0.03) * 4;
          clawState.swing = Math.sin(elapsed * 0.036) * 0.36;
          clawState.open = 0.14 + Math.abs(Math.sin(elapsed * 0.02)) * 0.18;
          if (now - lastHeartMs > 460) { lastHeartMs = now; playClawSFX('heart'); }
          setBadge('💓 배출구 문턱에서 달달달!! 제발 넘어가라!!', false);
        } else { dropToChute(); }
      } else {
        /* ===== 패턴 A: 한 방 찰칵! 깔끔한 정공법 성공 (15초) ===== */
        if (elapsed < 4200) {
          const t = easeInOut(elapsed / 4200);
          clawState.x = lerp(startX, targetItem.x, t) + Math.sin(t * Math.PI * 3.5) * ((m.playRight - m.playLeft) * 0.36) * (1 - t); clawState.y = topRestY; clawState.open = 0.92; clawState.swing = Math.sin(elapsed * 0.01) * 0.12;
          if (now - lastTickMs > 260 && window.SoundFX) { lastTickMs = now; window.SoundFX.playTick(1.1, 0.22); }
          setBadge('🪝 최고의 선물 탐색 중...', false);
        } else if (elapsed < 6500) {
          clawState.x = targetItem.x; clawState.y = lerp(topRestY, targetItem.y - 26, easeInOut((elapsed - 4200) / 2300)); clawState.open = 0.62; clawState.swing = 0;
        } else if (elapsed < 7200) {
          const t = (elapsed - 6500) / 700; clawState.open = lerp(0.62, 0.05, t);
          if (!realGrabPlayed && t > 0.45) { realGrabPlayed = true; clawState.grabbedIdx = targetItemIdx; playClawSFX('grab'); }
          setBadge('🪝 한 방에 완벽 그립!!', false);
        } else if (elapsed < 9500) {
          clawState.y = lerp(targetItem.y - 26, topRestY, easeInOut((elapsed - 7200) / 2300)); clawState.swing = Math.sin(elapsed * 0.018) * 0.16;
        } else if (elapsed < 13800) {
          const t = easeInOut((elapsed - 9500) / 4300); clawState.x = lerp(targetItem.x, chuteDropX, t); clawState.y = topRestY; clawState.swing = Math.sin(elapsed * 0.014) * (0.24 - t * 0.10);
          if (now - lastHeartMs > 660) { lastHeartMs = now; playClawSFX('heart'); }
          setBadge('✨ 한 번에 성공 직전!! 배출구 도착 중!', false);
        } else { dropToChute(); }
      }

      drawMachine(now);

      if (elapsed < 15100) {
        animId = requestAnimationFrame(animate);
      } else {
        animId = null;
        if (window.VoiceStudio && typeof window.VoiceStudio.stopGameBGM === 'function') {
          window.VoiceStudio.stopGameBGM(true);
        }
        finishTimer = setTimeout(() => {
          finishTimer = null;
          if (typeof finishTurn === 'function') finishTurn(targetSlotIdx);
        }, 650);
      }
    }

    animId = requestAnimationFrame(animate);
  }

  window.addEventListener('resize', () => {
    const scr = document.getElementById('screen-claw');
    if (scr && scr.classList.contains('active') && !(typeof isBusy !== 'undefined' && isBusy)) {
      prepareClawScreen();
    }
  });

  window.prepareClawScreen = prepareClawScreen;
  window.startClawGame = startClawGame;
  window.stopClawGame = stopClawGame;

  /* -------------------- Game 5 자가검증 -------------------- */
  window.PatchClawSelfCheck = function () {
    const checks = [
      { id: 1, name: '인형뽑기 API 노출 (prepare/start/stop)', ok: (typeof window.prepareClawScreen === 'function' && typeof window.startClawGame === 'function' && typeof window.stopClawGame === 'function') },
      { id: 2, name: 'GiftBoxFX 16종 포장박스 연동 준비', ok: !!(window.GiftBoxFX && typeof window.GiftBoxFX.drawOnCanvas === 'function') }
    ];
    const allOk = checks.every(x => x.ok);
    console.log(allOk ? '✅ [Game 5: claw.js 자가검증 2/2 PASS]' : '⚠️ [claw.js 오류]', checks);
    return { allOk, checks };
  };
})();