/* ==========================================================================
   26년도 성탄절 가족 나눔 이벤트 - Patch 3: dice.js (v1.0)
   - 신규 게임 4: 주사위 게임 (자동 개수 + 15초 물리 바운스/저속 피날레)
   - 전원 꽝 = 꽝 / 일부 꽝 = 나머지 주사위 합계로 당첨 번호 결정
   ========================================================================== */
(function () {
  'use strict';

  const DICE_THEMES = [
    { name: '루비',   bg1: '#fb7185', bg2: '#be123c', border: '#ffe4e6', pip: '#ffffff', accent: '#fde047' },
    { name: '에메랄드',bg1: '#34d399', bg2: '#047857', border: '#d1fae5', pip: '#ffffff', accent: '#fef08a' },
    { name: '사파이어',bg1: '#60a5fa', bg2: '#1d4ed8', border: '#dbeafe', pip: '#ffffff', accent: '#fde047' },
    { name: '로얄골드',bg1: '#fde047', bg2: '#b45309', border: '#fef9c3', pip: '#3a0b1b', accent: '#ffffff' },
    { name: '아메시스트',bg1: '#c084fc', bg2: '#6d28d9', border: '#f3e8ff', pip: '#ffffff', accent: '#fde047' },
    { name: '코랄오렌지',bg1: '#fb923c', bg2: '#c2410c', border: '#ffedd5', pip: '#ffffff', accent: '#fef08a' },
    { name: '크리스탈', bg1: '#f8fafc', bg2: '#cbd5e1', border: '#ffd54f', pip: '#be123c', accent: '#1d4ed8' },
    { name: '미드나잇', bg1: '#334155', bg2: '#0f172a', border: '#ffd54f', pip: '#ffd54f', accent: '#38bdf8' }
  ];

  const rand = () => (window.SecureUtil ? window.SecureUtil.random() : Math.random());
  const randInt = max => (window.SecureUtil ? window.SecureUtil.randomInt(max) : Math.floor(Math.random() * max));
  const shuffle = arr => (window.SecureUtil ? window.SecureUtil.shuffle(arr) : arr.slice().sort(() => Math.random() - 0.5));

  let canvas = null;
  let ctx = null;
  let stageEl = null;
  let viewW = 340;
  let viewH = 420;
  let animId = null;
  let finishTimer = null;
  let diceList = [];

  function calcDiceCount(giftCount) {
    const g = Math.max(1, Number(giftCount) || 6);
    return Math.max(1, Math.min(5, Math.ceil(g / 6)));
  }

  /* 목표 번호(또는 꽝)를 N개 주사위 눈(0=꽝, 1~6)으로 수학적 100% 정확 분배 */
  function buildDiceTargets(count, targetSlot, kkwangCount) {
    if (!targetSlot || targetSlot.type === 'kkwang') {
      return new Array(count).fill(0);
    }
    const targetSum = Math.max(1, Math.min(count * 6, Number(targetSlot.number) || 1));
    if (count === 1) return [targetSum];

    const allowZero = (kkwangCount > 0) || (targetSum < count);
    const vals = [];
    let rem = targetSum;

    for (let i = 0; i < count; i++) {
      const leftAfter = count - 1 - i;
      const maxAfter = leftAfter * 6;
      const minAfter = allowZero ? 0 : leftAfter;

      let lo = Math.max(allowZero ? 0 : 1, rem - maxAfter);
      let hi = Math.min(6, rem - minAfter);
      if (lo > hi) {
        lo = Math.max(0, rem - maxAfter);
        hi = Math.min(6, rem);
      }

      /* 꽝(0)이 가능하더라도 1~6과 자연스럽게 섞이도록 가중 랜덤 */
      let pick = lo + randInt(hi - lo + 1);
      if (pick === 0 && hi >= 1 && rem >= count && rand() < 0.58) {
        pick = 1 + randInt(hi);
      }
      vals.push(pick);
      rem -= pick;
    }

    /* 보정 안전장치: 만약 모든 값이 0이 되면 마지막 원소 보정 */
    const sum = vals.reduce((a, b) => a + b, 0);
    if (sum !== targetSum) {
      let diff = targetSum - sum;
      for (let i = 0; i < count && diff !== 0; i++) {
        const next = Math.max(0, Math.min(6, vals[i] + diff));
        diff -= (next - vals[i]);
        vals[i] = next;
      }
    }
    return shuffle(vals);
  }

  function getSlotsLayout(count, w, h) {
    const cx = w / 2;
    const cy = h * 0.53;
    const size = count <= 2 ? Math.min(108, w * 0.30) : (count === 3 ? Math.min(92, w * 0.25) : Math.min(84, w * 0.23));
    const positions = [];

    if (count === 1) {
      positions.push({ x: cx, y: cy });
    } else if (count === 2) {
      const dx = Math.min(size * 0.92, w * 0.24);
      positions.push({ x: cx - dx, y: cy }, { x: cx + dx, y: cy });
    } else if (count === 3) {
      const dx = Math.min(size * 1.15, w * 0.31);
      const dy = Math.min(size * 0.68, h * 0.14);
      positions.push(
        { x: cx - dx, y: cy - dy * 0.35 },
        { x: cx,      y: cy + dy * 0.65 },
        { x: cx + dx, y: cy - dy * 0.35 }
      );
    } else if (count === 4) {
      const dx = Math.min(size * 0.96, w * 0.24);
      const dy = Math.min(size * 0.88, h * 0.17);
      positions.push(
        { x: cx - dx, y: cy - dy }, { x: cx + dx, y: cy - dy },
        { x: cx - dx, y: cy + dy }, { x: cx + dx, y: cy + dy }
      );
    } else {
      const dxTop = Math.min(size * 1.14, w * 0.30);
      const dxBot = Math.min(size * 0.85, w * 0.22);
      const dy = Math.min(size * 0.90, h * 0.17);
      positions.push(
        { x: cx - dxTop, y: cy - dy }, { x: cx, y: cy - dy }, { x: cx + dxTop, y: cy - dy },
        { x: cx - dxBot, y: cy + dy }, { x: cx + dxBot, y: cy + dy }
      );
    }
    return { size, positions };
  }

  function ensureDOM() {
    canvas = document.getElementById('diceCanvas');
    stageEl = document.getElementById('diceStage');
    if (canvas) ctx = canvas.getContext('2d');
    return !!(canvas && ctx && stageEl);
  }

  function resizeCanvas() {
    if (!ensureDOM()) return;
    viewW = Math.max(260, stageEl.clientWidth);
    viewH = Math.max(280, stageEl.clientHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(viewW * dpr);
    canvas.height = Math.round(viewH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function setBadge(text, highlight = false) {
    const el = document.getElementById('diceSumBadge');
    if (!el) return;
    el.textContent = text;
    el.classList.toggle('done', !!highlight);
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

  function drawSingleDie(c, d, nowMs) {
    const s = d.size;
    const half = s / 2;
    const lift = Math.max(0, d.z || 0);
    const scale3d = 1 + lift * 0.0036;
    const drawY = d.y - lift * 0.55;

    /* 1) 바닥 그림자 (공중 높이 z에 비례해 작아지고 흐려짐) */
    c.save();
    const shScale = Math.max(0.45, 1 - lift * 0.0042);
    c.fillStyle = `rgba(0, 0, 0, ${Math.max(0.18, 0.48 - lift * 0.0022)})`;
    c.beginPath();
    c.ellipse(d.x + lift * 0.14, d.y + half * 0.62, half * 0.88 * shScale, half * 0.34 * shScale, 0, 0, Math.PI * 2);
    c.fill();
    c.restore();

    /* 2) 주사위 본체 */
    c.save();
    c.translate(d.x, drawY);
    c.rotate(d.rot);
    const squashX = d.settled ? 1 : (0.90 + Math.abs(Math.cos(d.tilt || 0)) * 0.14);
    const squashY = d.settled ? 1 : (0.90 + Math.abs(Math.sin(d.tilt || 0)) * 0.14);
    c.scale(scale3d * squashX, scale3d * squashY);

    if (d.settled) {
      const pulse = 1 + Math.sin(nowMs * 0.01) * 0.03;
      c.scale(pulse, pulse);
      c.shadowColor = d.face === 0 ? '#c084fc' : '#ffd54f';
      c.shadowBlur = 22;
    } else {
      c.shadowColor = 'rgba(0,0,0,0.45)';
      c.shadowBlur = 12;
    }

    const r = s * 0.22;
    const th = d.theme;
    const grad = c.createLinearGradient(-half, -half, half, half);
    if (d.face === 0 && d.settled) {
      grad.addColorStop(0, '#6d28d9');
      grad.addColorStop(1, '#311042');
    } else {
      grad.addColorStop(0, th.bg1);
      grad.addColorStop(1, th.bg2);
    }

    roundRect(c, -half, -half, s, s, r);
    c.fillStyle = grad;
    c.fill();
    c.shadowBlur = 0;

    /* 외곽 테두리 + 상단 광택 */
    c.lineWidth = d.settled ? 3.5 : 2.6;
    c.strokeStyle = d.settled ? '#ffd54f' : th.border;
    c.stroke();

    roundRect(c, -half + 4, -half + 4, s - 8, s * 0.42, r * 0.7);
    c.fillStyle = 'rgba(255, 255, 255, 0.18)';
    c.fill();

    /* 3) 주사위 눈 (0 = 꽝 / 1~6 = 전통 도트) */
    if (d.face === 0) {
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = `${Math.round(s * 0.36)}px sans-serif`;
      c.fillText('🤣', 0, -s * 0.11);
      c.fillStyle = '#fde047';
      c.font = `900 ${Math.round(s * 0.26)}px -apple-system, sans-serif`;
      c.fillText('꽝', 0, s * 0.25);
    } else {
      drawPips(c, d.face, s, th.pip, th.accent);
    }

    c.restore();

    /* 정지 완료 주사위 하단 숫자 라벨 */
    if (d.settled) {
      c.save();
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = '900 13px -apple-system, sans-serif';
      c.fillStyle = d.face === 0 ? '#e9d5ff' : '#fef08a';
      c.shadowColor = 'rgba(0,0,0,0.85)';
      c.shadowBlur = 4;
      c.fillText(d.face === 0 ? '꽝(0)' : `+${d.face}`, d.x, drawY + half + 15);
      c.restore();
    }
  }

  function drawPips(c, face, s, pipColor, accentColor) {
    const o = s * 0.24;
    const pr = s * 0.088;
    const map = {
      1: [[0, 0]],
      2: [[-o, -o], [o, o]],
      3: [[-o, -o], [0, 0], [o, o]],
      4: [[-o, -o], [o, -o], [-o, o], [o, o]],
      5: [[-o, -o], [o, -o], [0, 0], [-o, o], [o, o]],
      6: [[-o, -o], [o, -o], [-o, 0], [o, 0], [-o, o], [o, o]]
    };
    const pts = map[face] || map[1];
    pts.forEach(p => {
      c.beginPath();
      c.arc(p[0], p[1], face === 1 ? pr * 1.38 : pr, 0, Math.PI * 2);
      c.fillStyle = face === 1 ? accentColor : pipColor;
      c.fill();
      c.lineWidth = 1.2;
      c.strokeStyle = 'rgba(0,0,0,0.28)';
      c.stroke();
    });
  }

  function renderFrame(nowMs) {
    if (!ctx) return;
    ctx.clearRect(0, 0, viewW, viewH);

    /* 테이블 중앙 링 장식 */
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 213, 79, 0.16)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(viewW / 2, viewH * 0.54, viewW * 0.42, viewH * 0.34, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    /* 높이(z) 낮은 주사위부터 그려 원근감 표현 */
    const ordered = diceList.slice().sort((a, b) => (a.z || 0) - (b.z || 0));
    ordered.forEach(d => drawSingleDie(ctx, d, nowMs));
  }

  function stopDiceGame() {
    if (animId) { cancelAnimationFrame(animId); animId = null; }
    if (finishTimer) { clearTimeout(finishTimer); finishTimer = null; }
  }

  function prepareDiceScreen() {
    stopDiceGame();
    resizeCanvas();
    const gCount = (typeof state !== 'undefined' && state.giftCount) ? state.giftCount : 16;
    const count = calcDiceCount(gCount);
    const { size, positions } = getSlotsLayout(count, viewW, viewH);
    const themes = shuffle(DICE_THEMES);

    diceList = positions.map((pos, idx) => ({
      x: pos.x, y: pos.y, z: 0,
      vx: 0, vy: 0, vz: 0,
      rot: (idx - (count - 1) / 2) * 0.12,
      vRot: 0, tilt: 0,
      size,
      theme: themes[idx % themes.length],
      face: (idx % 6) + 1,
      targetFace: 1,
      homeX: pos.x, homeY: pos.y,
      stopTimeMs: 14500,
      settled: false,
      lastFaceFlip: 0
    }));

    setBadge(`🎲 주사위 ${count}개 (1~${gCount}번 추첨)`, false);
    renderFrame(performance.now());
  }

  function startDiceGame() {
    if (typeof isBusy !== 'undefined' && isBusy) return;
    if (typeof getTargetCandidates !== 'function' || typeof getRemainingGifts !== 'function') return;
    const candidates = getTargetCandidates();
    if (!candidates.length || getRemainingGifts().length === 0) return;

    stopDiceGame();
    resizeCanvas();

    isBusy = true;
    const backBtn = document.getElementById('diceBackBtn');
    if (backBtn) backBtn.disabled = true;

    if (window.VoiceStudio && typeof window.VoiceStudio.startGameBGM === 'function') {
      window.VoiceStudio.startGameBGM('dice', 15200);
    }

    const targetIdx = candidates[randInt(candidates.length)];
    const targetSlot = state.slots[targetIdx];
    const count = calcDiceCount(state.giftCount);
    const targets = buildDiceTargets(count, targetSlot, state.kkwangCount || 0);
    const { size, positions } = getSlotsLayout(count, viewW, viewH);
    const themes = shuffle(DICE_THEMES);

    /* 10초~15초 사이 순차 정지 타이밍 배정 */
    const stopOrder = shuffle(Array.from({ length: count }, (_, i) => i));
    const stopTimes = new Array(count);
    for (let k = 0; k < count; k++) {
      if (count === 1) {
        stopTimes[stopOrder[k]] = 14800;
      } else {
        stopTimes[stopOrder[k]] = Math.round(11500 + (k / (count - 1)) * 3300);
      }
    }

    const pad = size * 0.62;
    diceList = positions.map((pos, idx) => {
      const ang = rand() * Math.PI * 2;
      const spd = 5.5 + rand() * 4.5;
      return {
        x: viewW / 2 + (rand() - 0.5) * 60,
        y: viewH * 0.72 + (rand() - 0.5) * 30,
        z: 95 + rand() * 55,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 3.2,
        vz: 7.5 + rand() * 3.8,
        rot: rand() * Math.PI * 2,
        vRot: (rand() < 0.5 ? -1 : 1) * (0.20 + rand() * 0.14),
        tilt: rand() * Math.PI * 2,
        size,
        theme: themes[idx % themes.length],
        face: randInt(7),
        targetFace: targets[idx],
        homeX: pos.x,
        homeY: pos.y,
        stopTimeMs: stopTimes[idx],
        settled: false,
        lastFaceFlip: 0
      };
    });

    if (window.SoundFX) window.SoundFX.playDiceBounce(1.0);
    setBadge('🎲 공중 투척! 통통 튀는 중...', false);

    const startTime = performance.now();
    let lastNow = startTime;
    let lastSoundMs = 0;

    function updateProgressBadge() {
      const settledDice = diceList.filter(d => d.settled);
      if (!settledDice.length) return;
      const parts = diceList.map(d => (d.settled ? (d.face === 0 ? '꽝' : String(d.face)) : '?'));
      const curSum = settledDice.reduce((acc, d) => acc + d.face, 0);
      const allDone = settledDice.length === diceList.length;

      if (allDone) {
        if (curSum === 0) {
          setBadge(`🤣 전원 꽝! (${parts.join('+')})`, true);
        } else {
          setBadge(`🎉 합계 ${curSum}번 확정! (${parts.join('+')})`, true);
        }
      } else {
        setBadge(`🎲 합계 ${curSum} (${parts.join('+')})`, false);
      }
    }

    function playBounceSafe(now, intensity) {
      if (now - lastSoundMs > 75 && window.SoundFX) {
        lastSoundMs = now;
        window.SoundFX.playDiceBounce(intensity);
      }
    }

    function animate(now) {
      const dt = Math.min(2.2, Math.max(0.5, (now - lastNow) / 16.67));
      lastNow = now;
      const elapsed = now - startTime;
      const isSlowPhase = elapsed >= 10000;

      if (isSlowPhase && diceList.every(d => !d.settled)) {
        setBadge('⏳ 마지막 5초! 천천히 멈추는 중...', false);
      }

      /* 1) 개별 주사위 물리 업데이트 */
      for (let i = 0; i < diceList.length; i++) {
        const d = diceList[i];
        if (d.settled) continue;

        if (!isSlowPhase) {
          /* 0~10초: 공중 투척 + 중력 바운스 + 벽 반사 */
          d.x += d.vx * dt;
          d.y += d.vy * dt;
          d.vz -= 0.58 * dt;
          d.z += d.vz * dt;

          if (d.z <= 0) {
            d.z = 0;
            const bouncePower = 7.2 + rand() * 4.5 * (1 - elapsed / 13000);
            d.vz = Math.max(3.6, bouncePower);
            d.vx += (rand() - 0.5) * 3.4;
            d.vy += (rand() - 0.5) * 3.4;
            d.vRot = (rand() < 0.5 ? -1 : 1) * (0.16 + rand() * 0.16);
            playBounceSafe(now, 0.78);
          }

          if (d.x < pad) { d.x = pad; d.vx = Math.abs(d.vx) * 0.92; playBounceSafe(now, 0.5); }
          if (d.x > viewW - pad) { d.x = viewW - pad; d.vx = -Math.abs(d.vx) * 0.92; playBounceSafe(now, 0.5); }
          const topPad = pad + 42;
          if (d.y < topPad) { d.y = topPad; d.vy = Math.abs(d.vy) * 0.92; playBounceSafe(now, 0.5); }
          if (d.y > viewH - pad) { d.y = viewH - pad; d.vy = -Math.abs(d.vy) * 0.92; playBounceSafe(now, 0.5); }

          /* 속도 상한 유지 */
          const spd = Math.hypot(d.vx, d.vy);
          if (spd > 10.5) { d.vx = (d.vx / spd) * 10.5; d.vy = (d.vy / spd) * 10.5; }
          if (spd < 3.2) { d.vx *= 1.15; d.vy *= 1.15; }

          d.rot += d.vRot * dt;
          d.tilt += 0.24 * dt;

          if (now - d.lastFaceFlip > 95) {
            d.lastFaceFlip = now;
            d.face = randInt(7);
          }
        } else {
          /* 10~15초: 천천히 빙글빙글 돌면서 정렬 위치로 이동 후 순차 정지 */
          const remMs = d.stopTimeMs - elapsed;
          const slowRatio = Math.max(0, Math.min(1, remMs / Math.max(1000, d.stopTimeMs - 10000)));

          d.x += (d.homeX - d.x) * 0.08 * dt;
          d.y += (d.homeY - d.y) * 0.08 * dt;

          /* 천천히 작게 통통 튀는 잔여 바운스 */
          const hop = Math.abs(Math.sin(elapsed * 0.006 + i * 1.3)) * 28 * slowRatio;
          d.z = hop;

          const spinSpeed = 0.03 + 0.11 * slowRatio;
          d.rot += (d.vRot >= 0 ? 1 : -1) * spinSpeed * dt;
          d.tilt += (0.04 + 0.12 * slowRatio) * dt;

          const flipGap = 150 + (1 - slowRatio) * 340;
          if (remMs > 420 && now - d.lastFaceFlip > flipGap) {
            d.lastFaceFlip = now;
            d.face = randInt(7);
          } else if (remMs <= 420) {
            d.face = d.targetFace;
            d.rot *= 0.82;
          }

          if (remMs <= 0) {
            d.settled = true;
            d.x = d.homeX;
            d.y = d.homeY;
            d.z = 0;
            d.rot = 0;
            d.tilt = 0;
            d.face = d.targetFace;
            if (window.SoundFX) window.SoundFX.playDiceLand(d.face === 0);
            updateProgressBadge();
          }
        }
      }

      /* 2) 고속 단계 주사위끼리 탄성 충돌 */
      if (!isSlowPhase && diceList.length > 1) {
        const minDist = size * 0.96;
        for (let i = 0; i < diceList.length; i++) {
          for (let j = i + 1; j < diceList.length; j++) {
            const a = diceList[i];
            const b = diceList[j];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const dist = Math.hypot(dx, dy) || 1;
            if (dist < minDist) {
              const nx = dx / dist;
              const ny = dy / dist;
              const overlap = (minDist - dist) / 2;
              a.x -= nx * overlap; a.y -= ny * overlap;
              b.x += nx * overlap; b.y += ny * overlap;
              const tvx = a.vx; const tvy = a.vy;
              a.vx = b.vx * 0.95; a.vy = b.vy * 0.95;
              b.vx = tvx * 0.95; b.vy = tvy * 0.95;
              playBounceSafe(now, 0.6);
            }
          }
        }
      }

      renderFrame(now);

      const allSettled = diceList.every(d => d.settled);
      if (!allSettled && elapsed < 15600) {
        animId = requestAnimationFrame(animate);
      } else {
        /* 최종 정지 확정 */
        diceList.forEach(d => {
          d.settled = true; d.x = d.homeX; d.y = d.homeY; d.z = 0; d.rot = 0; d.face = d.targetFace;
        });
        updateProgressBadge();
        renderFrame(now);
        animId = null;

        if (window.VoiceStudio && typeof window.VoiceStudio.stopGameBGM === 'function') {
          window.VoiceStudio.stopGameBGM(true);
        }
        finishTimer = setTimeout(() => {
          finishTimer = null;
          if (typeof finishTurn === 'function') finishTurn(targetIdx);
        }, 900);
      }
    }

    animId = requestAnimationFrame(animate);
  }

  window.addEventListener('resize', () => {
    const scr = document.getElementById('screen-dice');
    if (scr && scr.classList.contains('active') && !(typeof isBusy !== 'undefined' && isBusy)) {
      prepareDiceScreen();
    }
  });

  window.prepareDiceScreen = prepareDiceScreen;
  window.startDiceGame = startDiceGame;
  window.stopDiceGame = stopDiceGame;
  window.DiceEngine = { calcDiceCount, buildDiceTargets };

  /* -------------------- Patch 3 자가검증 -------------------- */
  window.Patch3SelfCheck = function () {
    let mathOk = true;
    for (let g = 4; g <= 30; g++) {
      const cnt = calcDiceCount(g);
      for (let num = 1; num <= g; num++) {
        const res = buildDiceTargets(cnt, { type: 'gift', number: num }, 4);
        const sum = res.reduce((a, b) => a + b, 0);
        if (res.length !== cnt || sum !== num || res.some(v => v < 0 || v > 6)) {
          mathOk = false;
          break;
        }
      }
      const kkRes = buildDiceTargets(cnt, { type: 'kkwang' }, 4);
      if (kkRes.length !== cnt || !kkRes.every(v => v === 0)) mathOk = false;
    }

    const checks = [
      { id: 1, name: '주사위 개수 공식 (4~30개 -> 1~5개)', ok: (calcDiceCount(6) === 1 && calcDiceCount(16) === 3 && calcDiceCount(24) === 4 && calcDiceCount(30) === 5) },
      { id: 2, name: '1~30번 합계 & 전원꽝 수학 100% 검증', ok: mathOk },
      { id: 3, name: '주사위 API 노출 (prepare/start/stop)', ok: (typeof window.prepareDiceScreen === 'function' && typeof window.startDiceGame === 'function' && typeof window.stopDiceGame === 'function') },
      { id: 4, name: '주사위 테마 8종 팔레트 정상', ok: DICE_THEMES.length >= 8 }
    ];
    const allOk = checks.every(x => x.ok);
    console.log(allOk ? '✅ [Patch 3: dice.js 자가검증 4/4 PASS]' : '⚠️ [Patch 3 오류]', checks);
    return { allOk, checks };
  };
})();