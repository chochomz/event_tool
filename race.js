/* ==========================================================================
   26년도 성탄절 가족 나눔 이벤트 - Game 6: race.js (v1.0)
   - 산타 썰매 대경주 (최대 6레인 정예 출전 + 부스터 역전극 + 사진 판독!)
   - 0~10초 엎치락뒤치락 혼전 / 10~15초 황금 스퍼트 & 결승선 슬로우 플래시
   ========================================================================== */
(function () {
  'use strict';

  const DRIVERS = ['🎅', '🦌', '⛄', '🐧', '🧝', '🐻'];
  const LANE_COLORS = ['#be123c', '#047857', '#1d4ed8', '#b45309', '#7e22ce', '#0f766e'];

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

  let racers = [];
  let snowSpray = [];
  let flashAlpha = 0;

  /* -------------------- 경주 전용 효과음 -------------------- */
  function playRaceSFX(type) {
    const sfx = window.SoundFX;
    if (!sfx || !sfx.getContextAndBus) return;
    const { ctx: c, bus } = sfx.getContextAndBus();
    if (!c || !bus) return;
    const now = c.currentTime;

    if (type === 'bang') {
      /* 출발 총성! */
      const len = Math.floor(c.sampleRate * 0.22);
      const buf = c.createBuffer(1, len, c.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.2);
      const src = c.createBufferSource();
      src.buffer = buf;
      const lp = c.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1600;
      const g = c.createGain();
      g.gain.setValueAtTime(0.75, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      src.connect(lp); lp.connect(g); g.connect(bus);
      src.start(now);
    } else if (type === 'boost') {
      /* 황금 부스터 슝~! */
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(280, now);
      o.frequency.exponentialRampToValueAtTime(880, now + 0.24);
      g.gain.setValueAtTime(0.18, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      o.connect(g); g.connect(bus);
      o.start(now); o.stop(now + 0.3);
    } else if (type === 'flash') {
      /* 사진 판독 셔터 찰칵! */
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(1400, now);
      o.frequency.exponentialRampToValueAtTime(420, now + 0.08);
      g.gain.setValueAtTime(0.45, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      o.connect(g); g.connect(bus);
      o.start(now); o.stop(now + 0.12);
    }
  }

  function ensureDOM() {
    canvas = document.getElementById('raceCanvas');
    stageEl = document.getElementById('raceStage');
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
    const el = document.getElementById('raceBoardBadge');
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

  /* 6구간 키프레임 보간으로 박진감 넘치는 역전 궤적 생성 */
  function createWaypoints(isWinner, isRunnerUp) {
    const times = [0, 0.22, 0.48, 0.74, 0.90, 1.0];
    let vals;
    if (isWinner) {
      /* 중위권에서 74% 이후 황금 스퍼트로 코 차이 대역전 우승! */
      vals = [0, 0.19 + rand() * 0.06, 0.45 + rand() * 0.06, 0.72 + rand() * 0.04, 0.925, 1.000];
    } else if (isRunnerUp) {
      /* 초반~중반 1등 선두 질주하다 결승선 코앞에서 간발의 차 2위! */
      vals = [0, 0.25 + rand() * 0.05, 0.53 + rand() * 0.05, 0.77 + rand() * 0.03, 0.922, 0.985];
    } else {
      const endVal = 0.84 + rand() * 0.12;
      vals = [
        0,
        0.18 + rand() * 0.10,
        0.42 + rand() * 0.13,
        0.66 + rand() * 0.11,
        endVal - 0.06 - rand() * 0.03,
        endVal
      ];
    }
    /* 단조 증가 보장 */
    for (let i = 1; i < vals.length; i++) {
      if (vals[i] < vals[i - 1] + 0.03) vals[i] = vals[i - 1] + 0.03;
    }
    vals[vals.length - 1] = isWinner ? 1.0 : Math.min(0.986, vals[vals.length - 1]);
    return { times, vals };
  }

  function evalProgress(wp, u) {
    if (u <= 0) return 0;
    if (u >= 1) return wp.vals[wp.vals.length - 1];
    const T = wp.times;
    const V = wp.vals;
    let i = 0;
    while (i < T.length - 2 && u > T[i + 1]) i++;
    const segU = (u - T[i]) / Math.max(0.0001, T[i + 1] - T[i]);
    /* 스무스스텝 곡선으로 부드러운 가감속 */
    const s = segU * segU * (3 - 2 * segU);
    return V[i] + (V[i + 1] - V[i]) * s;
  }

  /* 출전 선수 6명(이하) 자동 구성 */
  function buildRacers(winnerSlotIdx = -1) {
    const eligible = typeof getEligibleIndices === 'function' ? getEligibleIndices() : [];
    if (!eligible.length) { racers = []; return; }

    let selected = [];
    if (winnerSlotIdx >= 0 && eligible.includes(winnerSlotIdx)) {
      const others = shuffle(eligible.filter(idx => idx !== winnerSlotIdx)).slice(0, 5);
      selected = shuffle([winnerSlotIdx, ...others]);
    } else {
      selected = shuffle(eligible).slice(0, 6);
    }

    const runnerCandidates = selected.filter(idx => idx !== winnerSlotIdx);
    const runnerUpIdx = runnerCandidates.length ? runnerCandidates[randInt(runnerCandidates.length)] : -1;
    const driverPool = shuffle(DRIVERS);

    racers = selected.map((slotIdx, lane) => {
      const slot = state.slots[slotIdx];
      const isWinner = (slotIdx === winnerSlotIdx);
      const isRunnerUp = (slotIdx === runnerUpIdx);
      return {
        lane,
        slotIdx,
        slot,
        driver: slot.type === 'kkwang' ? '🤣' : driverPool[lane % driverPool.length],
        laneColor: slot.type === 'kkwang' ? '#6d28d9' : LANE_COLORS[lane % LANE_COLORS.length],
        isWinner,
        isRunnerUp,
        wp: createWaypoints(isWinner, isRunnerUp),
        prog: 0,
        prevProg: 0,
        speed: 0,
        boosting: false,
        goldBoost: false
      };
    });
  }

  function spawnSpray(x, y, gold) {
    if (snowSpray.length > 55) snowSpray.shift();
    snowSpray.push({
      x: x - 18,
      y: y + (rand() - 0.5) * 14,
      vx: -(1.6 + rand() * 2.4),
      vy: (rand() - 0.5) * 1.4,
      r: gold ? (3 + rand() * 4) : (2.2 + rand() * 3),
      color: gold ? '#fde047' : '#e0f2fe',
      alpha: 0.9
    });
  }

  function drawScene(nowMs, isPhotoFinish) {
    if (!ctx) return;
    const c = ctx;
    c.clearRect(0, 0, viewW, viewH);

    const topPad = 42;
    const botPad = 12;
    const count = Math.max(1, racers.length);
    const laneH = (viewH - topPad - botPad) / count;
    const startX = 56;
    const finishX = viewW - 34;
    const trackLen = Math.max(120, finishX - startX);

    /* 1) 설원 배경 & 레인 구분 */
    const bg = c.createLinearGradient(0, 0, 0, viewH);
    bg.addColorStop(0, '#0f172a');
    bg.addColorStop(1, '#1e293b');
    c.fillStyle = bg;
    c.fillRect(0, 0, viewW, viewH);

    for (let i = 0; i < count; i++) {
      const ly = topPad + i * laneH;
      c.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.055)' : 'rgba(148, 163, 184, 0.03)';
      c.fillRect(0, ly, viewW, laneH);

      /* 레인 구분 눈선 */
      c.strokeStyle = 'rgba(226, 232, 240, 0.2)';
      c.lineWidth = 1.2;
      c.setLineDash([7, 7]);
      c.beginPath();
      c.moveTo(startX, ly);
      c.lineTo(finishX, ly);
      c.stroke();
      c.setLineDash([]);
    }

    /* 2) 거리 안내선 (25%, 50%, 75%) */
    [0.25, 0.5, 0.75].forEach(p => {
      const gx = startX + trackLen * p;
      c.strokeStyle = 'rgba(255, 213, 79, 0.16)';
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(gx, topPad);
      c.lineTo(gx, viewH - botPad);
      c.stroke();
    });

    /* 출발선 */
    c.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(startX, topPad);
    c.lineTo(startX, viewH - botPad);
    c.stroke();

    /* 결승선 체커 패턴 (🏁 FINISH) */
    const sq = 8;
    const rows = Math.ceil((viewH - topPad - botPad) / sq);
    for (let r = 0; r < rows; r++) {
      for (let col = 0; col < 2; col++) {
        c.fillStyle = (r + col) % 2 === 0 ? '#ffffff' : '#0f172a';
        c.fillRect(finishX + col * sq, topPad + r * sq, sq, sq);
      }
    }
    c.strokeStyle = '#ffd54f';
    c.lineWidth = 2;
    c.strokeRect(finishX, topPad, sq * 2, viewH - topPad - botPad);

    /* 3) 눈가루 / 황금 부스터 파티클 */
    for (let i = snowSpray.length - 1; i >= 0; i--) {
      const p = snowSpray[i];
      p.x += p.vx;
      p.y += p.vy;
      p.alpha -= 0.04;
      if (p.alpha <= 0.02) { snowSpray.splice(i, 1); continue; }
      c.save();
      c.globalAlpha = p.alpha;
      c.fillStyle = p.color;
      c.beginPath();
      c.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }

    /* 4) 각 레인 좌측 번호표 + 달리는 산타 썰매 */
    racers.forEach((rc, i) => {
      const cy = topPad + i * laneH + laneH * 0.5;
      const sx = startX + rc.prog * trackLen;
      const bob = rc.speed > 0.0005 ? Math.sin(nowMs * 0.024 + i) * 2.5 : 0;

      /* 좌측 레인 번호 배지 */
      const badgeH = Math.min(34, laneH * 0.64);
      roundRect(c, 6, cy - badgeH / 2, 42, badgeH, 8);
      c.fillStyle = rc.laneColor;
      c.fill();
      c.lineWidth = 1.6;
      c.strokeStyle = '#ffd54f';
      c.stroke();

      c.fillStyle = '#fff';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = '900 13px -apple-system, sans-serif';
      c.fillText(rc.slot.type === 'kkwang' ? '꽝' : `${rc.slot.number}번`, 27, cy + 0.5);

      /* 달리는 썰매 본체 */
      c.save();
      c.translate(sx, cy + bob);

      /* 황금/화염 부스터 이펙트 */
      if (rc.goldBoost) {
        c.save();
        c.shadowColor = '#ffd54f';
        c.shadowBlur = 18;
        c.fillStyle = 'rgba(255, 213, 79, 0.35)';
        c.beginPath();
        c.ellipse(-20, 0, 22, 11, 0, 0, Math.PI * 2);
        c.fill();
        c.font = '18px sans-serif';
        c.fillText('⚡', -28, 0);
        c.restore();
      } else if (rc.boosting) {
        c.font = '15px sans-serif';
        c.fillText('🔥', -25, 2);
      }

      /* 썰매 날 (황금 스키) */
      c.strokeStyle = rc.goldBoost ? '#fff8dc' : '#ffd54f';
      c.lineWidth = 3.2;
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(-18, 13);
      c.lineTo(14, 13);
      c.quadraticCurveTo(22, 13, 21, 6);
      c.stroke();

      /* 썰매 몸체 */
      roundRect(c, -16, 2, 30, 10, 4);
      c.fillStyle = rc.laneColor;
      c.fill();
      c.lineWidth = 1.4;
      c.strokeStyle = '#ffd54f';
      c.stroke();

      /* 썰매 뒷칸: 밀봉 포장 선물박스 또는 꽝 아이콘 */
      if (rc.slot.type === 'gift' && window.GiftBoxFX) {
        window.GiftBoxFX.drawOnCanvas(c, -9, -6, Math.min(24, laneH * 0.44), rc.slot.boxStyle);
      } else {
        c.font = '17px sans-serif';
        c.fillText('🤣', -9, -6);
      }

      /* 앞칸 드라이버 */
      c.font = `${Math.min(22, Math.round(laneH * 0.42))}px sans-serif`;
      c.fillText(rc.driver, 8, -7);

      c.restore();
    });

    /* 5) 사진 판독(Photo Finish) 테두리 글로우 & 카메라 플래시 */
    if (isPhotoFinish) {
      c.save();
      c.strokeStyle = 'rgba(255, 213, 79, 0.85)';
      c.lineWidth = 5;
      c.strokeRect(2.5, 2.5, viewW - 5, viewH - 5);
      c.restore();
    }

    if (flashAlpha > 0.01) {
      c.save();
      c.fillStyle = `rgba(255, 255, 255, ${flashAlpha.toFixed(3)})`;
      c.fillRect(0, 0, viewW, viewH);
      c.restore();
    }
  }

  function stopRaceGame() {
    if (animId) { cancelAnimationFrame(animId); animId = null; }
    if (finishTimer) { clearTimeout(finishTimer); finishTimer = null; }
  }

  function prepareRaceScreen() {
    stopRaceGame();
    resizeCanvas();
    snowSpray = [];
    flashAlpha = 0;
    buildRacers(-1);
    setBadge(`🏁 ${racers.length}대 썰매 출발 대기!`, false);
    drawScene(performance.now(), false);
  }

  function startRaceGame() {
    if (typeof isBusy !== 'undefined' && isBusy) return;
    if (typeof getTargetCandidates !== 'function' || typeof getRemainingGifts !== 'function') return;
    const candidates = getTargetCandidates();
    if (!candidates.length || getRemainingGifts().length === 0) return;

    stopRaceGame();
    resizeCanvas();

    isBusy = true;
    const backBtn = document.getElementById('raceBackBtn');
    if (backBtn) backBtn.disabled = true;

    if (window.VoiceStudio && typeof window.VoiceStudio.startGameBGM === 'function') {
      window.VoiceStudio.startGameBGM('race', 15200);
    }

    const targetSlotIdx = candidates[randInt(candidates.length)];
    buildRacers(targetSlotIdx);
    snowSpray = [];
    flashAlpha = 0;

    playRaceSFX('bang');
    setBadge('🔫 탕!! 썰매 대경주 출발!!', false);

    const startTime = performance.now();
    const totalMs = 15000;
    let goldBoostPlayed = false;
    let flashPlayed = false;
    let frameCnt = 0;

    function updateRankBoard(leadPct, isSlow, isDone) {
      const sorted = racers.slice().sort((a, b) => b.prog - a.prog);
      const fmt = rc => (rc.slot.type === 'kkwang' ? '꽝' : `${rc.slot.number}번`);
      if (isDone) {
        const w = sorted[0];
        const msg = w.slot.type === 'kkwang' ? '📸 판독 결과: 🤣 꽝 1위 통과!' : `🏆 사진판독 우승: ${w.slot.number}번 선물!`;
        setBadge(msg, true);
        return;
      }
      if (isSlow) {
        const top2 = sorted.slice(0, 2).map(fmt).join(' vs ');
        setBadge(`📸 PHOTO FINISH! ${top2} 초접전!`, false);
        return;
      }
      const p1 = sorted[0] ? `🥇${fmt(sorted[0])}` : '';
      const p2 = sorted[1] ? ` 🥈${fmt(sorted[1])}` : '';
      const p3 = sorted[2] ? ` 🥉${fmt(sorted[2])}` : '';
      setBadge(`${p1}${p2}${p3} (${Math.round(leadPct)}%)`, false);
    }

    function animate(now) {
      frameCnt++;
      const elapsed = now - startTime;
      const rawT = Math.min(1, elapsed / totalMs);

      /* 막판 13.4~15.0초 구간을 초긴장 슬로우모션으로 시간 매핑 */
      let u;
      if (rawT < 0.89) {
        u = (rawT / 0.89) * 0.935;
      } else {
        const slowFrac = (rawT - 0.89) / 0.11;
        u = 0.935 + 0.065 * Math.pow(slowFrac, 1.35);
      }

      const isSlowPhoto = rawT >= 0.89 && rawT < 1;
      const topPad = 42;
      const botPad = 12;
      const laneH = (viewH - topPad - botPad) / Math.max(1, racers.length);
      const startX = 56;
      const trackLen = Math.max(120, viewW - 34 - startX);

      let maxProg = 0;
      racers.forEach((rc, idx) => {
        rc.prevProg = rc.prog;
        rc.prog = evalProgress(rc.wp, u);
        rc.speed = rc.prog - rc.prevProg;
        if (rc.prog > maxProg) maxProg = rc.prog;

        rc.goldBoost = rc.isWinner && rawT >= 0.68 && rawT < 0.98;
        rc.boosting = !rc.goldBoost && rc.speed > 0.0014 && rawT > 0.12 && rawT < 0.88;

        if (rc.goldBoost && !goldBoostPlayed) {
          goldBoostPlayed = true;
          playRaceSFX('boost');
        }

        if (frameCnt % 2 === 0 && rawT < 0.98) {
          const sx = startX + rc.prog * trackLen;
          const cy = topPad + idx * laneH + laneH * 0.5;
          spawnSpray(sx, cy, rc.goldBoost);
        }
      });

      if (flashAlpha > 0) flashAlpha = Math.max(0, flashAlpha - 0.06);

      if (rawT >= 0.995 && !flashPlayed) {
        flashPlayed = true;
        flashAlpha = 0.92;
        playRaceSFX('flash');
      }

      updateRankBoard(maxProg * 100, isSlowPhoto, rawT >= 1);
      drawScene(now, isSlowPhoto);

      if (rawT < 1) {
        animId = requestAnimationFrame(animate);
      } else {
        animId = null;
        if (window.VoiceStudio && typeof window.VoiceStudio.stopGameBGM === 'function') {
          window.VoiceStudio.stopGameBGM(true);
        }
        /* 플래시 잔상 부드럽게 끄기 */
        const fadeFlash = () => {
          flashAlpha = Math.max(0, flashAlpha - 0.08);
          drawScene(performance.now(), false);
          if (flashAlpha > 0.02) requestAnimationFrame(fadeFlash);
        };
        requestAnimationFrame(fadeFlash);

        finishTimer = setTimeout(() => {
          finishTimer = null;
          if (typeof finishTurn === 'function') finishTurn(targetSlotIdx);
        }, 900);
      }
    }

    animId = requestAnimationFrame(animate);
  }

  window.addEventListener('resize', () => {
    const scr = document.getElementById('screen-race');
    if (scr && scr.classList.contains('active') && !(typeof isBusy !== 'undefined' && isBusy)) {
      prepareRaceScreen();
    }
  });

  window.prepareRaceScreen = prepareRaceScreen;
  window.startRaceGame = startRaceGame;
  window.stopRaceGame = stopRaceGame;

  /* -------------------- Game 6 자가검증 -------------------- */
  window.PatchRaceSelfCheck = function () {
    const wpW = createWaypoints(true, false);
    const wpR = createWaypoints(false, true);
    const winnerWins = evalProgress(wpW, 1) > evalProgress(wpR, 1);

    const checks = [
      { id: 1, name: '썰매 경주 API 노출 (prepare/start/stop)', ok: (typeof window.prepareRaceScreen === 'function' && typeof window.startRaceGame === 'function' && typeof window.stopRaceGame === 'function') },
      { id: 2, name: '우승자 결승선 1위 수학 보장 검증', ok: winnerWins },
      { id: 3, name: 'GiftBoxFX 16종 포장박스 연동 준비', ok: !!(window.GiftBoxFX && typeof window.GiftBoxFX.drawOnCanvas === 'function') }
    ];
    const allOk = checks.every(x => x.ok);
    console.log(allOk ? '✅ [Game 6: race.js 자가검증 3/3 PASS]' : '⚠️ [race.js 오류]', checks);
    return { allOk, checks };
  };
})();