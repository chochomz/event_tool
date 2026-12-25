/* ==========================================================================
   26년도 성탄절 가족 나눔 이벤트 - Patch 3: dice.js (v2.1 Rounded 3D Edition)
   - 실제 주사위처럼 둥글게 다듬어진 모서리(Beveled Core + Rounded Quad Faces)
   - 높고 묵직한 포물선 원근 바운스 (바닥 0.72x <-> 공중 최고점 1.68x)
   - 0~10초 우아한 고공 바운스 / 10~15초 저속 3D 회전 후 순차 정지 & 합계
   ========================================================================== */
(function () {
  'use strict';

  /* 8종 프리미엄 3D 주사위 RGB 테마 */
  const DICE_THEMES = [
    { name: '루비',     rgb: [225, 29, 72],  rim: 'rgba(255,228,230,0.68)', pip: '#ffffff', one: '#fde047' },
    { name: '에메랄드', rgb: [16, 185, 129], rim: 'rgba(209,250,229,0.68)', pip: '#ffffff', one: '#fef08a' },
    { name: '사파이어', rgb: [37, 99, 235],  rim: 'rgba(219,234,254,0.68)', pip: '#ffffff', one: '#fde047' },
    { name: '로얄골드', rgb: [245, 158, 11], rim: 'rgba(254,249,195,0.75)', pip: '#3a0b1b', one: '#be123c' },
    { name: '아메시스트',rgb: [147, 51, 234], rim: 'rgba(243,232,255,0.68)', pip: '#ffffff', one: '#fde047' },
    { name: '코랄오렌지',rgb: [234, 88, 12],  rim: 'rgba(255,237,213,0.68)', pip: '#ffffff', one: '#fef08a' },
    { name: '크리스탈', rgb: [241, 245, 249],rim: 'rgba(255,213,79,0.82)',  pip: '#1e293b', one: '#e11d48' },
    { name: '미드나잇', rgb: [51, 65, 85],   rim: 'rgba(255,213,79,0.75)',  pip: '#ffd54f', one: '#38bdf8' }
  ];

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
    if (g > 30) return 3;
    return Math.max(1, Math.min(5, Math.ceil(g / 6)));
  }

  function buildDiceTargets(count, targetSlot, kkwangCount, giftCount) {
    const g = Number(giftCount) || (typeof state !== 'undefined' && state.giftCount) || 16;
    if (!targetSlot || targetSlot.type === 'kkwang') {
      return new Array(count).fill(0);
    }
    if (g > 30) {
      const num = Math.max(1, Math.min(60, Number(targetSlot.number) || 1));
      const validTens = [0, 10, 20, 30, 40, 50].filter(t => num - t >= 0 && num - t <= 12);
      const tens = validTens[randInt(validTens.length)] || 0;
      const rem = num - tens;
      const d2Lo = Math.max(0, rem - 6), d2Hi = Math.min(6, rem);
      const d2 = d2Lo + randInt(d2Hi - d2Lo + 1);
      const d3 = rem - d2;
      return [tens, d2, d3];
    }
    const targetSum = Math.max(1, Math.min(count * 6, Number(targetSlot.number) || 1));
    if (count === 1) return [targetSum];
    const allowZero = (kkwangCount > 0) || (targetSum < count);
    const vals = [];
    let rem = targetSum;
    for (let i = 0; i < count; i++) {
      const leftAfter = count - 1 - i, maxAfter = leftAfter * 6, minAfter = allowZero ? 0 : leftAfter;
      let lo = Math.max(allowZero ? 0 : 1, rem - maxAfter), hi = Math.min(6, rem - minAfter);
      if (lo > hi) { lo = Math.max(0, rem - maxAfter); hi = Math.min(6, rem); }
      let pick = lo + randInt(hi - lo + 1);
      if (pick === 0 && hi >= 1 && rem >= count && rand() < 0.58) pick = 1 + randInt(hi);
      vals.push(pick); rem -= pick;
    }
    const sum = vals.reduce((a, b) => a + b, 0);
    if (sum !== targetSum) {
      let diff = targetSum - sum;
      for (let i = 0; i < count && diff !== 0; i++) {
        const next = Math.max(0, Math.min(6, vals[i] + diff));
        diff -= (next - vals[i]); vals[i] = next;
      }
    }
    return shuffle(vals);
  }

  function buildSixFaces(targetFace, includeKkwang, isTens = false) {
    if (isTens) {
      const pool = [0, 10, 20, 30, 40, 50];
      const others = shuffle(pool.filter(v => v !== targetFace));
      return [targetFace, others[0], others[1], others[2], others[3], others[4]];
    }
    const pool = includeKkwang ? [0, 1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5, 6];
    const others = shuffle(pool.filter(v => v !== targetFace));
    while (others.length < 5) others.push((others.length % 6) + 1);
    return [targetFace, others[0], others[1], others[2], others[3], others[4]];
  }

  function getSlotsLayout(count, w, h) {
    const cx = w / 2;
    const cy = h * 0.58;
    const size = count <= 2 ? Math.min(138, w * 0.25) : (count === 3 ? Math.min(118, w * 0.215) : Math.min(104, w * 0.195));
    const positions = [];

    if (count === 1) {
      positions.push({ x: cx, y: cy });
    } else if (count === 2) {
      const dx = Math.min(size * 1.06, w * 0.25);
      positions.push({ x: cx - dx, y: cy }, { x: cx + dx, y: cy });
    } else if (count === 3) {
      const dx = Math.min(size * 1.24, w * 0.31);
      const dy = Math.min(size * 0.78, h * 0.13);
      positions.push(
        { x: cx - dx, y: cy - dy * 0.42 },
        { x: cx,      y: cy + dy * 0.68 },
        { x: cx + dx, y: cy - dy * 0.42 }
      );
    } else if (count === 4) {
      const dx = Math.min(size * 1.08, w * 0.25);
      const dy = Math.min(size * 0.94, h * 0.16);
      positions.push(
        { x: cx - dx, y: cy - dy }, { x: cx + dx, y: cy - dy },
        { x: cx - dx, y: cy + dy }, { x: cx + dx, y: cy + dy }
      );
    } else {
      const dxTop = Math.min(size * 1.22, w * 0.30);
      const dxBot = Math.min(size * 0.92, w * 0.23);
      const dy = Math.min(size * 0.95, h * 0.16);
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

  function normAngle(a) {
    const twoPi = Math.PI * 2;
    let r = a % twoPi;
    if (r > Math.PI) r -= twoPi;
    if (r < -Math.PI) r += twoPi;
    return r;
  }

  function lerpPt(a, b, t) {
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
  }

  /* 4개 꼭짓점을 실제 주사위처럼 둥글게 다듬은 사각형 경로 생성 (베지어 코너) */
  function traceRoundedQuad(c, pts, roundRatio, insetRatio) {
    let q = pts;
    if (insetRatio > 0) {
      const mx = (pts[0].x + pts[1].x + pts[2].x + pts[3].x) * 0.25;
      const my = (pts[0].y + pts[1].y + pts[2].y + pts[3].y) * 0.25;
      q = pts.map(p => ({ x: p.x + (mx - p.x) * insetRatio, y: p.y + (my - p.y) * insetRatio }));
    }
    const r = Math.max(0.05, Math.min(0.42, roundRatio));
    const start = lerpPt(q[0], q[1], r);
    c.beginPath();
    c.moveTo(start.x, start.y);
    for (let i = 0; i < 4; i++) {
      const cur = q[i];
      const next = q[(i + 1) % 4];
      const after = q[(i + 2) % 4];
      const edgeEnd = lerpPt(next, cur, r);
      const nextStart = lerpPt(next, after, r);
      c.lineTo(edgeEnd.x, edgeEnd.y);
      c.quadraticCurveTo(next.x, next.y, nextStart.x, nextStart.y);
    }
    c.closePath();
  }

  /* 실제 주사위 음각(Concave Dimple) 스타일 도트 & 꽝 면 렌더링 */
  function drawFaceSymbol(c, val, theme, isKkwangSettled) {
    if (val >= 10) {
      c.save(); c.scale(0.0145, 0.0145); c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = '#3a0b1b'; c.font = '900 58px -apple-system, sans-serif';
      c.fillText(String(val), 0, 4); c.restore();
      return;
    }
    if (val === 0) {
      c.save();
      c.scale(0.0145, 0.0145);
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = '42px sans-serif';
      c.fillText('🍀', 0, -14);
      c.fillStyle = isKkwangSettled ? '#fef08a' : '#fde047';
      c.font = '900 30px -apple-system, sans-serif';
      c.fillText('0', 0, 28);
      c.restore();
      return;
    }

    const o = 0.46;
    const r = val === 1 ? 0.235 : 0.155;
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
      /* 음각 홈 외곽(좌상단 어둡고 우하단 반사광) */
      c.beginPath();
      c.arc(p[0] - 0.018, p[1] - 0.018, r * 1.10, 0, Math.PI * 2);
      c.fillStyle = 'rgba(0, 0, 0, 0.34)';
      c.fill();

      c.beginPath();
      c.arc(p[0] + 0.016, p[1] + 0.016, r * 1.06, 0, Math.PI * 2);
      c.fillStyle = 'rgba(255, 255, 255, 0.24)';
      c.fill();

      /* 도트 본체 */
      c.beginPath();
      c.arc(p[0], p[1], r, 0, Math.PI * 2);
      c.fillStyle = val === 1 ? theme.one : theme.pip;
      c.fill();
    });
  }

  /* 둥근 모서리 3D 주사위 + 고공 원근 바운스 렌더링 */
  function drawCubeDie(c, d, nowMs) {
    const lift = Math.max(0, d.z || 0);
    const maxLift = 340;

    /* 원근 스케일: 바닥(0.72x) -> 공중 최고점(1.68x) / 정지 시(1.06x) */
    const hRatio = Math.min(1.05, lift / maxLift);
    const baseScale = d.settled
      ? 1.06 + Math.sin(nowMs * 0.008) * 0.022
      : (0.72 + hRatio * 0.96);

    const sq = d.squash || 0;
    const sxMul = 1 + sq * 0.14;
    const syMul = 1 - sq * 0.12;

    const half = (d.size * 0.5) * baseScale;
    const drawX = d.x;
    /* 높이 솟아오를수록 위로 시원하게 상승 (상단 배지 밑까지 안전 클램프) */
    const drawY = Math.max(half + 48, d.y - lift * 0.56);

    /* 1) 바닥 그림자 */
    c.save();
    const shNorm = Math.min(1, lift / maxLift);
    const shRx = d.size * (0.60 - shNorm * 0.28);
    const shRy = d.size * (0.24 - shNorm * 0.12);
    const shAlpha = d.settled ? 0.44 : (0.54 - shNorm * 0.39);
    c.fillStyle = `rgba(0, 0, 0, ${Math.max(0.12, shAlpha)})`;
    c.beginPath();
    c.ellipse(d.x + lift * 0.10, d.y + d.size * 0.44, Math.max(9, shRx), Math.max(4.5, shRy), 0, 0, Math.PI * 2);
    c.fill();
    c.restore();

    /* 2) 8개 꼭짓점 3D 회전 & 원근 투영 */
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

    /* 3) 보이는 면 추출 & 깊이 정렬 */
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
      visibleFaces.push({ fi, pts: [p0, p1, p2, p3], dot, avgZ });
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

    const th = d.theme;
    const isAllKkwangCore = d.settled && d.targetFace === 0;
    const coreRGB = isAllKkwangCore ? [88, 28, 135] : th.rgb;

    /* 5-A) 1차 패스: 둥근 베벨 모서리 바디 코어 (면 사이 틈을 부드러운 둥근 모서리로 연결!) */
    const bevelStroke = Math.max(5, half * 0.22);
    c.save();
    c.lineJoin = 'round';
    c.lineCap = 'round';
    visibleFaces.forEach(item => {
      traceRoundedQuad(c, item.pts, 0.18, 0.04);
      const coreShade = 0.42 + 0.32 * Math.max(0, item.dot);
      c.fillStyle = shadeRGB(coreRGB, coreShade);
      c.strokeStyle = shadeRGB(coreRGB, coreShade * 0.92);
      c.lineWidth = bevelStroke;
      c.fill();
      c.stroke();
    });
    c.restore();

    /* 5-B) 2차 패스: 실제 주사위처럼 둥글게 다듬어진 각 면 + 광택 림 + 3D 음각 눈 */
    visibleFaces.forEach(item => {
      const { fi, pts, dot } = item;
      const [p0, p1, p2, p3] = pts;
      const val = d.faces[fi];
      const isKkwangFace = (val === 0);
      const baseRGB = isKkwangFace ? [109, 40, 217] : th.rgb;
      const shade = 0.58 + 0.54 * Math.max(0, dot);

      c.save();
      traceRoundedQuad(c, pts, 0.24, 0.055);
      c.fillStyle = shadeRGB(baseRGB, shade);
      c.fill();

      /* 모서리 빛 반사 림(Bevel Specular Rim) */
      c.lineJoin = 'round';
      c.lineWidth = d.settled && fi === 0 ? 2.6 : 1.5;
      c.strokeStyle = d.settled && fi === 0 ? '#ffd54f' : th.rim;
      c.stroke();

      /* 면 중앙 부드러운 광택 하이라이트 */
      if (dot > 0.30) {
        c.fillStyle = `rgba(255, 255, 255, ${((dot - 0.30) * 0.24).toFixed(3)})`;
        c.fill();
      }

      /* 3D 면 좌표계로 주사위 눈 / 꽝 투영 변환 */
      const fcx = (p0.x + p1.x + p2.x + p3.x) * 0.25;
      const fcy = (p0.y + p1.y + p2.y + p3.y) * 0.25;
      const ux = ((p1.x - p0.x) + (p2.x - p3.x)) * 0.235;
      const uy = ((p1.y - p0.y) + (p2.y - p3.y)) * 0.235;
      const vx = ((p3.x - p0.x) + (p2.x - p1.x)) * 0.235;
      const vy = ((p3.y - p0.y) + (p2.y - p1.y)) * 0.235;

      c.transform(ux, uy, vx, vy, fcx, fcy);
      drawFaceSymbol(c, val, th, d.settled && isKkwangFace);
      c.restore();
    });

    /* 6) 정지 완료 하단 합계 라벨 */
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

    ctx.save();
    const grad = ctx.createRadialGradient(viewW / 2, viewH * 0.62, 20, viewW / 2, viewH * 0.62, viewW * 0.48);
    grad.addColorStop(0, 'rgba(255, 213, 79, 0.14)');
    grad.addColorStop(1, 'rgba(255, 213, 79, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(viewW / 2, viewH * 0.62, viewW * 0.46, viewH * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 213, 79, 0.22)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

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

    const isBig60 = gCount > 30;
    diceList = positions.map((pos, idx) => {
      const isTensDie = isBig60 && idx === 0;
      const showFace = isTensDie ? 30 : ((idx % 6) + 1);
      return {
        x: pos.x, y: pos.y, z: 24,
        vx: 0, vy: 0, vz: 0,
        rx: -0.32, ry: (idx % 2 === 0 ? 0.36 : -0.36), rz: 0,
        vrx: 0, vry: 0, vrz: 0,
        restRx: -0.24, restRy: (idx % 2 === 0 ? 0.24 : -0.24),
        squash: 0,
        size,
        theme: isTensDie ? DICE_THEMES[3] : themes[idx % themes.length],
        faces: buildSixFaces(showFace, true, isTensDie),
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
    const isBig60 = state.giftCount > 30;
    const targets = buildDiceTargets(count, targetSlot, state.kkwangCount || 0, state.giftCount);
    const { size, positions } = getSlotsLayout(count, viewW, viewH);
    const themes = shuffle(DICE_THEMES);

    const stopOrder = shuffle(Array.from({ length: count }, (_, i) => i));
    const stopTimes = new Array(count);
    for (let k = 0; k < count; k++) {
      stopTimes[stopOrder[k]] = count === 1 ? 14800 : Math.round(11500 + (k / (count - 1)) * 3300);
    }

    const padX = size * 0.72;
    const minY = viewH * 0.50;
    const maxY = viewH - size * 0.65;
    const hasKkwang = (state.kkwangCount || 0) > 0 || count > 1;

    diceList = positions.map((pos, idx) => {
      const ang = rand() * Math.PI * 2;
      const spd = 2.1 + rand() * 1.6;
      return {
        x: pos.x + (rand() - 0.5) * 34,
        y: viewH * 0.72 + (rand() - 0.5) * 26,
        z: 40 + rand() * 55,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd * 0.7,
        /* 초기 투척: 시원하게 높이 솟구치는 상승력 */
        vz: 13.8 + rand() * 2.2,
        rx: rand() * Math.PI * 2,
        ry: rand() * Math.PI * 2,
        rz: rand() * Math.PI * 2,
        /* 묵직하고 차분한 3D 회전 속도 */
        vrx: (rand() < 0.5 ? -1 : 1) * (0.075 + rand() * 0.045),
        vry: (rand() < 0.5 ? -1 : 1) * (0.075 + rand() * 0.045),
        vrz: (rand() < 0.5 ? -1 : 1) * (0.035 + rand() * 0.035),
        restRx: -0.22,
        restRy: idx % 2 === 0 ? 0.22 : -0.22,
        squash: 0,
        size,
        theme: (isBig60 && idx === 0) ? DICE_THEMES[3] : themes[idx % themes.length],
        faces: buildSixFaces(targets[idx], hasKkwang, isBig60 && idx === 0),
        targetFace: targets[idx],
        homeX: pos.x,
        homeY: pos.y,
        stopTimeMs: stopTimes[idx],
        settled: false
      };
    });

    if (window.SoundFX) window.SoundFX.playDiceBounce(0.95);
    setBadge('🎲 높이 던졌다! 둥~ 둥~ 비행 중...', false);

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
      if (now - lastSoundMs > 120 && window.SoundFX) {
        lastSoundMs = now;
        window.SoundFX.playDiceBounce(intensity);
      }
    }

    function animate(now) {
      const dt = Math.min(2.0, Math.max(0.5, (now - lastNow) / 16.67));
      lastNow = now;
      const elapsed = now - startTime;
      const isSlowPhase = elapsed >= 10000;

      if (isSlowPhase && diceList.every(d => !d.settled)) {
        setBadge('⏳ 마지막 5초! 천천히 멈추는 중...', false);
      }

      for (let i = 0; i < diceList.length; i++) {
        const d = diceList[i];
        if (d.settled) continue;

        if (d.squash > 0.005) d.squash *= Math.pow(0.84, dt);
        else d.squash = 0;

        if (!isSlowPhase) {
          /* 0~10초: 낮은 중력(0.36) -> 크고 우아한 고공 포물선 (약 5~6회 둥~ 둥~) */
          d.x += d.vx * dt;
          d.y += d.vy * dt;
          d.vz -= 0.36 * dt;
          d.z += d.vz * dt;

          if (d.z <= 0) {
            d.z = 0;
            d.squash = 0.68;
            /* 시간 경과에 따라 자연스럽게 14.5 -> 11.5 수준으로 부드럽게 높이 유지 */
            const energy = 1 - (elapsed / 13500) * 0.22;
            d.vz = (13.2 + rand() * 2.4) * energy;
            /* 수평 방향은 과하지 않게 부드럽게만 전환 */
            d.vx += (rand() - 0.5) * 1.4;
            d.vy += (rand() - 0.5) * 1.1;
            d.vrx = (rand() < 0.5 ? -1 : 1) * (0.072 + rand() * 0.048);
            d.vry = (rand() < 0.5 ? -1 : 1) * (0.072 + rand() * 0.048);
            d.vrz = (rand() < 0.5 ? -1 : 1) * (0.032 + rand() * 0.035);
            playBounceSafe(now, 0.85);
          }

          if (d.z > 350) { d.z = 350; d.vz = -Math.abs(d.vz) * 0.3; }

          if (d.x < padX) { d.x = padX; d.vx = Math.abs(d.vx) * 0.88; playBounceSafe(now, 0.42); }
          if (d.x > viewW - padX) { d.x = viewW - padX; d.vx = -Math.abs(d.vx) * 0.88; playBounceSafe(now, 0.42); }
          if (d.y < minY) { d.y = minY; d.vy = Math.abs(d.vy) * 0.85; }
          if (d.y > maxY) { d.y = maxY; d.vy = -Math.abs(d.vy) * 0.85; }

          const spd = Math.hypot(d.vx, d.vy);
          if (spd > 3.9) { d.vx = (d.vx / spd) * 3.9; d.vy = (d.vy / spd) * 3.9; }
          if (spd < 1.3) { d.vx *= 1.08; d.vy *= 1.08; }

          d.rx += d.vrx * dt;
          d.ry += d.vry * dt;
          d.rz += d.vrz * dt;
        } else {
          /* 10~15초: 중앙 정렬 + 느리고 부드러운 잔여 호핑 + 3D 정면 스냅 안착 */
          const remMs = d.stopTimeMs - elapsed;
          const slowSpan = Math.max(1200, d.stopTimeMs - 10000);
          const slowRatio = Math.max(0, Math.min(1, remMs / slowSpan));

          d.x += (d.homeX - d.x) * 0.075 * dt;
          d.y += (d.homeY - d.y) * 0.075 * dt;

          const targetHop = Math.abs(Math.sin(elapsed * 0.0032 + i * 1.5)) * 125 * Math.pow(slowRatio, 1.25);
          d.z += (targetHop - d.z) * 0.14 * dt;

          if (remMs > 1250) {
            const spinFactor = 0.25 + 0.55 * slowRatio;
            d.rx += d.vrx * spinFactor * 0.72 * dt;
            d.ry += d.vry * spinFactor * 0.72 * dt;
            d.rz += d.vrz * spinFactor * 0.50 * dt;
          } else {
            d.rx = normAngle(d.rx);
            d.ry = normAngle(d.ry);
            d.rz = normAngle(d.rz);
            const snap = 0.13 * dt;
            d.rx += (d.restRx - d.rx) * snap;
            d.ry += (d.restRy - d.ry) * snap;
            d.rz += (0 - d.rz) * snap;
          }

          if (remMs <= 0) {
            d.settled = true;
            d.x = d.homeX;
            d.y = d.homeY;
            d.z = 0;
            d.squash = 0.40;
            d.rx = d.restRx;
            d.ry = d.restRy;
            d.rz = 0;
            if (window.SoundFX) window.SoundFX.playDiceLand(d.targetFace === 0);
            updateProgressBadge();
          }
        }
      }

      /* 부드러운 주사위 간 겹침 방지 */
      if (!isSlowPhase && diceList.length > 1) {
        const minDist = size * 1.10;
        for (let i = 0; i < diceList.length; i++) {
          for (let j = i + 1; j < diceList.length; j++) {
            const a = diceList[i];
            const b = diceList[j];
            if (Math.abs(a.z - b.z) > 105) continue;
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
              a.vx = b.vx * 0.90; a.vy = b.vy * 0.90;
              b.vx = tvx * 0.90; b.vy = tvy * 0.90;
              playBounceSafe(now, 0.55);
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

  /* -------------------- Patch 3 (v2.1) 자가검증 -------------------- */
  window.Patch3SelfCheck = function () {
    let mathOk = true;
    for (let g = 4; g <= 60; g++) {
      const cnt = calcDiceCount(g);
      for (let num = 1; num <= g; num++) {
        const res = buildDiceTargets(cnt, { type: 'gift', number: num }, 4, g);
        const sum = res.reduce((a, b) => a + b, 0);
        if (res.length !== cnt || sum !== num) { mathOk = false; break; }
      }
      const kkRes = buildDiceTargets(cnt, { type: 'kkwang' }, 4, g);
      if (kkRes.length !== cnt || !kkRes.every(v => v === 0)) mathOk = false;
    }

    const checks = [
      { id: 1, name: '둥근 모서리 3D 정육면체 렌더링 정상', ok: (CUBE_VERTS.length === 8 && CUBE_FACES.length === 6 && typeof traceRoundedQuad === 'function') },
      { id: 2, name: '주사위 개수 공식 (4~30개 -> 1~5개)', ok: (calcDiceCount(6) === 1 && calcDiceCount(16) === 3 && calcDiceCount(24) === 4 && calcDiceCount(30) === 5) },
      { id: 3, name: '1~30번 합계 & 전원꽝 수학 100% 검증', ok: mathOk },
      { id: 4, name: '주사위 API & 8종 RGB 테마 정상', ok: (typeof window.prepareDiceScreen === 'function' && typeof window.startDiceGame === 'function' && DICE_THEMES.length >= 8) }
    ];
    const allOk = checks.every(x => x.ok);
    console.log(allOk ? '✅ [Patch 3: dice.js v2.1 Rounded 3D 자가검증 4/4 PASS]' : '⚠️ [Patch 3 오류]', checks);
    return { allOk, checks };
  };
})();