/* ==========================================================================
   26년도 성탄절 가족 나눔 이벤트 - Patch 3: dice.js (v2.0 3D Cube Edition)
   - 실제 3D 정육면체(6면) 실시간 투영 + 광원 음영 + 3D 면 밀착 눈 렌더링
   - 공중 투척 시 커지고(1.54x) 바닥 착지 시 작아지는(0.76x) 원근 바운스
   - 0~10초 고속 통통 바운스 / 10~15초 저속 3D 회전 후 순차 정지 & 합계
   ========================================================================== */
(function () {
  'use strict';

  /* 8종 프리미엄 3D 주사위 RGB 테마 (광원 음영 실시간 계산용) */
  const DICE_THEMES = [
    { name: '루비',     rgb: [225, 29, 72],  edge: '#ffe4e6', pip: '#ffffff', one: '#fde047' },
    { name: '에메랄드', rgb: [16, 185, 129], edge: '#d1fae5', pip: '#ffffff', one: '#fef08a' },
    { name: '사파이어', rgb: [37, 99, 235],  edge: '#dbeafe', pip: '#ffffff', one: '#fde047' },
    { name: '로얄골드', rgb: [245, 158, 11], edge: '#fef9c3', pip: '#3a0b1b', one: '#be123c' },
    { name: '아메시스트',rgb: [147, 51, 234], edge: '#f3e8ff', pip: '#ffffff', one: '#fde047' },
    { name: '코랄오렌지',rgb: [234, 88, 12],  edge: '#ffedd5', pip: '#ffffff', one: '#fef08a' },
    { name: '크리스탈', rgb: [241, 245, 249],edge: '#ffd54f', pip: '#1e293b', one: '#e11d48' },
    { name: '미드나잇', rgb: [51, 65, 85],   edge: '#ffd54f', pip: '#ffd54f', one: '#38bdf8' }
  ];

  /* 정육면체 8개 꼭짓점 & 6개 면 정의 (idx 0 = 정면 +Z = 최종 목표면) */
  const CUBE_VERTS = [
    [-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1],
    [-1, -1,  1], [1, -1,  1], [1, 1,  1], [-1, 1,  1]
  ];
  const CUBE_FACES = [
    { verts: [4, 5, 6, 7], n: [ 0,  0,  1] }, // 0: 앞면 (+Z, 최종 당첨면)
    { verts: [1, 0, 3, 2], n: [ 0,  0, -1] }, // 1: 뒷면 (-Z)
    { verts: [5, 1, 2, 6], n: [ 1,  0,  0] }, // 2: 우측면 (+X)
    { verts: [0, 4, 7, 3], n: [-1,  0,  0] }, // 3: 좌측면 (-X)
    { verts: [0, 1, 5, 4], n: [ 0, -1,  0] }, // 4: 윗면 (-Y)
    { verts: [7, 6, 2, 3], n: [ 0,  1,  0] }  // 5: 아랫면 (+Y)
  ];

  /* 좌상단 전방 광원 단위벡터 */
  const LIGHT = { x: -0.34, y: -0.56, z: 0.76 };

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

      let pick = lo + randInt(hi - lo + 1);
      if (pick === 0 && hi >= 1 && rem >= count && rand() < 0.58) {
        pick = 1 + randInt(hi);
      }
      vals.push(pick);
      rem -= pick;
    }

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

  /* 6면체 각 면에 배치할 눈 생성 (0번 앞면 = 최종 목표 눈, 나머지 5면은 다양하게 구성) */
  function buildSixFaces(targetFace, includeKkwang) {
    const pool = includeKkwang ? [0, 1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5, 6];
    const others = shuffle(pool.filter(v => v !== targetFace));
    while (others.length < 5) others.push((others.length % 6) + 1);
    return [targetFace, others[0], others[1], others[2], others[3], others[4]];
  }

  function getSlotsLayout(count, w, h) {
    const cx = w / 2;
    const cy = h * 0.54;
    const size = count <= 2 ? Math.min(92, w * 0.25) : (count === 3 ? Math.min(80, w * 0.22) : Math.min(72, w * 0.20));
    const positions = [];

    if (count === 1) {
      positions.push({ x: cx, y: cy });
    } else if (count === 2) {
      const dx = Math.min(size * 1.05, w * 0.25);
      positions.push({ x: cx - dx, y: cy }, { x: cx + dx, y: cy });
    } else if (count === 3) {
      const dx = Math.min(size * 1.24, w * 0.31);
      const dy = Math.min(size * 0.80, h * 0.14);
      positions.push(
        { x: cx - dx, y: cy - dy * 0.42 },
        { x: cx,      y: cy + dy * 0.68 },
        { x: cx + dx, y: cy - dy * 0.42 }
      );
    } else if (count === 4) {
      const dx = Math.min(size * 1.08, w * 0.25);
      const dy = Math.min(size * 0.96, h * 0.17);
      positions.push(
        { x: cx - dx, y: cy - dy }, { x: cx + dx, y: cy - dy },
        { x: cx - dx, y: cy + dy }, { x: cx + dx, y: cy + dy }
      );
    } else {
      const dxTop = Math.min(size * 1.22, w * 0.30);
      const dxBot = Math.min(size * 0.92, w * 0.23);
      const dy = Math.min(size * 0.98, h * 0.17);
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

  /* 3D 오일러 회전 (X -> Y -> Z 순서) */
  function rotate3D(x, y, z, cx, sx, cy, sy, cz, sz) {
    const y1 = y * cx - z * sx;
    const z1 = y * sx + z * cx;
    const x2 = x * cy + z1 * sy;
    const z2 = -x * sy + z1 * cy;
    const x3 = x2 * cz - y1 * sz;
    const y3 = x2 * sz + y1 * cz;
    return [x3, y3, z2];
  }

  function shadeRGB(rgb, factor) {
    const r = Math.max(0, Math.min(255, Math.round(rgb[0] * factor)));
    const g = Math.max(0, Math.min(255, Math.round(rgb[1] * factor)));
    const b = Math.max(0, Math.min(255, Math.round(rgb[2] * factor)));
    return `rgb(${r},${g},${b})`;
  }

  /* 각도를 -PI ~ +PI 최단 경로로 정규화 */
  function normAngle(a) {
    const twoPi = Math.PI * 2;
    let r = a % twoPi;
    if (r > Math.PI) r -= twoPi;
    if (r < -Math.PI) r += twoPi;
    return r;
  }

  /* 3D 면 내부(로컬 [-1,1] x [-1,1])에 눈 또는 꽝 그리기 */
  function drawFaceSymbol(c, val, theme, isKkwangSettled) {
    if (val === 0) {
      c.save();
      c.scale(0.015, 0.015);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = '42px sans-serif';
      c.fillText('🤣', 0, -14);
      c.fillStyle = isKkwangSettled ? '#fef08a' : '#fde047';
      c.font = '900 32px -apple-system, sans-serif';
      c.fillText('꽝', 0, 28);
      c.restore();
      return;
    }

    const o = 0.48;
    const r = val === 1 ? 0.25 : 0.165;
    const map = {
      1: [[0, 0]],
      2: [[-o, -o], [o, o]],
      3: [[-o, -o], [0, 0], [o, o]],
      4: [[-o, -o], [o, -o], [-o, o], [o, o]],
      5: [[-o, -o], [o, -o], [0, 0], [-o, o], [o, o]],
      6: [[-o, -o], [o, -o], [-o, 0], [o, 0], [-o, o], [o, o]]
    };
    const pts = map[val] || map[1];

    pts.forEach(p => {
      /* 도트 음각 느낌의 테두리 + 본체 */
      c.beginPath();
      c.arc(p[0], p[1], r * 1.12, 0, Math.PI * 2);
      c.fillStyle = 'rgba(0, 0, 0, 0.26)';
      c.fill();

      c.beginPath();
      c.arc(p[0], p[1], r, 0, Math.PI * 2);
      c.fillStyle = val === 1 ? theme.one : theme.pip;
      c.fill();
    });
  }

  /* 실제 3D 입체 주사위 + 원근 바운스 렌더링 */
  function drawCubeDie(c, d, nowMs) {
    const lift = Math.max(0, d.z || 0);
    const maxLift = 220;

    /* 핵심 원근 스케일: 바닥(0.76x) -> 공중 최고점(1.54x) / 정지 시(1.06x) */
    const baseScale = d.settled
      ? 1.06 + Math.sin(nowMs * 0.009) * 0.025
      : (0.76 + Math.min(1.05, lift / maxLift) * 0.78);

    /* 착지 순간 탄성 찌그러짐(Squash) */
    const sq = d.squash || 0;
    const sxMul = 1 + sq * 0.18;
    const syMul = 1 - sq * 0.16;

    const half = (d.size * 0.5) * baseScale;
    const drawX = d.x;
    const drawY = d.y - lift * 0.52;

    /* 1) 바닥 그림자 (높이 올라갈수록 작고 흐리고 멀어짐, 떨어질수록 크고 진하게 밀착!) */
    c.save();
    const hRatio = Math.min(1, lift / maxLift);
    const shRx = d.size * (0.58 - hRatio * 0.24);
    const shRy = d.size * (0.24 - hRatio * 0.10);
    const shAlpha = d.settled ? 0.44 : (0.54 - hRatio * 0.36);
    c.fillStyle = `rgba(0, 0, 0, ${Math.max(0.14, shAlpha)})`;
    c.beginPath();
    c.ellipse(d.x + lift * 0.12, d.y + d.size * 0.44, Math.max(10, shRx), Math.max(5, shRy), 0, 0, Math.PI * 2);
    c.fill();
    c.restore();

    /* 2) 8개 꼭짓점 3D 회전 + 카메라 원근 투영 */
    const cx = Math.cos(d.rx), sx = Math.sin(d.rx);
    const cy = Math.cos(d.ry), sy = Math.sin(d.ry);
    const cz = Math.cos(d.rz), sz = Math.sin(d.rz);

    const camDist = 5.4;
    const proj = CUBE_VERTS.map(v => {
      const r = rotate3D(v[0], v[1], v[2], cx, sx, cy, sy, cz, sz);
      const persp = camDist / (camDist - r[2]);
      return {
        x: drawX + r[0] * half * sxMul * persp,
        y: drawY + r[1] * half * syMul * persp,
        z: r[2]
      };
    });

    /* 3) 보이는 면(Backface Culling)만 추출 후 깊이순(Painter's Algorithm) 정렬 */
    const visibleFaces = [];
    for (let fi = 0; fi < CUBE_FACES.length; fi++) {
      const f = CUBE_FACES[fi];
      const p0 = proj[f.verts[0]];
      const p1 = proj[f.verts[1]];
      const p2 = proj[f.verts[2]];
      const p3 = proj[f.verts[3]];

      const cross = (p1.x - p0.x) * (p3.y - p0.y) - (p1.y - p0.y) * (p3.x - p0.x);
      if (cross <= 0.5) continue;

      const rn = rotate3D(f.n[0], f.n[1], f.n[2], cx, sx, cy, sy, cz, sz);
      const dot = rn[0] * LIGHT.x + rn[1] * LIGHT.y + rn[2] * LIGHT.z;
      const avgZ = (p0.z + p1.z + p2.z + p3.z) * 0.25;
      visibleFaces.push({ fi, p0, p1, p2, p3, dot, avgZ });
    }
    visibleFaces.sort((a, b) => a.avgZ - b.avgZ);

    /* 4) 정지 완료 황금 후광 */
    if (d.settled) {
      c.save();
      c.shadowColor = d.targetFace === 0 ? '#c084fc' : '#ffd54f';
      c.shadowBlur = 24;
      c.fillStyle = d.targetFace === 0 ? 'rgba(168, 85, 247, 0.22)' : 'rgba(255, 213, 79, 0.20)';
      c.beginPath();
      c.arc(drawX, drawY, half * 1.38, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }

    /* 5) 보이는 3D 면 렌더링 + 아핀 3D 변환 주사위 눈 */
    const th = d.theme;
    visibleFaces.forEach(item => {
      const { fi, p0, p1, p2, p3, dot } = item;
      const val = d.faces[fi];
      const isKkwangFace = (val === 0);
      const baseRGB = isKkwangFace ? [109, 40, 217] : th.rgb;
      const shade = 0.56 + 0.56 * Math.max(0, dot);

      c.save();
      c.beginPath();
      c.moveTo(p0.x, p0.y);
      c.lineTo(p1.x, p1.y);
      c.lineTo(p2.x, p2.y);
      c.lineTo(p3.x, p3.y);
      c.closePath();

      c.fillStyle = shadeRGB(baseRGB, shade);
      c.fill();

      /* 입체 베벨 테두리 */
      c.lineJoin = 'round';
      c.lineWidth = d.settled && fi === 0 ? 3.2 : 2.1;
      c.strokeStyle = d.settled && fi === 0 ? '#ffd54f' : th.edge;
      c.stroke();

      /* 면 상단 미세 광택 */
      if (dot > 0.35) {
        c.fillStyle = `rgba(255, 255, 255, ${((dot - 0.35) * 0.26).toFixed(3)})`;
        c.fill();
      }

      /* 3D 면 좌표계로 주사위 눈 / 꽝 투영 변환 */
      const fcx = (p0.x + p1.x + p2.x + p3.x) * 0.25;
      const fcy = (p0.y + p1.y + p2.y + p3.y) * 0.25;
      const ux = ((p1.x - p0.x) + (p2.x - p3.x)) * 0.25;
      const uy = ((p1.y - p0.y) + (p2.y - p3.y)) * 0.25;
      const vx = ((p3.x - p0.x) + (p2.x - p1.x)) * 0.25;
      const vy = ((p3.y - p0.y) + (p2.y - p1.y)) * 0.25;

      c.transform(ux, uy, vx, vy, fcx, fcy);
      drawFaceSymbol(c, val, th, d.settled && isKkwangFace);
      c.restore();
    });

    /* 6) 정지 완료 주사위 하단 합계 라벨 */
    if (d.settled) {
      c.save();
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = '900 13.5px -apple-system, sans-serif';
      c.fillStyle = d.targetFace === 0 ? '#e9d5ff' : '#fef08a';
      c.shadowColor = 'rgba(0,0,0,0.9)';
      c.shadowBlur = 4;
      c.fillText(d.targetFace === 0 ? '꽝(0)' : `+${d.targetFace}`, drawX, drawY + half * 1.48);
      c.restore();
    }
  }

  function renderFrame(nowMs) {
    if (!ctx) return;
    ctx.clearRect(0, 0, viewW, viewH);

    /* 테이블 중앙 입체 타원 무대 */
    ctx.save();
    const grad = ctx.createRadialGradient(viewW / 2, viewH * 0.56, 20, viewW / 2, viewH * 0.56, viewW * 0.48);
    grad.addColorStop(0, 'rgba(255, 213, 79, 0.14)');
    grad.addColorStop(1, 'rgba(255, 213, 79, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(viewW / 2, viewH * 0.56, viewW * 0.46, viewH * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 213, 79, 0.22)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    /* 높이(z) 낮은 주사위부터 그려 공중에 높이 뜬 주사위가 위로 지나가게 원근 처리 */
    const ordered = diceList.slice().sort((a, b) => (a.z || 0) - (b.z || 0));
    ordered.forEach(d => drawCubeDie(ctx, d, nowMs));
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

    diceList = positions.map((pos, idx) => {
      const showFace = (idx % 6) + 1;
      return {
        x: pos.x, y: pos.y, z: 18,
        vx: 0, vy: 0, vz: 0,
        rx: -0.32, ry: (idx % 2 === 0 ? 0.36 : -0.36), rz: 0,
        vrx: 0, vry: 0, vrz: 0,
        restRx: -0.24, restRy: (idx % 2 === 0 ? 0.24 : -0.24),
        squash: 0,
        size,
        theme: themes[idx % themes.length],
        faces: buildSixFaces(showFace, true),
        targetFace: showFace,
        homeX: pos.x, homeY: pos.y,
        stopTimeMs: 14500,
        settled: false
      };
    });

    setBadge(`🎲 3D 주사위 ${count}개 (1~${gCount}번)`, false);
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

    const stopOrder = shuffle(Array.from({ length: count }, (_, i) => i));
    const stopTimes = new Array(count);
    for (let k = 0; k < count; k++) {
      stopTimes[stopOrder[k]] = count === 1 ? 14800 : Math.round(11500 + (k / (count - 1)) * 3300);
    }

    const pad = size * 0.72;
    const hasKkwang = (state.kkwangCount || 0) > 0 || count > 1;
    diceList = positions.map((pos, idx) => {
      const ang = rand() * Math.PI * 2;
      const spd = 5.2 + rand() * 4.2;
      return {
        x: viewW / 2 + (rand() - 0.5) * 56,
        y: viewH * 0.68 + (rand() - 0.5) * 32,
        z: 120 + rand() * 65,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 2.6,
        vz: 9.5 + rand() * 4.5,
        rx: rand() * Math.PI * 2,
        ry: rand() * Math.PI * 2,
        rz: rand() * Math.PI * 2,
        vrx: (rand() < 0.5 ? -1 : 1) * (0.14 + rand() * 0.14),
        vry: (rand() < 0.5 ? -1 : 1) * (0.14 + rand() * 0.14),
        vrz: (rand() < 0.5 ? -1 : 1) * (0.08 + rand() * 0.10),
        restRx: -0.22,
        restRy: idx % 2 === 0 ? 0.22 : -0.22,
        squash: 0,
        size,
        theme: themes[idx % themes.length],
        faces: buildSixFaces(targets[idx], hasKkwang),
        targetFace: targets[idx],
        homeX: pos.x,
        homeY: pos.y,
        stopTimeMs: stopTimes[idx],
        settled: false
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
      const parts = diceList.map(d => (d.settled ? (d.targetFace === 0 ? '꽝' : String(d.targetFace)) : '?'));
      const curSum = settledDice.reduce((acc, d) => acc + d.targetFace, 0);
      const allDone = settledDice.length === diceList.length;

      if (allDone) {
        if (curSum === 0) setBadge(`🤣 전원 꽝! (${parts.join('+')})`, true);
        else setBadge(`🎉 합계 ${curSum}번 확정! (${parts.join('+')})`, true);
      } else {
        setBadge(`🎲 합계 ${curSum} (${parts.join('+')})`, false);
      }
    }

    function playBounceSafe(now, intensity) {
      if (now - lastSoundMs > 80 && window.SoundFX) {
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

      for (let i = 0; i < diceList.length; i++) {
        const d = diceList[i];
        if (d.settled) continue;

        /* 착지 탄성 찌그러짐 감쇠 */
        if (d.squash > 0.005) d.squash *= Math.pow(0.80, dt);
        else d.squash = 0;

        if (!isSlowPhase) {
          /* 0~10초: 강한 중력 & 높은 Z 바운스 (위로 확 커지고 바닥에서 작아짐!) */
          d.x += d.vx * dt;
          d.y += d.vy * dt;
          d.vz -= 0.72 * dt;
          d.z += d.vz * dt;

          if (d.z <= 0) {
            d.z = 0;
            d.squash = 1.0;
            const energy = 1 - (elapsed / 14500) * 0.25;
            d.vz = (11.0 + rand() * 5.2) * energy;
            d.vx += (rand() - 0.5) * 3.8;
            d.vy += (rand() - 0.5) * 3.8;
            d.vrx = (rand() < 0.5 ? -1 : 1) * (0.14 + rand() * 0.16);
            d.vry = (rand() < 0.5 ? -1 : 1) * (0.14 + rand() * 0.16);
            d.vrz = (rand() < 0.5 ? -1 : 1) * (0.07 + rand() * 0.10);
            playBounceSafe(now, 0.85);
          }

          if (d.z > 225) { d.z = 225; d.vz = -Math.abs(d.vz) * 0.4; }

          if (d.x < pad) { d.x = pad; d.vx = Math.abs(d.vx) * 0.9; playBounceSafe(now, 0.5); }
          if (d.x > viewW - pad) { d.x = viewW - pad; d.vx = -Math.abs(d.vx) * 0.9; playBounceSafe(now, 0.5); }
          const topPad = pad + 44;
          if (d.y < topPad) { d.y = topPad; d.vy = Math.abs(d.vy) * 0.9; playBounceSafe(now, 0.5); }
          if (d.y > viewH - pad) { d.y = viewH - pad; d.vy = -Math.abs(d.vy) * 0.9; playBounceSafe(now, 0.5); }

          const spd = Math.hypot(d.vx, d.vy);
          if (spd > 10.2) { d.vx = (d.vx / spd) * 10.2; d.vy = (d.vy / spd) * 10.2; }
          if (spd < 3.0)  { d.vx *= 1.15; d.vy *= 1.15; }

          d.rx += d.vrx * dt;
          d.ry += d.vry * dt;
          d.rz += d.vrz * dt;
        } else {
          /* 10~15초: 중앙 정렬하며 천천히 빙글빙글 + 작아지는 잔여 바운스 -> 정면 3D 스냅! */
          const remMs = d.stopTimeMs - elapsed;
          const slowSpan = Math.max(1200, d.stopTimeMs - 10000);
          const slowRatio = Math.max(0, Math.min(1, remMs / slowSpan));

          d.x += (d.homeX - d.x) * 0.085 * dt;
          d.y += (d.homeY - d.y) * 0.085 * dt;

          /* 점점 낮아지며 통통 튀는 잔여 호핑 (커졌다 작아졌다 부드럽게 감속) */
          const hop = Math.abs(Math.sin(elapsed * 0.0055 + i * 1.4)) * 95 * Math.pow(slowRatio, 1.15);
          d.z = hop;

          if (remMs > 1150) {
            const spinFactor = 0.25 + 0.55 * slowRatio;
            d.rx += d.vrx * spinFactor * 0.55 * dt;
            d.ry += d.vry * spinFactor * 0.55 * dt;
            d.rz += d.vrz * spinFactor * 0.40 * dt;
          } else {
            /* 정지 직전 1.15초: 최단 3D 각도로 목표 앞면(+Z)이 정면을 향하게 부드럽게 안착! */
            d.rx = normAngle(d.rx);
            d.ry = normAngle(d.ry);
            d.rz = normAngle(d.rz);
            const snap = 0.14 * dt;
            d.rx += (d.restRx - d.rx) * snap;
            d.ry += (d.restRy - d.ry) * snap;
            d.rz += (0 - d.rz) * snap;
          }

          if (remMs <= 0) {
            d.settled = true;
            d.x = d.homeX;
            d.y = d.homeY;
            d.z = 0;
            d.squash = 0.55;
            d.rx = d.restRx;
            d.ry = d.restRy;
            d.rz = 0;
            if (window.SoundFX) window.SoundFX.playDiceLand(d.targetFace === 0);
            updateProgressBadge();
          }
        }
      }

      /* 고속 단계 주사위끼리 탄성 충돌 */
      if (!isSlowPhase && diceList.length > 1) {
        const minDist = size * 1.04;
        for (let i = 0; i < diceList.length; i++) {
          for (let j = i + 1; j < diceList.length; j++) {
            const a = diceList[i];
            const b = diceList[j];
            if (Math.abs(a.z - b.z) > 85) continue;
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const dist = Math.hypot(dx, dy) || 1;
            if (dist < minDist) {
              const nx = dx / dist;
              const ny = dy / dist;
              const overlap = (minDist - dist) / 2;
              a.x -= nx * overlap; a.y -= ny * overlap;
              b.x += nx * overlap; b.y += ny * overlap;
              const tvx = a.vx, tvy = a.vy;
              a.vx = b.vx * 0.94; a.vy = b.vy * 0.94;
              b.vx = tvx * 0.94; b.vy = tvy * 0.94;
              playBounceSafe(now, 0.65);
            }
          }
        }
      }

      renderFrame(now);

      const allSettled = diceList.every(d => d.settled);
      if (!allSettled && elapsed < 15600) {
        animId = requestAnimationFrame(animate);
      } else {
        diceList.forEach(d => {
          d.settled = true; d.x = d.homeX; d.y = d.homeY; d.z = 0; d.squash = 0;
          d.rx = d.restRx; d.ry = d.restRy; d.rz = 0;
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

  /* -------------------- Patch 3 (v2.0) 자가검증 -------------------- */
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
      { id: 1, name: '3D 6면체 정육면체 데이터 정상', ok: (CUBE_VERTS.length === 8 && CUBE_FACES.length === 6) },
      { id: 2, name: '주사위 개수 공식 (4~30개 -> 1~5개)', ok: (calcDiceCount(6) === 1 && calcDiceCount(16) === 3 && calcDiceCount(24) === 4 && calcDiceCount(30) === 5) },
      { id: 3, name: '1~30번 합계 & 전원꽝 수학 100% 검증', ok: mathOk },
      { id: 4, name: '주사위 API & 8종 RGB 테마 정상', ok: (typeof window.prepareDiceScreen === 'function' && typeof window.startDiceGame === 'function' && DICE_THEMES.length >= 8) }
    ];
    const allOk = checks.every(x => x.ok);
    console.log(allOk ? '✅ [Patch 3: dice.js v2.0 3D 자가검증 4/4 PASS]' : '⚠️ [Patch 3 오류]', checks);
    return { allOk, checks };
  };
})();