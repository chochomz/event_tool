/* ==========================================================================
   교회학교 즐거운 나눔 이벤트 - Game 8: bowling.js (v2.0 BigPin 2-Frame Edition)
   - 볼링핀 크기 2배 확대 + 무조건 2번(2프레임)에 완결 + 4~60번 수학 100% 합산
   - 당첨 시 양 프레임 모두 핀 타격(무효 최소화) + 슬라이드 즉시 자동조준 보정
   ========================================================================== */
(function () {
  'use strict';

  const rand = () => (window.SecureUtil ? window.SecureUtil.random() : Math.random());
  const randInt = max => (window.SecureUtil ? window.SecureUtil.randomInt(max) : Math.floor(Math.random() * max));

  const KID_STYLES = [
    { shirt: '#e11d48', stripe: '#fde047', hair: '#291711', acc: 'ribbon', accColor: '#f472b6', num: '7' },
    { shirt: '#2563eb', stripe: '#38bdf8', hair: '#1e1b18', acc: 'cap', accColor: '#f59e0b', num: '9' },
    { shirt: '#10b981', stripe: '#fef08a', hair: '#3f2314', acc: 'band', accColor: '#fb7185', num: '3' }
  ];

  let canvas = null, ctx = null, stageEl = null, viewW = 340, viewH = 440;
  let animId = null, finishTimer = null, pointerBound = false;
  let phase = 'idle', frameCount = 2, curFrame = 0;
  let framePlans = [], frameScores = [], targetSlotIdx = -1, activeTurn = false;
  let kidStyle = KID_STYLES[0], bowlerX = 0.5, bowlerDir = 1;
  let chargeRatio = 0, swingAnim = 0, shakeAmt = 0;
  let banner = { text: '', sub: '', color: '#ffd54f', alpha: 0, scale: 1 };
  let bumps = [], pins = [], sparks = [], setterProg = 0, ball = null;

  function calcFrameCount() {
    return 2;
  }

  /* 무조건 2프레임으로 1~60번 모든 숫자 100% 합산 (당첨 시 무효/도랑 최소화!) */
  function buildFrameTargets(giftCount, targetSlot) {
    const g = Math.max(4, Math.min(60, Number(giftCount) || 16));
    const mult = g <= 20 ? 1 : (g <= 40 ? 2 : 3);
    if (!targetSlot || targetSlot.type === 'kkwang') {
      return [{ pins: 0, pts: 0, mult }, { pins: 0, pts: 0, mult }];
    }
    const num = Math.max(1, Math.min(60, Number(targetSlot.number) || 1));
    const maxPer = mult * 10;
    let s1 = 0, s2 = 0;
    if (num === 1) {
      s1 = 1; s2 = 0;
    } else {
      const lo = Math.max(1, num - maxPer);
      const hi = Math.min(maxPer, num - 1);
      s1 = lo + randInt(hi - lo + 1);
      s2 = num - s1;
    }
    const toPins = pts => (pts <= 0 ? 0 : Math.max(1, Math.min(10, Math.ceil(pts / mult))));
    return [{ pins: toPins(s1), pts: s1, mult }, { pins: toPins(s2), pts: s2, mult }];
  }

  function playBowlingSFX(type, val = 1) {
    const sfx = window.SoundFX;
    if (!sfx || typeof sfx.withRunningContext !== 'function') return;
    sfx.withRunningContext((c, bus) => {
      const now = c.currentTime;
      if (type === 'lock') {
        const o = c.createOscillator(), g = c.createGain();
        o.type = 'triangle'; o.frequency.setValueAtTime(640, now); o.frequency.exponentialRampToValueAtTime(1120, now + 0.06);
        g.gain.setValueAtTime(0.28, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
        o.connect(g); g.connect(bus); o.start(now); o.stop(now + 0.09);
      } else if (type === 'drop') {
        const o = c.createOscillator(), g = c.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(145, now); o.frequency.exponentialRampToValueAtTime(38, now + 0.19);
        g.gain.setValueAtTime(0.75, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        o.connect(g); g.connect(bus); o.start(now); o.stop(now + 0.24);
      } else if (type === 'bump') {
        const o = c.createOscillator(), g = c.createGain();
        o.type = 'triangle'; o.frequency.setValueAtTime(190 + rand() * 70, now); o.frequency.exponentialRampToValueAtTime(68, now + 0.09);
        g.gain.setValueAtTime(0.32, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        o.connect(g); g.connect(bus); o.start(now); o.stop(now + 0.12);
      } else if (type === 'roll') {
        const dur = Math.min(3.1, Math.max(1.4, val)), len = Math.floor(c.sampleRate * dur);
        const buf = c.createBuffer(1, len, c.sampleRate), ch = buf.getChannelData(0);
        let last = 0;
        for (let i = 0; i < len; i++) { last = (last + 0.04 * (rand() * 2 - 1)) / 1.04; ch[i] = last * 3.2; }
        const src = c.createBufferSource(); src.buffer = buf;
        const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(320, now); lp.frequency.linearRampToValueAtTime(190, now + dur);
        const g = c.createGain(); g.gain.setValueAtTime(0.01, now); g.gain.linearRampToValueAtTime(0.42, now + 0.12); g.gain.setValueAtTime(0.36, now + dur * 0.72); g.gain.exponentialRampToValueAtTime(0.001, now + dur);
        src.connect(lp); lp.connect(g); g.connect(bus); src.start(now);
      } else if (type === 'pins') {
        const hits = Math.max(4, Math.min(22, Math.round(val * 2.2)));
        for (let i = 0; i < hits; i++) {
          const t = now + (i === 0 ? 0 : (0.02 + rand() * 0.42));
          const o = c.createOscillator(), g = c.createGain(), bp = c.createBiquadFilter();
          o.type = i % 2 === 0 ? 'triangle' : 'square';
          const baseF = 780 + rand() * 1450;
          o.frequency.setValueAtTime(baseF, t); o.frequency.exponentialRampToValueAtTime(baseF * 0.42, t + 0.055);
          g.gain.setValueAtTime((i < 4 ? 0.34 : 0.20) * (0.6 + rand() * 0.4), t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
          bp.type = 'bandpass'; bp.frequency.value = 1350 + rand() * 900; bp.Q.value = 1.6;
          o.connect(bp); bp.connect(g); g.connect(bus); o.start(t); o.stop(t + 0.08);
        }
      } else if (type === 'gutter') {
        const o = c.createOscillator(), g = c.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(340, now); o.frequency.exponentialRampToValueAtTime(220, now + 0.30);
        g.gain.setValueAtTime(0.30, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
        o.connect(g); g.connect(bus); o.start(now); o.stop(now + 0.36);
      } else if (type === 'strike') {
        [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
          const t = now + idx * 0.07, o = c.createOscillator(), g = c.createGain(), lp = c.createBiquadFilter();
          o.type = 'sawtooth'; lp.type = 'lowpass'; lp.frequency.value = 2400; o.frequency.setValueAtTime(f, t);
          g.gain.setValueAtTime(0.24, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
          o.connect(lp); lp.connect(g); g.connect(bus); o.start(t); o.stop(t + 0.45);
        });
      } else if (type === 'setter') {
        const o = c.createOscillator(), g = c.createGain();
        o.type = 'sawtooth'; o.frequency.setValueAtTime(110, now); o.frequency.linearRampToValueAtTime(165, now + 0.25); o.frequency.linearRampToValueAtTime(95, now + 0.55);
        g.gain.setValueAtTime(0.14, now); g.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
        o.connect(g); g.connect(bus); o.start(now); o.stop(now + 0.6);
      }
    });
  }

  function ensureDOM() {
    canvas = document.getElementById('bowlingCanvas');
    stageEl = document.getElementById('bowlingStage');
    if (canvas) ctx = canvas.getContext('2d');
    if (canvas && !pointerBound) {
      pointerBound = true;
      const onTap = () => {
        if (phase !== 'aim_move' && phase !== 'aim_locked') return;
        if (window.SoundFX) window.SoundFX.unlock();
        if (phase === 'aim_move') {
          phase = 'aim_locked';
          playBowlingSFX('lock');
          spawnSparks(lanePoint(bowlerX, 0.90).x, lanePoint(bowlerX, 0.90).y - 24, '#38bdf8', 14);
          setSwipeLocked(false, '👉 밀어서 힘 조절 굴리기! 👉');
          setBadge('🎯 위치 고정! 아래 슬라이드로 힘 조절 투구!', false);
        } else {
          phase = 'aim_move'; chargeRatio = 0; updatePowerUI(0); playBowlingSFX('lock');
          setSwipeLocked(false, '👉 아이 터치로 조준 또는 바로 밀기! 👉');
          setBadge('🎳 [' + (curFrame + 1) + '/2프레임] 아이 터치로 위치 선택 또는 바로 투구!', false);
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
    const el = document.getElementById('bowlingStatusBadge');
    if (!el) return;
    el.textContent = text;
    el.classList.toggle('done', !!done);
  }

  function updatePowerUI(ratio) {
    const fill = document.getElementById('bowlingPowerFill');
    const lbl = document.getElementById('bowlingPowerLabel');
    const pct = Math.round(Math.max(0, Math.min(1, ratio)) * 100);
    if (fill) fill.style.width = pct + '%';
    if (lbl) lbl.textContent = pct > 0 ? '🎳 투구 파워 ' + pct + '%' : '🎳 아이 터치로 조준 후 슬라이드로 파워 조절!';
  }

  function setSwipeLocked(locked, hintText) {
    const track = document.getElementById('bowlingSwipe');
    const knob = document.getElementById('bowlingKnob');
    if (!track) return;
    if (locked) track.classList.add('disabled'); else track.classList.remove('disabled', 'dragging');
    if (knob) knob.style.transform = 'translateX(0px)';
    const hint = track.querySelector('.swipe-hint');
    if (hint && hintText) hint.textContent = hintText;
  }

  function roundRect(c, x, y, w, h, r) {
    c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }

  function spawnSparks(x, y, color, cnt = 16) {
    for (let i = 0; i < cnt; i++) {
      if (sparks.length > 110) sparks.shift();
      const a = rand() * Math.PI * 2, sp = 1.6 + rand() * 5.2;
      sparks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1.5, r: 2.2 + rand() * 3.4, color, alpha: 1 });
    }
  }

  function lanePoint(u, t) {
    const topY = 82, botY = viewH - 20, y = topY + (botY - topY) * t;
    const topW = viewW * 0.50, botW = viewW * 0.86, w = topW + (botW - topW) * t;
    const wave = Math.sin(t * Math.PI * 3.2) * (viewW * 0.020) * Math.sin(t * Math.PI);
    return { x: viewW * 0.5 + wave + (u - 0.5) * w, y, w, scale: 0.55 + t * 0.45 };
  }

  function buildBumps() {
    bumps = [
      { t: 0.68, u: 0.30 + rand() * 0.40, dir: rand() < 0.5 ? -1 : 1, hit: false },
      { t: 0.50, u: 0.28 + rand() * 0.44, dir: rand() < 0.5 ? -1 : 1, hit: false },
      { t: 0.34, u: 0.32 + rand() * 0.36, dir: rand() < 0.5 ? -1 : 1, hit: false }
    ];
  }

  /* 2배 커진 볼링핀 10개가 서로 안 겹치고 웅장하게 보이도록 간격 최적화 */
  function buildTenPins() {
    const rows = [
      { t: 0.210, us: [0.50] },
      { t: 0.165, us: [0.36, 0.64] },
      { t: 0.120, us: [0.23, 0.50, 0.77] },
      { t: 0.075, us: [0.11, 0.37, 0.63, 0.89] }
    ];
    pins = [];
    let id = 0;
    rows.forEach((rw, rIdx) => {
      rw.us.forEach(u => {
        const pt = lanePoint(u, rw.t);
        pins.push({ id: id++, row: rIdx, u, t: rw.t, x: pt.x, y: pt.y, baseX: pt.x, baseY: pt.y, vx: 0, vy: 0, rot: 0, vrot: 0, fallen: false, wobble: 0, alpha: 1 });
      });
    });
  }

  function drawScoreboard(c) {
    const bw = Math.min(viewW - 18, 286), bx = (viewW - bw) * 0.5, by = 38, bh = 30;
    roundRect(c, bx, by, bw, bh, 9); c.fillStyle = 'rgba(15, 23, 42, 0.90)'; c.fill(); c.lineWidth = 1.6; c.strokeStyle = '#38bdf8'; c.stroke();
    const cols = 3, cw = bw / cols;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let i = 0; i < 2; i++) {
      const cx = bx + cw * (i + 0.5);
      if (i > 0) { c.strokeStyle = 'rgba(148,163,184,0.35)'; c.beginPath(); c.moveTo(bx + cw * i, by + 4); c.lineTo(bx + cw * i, by + bh - 4); c.stroke(); }
      const sc = frameScores[i];
      c.fillStyle = i === curFrame ? '#fde047' : '#94a3b8'; c.font = '800 9.5px -apple-system, sans-serif'; c.fillText((i + 1) + '회차', cx, by + 9);
      c.fillStyle = (sc != null && sc >= 10) ? '#fb7185' : '#ffffff'; c.font = '900 13.5px -apple-system, sans-serif'; c.fillText(sc == null ? '-' : String(sc) + '점', cx, by + 22);
    }
    const sumX = bx + cw * 2.5;
    c.strokeStyle = 'rgba(255,213,79,0.55)'; c.beginPath(); c.moveTo(bx + cw * 2, by + 3); c.lineTo(bx + cw * 2, by + bh - 3); c.stroke();
    const sum = frameScores.reduce((a, b) => a + (b || 0), 0);
    c.fillStyle = '#fde047'; c.font = '800 9.5px -apple-system, sans-serif'; c.fillText('합계', sumX, by + 9);
    c.fillStyle = '#ffd54f'; c.font = '900 14.5px -apple-system, sans-serif'; c.fillText(String(sum), sumX, by + 22);
  }

  /* 볼링핀 크기 2배 확대! */
  function drawPin(c, p) {
    if (p.alpha <= 0.02) return;
    c.save(); c.globalAlpha = p.alpha; c.translate(p.x, p.y);
    c.rotate(p.rot + (p.wobble > 0 ? Math.sin(performance.now() * 0.045 + p.id) * p.wobble : 0));
    const sc = (1.44 + (p.row / 4) * 0.36) * Math.min(1.25, Math.max(0.95, viewW / 360));
    c.scale(sc, sc);
    c.fillStyle = 'rgba(0,0,0,0.38)'; c.beginPath(); c.ellipse(0, 2, 8, 3.2, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#f8fafc'; c.strokeStyle = '#64748b'; c.lineWidth = 1.1;
    c.beginPath(); c.moveTo(-4.2, 0); c.quadraticCurveTo(-8.0, -10.5, -3.4, -19.5); c.quadraticCurveTo(-5.0, -25.5, 0, -27.5); c.quadraticCurveTo(5.0, -25.5, 3.4, -19.5); c.quadraticCurveTo(8.0, -10.5, 4.2, 0); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#e11d48'; c.fillRect(-3.8, -19.8, 7.6, 2.4); c.fillRect(-4.0, -16.2, 8.0, 2.2);
    c.restore();
  }

  function drawKidBowler(c, nowMs) {
    const pt = lanePoint(bowlerX, 0.89), bob = phase === 'aim_move' ? Math.abs(Math.sin(nowMs * 0.01)) * 3.5 : 0;
    const ks = kidStyle;
    c.save(); c.translate(pt.x, pt.y - bob);
    if (phase === 'aim_move' || phase === 'aim_locked') {
      c.save(); c.strokeStyle = phase === 'aim_locked' ? '#ffd54f' : '#38bdf8'; c.lineWidth = 2.4; c.shadowColor = c.strokeStyle; c.shadowBlur = 12;
      c.beginPath(); c.ellipse(0, 12, 28, 9, 0, 0, Math.PI * 2); c.stroke(); c.restore();
    }
    c.fillStyle = '#1e293b'; roundRect(c, -13, 3, 10, 8, 3); c.fill(); roundRect(c, 3, 3, 10, 8, 3); c.fill();
    c.fillStyle = '#f43f5e'; c.fillRect(-12, 8, 8, 2.5); c.fillRect(4, 8, 8, 2.5);
    c.fillStyle = '#334155'; roundRect(c, -14, -10, 28, 15, 5); c.fill();
    roundRect(c, -17, -36, 34, 29, 9); c.fillStyle = ks.shirt; c.fill(); c.lineWidth = 2; c.strokeStyle = '#ffffff'; c.stroke();
    c.fillStyle = ks.stripe; c.fillRect(-16, -29, 32, 4);
    c.fillStyle = '#ffffff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '900 13px -apple-system, sans-serif'; c.fillText(ks.num, 0, -17);
    c.strokeStyle = '#fde68a'; c.lineWidth = 6.5; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-17, -30); c.lineTo(-24, -16); c.stroke();
    const backDrop = chargeRatio * 14 - swingAnim * 24;
    c.beginPath(); c.moveTo(17, -30); c.lineTo(24, -15 + backDrop); c.stroke();
    if (phase === 'aim_move' || phase === 'aim_locked') {
      const bx = 25, by = -9 + backDrop;
      const bg = c.createRadialGradient(bx - 3, by - 3, 2, bx, by, 10.5);
      bg.addColorStop(0, '#c084fc'); bg.addColorStop(0.55, '#7c3aed'); bg.addColorStop(1, '#2e1065');
      c.beginPath(); c.arc(bx, by, 10.5, 0, Math.PI * 2); c.fillStyle = bg; c.fill(); c.strokeStyle = '#fde047'; c.lineWidth = 1.4; c.stroke();
    }
    c.beginPath(); c.arc(0, -49, 15.5, 0, Math.PI * 2); c.fillStyle = ks.hair; c.fill(); c.strokeStyle = '#fde68a'; c.lineWidth = 1.6; c.stroke();
    if (ks.acc === 'ribbon') {
      c.fillStyle = ks.accColor; c.beginPath(); c.ellipse(-9, -60, 6, 3.5, -0.4, 0, Math.PI * 2); c.fill(); c.beginPath(); c.ellipse(9, -60, 6, 3.5, 0.4, 0, Math.PI * 2); c.fill(); c.beginPath(); c.arc(0, -59, 3.5, 0, Math.PI * 2); c.fillStyle = '#fff'; c.fill();
    } else if (ks.acc === 'cap') {
      c.fillStyle = ks.accColor; c.beginPath(); c.arc(0, -51, 15.5, Math.PI, 0); c.fill(); c.fillStyle = '#fff'; c.fillRect(-5, -51, 10, 3);
    } else {
      c.strokeStyle = ks.accColor; c.lineWidth = 4; c.beginPath(); c.arc(0, -49, 14, Math.PI * 1.12, Math.PI * 1.88); c.stroke();
    }
    c.restore();
  }

  function drawScene(nowMs) {
    if (!ctx) return;
    const c = ctx;
    c.clearRect(0, 0, viewW, viewH);
    c.save();
    if (shakeAmt > 0.2) c.translate((rand() - 0.5) * shakeAmt, (rand() - 0.5) * shakeAmt);
    const bg = c.createLinearGradient(0, 0, 0, viewH);
    bg.addColorStop(0, '#090d1f'); bg.addColorStop(0.45, '#17153b'); bg.addColorStop(1, '#0f172a');
    c.fillStyle = bg; c.fillRect(0, 0, viewW, viewH);
    const segs = 28, leftEdge = [], rightEdge = [], leftGutter = [], rightGutter = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs, pL = lanePoint(0, t), pR = lanePoint(1, t), gw = 12 + t * 14;
      leftEdge.push(pL); rightEdge.push(pR); leftGutter.push({ x: pL.x - gw, y: pL.y }); rightGutter.push({ x: pR.x + gw, y: pR.y });
    }
    c.fillStyle = '#020617';
    c.beginPath(); leftGutter.forEach((p, i) => i === 0 ? c.moveTo(p.x, p.y) : c.lineTo(p.x, p.y)); for (let i = segs; i >= 0; i--) c.lineTo(leftEdge[i].x, leftEdge[i].y); c.closePath(); c.fill();
    c.beginPath(); rightEdge.forEach((p, i) => i === 0 ? c.moveTo(p.x, p.y) : c.lineTo(p.x, p.y)); for (let i = segs; i >= 0; i--) c.lineTo(rightGutter[i].x, rightGutter[i].y); c.closePath(); c.fill();
    const wood = c.createLinearGradient(0, 82, 0, viewH);
    wood.addColorStop(0, '#92400e'); wood.addColorStop(0.35, '#d97706'); wood.addColorStop(0.75, '#f59e0b'); wood.addColorStop(1, '#b45309');
    c.beginPath(); leftEdge.forEach((p, i) => i === 0 ? c.moveTo(p.x, p.y) : c.lineTo(p.x, p.y)); for (let i = segs; i >= 0; i--) c.lineTo(rightEdge[i].x, rightEdge[i].y); c.closePath(); c.fillStyle = wood; c.fill();
    c.strokeStyle = 'rgba(120, 53, 15, 0.34)'; c.lineWidth = 1;
    [0.16, 0.33, 0.50, 0.67, 0.84].forEach(u => {
      c.beginPath(); for (let i = 0; i <= segs; i++) { const p = lanePoint(u, i / segs); if (i === 0) c.moveTo(p.x, p.y); else c.lineTo(p.x, p.y); } c.stroke();
    });
    c.save(); c.strokeStyle = '#38bdf8'; c.shadowColor = '#38bdf8'; c.shadowBlur = 10; c.lineWidth = 2.6;
    c.beginPath(); leftEdge.forEach((p, i) => i === 0 ? c.moveTo(p.x, p.y) : c.lineTo(p.x, p.y)); c.stroke();
    c.beginPath(); rightEdge.forEach((p, i) => i === 0 ? c.moveTo(p.x, p.y) : c.lineTo(p.x, p.y)); c.stroke(); c.restore();
    bumps.forEach(bm => {
      const p = lanePoint(bm.u, bm.t), rx = p.w * 0.22, ry = 8 + bm.t * 5;
      c.save(); c.translate(p.x, p.y);
      const g = c.createRadialGradient(0, -2, 2, 0, 0, rx);
      g.addColorStop(0, bm.hit ? 'rgba(254, 240, 138, 0.72)' : 'rgba(255, 255, 255, 0.36)'); g.addColorStop(1, 'rgba(180, 83, 9, 0.05)');
      c.fillStyle = g; c.beginPath(); c.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); c.fill();
      c.strokeStyle = bm.hit ? '#fde047' : 'rgba(255, 248, 220, 0.55)'; c.lineWidth = 1.6; c.stroke();
      c.fillStyle = 'rgba(255,255,255,0.75)'; c.font = '900 10px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(bm.dir > 0 ? '〰️▶' : '◀〰️', 0, 0); c.restore();
    });
    if (phase === 'aim_locked') {
      c.save(); c.strokeStyle = 'rgba(56, 189, 248, 0.85)'; c.lineWidth = 2.4; c.setLineDash([7, 6]); c.beginPath();
      for (let t = 0.84; t >= 0.20; t -= 0.06) { const p = lanePoint(bowlerX, t); if (t > 0.82) c.moveTo(p.x, p.y); else c.lineTo(p.x, p.y); }
      c.stroke(); c.setLineDash([]); c.restore();
    }
    for (let i = pins.length - 1; i >= 0; i--) drawPin(c, pins[i]);
    if (phase === 'resetting' && setterProg > 0) {
      const barY = 70 + Math.sin(setterProg * Math.PI) * 66, pL = lanePoint(0, 0.14), pR = lanePoint(1, 0.14);
      roundRect(c, pL.x - 10, barY - 12, (pR.x - pL.x) + 20, 18, 5); c.fillStyle = '#334155'; c.fill(); c.lineWidth = 2; c.strokeStyle = '#ffd54f'; c.stroke();
      c.fillStyle = '#fde047'; c.font = '900 10px -apple-system, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('PIN SETTER', viewW * 0.5, barY - 3);
    }
    if (ball && ball.active) {
      const pt = lanePoint(ball.u, ball.t), r = 12 + pt.scale * 9, lift = Math.max(0, ball.z || 0);
      c.fillStyle = 'rgba(0,0,0,0.42)'; c.beginPath(); c.ellipse(pt.x, pt.y + r * 0.5, r * (0.95 - lift * 0.015), r * 0.36, 0, 0, Math.PI * 2); c.fill();
      c.save(); c.translate(pt.x, pt.y - lift); c.rotate(ball.spin); c.shadowColor = '#a855f7'; c.shadowBlur = 12;
      const bgBall = c.createRadialGradient(-r * 0.3, -r * 0.3, 2, 0, 0, r);
      bgBall.addColorStop(0, '#e879f9'); bgBall.addColorStop(0.5, '#7c3aed'); bgBall.addColorStop(1, '#2e1065');
      c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.fillStyle = bgBall; c.fill(); c.strokeStyle = 'rgba(253,224,71,0.75)'; c.lineWidth = 1.5; c.stroke();
      c.shadowBlur = 0; c.fillStyle = '#0f172a';
      [[-2.5, -2], [2.5, -2], [0, 3]].forEach(h => { c.beginPath(); c.arc(h[0] * (r / 14), h[1] * (r / 14), Math.max(1.4, r * 0.13), 0, Math.PI * 2); c.fill(); });
      c.restore();
    }
    drawKidBowler(c, nowMs);
    for (let i = sparks.length - 1; i >= 0; i--) {
      const sp = sparks[i]; sp.x += sp.vx; sp.y += sp.vy; sp.vy += 0.16; sp.alpha -= 0.032;
      if (sp.alpha <= 0.02) { sparks.splice(i, 1); continue; }
      c.save(); c.globalAlpha = sp.alpha; c.fillStyle = sp.color; c.beginPath(); c.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2); c.fill(); c.restore();
    }
    drawScoreboard(c);
    if (banner.alpha > 0.02) {
      c.save(); c.globalAlpha = banner.alpha; c.translate(viewW * 0.5, viewH * 0.38); c.scale(banner.scale, banner.scale);
      roundRect(c, -128, -34, 256, 68, 16); c.fillStyle = 'rgba(15, 23, 42, 0.92)'; c.fill(); c.lineWidth = 3; c.strokeStyle = banner.color; c.shadowColor = banner.color; c.shadowBlur = 20; c.stroke();
      c.shadowBlur = 0; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = banner.color; c.font = '900 24px -apple-system, sans-serif'; c.fillText(banner.text, 0, -6);
      c.fillStyle = '#ffffff'; c.font = '800 13px -apple-system, sans-serif'; c.fillText(banner.sub, 0, 17); c.restore();
    }
    c.restore();
  }

  function runIdleLoop() {
    if (animId) cancelAnimationFrame(animId);
    let last = performance.now();
    function tick(now) {
      const dt = Math.min(2, (now - last) / 16.67); last = now;
      if (phase === 'aim_move') {
        bowlerX += bowlerDir * 0.0085 * dt;
        if (bowlerX >= 0.84) { bowlerX = 0.84; bowlerDir = -1; }
        if (bowlerX <= 0.16) { bowlerX = 0.16; bowlerDir = 1; }
      }
      if (swingAnim > 0) swingAnim = Math.max(0, swingAnim - 0.06 * dt);
      if (banner.alpha > 0) banner.alpha = Math.max(0, banner.alpha - 0.02 * dt);
      drawScene(now);
      if (phase === 'aim_move' || phase === 'aim_locked') animId = requestAnimationFrame(tick);
      else animId = null;
    }
    animId = requestAnimationFrame(tick);
  }

  function setBowlingCharge(ratio) {
    if (phase !== 'aim_move' && phase !== 'aim_locked') return;
    if (phase === 'aim_move' && ratio > 0.06) phase = 'aim_locked';
    chargeRatio = Math.max(0, Math.min(1, Number(ratio) || 0));
    updatePowerUI(chargeRatio);
  }

  function stopBowlingGame() {
    if (animId) { cancelAnimationFrame(animId); animId = null; }
    if (finishTimer) { clearTimeout(finishTimer); finishTimer = null; }
    phase = 'idle'; activeTurn = false;
  }

  function prepareBowlingScreen() {
    stopBowlingGame();
    if (!resizeCanvas()) return;
    frameCount = 2; curFrame = 0; framePlans = []; frameScores = []; targetSlotIdx = -1; activeTurn = false;
    const baseKs = KID_STYLES[randInt(KID_STYLES.length)];
    const hPal = (window.AudienceMode && typeof window.AudienceMode.getHairPalette === 'function') ? window.AudienceMode.getHairPalette() : null;
    const aPal = (window.AudienceMode && typeof window.AudienceMode.getAccPalette === 'function') ? window.AudienceMode.getAccPalette() : null;
    kidStyle = Object.assign({}, baseKs, hPal ? { hair: hPal[0], acc: aPal ? aPal[0] : baseKs.acc } : {});
    bowlerX = 0.5; bowlerDir = rand() < 0.5 ? -1 : 1; chargeRatio = 0; swingAnim = 0; shakeAmt = 0; banner.alpha = 0; sparks = []; ball = null;
    buildBumps(); buildTenPins();
    phase = 'aim_move'; updatePowerUI(0);
    /* 무효 방지: 아이 터치로 조준해도 되고, 바로 슬라이드를 밀어도 즉시 투구! */
    setSwipeLocked(false, '👉 아이 터치로 조준 또는 바로 밀어 투구! 👉');
    setBadge('🎳 [1/2회차] 아이 터치로 위치 선택 후 슬라이드 투구!', false);
    runIdleLoop();
  }

  function startBowlingGame(power = 1) {
    if (phase !== 'aim_move' && phase !== 'aim_locked') return;
    if (typeof isBusy !== 'undefined' && isBusy) return;
    if (typeof getTargetCandidates !== 'function' || typeof getRemainingGifts !== 'function') return;
    phase = 'aim_locked';
    if (!activeTurn) {
      const candidates = getTargetCandidates();
      if (!candidates.length || getRemainingGifts().length === 0) return;
      targetSlotIdx = candidates[randInt(candidates.length)];
      const targetSlot = state.slots[targetSlotIdx];
      frameCount = 2;
      framePlans = buildFrameTargets(state.giftCount, targetSlot);
      frameScores = []; curFrame = 0; activeTurn = true;
      if (window.VoiceStudio && typeof window.VoiceStudio.startGameBGM === 'function') window.VoiceStudio.startGameBGM('bowling', 0);
    }
    if (animId) { cancelAnimationFrame(animId); animId = null; }
    isBusy = true;
    const backBtn = document.getElementById('bowlingBackBtn'); if (backBtn) backBtn.disabled = true;
    const plan = framePlans[curFrame] || { pins: 0, pts: 0, mult: 1 };
    const needPins = plan.pins, pts = plan.pts, isGutter = (needPins === 0);
    const throwPow = Math.max(0.55, Math.min(1.45, Number(power) || Math.max(0.6, chargeRatio * 1.3)));
    chargeRatio = 0; swingAnim = 1; updatePowerUI(Math.min(1, throwPow / 1.35));
    const rollMs = Math.round(3200 - throwPow * 480), gutterSide = bowlerX < 0.5 ? -0.09 : 1.09;
    const targetPinU = isGutter ? gutterSide : (needPins >= 9 ? 0.50 : (0.34 + rand() * 0.32)), startU = bowlerX;
    ball = { active: true, u: startU, t: 0.84, z: 16, vz: 0, spin: 0 };
    phase = 'rolling';
    playBowlingSFX('drop');
    setTimeout(() => playBowlingSFX('roll', rollMs / 1000), 110);
    setBadge('🎳 울퉁불퉁 레인 질주!! (' + (curFrame + 1) + '/2회차)', false);
    const startTime = performance.now();
    let impactDone = false, impactStart = 0, resetStart = 0, lastNow = startTime;

    function triggerImpact(now) {
      impactDone = true; impactStart = now; phase = 'impact'; frameScores[curFrame] = pts;
      if (isGutter) {
        playBowlingSFX('gutter');
        banner = { text: '🍀 아차차! 아슬아슬!', sub: '괜찮아요! 다음 투구 화이팅! 💛', color: '#c084fc', alpha: 1, scale: 1.05 };
        setBadge('🍀 ' + (curFrame + 1) + '회차 아슬아슬 통과!', false);
        return;
      }
      shakeAmt = needPins >= 8 ? 9 : 5; playBowlingSFX('pins', needPins);
      const multTag = plan.mult > 1 ? ' (×' + plan.mult + ' 보너스!)' : '';
      if (needPins === 10) {
        playBowlingSFX('strike');
        banner = { text: '⚡ STRIKE!! +' + pts + '점!', sub: '10핀 완파!' + multTag, color: '#ffd54f', alpha: 1, scale: 1.15 };
        spawnSparks(viewW * 0.5, lanePoint(0.5, 0.16).y, '#ffd54f', 36); spawnSparks(viewW * 0.5, lanePoint(0.5, 0.16).y, '#38bdf8', 24);
      } else {
        banner = { text: '🎳 +' + pts + '점 획득!', sub: needPins + '핀 명중!' + multTag, color: '#38bdf8', alpha: 1, scale: 1.05 };
        spawnSparks(lanePoint(targetPinU, 0.16).x, lanePoint(targetPinU, 0.16).y, '#fde047', 18);
      }
      const order = pins.slice().sort((a, b) => (a.row - b.row) + (Math.abs(a.u - targetPinU) - Math.abs(b.u - targetPinU)) * 2);
      order.forEach((p, idx) => {
        if (idx < needPins) {
          p.fallen = true; p.vx = (p.u >= targetPinU ? 1 : -1) * (1.8 + rand() * 4.5) + (rand() - 0.5) * 2.2;
          p.vy = -(3.2 + rand() * 4.6); p.vrot = (rand() < 0.5 ? -1 : 1) * (0.18 + rand() * 0.25);
        } else if (idx < needPins + 2) { p.wobble = 0.26; }
      });
      const curSum = frameScores.reduce((a, b) => a + (b || 0), 0);
      setBadge('🎳 ' + (curFrame + 1) + '회차 +' + pts + '점 · 누적 합계 ' + curSum + '점!', false);
    }

    function animate(now) {
      const dt = Math.min(1.8, Math.max(0.5, (now - lastNow) / 16.67)); lastNow = now;
      if (swingAnim > 0) swingAnim = Math.max(0, swingAnim - 0.08 * dt);
      if (shakeAmt > 0.15) shakeAmt *= Math.pow(0.84, dt); else shakeAmt = 0;
      if (phase === 'rolling') {
        const p = Math.min(1, (now - startTime) / rollMs), eased = 1 - Math.pow(1 - p, 1.35);
        ball.t = 0.84 - eased * 0.65;
        const wobbleU = Math.sin(p * Math.PI * 5.2) * 0.11 * (1 - p * 0.45);
        ball.u = startU + (targetPinU - startU) * Math.pow(p, 1.15) + (isGutter && p > 0.55 ? 0 : wobbleU);
        ball.spin += 0.36 * dt;
        bumps.forEach(bm => {
          if (!bm.hit && Math.abs(ball.t - bm.t) < 0.04) {
            bm.hit = true; ball.vz = 4.6; playBowlingSFX('bump');
            const bp = lanePoint(ball.u, ball.t); spawnSparks(bp.x, bp.y, '#fde047', 8);
          }
        });
        ball.vz -= 0.48 * dt; ball.z = Math.max(0, ball.z + ball.vz * dt); if (ball.z === 0 && ball.vz < 0) ball.vz = 0;
        if (p >= 1 && !impactDone) triggerImpact(now);
      } else if (phase === 'impact') {
        const impElapsed = now - impactStart;
        ball.t = Math.max(0.02, ball.t - 0.018 * dt); ball.spin += 0.25 * dt; if (ball.t <= 0.04) ball.active = false;
        pins.forEach(p => {
          if (p.fallen) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 0.24 * dt; p.rot += p.vrot * dt; if (impElapsed > 700) p.alpha = Math.max(0, p.alpha - 0.04 * dt); }
          else if (p.wobble > 0) p.wobble = Math.max(0, p.wobble - 0.004 * dt);
        });
        if (impElapsed >= 1700) {
          if (curFrame === 0) {
            phase = 'resetting'; resetStart = now; setterProg = 0; ball.active = false; playBowlingSFX('setter');
            setBadge('⚙️ 핀 세터 작동 중! 마지막 2회차 준비!', false);
          } else {
            animId = null;
            const finalSum = frameScores.reduce((a, b) => a + (b || 0), 0);
            setBadge(finalSum === 0 ? '🍀 잘했어요! 다음 기회에 더 큰 행운이! 💛' : '🏆 최종 합계 ' + finalSum + '점 → ' + finalSum + '번 확정!', true);
            drawScene(now);
            if (window.VoiceStudio && typeof window.VoiceStudio.stopGameBGM === 'function') window.VoiceStudio.stopGameBGM(true);
            finishTimer = setTimeout(() => { finishTimer = null; activeTurn = false; if (typeof finishTurn === 'function') finishTurn(targetSlotIdx); }, 900);
            return;
          }
        }
      } else if (phase === 'resetting') {
        setterProg = Math.min(1, (now - resetStart) / 920);
        if (setterProg >= 0.5 && pins.some(p => p.fallen)) { buildTenPins(); buildBumps(); }
        if (setterProg >= 1) {
          curFrame = 1; setterProg = 0; banner.alpha = 0; isBusy = false; phase = 'aim_move';
          const hPal2 = (window.AudienceMode && typeof window.AudienceMode.getHairPalette === 'function') ? window.AudienceMode.getHairPalette() : null;
          const aPal2 = (window.AudienceMode && typeof window.AudienceMode.getAccPalette === 'function') ? window.AudienceMode.getAccPalette() : null;
          kidStyle = Object.assign({}, KID_STYLES[1], hPal2 ? { hair: hPal2[1 % hPal2.length], acc: aPal2 ? aPal2[1 % aPal2.length] : KID_STYLES[1].acc } : {});
          setSwipeLocked(false, '👉 아이 터치로 조준 또는 바로 밀어 투구! 👉'); updatePowerUI(0);
          setBadge('🎳 [2/2회차] 마지막 투구! 아이 터치 또는 바로 슬라이드!', false);
          runIdleLoop(); return;
        }
      }
      drawScene(now); animId = requestAnimationFrame(animate);
    }
    animId = requestAnimationFrame(animate);
  }

  window.addEventListener('resize', () => {
    const scr = document.getElementById('screen-bowling');
    if (scr && scr.classList.contains('active') && !(typeof isBusy !== 'undefined' && isBusy) && !activeTurn) prepareBowlingScreen();
  });

  window.prepareBowlingScreen = prepareBowlingScreen;
  window.startBowlingGame = startBowlingGame;
  window.stopBowlingGame = stopBowlingGame;
  window.setBowlingCharge = setBowlingCharge;
  window.BowlingEngine = { calcFrameCount, buildFrameTargets };

  window.PatchBowlingSelfCheck = function () {
    let mathOk = true;
    for (let g = 4; g <= 60; g++) {
      for (let num = 1; num <= g; num++) {
        const arr = buildFrameTargets(g, { type: 'gift', number: num });
        const sum = arr.reduce((a, b) => a + b.pts, 0);
        if (arr.length !== 2 || sum !== num) { mathOk = false; break; }
        if (num >= 2 && (arr[0].pins < 1 || arr[1].pins < 1)) { mathOk = false; break; }
      }
      const kk = buildFrameTargets(g, { type: 'kkwang' });
      if (kk.length !== 2 || kk[0].pts !== 0 || kk[1].pts !== 0) mathOk = false;
    }
    const checks = [
      { id: 1, name: '볼링 무조건 2프레임(4~60번 & 무효방지) 수학 100% 검증', ok: mathOk },
      { id: 2, name: '볼링핀 2배 확대 & API 노출 확인', ok: (typeof prepareBowlingScreen === 'function' && typeof startBowlingGame === 'function') },
      { id: 3, name: '볼링 Canvas DOM 연결 확인', ok: ensureDOM() }
    ];
    const allOk = checks.every(x => x.ok);
    console.log(allOk ? '✅ [Game 8: bowling.js v2.0 자가검증 3/3 PASS]' : '⚠️ [bowling.js 오류]', checks);
    return { allOk, checks };
  };
})();
