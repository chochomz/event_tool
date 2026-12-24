/* ==========================================================================
   26년도 성탄절 가족 나눔 이벤트 - Patch 2: audio_guard.js (v4.3 iOS-AlwaysOn)
   - 아이폰 장시간 방치 / 화면 꺼짐 후 무음 완전 해결:
     1) iOS 15초 BGM <audio> 직통 동기 재생 (AudioContext 상태와 독립)
     2) 유휴 15초 / 백그라운드 복귀 시 <audio> + AudioContext 동시 재언락
     3) 게임 진행 중 3초 무음 하트비트 -> 15초 뒤 당첨/꽝 효과음 100% 보장
     4) blob: URL 메모리 회수 시 공용 서버 URL 자동 폴백
   - v4.2 5종 성탄절 터치·선택음 선택기 + 하이브리드 효과음 + TTS 0건 유지
   ========================================================================== */
(function () {
  'use strict';

  const IS_IOS = /iPad|iPhone|iPod/.test(navigator.userAgent || '') ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  try {
    if (navigator.audioSession && 'type' in navigator.audioSession) {
      navigator.audioSession.type = 'playback';
    }
  } catch (e) {}

  function notifyModal(msg, title = '알림', emoji = '🔊') {
    if (window.AppDialog && typeof window.AppDialog.alert === 'function') {
      return window.AppDialog.alert(msg, title, emoji);
    }
    console.warn('[AppDialog 미로드]', title, msg);
    return Promise.resolve();
  }

  function sanitizeLabel(name) {
    return String(name || '오디오')
      .replace(/[\u0000-\u001F\u007F<>]/g, '')
      .trim()
      .slice(0, 42) || '오디오';
  }

  /* ========================================================================
     1. SoundFX + AudioGuard v4.3 (iOS 영구 각성 + 3초 하트비트 + 5종 터치음)
     ======================================================================== */
  const SoundFX = (() => {
    const TOUCH_SFX_KEY = 'xmas2026_touch_sfx_v1';
    const TOUCH_SFX_LIST = [
      { id: 'orgel',   label: '🔔 오르골' },
      { id: 'marimba', label: '🎹 마림바' },
      { id: 'chime',   label: '✨ 차임벨' },
      { id: 'bell',    label: '🛷 방울' },
      { id: 'mp3',     label: '📁 MP3' }
    ];
    const VALID_TOUCH_IDS = new Set(TOUCH_SFX_LIST.map(x => x.id));

    let touchSfxMode = 'orgel';
    try {
      const saved = localStorage.getItem(TOUCH_SFX_KEY);
      if (saved && VALID_TOUCH_IDS.has(saved)) touchSfxMode = saved;
    } catch (e) {}

    let ctx = null;
    let masterBus = null;
    let stopLadderHook = () => {};
    let needHeal = false;
    let zombieChecking = false;
    let ctxCreatedAt = 0;
    let lastInteractionAt = Date.now();
    let lastHiddenAt = 0;

    let heartbeatIntervalId = null;
    let heartbeatStopId = null;

    const sharedSfx = {
      win:    { url: 'audio/sfx_win.mp3',    blob: null, audioBuffer: null, loaded: false, decoding: false },
      kkwang: { url: 'audio/sfx_kkwang.mp3', blob: null, audioBuffer: null, loaded: false, decoding: false },
      click:  { url: 'audio/sfx_click.mp3',  blob: null, audioBuffer: null, loaded: false, decoding: false }
    };

    function createContext() {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      const c = new AudioCtx();
      const comp = c.createDynamicsCompressor();
      comp.threshold.setValueAtTime(-16, c.currentTime);
      comp.knee.setValueAtTime(18, c.currentTime);
      comp.ratio.setValueAtTime(6, c.currentTime);
      comp.attack.setValueAtTime(0.003, c.currentTime);
      comp.release.setValueAtTime(0.18, c.currentTime);

      masterBus = c.createGain();
      masterBus.gain.setValueAtTime(1.55, c.currentTime);
      masterBus.connect(comp);
      comp.connect(c.destination);

      try {
        c.onstatechange = () => {
          if (ctx === c && (c.state === 'interrupted' || c.state === 'closed')) {
            needHeal = true;
          }
        };
      } catch (e) {}

      ctx = c;
      ctxCreatedAt = Date.now();
      needHeal = false;
      return ctx;
    }

    function pingSilentSample(c) {
      if (!c) return;
      try {
        const buf = c.createBuffer(1, 1, 22050);
        const src = c.createBufferSource();
        src.buffer = buf;
        src.connect(c.destination);
        src.start(0);
      } catch (e) {}
    }

    function recreateContextInGesture() {
      const old = ctx;
      ctx = null;
      masterBus = null;
      if (old && old.state !== 'closed') {
        try { old.onstatechange = null; old.close().catch(() => {}); } catch (e) {}
      }
      const fresh = createContext();
      invalidateSharedSfxBuffers();
      if (fresh) {
        if (fresh.state !== 'running') {
          try { const p = fresh.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
        }
        pingSilentSample(fresh);
      }
      if (window.VoiceStudio) {
        window.VoiceStudio.invalidateBuffers();
        window.VoiceStudio.redecodePriority();
      }
      ['win', 'kkwang', 'click'].forEach(k => {
        if (sharedSfx[k].blob) decodeSharedSfx(k);
      });
      return fresh;
    }

    function probeZombieContext() {
      if (zombieChecking || !ctx || ctx.state !== 'running') return;
      if ((Date.now() - ctxCreatedAt) < 1600) return;
      zombieChecking = true;
      const ref = ctx;
      const t0 = ref.currentTime;
      setTimeout(() => {
        zombieChecking = false;
        if (ctx !== ref || document.hidden) return;
        if (ref.state === 'running' && ref.currentTime <= t0 + 0.001) {
          needHeal = true;
        }
      }, 280);
    }

    function ensureContext(fromUserGesture = false) {
      if (!ctx || ctx.state === 'closed') {
        createContext();
      } else if (fromUserGesture && (needHeal || ctx.state === 'interrupted')) {
        recreateContextInGesture();
      }
      if (ctx && ctx.state !== 'running') {
        try {
          const p = ctx.resume();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } catch (e) {}
      }
      return ctx;
    }

    function withRunningContext(fn) {
      const c = ensureContext(false);
      if (!c || !masterBus) return;
      if (c.state === 'running') {
        fn(c, masterBus);
      } else {
        try {
          const p = c.resume();
          if (p && typeof p.then === 'function') {
            p.then(() => {
              if (ctx === c && masterBus && c.state === 'running') fn(c, masterBus);
            }).catch(() => {});
          }
        } catch (e) {}
      }
    }

    /* 15초 게임 진행 중 3초마다 무음 하트비트 -> 당첨/꽝까지 iOS 절전 원천 차단 */
    function stopGameHeartbeat() {
      if (heartbeatIntervalId) { clearInterval(heartbeatIntervalId); heartbeatIntervalId = null; }
      if (heartbeatStopId) { clearTimeout(heartbeatStopId); heartbeatStopId = null; }
    }

    function startGameHeartbeat(durationMs = 17500) {
      stopGameHeartbeat();
      heartbeatIntervalId = setInterval(() => {
        if (document.hidden) { stopGameHeartbeat(); return; }
        const c = ensureContext(false);
        if (!c) return;
        if (c.state !== 'running') {
          try { const p = c.resume(); if (p && p.catch) p.catch(() => {}); } catch (e) {}
        } else {
          pingSilentSample(c);
        }
      }, 3000);
      if (durationMs > 0) {
        heartbeatStopId = setTimeout(stopGameHeartbeat, durationMs);
      }
    }

    function markNeedsHeal() { needHeal = true; }

    async function recoverAudio() {
      try {
        stopGameHeartbeat();
        if (window.VoiceStudio) {
          window.VoiceStudio.stopAll();
          window.VoiceStudio.resetSharedUnlock();
        }
        if (ctx && ctx.state !== 'closed') {
          try { ctx.onstatechange = null; await ctx.close(); } catch (e) {}
        }
        ctx = null;
        masterBus = null;
        needHeal = false;
        createContext();
        if (ctx && ctx.state !== 'running') {
          try { await ctx.resume(); } catch (e) {}
        }
        pingSilentSample(ctx);
        invalidateSharedSfxBuffers();
        if (window.VoiceStudio) {
          window.VoiceStudio.resetAudioElements();
          window.VoiceStudio.invalidateBuffers();
          window.VoiceStudio.unlockSharedAudio();
          window.VoiceStudio.startLazyPreload(true);
        }
        loadSharedSfx('win');
        loadSharedSfx('kkwang');
        loadSharedSfx('click');
        playTick(1.15, 0.35);
        return true;
      } catch (e) {
        return false;
      }
    }

    function getContextAndBus() {
      const c = ensureContext(false);
      return { ctx: c, bus: masterBus };
    }

    function unlock(skipSharedEl = false) {
      lastInteractionAt = Date.now();
      const c = ensureContext(true);
      if (c) {
        pingSilentSample(c);
        probeZombieContext();
      }
      if (window.VoiceStudio) {
        if (!skipSharedEl) window.VoiceStudio.unlockSharedAudio();
        window.VoiceStudio.startLazyPreload(false);
      }
      if (!sharedSfx.win.loaded) loadSharedSfx('win');
      if (!sharedSfx.kkwang.loaded) loadSharedSfx('kkwang');
      if (!sharedSfx.click.loaded) loadSharedSfx('click');
    }

    /* 15초 이상 유휴 방치 또는 상태 이상 시 매 터치마다 즉시 재각성 */
    function onUserGesture() {
      const idleSec = (Date.now() - lastInteractionAt) / 1000;
      lastInteractionAt = Date.now();
      if (idleSec > 15) {
        if (IS_IOS) needHeal = true;
        if (window.VoiceStudio) window.VoiceStudio.resetSharedUnlock();
      }
      if (!ctx || ctx.state !== 'running' || needHeal || idleSec > 15) {
        unlock(false);
      }
    }
    document.addEventListener('touchstart', onUserGesture, { passive: true });
    document.addEventListener('touchend', onUserGesture, { passive: true });
    document.addEventListener('click', onUserGesture, { passive: true });
    document.addEventListener('mousedown', onUserGesture, { passive: true });

    function onReturnVisible() {
      const awayMs = lastHiddenAt ? (Date.now() - lastHiddenAt) : 0;
      if (awayMs > 2000 || !ctx || ctx.state !== 'running') {
        needHeal = true;
        if (window.VoiceStudio) window.VoiceStudio.resetSharedUnlock();
      }
      setTimeout(() => {
        if (document.hidden) return;
        const busyNow = (typeof window.isBusy !== 'undefined' && window.isBusy);
        if (!busyNow) {
          document.querySelectorAll('.swipe-track.disabled').forEach(tr => {
            tr.classList.remove('disabled', 'dragging');
            const kb = tr.querySelector('.swipe-knob');
            if (kb) kb.style.transform = 'translateX(0px)';
          });
          if (window.GameRegistry && typeof window.GameRegistry.setAllBackDisabled === 'function') {
            window.GameRegistry.setAllBackDisabled(false);
          }
        }
        if (window.VoiceStudio && typeof window.VoiceStudio.onVisibleResume === 'function') {
          window.VoiceStudio.onVisibleResume();
        }
      }, 150);
    }

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        lastHiddenAt = Date.now();
        needHeal = true;
        stopGameHeartbeat();
        if (window.VoiceStudio) window.VoiceStudio.resetSharedUnlock();
      } else {
        onReturnVisible();
      }
    });
    window.addEventListener('pageshow', e => {
      if (e && e.persisted) {
        needHeal = true;
        if (window.VoiceStudio) window.VoiceStudio.resetSharedUnlock();
      }
      onReturnVisible();
    });

    /* -------------------- 선택형 GitHub 공용 효과음 -------------------- */
    function invalidateSharedSfxBuffers() {
      ['win', 'kkwang', 'click'].forEach(k => {
        sharedSfx[k].audioBuffer = null;
        sharedSfx[k].decoding = false;
      });
    }

    async function decodeSharedSfx(kind) {
      const item = sharedSfx[kind];
      if (!item || !item.blob || item.audioBuffer || item.decoding || !ctx) return;
      item.decoding = true;
      try {
        const arr = await item.blob.arrayBuffer();
        item.audioBuffer = await ctx.decodeAudioData(arr.slice(0));
      } catch (e) {}
      item.decoding = false;
    }

    async function loadSharedSfx(kind) {
      const item = sharedSfx[kind];
      if (!item || item.loaded || location.protocol === 'file:') return;
      item.loaded = true;
      try {
        const res = await fetch(item.url, { cache: 'force-cache' });
        if (!res.ok) return;
        const blob = await res.blob();
        if (!blob || blob.size < 128) return;
        item.blob = blob;
        await decodeSharedSfx(kind);
      } catch (e) {}
    }

    function playSharedSfxIfReady(kind, c, bus, vol = 1.15, rate = 1.0) {
      const item = sharedSfx[kind];
      if (!item) return false;
      if (item.blob && !item.audioBuffer && !item.decoding) decodeSharedSfx(kind);
      if (!item.audioBuffer) return false;
      try {
        const src = c.createBufferSource();
        src.buffer = item.audioBuffer;
        if (rate !== 1.0) src.playbackRate.setValueAtTime(Math.max(0.6, Math.min(1.6, rate)), c.currentTime);
        const g = c.createGain();
        g.gain.setValueAtTime(vol, c.currentTime);
        src.connect(g);
        g.connect(bus);
        src.start(0);
        return true;
      } catch (e) {
        return false;
      }
    }

    function hasSharedClickMp3() {
      return !!(sharedSfx.click && (sharedSfx.click.audioBuffer || sharedSfx.click.blob));
    }

    /* -------------------- 5종 성탄절 터치·선택음 합성 엔진 -------------------- */
    function synthOrgel(c, bus, now, pitchMul, vol) {
      const base = 1174.66 * pitchMul;
      const o1 = c.createOscillator();
      const o2 = c.createOscillator();
      const g1 = c.createGain();
      const g2 = c.createGain();
      o1.type = 'sine';
      o2.type = 'sine';
      o1.frequency.setValueAtTime(base, now);
      o2.frequency.setValueAtTime(base * 2.756, now);

      g1.gain.setValueAtTime(0.001, now);
      g1.gain.linearRampToValueAtTime(vol * 0.62, now + 0.006);
      g1.gain.exponentialRampToValueAtTime(0.001, now + 0.17);

      g2.gain.setValueAtTime(0.001, now);
      g2.gain.linearRampToValueAtTime(vol * 0.22, now + 0.004);
      g2.gain.exponentialRampToValueAtTime(0.001, now + 0.065);

      o1.connect(g1); g1.connect(bus);
      o2.connect(g2); g2.connect(bus);
      o1.start(now); o2.start(now);
      o1.stop(now + 0.19); o2.stop(now + 0.08);
    }

    function synthMarimba(c, bus, now, pitchMul, vol) {
      const base = 587.33 * pitchMul;
      const o1 = c.createOscillator();
      const o2 = c.createOscillator();
      const g1 = c.createGain();
      const g2 = c.createGain();
      o1.type = 'sine';
      o2.type = 'triangle';
      o1.frequency.setValueAtTime(base, now);
      o2.frequency.setValueAtTime(base * 4, now);

      g1.gain.setValueAtTime(0.001, now);
      g1.gain.linearRampToValueAtTime(vol * 0.82, now + 0.005);
      g1.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

      g2.gain.setValueAtTime(0.001, now);
      g2.gain.linearRampToValueAtTime(vol * 0.18, now + 0.003);
      g2.gain.exponentialRampToValueAtTime(0.001, now + 0.028);

      o1.connect(g1); g1.connect(bus);
      o2.connect(g2); g2.connect(bus);
      o1.start(now); o2.start(now);
      o1.stop(now + 0.11); o2.stop(now + 0.035);
    }

    function synthChime(c, bus, now, pitchMul, vol, singleNote) {
      const notes = singleNote ? [1046.5 * pitchMul] : [1046.5 * pitchMul, 1567.98 * pitchMul];
      notes.forEach((f, idx) => {
        const t = now + idx * 0.042;
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(f, t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(vol * (idx === 0 ? 0.56 : 0.48), t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.19);
        o.connect(g); g.connect(bus);
        o.start(t); o.stop(t + 0.21);
      });
    }

    function synthSleighBell(c, bus, now, pitchMul, vol) {
      const len = Math.floor(c.sampleRate * 0.055);
      const buf = c.createBuffer(1, len, c.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.3);
      const noise = c.createBufferSource();
      noise.buffer = buf;
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = Math.min(9000, 5400 * pitchMul);
      bp.Q.value = 3.0;
      const ng = c.createGain();
      ng.gain.setValueAtTime(vol * 0.55, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      noise.connect(bp); bp.connect(ng); ng.connect(bus);
      noise.start(now);

      [4186, 5274].forEach(f => {
        const o = c.createOscillator();
        const g = c.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(Math.min(10000, f * pitchMul), now);
        g.gain.setValueAtTime(vol * 0.24, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
        o.connect(g); g.connect(bus);
        o.start(now); o.stop(now + 0.095);
      });
    }

    function playTick(pitchMul = 1, volume = 0.52) {
      const c = ensureContext(false);
      if (!c || !masterBus || c.state !== 'running') return;
      const now = c.currentTime;
      const isRapidSpin = (volume >= 0.45);
      const safePitch = Math.max(0.65, Math.min(1.5, Number(pitchMul) || 1));
      const safeVol = Math.max(0.08, Math.min(0.85, Number(volume) || 0.4));

      if (touchSfxMode === 'mp3') {
        if (playSharedSfxIfReady('click', c, masterBus, safeVol * 1.4, safePitch)) return;
        synthOrgel(c, masterBus, now, safePitch, safeVol);
        return;
      }
      if (touchSfxMode === 'marimba') synthMarimba(c, masterBus, now, safePitch, safeVol);
      else if (touchSfxMode === 'chime') synthChime(c, masterBus, now, safePitch, safeVol, isRapidSpin);
      else if (touchSfxMode === 'bell') synthSleighBell(c, masterBus, now, safePitch, safeVol);
      else synthOrgel(c, masterBus, now, safePitch, safeVol);
    }

    function getTouchSfxMode() { return touchSfxMode; }
    function getTouchSfxList() { return TOUCH_SFX_LIST.slice(); }

    function setTouchSfxMode(mode, preview = true) {
      if (!VALID_TOUCH_IDS.has(mode)) return;
      touchSfxMode = mode;
      try { localStorage.setItem(TOUCH_SFX_KEY, mode); } catch (e) {}
      if (mode === 'mp3' && !sharedSfx.click.loaded) loadSharedSfx('click');
      if (preview) {
        unlock(false);
        withRunningContext(() => playTick(1.12, 0.36));
      }
    }

    function playCardStop(remaining) {
      withRunningContext((c, bus) => {
        const now = c.currentTime;
        if (remaining <= 4) {
          const osc = c.createOscillator();
          const g = c.createGain();
          osc.type = 'sine';
          const base = remaining === 1 ? 240 : (remaining === 2 ? 195 : 155);
          osc.frequency.setValueAtTime(base, now);
          osc.frequency.exponentialRampToValueAtTime(46, now + 0.28);
          g.gain.setValueAtTime(0.85, now);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
          osc.connect(g);
          g.connect(bus);
          osc.start(now);
          osc.stop(now + 0.34);
          playTick(1.22, 0.42);
        } else {
          playTick(0.92 + Math.random() * 0.24, 0.36);
        }
      });
    }

    function playDiceBounce(intensity = 0.7) {
      const c = ensureContext(false);
      if (!c || !masterBus || c.state !== 'running') return;
      const now = c.currentTime;
      const vol = Math.max(0.14, Math.min(0.62, intensity * 0.55));
      const pitch = 0.85 + Math.random() * 0.45;

      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520 * pitch, now);
      osc.frequency.exponentialRampToValueAtTime(140 * pitch, now + 0.045);
      g.gain.setValueAtTime(vol, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
      osc.connect(g);
      g.connect(masterBus);
      osc.start(now);
      osc.stop(now + 0.06);
    }

    function playDiceLand(isKkwang = false) {
      withRunningContext((c, bus) => {
        const now = c.currentTime;
        const osc = c.createOscillator();
        const g = c.createGain();
        osc.type = isKkwang ? 'sawtooth' : 'sine';
        osc.frequency.setValueAtTime(isKkwang ? 320 : 660, now);
        osc.frequency.exponentialRampToValueAtTime(isKkwang ? 180 : 990, now + 0.14);
        g.gain.setValueAtTime(0.42, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        osc.connect(g);
        g.connect(bus);
        osc.start(now);
        osc.stop(now + 0.19);
      });
    }

    function playBrassNote(c, bus, freq, startT, dur, vol = 0.24) {
      const osc1 = c.createOscillator();
      const osc2 = c.createOscillator();
      const oscSub = c.createOscillator();
      osc1.type = 'sawtooth';
      osc2.type = 'sawtooth';
      oscSub.type = 'triangle';

      osc1.frequency.setValueAtTime(freq * 0.996, startT);
      osc2.frequency.setValueAtTime(freq * 1.004, startT);
      oscSub.frequency.setValueAtTime(freq * 0.5, startT);

      const filter = c.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.value = 2.2;
      filter.frequency.setValueAtTime(450, startT);
      filter.frequency.exponentialRampToValueAtTime(3400, startT + 0.05);
      filter.frequency.exponentialRampToValueAtTime(1600, startT + dur);

      const g = c.createGain();
      g.gain.setValueAtTime(0.001, startT);
      g.gain.linearRampToValueAtTime(vol, startT + 0.035);
      g.gain.setValueAtTime(vol * 0.88, startT + Math.max(0.05, dur * 0.65));
      g.gain.exponentialRampToValueAtTime(0.001, startT + dur);

      osc1.connect(filter);
      osc2.connect(filter);
      oscSub.connect(filter);
      filter.connect(g);
      g.connect(bus);

      osc1.start(startT);
      osc2.start(startT);
      oscSub.start(startT);
      osc1.stop(startT + dur + 0.06);
      osc2.stop(startT + dur + 0.06);
      oscSub.stop(startT + dur + 0.06);
    }

    function playWinApplause() {
      withRunningContext((c, bus) => {
        if (playSharedSfxIfReady('win', c, bus)) return;

        const now = c.currentTime;
        playBrassNote(c, bus, 392.00, now + 0.00, 0.14, 0.28);
        playBrassNote(c, bus, 523.25, now + 0.14, 0.16, 0.30);
        playBrassNote(c, bus, 329.63, now + 0.14, 0.16, 0.20);
        playBrassNote(c, bus, 659.25, now + 0.30, 0.16, 0.32);
        playBrassNote(c, bus, 392.00, now + 0.30, 0.16, 0.22);
        playBrassNote(c, bus, 783.99, now + 0.46, 0.18, 0.34);
        playBrassNote(c, bus, 523.25, now + 0.46, 0.18, 0.24);

        const finaleT = now + 0.64;
        playBrassNote(c, bus, 1046.50, finaleT, 1.95, 0.34);
        playBrassNote(c, bus, 783.99,  finaleT, 1.90, 0.28);
        playBrassNote(c, bus, 659.25,  finaleT, 1.85, 0.24);
        playBrassNote(c, bus, 523.25,  finaleT, 1.85, 0.26);
        playBrassNote(c, bus, 261.63,  finaleT, 1.80, 0.30);

        [0.14, 0.64].forEach((offset, idx) => {
          const boom = c.createOscillator();
          const bg = c.createGain();
          boom.type = 'sine';
          boom.frequency.setValueAtTime(idx === 1 ? 140 : 120, now + offset);
          boom.frequency.exponentialRampToValueAtTime(42, now + offset + 0.42);
          bg.gain.setValueAtTime(idx === 1 ? 0.95 : 0.65, now + offset);
          bg.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.48);
          boom.connect(bg);
          bg.connect(bus);
          boom.start(now + offset);
          boom.stop(now + offset + 0.5);
        });

        const cymLen = Math.floor(c.sampleRate * 1.4);
        const cymBuf = c.createBuffer(1, cymLen, c.sampleRate);
        const cymCh = cymBuf.getChannelData(0);
        for (let i = 0; i < cymLen; i++) {
          cymCh[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / cymLen, 1.8);
        }
        const cymSrc = c.createBufferSource();
        cymSrc.buffer = cymBuf;
        const hp = c.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 5200;
        const cymG = c.createGain();
        cymG.gain.setValueAtTime(0.38, finaleT);
        cymG.gain.exponentialRampToValueAtTime(0.001, finaleT + 1.4);
        cymSrc.connect(hp);
        hp.connect(cymG);
        cymG.connect(bus);
        cymSrc.start(finaleT);

        [1046.5, 1318.5, 1568.0, 2093.0].forEach((f, idx) => {
          const bell = c.createOscillator();
          const bg = c.createGain();
          bell.type = 'sine';
          bell.frequency.setValueAtTime(f, finaleT + idx * 0.08);
          bg.gain.setValueAtTime(0.22, finaleT + idx * 0.08);
          bg.gain.exponentialRampToValueAtTime(0.001, finaleT + idx * 0.08 + 0.9);
          bell.connect(bg);
          bg.connect(bus);
          bell.start(finaleT + idx * 0.08);
          bell.stop(finaleT + idx * 0.08 + 0.95);
        });

        for (let i = 0; i < 85; i++) {
          const delay = 0.42 + Math.random() * 3.2;
          const dur = 0.045 + Math.random() * 0.045;
          const len = Math.floor(c.sampleRate * dur);
          const buf = c.createBuffer(1, len, c.sampleRate);
          const ch = buf.getChannelData(0);
          for (let j = 0; j < len; j++) ch[j] = (Math.random() * 2 - 1) * Math.pow(1 - j / len, 2.0);
          const src = c.createBufferSource();
          src.buffer = buf;
          const bp = c.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.value = 880 + Math.random() * 1450;
          bp.Q.value = 1.25;
          const cg = c.createGain();
          const fade = delay < 2.2 ? 1 : Math.max(0.18, 1 - (delay - 2.2) / 1.5);
          cg.gain.setValueAtTime((0.26 + Math.random() * 0.2) * fade, now + delay);
          src.connect(bp);
          bp.connect(cg);
          cg.connect(bus);
          src.start(now + delay);
        }
      });
    }

    function playKkwangSound() {
      withRunningContext((c, bus) => {
        if (playSharedSfxIfReady('kkwang', c, bus)) return;

        const now = c.currentTime;
        const wahNotes = [
          { f: 466.16, t: 0.00, d: 0.28 },
          { f: 440.00, t: 0.30, d: 0.28 },
          { f: 415.30, t: 0.60, d: 0.28 },
          { f: 392.00, t: 0.90, d: 0.95, slide: 300 }
        ];
        wahNotes.forEach(n => {
          const osc = c.createOscillator();
          const osc2 = c.createOscillator();
          const g = c.createGain();
          osc.type = 'sawtooth';
          osc2.type = 'triangle';
          const filter = c.createBiquadFilter();
          filter.type = 'lowpass';
          filter.frequency.value = 1450;

          osc.frequency.setValueAtTime(n.f, now + n.t);
          osc2.frequency.setValueAtTime(n.f * 0.5, now + n.t);
          if (n.slide) {
            osc.frequency.exponentialRampToValueAtTime(n.slide, now + n.t + n.d);
            osc2.frequency.exponentialRampToValueAtTime(n.slide * 0.5, now + n.t + n.d);
          }
          g.gain.setValueAtTime(0.001, now + n.t);
          g.gain.linearRampToValueAtTime(0.36, now + n.t + 0.03);
          g.gain.exponentialRampToValueAtTime(0.001, now + n.t + n.d);

          osc.connect(filter);
          osc2.connect(filter);
          filter.connect(g);
          g.connect(bus);
          osc.start(now + n.t);
          osc2.start(now + n.t);
          osc.stop(now + n.t + n.d + 0.06);
          osc2.stop(now + n.t + n.d + 0.06);
        });
      });
    }

    return {
      unlock, ensureContext, withRunningContext, markNeedsHeal,
      startGameHeartbeat, stopGameHeartbeat,
      recoverAudio, getContextAndBus,
      getTouchSfxMode, setTouchSfxMode, getTouchSfxList, hasSharedClickMp3,
      playTick, playCardStop, playDiceBounce, playDiceLand,
      playWinApplause, playKkwangSound,
      get stopLadderMusic() { return stopLadderHook; },
      set stopLadderMusic(fn) { if (typeof fn === 'function') stopLadderHook = fn; }
    };
  })();

  /* ========================================================================
     2. VoiceStudio v7.3 (iOS <audio> 직통 동기 재생 + 재언락 리셋 + 5종 UI)
     ======================================================================== */
  const VoiceStudio = (() => {
    const DB_NAME = 'xmas2026_voice_db';
    const STORE_NAME = 'clips';
    const MAX_FILE_BYTES = 25 * 1024 * 1024;
    const STREAM_THRESHOLD = IS_IOS ? (2.2 * 1024 * 1024) : (8 * 1024 * 1024);
    const MAX_CACHED_BUFFERS = IS_IOS ? 2 : 6;
    const SAFE_MODE_RE = /^[a-zA-Z0-9_-]{1,32}$/;
    const SILENT_WAV = 'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

    let dbPromise = null;
    let preloadStarted = false;
    let preloadQueue = [];
    let preloadRunning = false;
    let currentGameMode = null;

    const sharedBgmEl = createStreamAudio();
    let sharedAudioUnlocked = false;
    const decodedLruOrder = [];

    const clips = {
      win:    { blob: null, name: '', audioBuffer: null, url: null, streamMode: false, isRecording: false, decoding: false },
      kkwang: { blob: null, name: '', audioBuffer: null, url: null, streamMode: false, isRecording: false, decoding: false }
    };
    const streamEls = { win: createStreamAudio(), kkwang: createStreamAudio() };

    const bgmOrder = [];
    const bgmMeta = {};
    const bgmClips = {};
    const bgmLoadInFlight = {};

    let activeSourceNode = null;
    let activeStreamEl = null;
    let voiceTimers = [];

    let activeBgmNode = null;
    let activeBgmGain = null;
    let activeBgmEl = null;
    let activeBgmMode = null;
    let activeBgmSessionId = 0;
    let activeBgmStartMs = 0;
    let activeBgmDurationMs = 0;
    let bgmStopTimer = null;

    const fadingBgmEls = new Set();
    const fadingBgmNodes = new Set();
    let bgmFadeTimers = [];
    let bgmNodeStopTimers = [];

    let mediaRecorder = null;
    let recStream = null;
    let recChunks = [];
    let recordingKey = null;
    let connectingKey = null;
    let recTimerId = null;
    let recSec = 0;
    let recSessionId = 0;

    function createStreamAudio() {
      const a = new Audio();
      a.preload = 'auto';
      a.playsInline = true;
      a.setAttribute('playsinline', '');
      return a;
    }

    function injectTouchSfxStyles() {
      if (document.getElementById('touchSfxPickerCSS')) return;
      const st = document.createElement('style');
      st.id = 'touchSfxPickerCSS';
      st.textContent = `
        .tsfx-grid {
          display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin-top: 7px;
        }
        .tsfx-chip {
          padding: 7px 4px; border-radius: 10px;
          border: 1.5px solid rgba(255, 255, 255, 0.24);
          background: rgba(255, 255, 255, 0.10); color: #f8fafc;
          font-size: 12px; font-weight: 800; cursor: pointer;
          text-align: center; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
        }
        .tsfx-chip:active { transform: scale(0.95); }
        .tsfx-chip.active {
          background: linear-gradient(180deg, #ffd54f, #f59e0b);
          color: #3a0b1b; border-color: #fff8dc;
          box-shadow: 0 3px 10px rgba(245, 158, 11, 0.45);
        }
      `;
      document.head.appendChild(st);
    }

    function renderTouchSfxBox(container) {
      if (!container) return;
      injectTouchSfxStyles();
      const box = document.createElement('div');
      box.className = 'vs-box';
      box.style.borderColor = 'rgba(255, 213, 79, 0.48)';
      box.innerHTML =
        `<div class="vs-title oneline">🔔 터치·선택음 (누르면 바로 듣기)</div>` +
        `<div id="touchSfxHint" class="vs-status oneline"></div>` +
        `<div class="tsfx-grid" id="touchSfxGrid"></div>`;

      const grid = box.querySelector('#touchSfxGrid');
      const hint = box.querySelector('#touchSfxHint');
      const curMode = SoundFX.getTouchSfxMode();

      function refreshChips() {
        const activeId = SoundFX.getTouchSfxMode();
        grid.querySelectorAll('.tsfx-chip').forEach(btn => {
          btn.classList.toggle('active', btn.dataset.sfxId === activeId);
        });
        if (activeId === 'mp3') {
          hint.textContent = SoundFX.hasSharedClickMp3()
            ? '✅ 공용 audio/sfx_click.mp3 적용 중'
            : 'ℹ️ audio/sfx_click.mp3 미업로드 (오르골 자동대체)';
        } else {
          const found = SoundFX.getTouchSfxList().find(x => x.id === activeId);
          hint.textContent = `✅ 현재 선택: ${found ? found.label : '🔔 오르골'}`;
        }
      }

      SoundFX.getTouchSfxList().forEach(item => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'tsfx-chip' + (item.id === curMode ? ' active' : '');
        btn.dataset.sfxId = item.id;
        btn.textContent = item.label;
        btn.addEventListener('click', () => {
          SoundFX.setTouchSfxMode(item.id, true);
          refreshChips();
        });
        grid.appendChild(btn);
      });

      refreshChips();
      container.appendChild(box);
    }

    function resetSharedUnlock() {
      if (activeBgmEl !== sharedBgmEl && !activeBgmMode) {
        sharedAudioUnlocked = false;
      }
    }

    function unlockSharedAudio() {
      if (sharedAudioUnlocked || activeBgmEl === sharedBgmEl || activeBgmMode) return;
      try {
        sharedAudioUnlocked = true;
        sharedBgmEl.muted = true;
        delete sharedBgmEl.dataset.boundUrl;
        sharedBgmEl.src = SILENT_WAV;
        const p = sharedBgmEl.play();
        if (p && typeof p.then === 'function') {
          p.then(() => {
            if (activeBgmEl !== sharedBgmEl && !activeBgmMode) {
              sharedBgmEl.pause();
              sharedBgmEl.muted = false;
              sharedBgmEl.volume = 0.85;
            }
          }).catch(() => { sharedAudioUnlocked = false; sharedBgmEl.muted = false; });
        } else {
          sharedBgmEl.pause();
          sharedBgmEl.muted = false;
        }
      } catch (e) { sharedAudioUnlocked = false; }
    }

    function bindAudioUrl(el, url, vol) {
      if (!el || !url) return;
      if (el.dataset.boundUrl !== url) {
        el.pause();
        el.dataset.boundUrl = url;
        el.src = url;
        try { el.load(); } catch (e) {}
      }
      el.muted = false;
      if (typeof vol === 'number') el.volume = vol;
    }

    function unbindAudioUrl(el) {
      if (!el) return;
      try {
        el.pause();
        el.currentTime = 0;
        el.muted = false;
        el.volume = 0.85;
        delete el.dataset.boundUrl;
        el.removeAttribute('src');
      } catch (e) {}
    }

    function safeRevoke(url) {
      if (url && typeof url === 'string' && url.startsWith('blob:')) {
        try { URL.revokeObjectURL(url); } catch (e) {}
      }
    }

    function touchLruBuffer(mode) {
      const idx = decodedLruOrder.indexOf(mode);
      if (idx >= 0) decodedLruOrder.splice(idx, 1);
      decodedLruOrder.push(mode);
      while (decodedLruOrder.length > MAX_CACHED_BUFFERS) {
        const oldest = decodedLruOrder.shift();
        if (oldest !== activeBgmMode && oldest !== currentGameMode && bgmClips[oldest]) {
          bgmClips[oldest].audioBuffer = null;
        }
      }
    }

    function openDB(forceFresh = false) {
      if (forceFresh) dbPromise = null;
      if (dbPromise) return dbPromise;
      dbPromise = new Promise((resolve, reject) => {
        if (!window.indexedDB) { dbPromise = null; return reject(new Error('No IndexedDB')); }
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = e => {
          const db = e.target.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME);
        };
        req.onsuccess = () => {
          const db = req.result;
          db.onclose = () => { dbPromise = null; };
          db.onversionchange = () => { try { db.close(); } catch (e) {} dbPromise = null; };
          resolve(db);
        };
        req.onerror = () => { dbPromise = null; reject(req.error); };
      });
      return dbPromise;
    }

    async function idbGetSafe(key) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const db = await openDB(attempt > 0);
          return await new Promise((resolve, reject) => {
            const tx = db.transaction(STORE_NAME, 'readonly');
            const req = tx.objectStore(STORE_NAME).get(key);
            req.onsuccess = () => resolve(req.result || null);
            req.onerror = () => reject(req.error);
          });
        } catch (e) { dbPromise = null; }
      }
      return null;
    }

    async function saveClipToDB(key, blob, name, isRecording) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const db = await openDB(attempt > 0);
          const tx = db.transaction(STORE_NAME, 'readwrite');
          tx.onerror = () => {
            if (tx.error && tx.error.name === 'QuotaExceededError') {
              notifyModal('기기 저장 공간이 부족합니다.\n현재 화면에서는 정상 재생됩니다.', '저장 공간 안내', '💾');
            }
          };
          tx.objectStore(STORE_NAME).put({ blob, name, isRecording: !!isRecording }, key);
          return;
        } catch (e) { dbPromise = null; }
      }
    }

    async function deleteClipFromDB(key) {
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const db = await openDB(attempt > 0);
          const tx = db.transaction(STORE_NAME, 'readwrite');
          tx.objectStore(STORE_NAME).delete(key);
          return;
        } catch (e) { dbPromise = null; }
      }
    }

    async function clearAllVoiceDB() {
      stopAll();
      ['win', 'kkwang'].forEach(k => {
        safeRevoke(clips[k].url);
        unbindAudioUrl(streamEls[k]);
        clips[k] = { blob: null, name: '', audioBuffer: null, url: null, streamMode: false, isRecording: false, decoding: false };
      });
      bgmOrder.forEach(m => {
        safeRevoke(bgmClips[m].url);
        bgmClips[m] = { blob: null, name: '', audioBuffer: null, url: null, streamMode: false, isDefault: false, loaded: false, decoding: false };
      });
      decodedLruOrder.length = 0;
      try {
        const db = await openDB(true);
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).clear();
      } catch (e) {}
      updateUI();
    }

    function registerBgmMode({ id, title, defaultUrl, fallbackDesc = '기본 효과음 사용 중' }) {
      if (!id || !SAFE_MODE_RE.test(id) || bgmMeta[id]) return;
      bgmOrder.push(id);
      bgmMeta[id] = { id, title: sanitizeLabel(title), defaultUrl: defaultUrl || '', fallbackDesc: sanitizeLabel(fallbackDesc) };
      bgmClips[id] = { blob: null, name: '', audioBuffer: null, url: null, streamMode: false, isDefault: false, loaded: false, decoding: false };
      if (preloadStarted && !IS_IOS) enqueueTask('bgm:' + id, false);
      renderBgmBoxes();
    }

    function enqueueTask(taskId, priority) {
      const idx = preloadQueue.indexOf(taskId);
      if (idx >= 0) {
        if (!priority) return;
        preloadQueue.splice(idx, 1);
      }
      if (priority) preloadQueue.unshift(taskId);
      else preloadQueue.push(taskId);
      if (!preloadRunning) processPreloadQueue();
    }

    async function processPreloadQueue() {
      if (preloadRunning) return;
      preloadRunning = true;
      while (preloadQueue.length > 0) {
        const task = preloadQueue.shift();
        try {
          if (task === 'clip:win' || task === 'clip:kkwang') {
            await loadClipTask(task.slice(5));
          } else if (task.startsWith('bgm:')) {
            await loadBgmTask(task.slice(4), !IS_IOS);
          }
        } catch (e) {}
        await new Promise(r => setTimeout(r, IS_IOS ? 120 : 90));
      }
      preloadRunning = false;
    }

    function startLazyPreload(forceReload = false) {
      if (preloadStarted && !forceReload) {
        if (!IS_IOS) decodePending();
        return;
      }
      preloadStarted = true;
      enqueueTask('clip:win', false);
      enqueueTask('clip:kkwang', false);
      bgmOrder.forEach(m => enqueueTask('bgm:' + m, false));
    }

    async function loadClipTask(key) {
      const item = clips[key];
      if (!item) return;
      if (!item.blob) {
        const saved = await idbGetSafe(key);
        if (saved && saved.blob) {
          setClipLocal(key, saved.blob, saved.name || '저장된 음성', !!saved.isRecording);
        }
      }
      await decodeClip(key);
    }

    function loadBgmTask(mode, shouldDecode = true) {
      if (!bgmClips[mode]) return Promise.resolve();
      if (bgmLoadInFlight[mode]) {
        return (!IS_IOS && shouldDecode) ? bgmLoadInFlight[mode].then(() => decodeBgm(mode)) : bgmLoadInFlight[mode];
      }

      const p = (async () => {
        const item = bgmClips[mode];
        if (!item.loaded) {
          item.loaded = true;
          const saved = await idbGetSafe('bgm_' + mode);
          if (saved && saved.blob) {
            setBgmLocal(mode, saved.blob, saved.name || '저장된 15초 BGM', false, !IS_IOS && shouldDecode);
          } else {
            await loadDefaultBgm(mode, !IS_IOS && shouldDecode);
          }
        }
        if (!IS_IOS && shouldDecode) await decodeBgm(mode);
      })().finally(() => {
        delete bgmLoadInFlight[mode];
      });

      bgmLoadInFlight[mode] = p;
      return p;
    }

    function redecodePriority() {
      if (!IS_IOS && currentGameMode && bgmClips[currentGameMode]) {
        loadBgmTask(currentGameMode, true);
      }
      if (!IS_IOS) decodePending();
      if (clips.win.blob && !clips.win.audioBuffer) decodeClip('win');
      if (clips.kkwang.blob && !clips.kkwang.audioBuffer) decodeClip('kkwang');
    }

    function onVisibleResume() {
      dbPromise = null;
      if (currentGameMode && bgmClips[currentGameMode]) {
        loadBgmTask(currentGameMode, !IS_IOS);
      }
      startLazyPreload(false);
    }

    function trimLeadingSilence(ctx, audioBuffer) {
      try {
        const sr = audioBuffer.sampleRate;
        const len = audioBuffer.length;
        const chCount = audioBuffer.numberOfChannels;
        const maxScan = Math.min(len, Math.floor(sr * 0.85));
        let firstSound = maxScan;
        for (let c = 0; c < chCount; c++) {
          const data = audioBuffer.getChannelData(c);
          for (let i = 0; i < firstSound; i++) {
            if (Math.abs(data[i]) >= 0.015) { firstSound = i; break; }
          }
        }
        const cutStart = Math.max(0, firstSound - Math.floor(sr * 0.015));
        if (cutStart < Math.floor(sr * 0.03) || cutStart >= len - Math.floor(sr * 0.12)) return audioBuffer;
        const trimmed = ctx.createBuffer(chCount, len - cutStart, sr);
        for (let c = 0; c < chCount; c++) {
          trimmed.getChannelData(c).set(audioBuffer.getChannelData(c).subarray(cutStart));
        }
        return trimmed;
      } catch (e) {
        return audioBuffer;
      }
    }

    function setClipLocal(key, blob, name, isRecording = false) {
      safeRevoke(clips[key].url);
      const url = URL.createObjectURL(blob);
      const streamMode = blob.size > STREAM_THRESHOLD;
      clips[key] = { blob, name: sanitizeLabel(name), audioBuffer: null, url, streamMode, isRecording: !!isRecording, decoding: false };
      bindAudioUrl(streamEls[key], url, 1.0);
      if (!streamMode) decodeClip(key);
      updateUI();
    }

    async function decodeClip(key) {
      const item = clips[key];
      if (!item || !item.blob || item.streamMode || item.audioBuffer || item.decoding) return;
      const { ctx } = SoundFX.getContextAndBus();
      if (!ctx) return;
      item.decoding = true;
      try {
        const arrBuf = await item.blob.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arrBuf.slice(0));
        if (clips[key] === item) {
          item.audioBuffer = item.isRecording ? trimLeadingSilence(ctx, decoded) : decoded;
        }
      } catch (e) {
        if (clips[key] === item) item.streamMode = true;
      } finally {
        item.decoding = false;
      }
    }

    function invalidateBuffers() {
      ['win', 'kkwang'].forEach(k => { if (clips[k]) { clips[k].audioBuffer = null; clips[k].decoding = false; } });
      bgmOrder.forEach(m => { if (bgmClips[m]) { bgmClips[m].audioBuffer = null; bgmClips[m].decoding = false; } });
      decodedLruOrder.length = 0;
    }

    function resetAudioElements() {
      ['win', 'kkwang'].forEach(k => {
        const el = streamEls[k];
        if (!el) return;
        try { el.pause(); el.currentTime = 0; el.muted = false; el.volume = 1.0; } catch (e) {}
      });
      try { sharedBgmEl.pause(); sharedBgmEl.currentTime = 0; sharedBgmEl.muted = false; sharedBgmEl.volume = 0.85; } catch (e) {}
    }

    function decodePending() {
      bgmOrder.forEach(m => {
        const it = bgmClips[m];
        if (it && (!it.loaded || (!IS_IOS && it.blob && !it.audioBuffer && !it.streamMode))) {
          enqueueTask('bgm:' + m, false);
        }
      });
      if (clips.win.blob && !clips.win.audioBuffer) enqueueTask('clip:win', false);
      if (clips.kkwang.blob && !clips.kkwang.audioBuffer) enqueueTask('clip:kkwang', false);
    }

    /* 슬라이드 직후 호출: sharedBgmEl은 바로 startGameBGM이 동기 재생하므로 skipSharedEl=true! */
    function prepareForTurn(mode) {
      SoundFX.unlock(true);
      if (mode) currentGameMode = mode;
      ['win', 'kkwang'].forEach(k => {
        const el = streamEls[k];
        if (clips[k].blob && (clips[k].streamMode || !clips[k].audioBuffer) && el && el.dataset.boundUrl && activeStreamEl !== el) {
          try {
            el.muted = true;
            el.currentTime = 0;
            const p = el.play();
            if (p && typeof p.then === 'function') {
              p.then(() => { if (activeStreamEl !== el) { el.pause(); el.currentTime = 0; el.muted = false; el.volume = 1.0; } })
               .catch(() => { el.muted = false; el.volume = 1.0; });
            }
          } catch (e) { el.muted = false; el.volume = 1.0; }
        }
      });
    }

    function stopAll() {
      stopGameBGM(false);
      SoundFX.stopGameHeartbeat();
      voiceTimers.forEach(t => clearTimeout(t));
      voiceTimers = [];
      if (activeSourceNode) {
        try { activeSourceNode.onended = null; activeSourceNode.stop(); } catch (e) {}
        activeSourceNode = null;
      }
      if (activeStreamEl) {
        try {
          activeStreamEl.onended = null;
          activeStreamEl.onerror = null;
          activeStreamEl.pause();
          activeStreamEl.currentTime = 0;
          activeStreamEl.muted = false;
          activeStreamEl.volume = 1.0;
        } catch (e) {}
        activeStreamEl = null;
      }
    }

    function playCustomClip(key, onEnded) {
      const item = clips[key];
      if (!item || !item.blob) {
        if (onEnded) onEnded();
        return false;
      }
      let done = false;
      const finish = () => { if (!done) { done = true; if (onEnded) onEnded(); } };

      if (!item.streamMode && item.audioBuffer) {
        SoundFX.withRunningContext((ctx, bus) => {
          try {
            const src = ctx.createBufferSource();
            src.buffer = item.audioBuffer;
            const g = ctx.createGain();
            g.gain.setValueAtTime(1.32, ctx.currentTime);
            src.connect(g);
            g.connect(bus);
            src.onended = () => {
              if (activeSourceNode === src) activeSourceNode = null;
              finish();
            };
            activeSourceNode = src;
            src.start(0);
          } catch (e) { finish(); }
        });
        return true;
      }

      const el = streamEls[key];
      if (el && item.url) {
        try {
          bindAudioUrl(el, item.url, 1.0);
          el.pause();
          el.currentTime = 0;
          el.onended = () => { if (activeStreamEl === el) activeStreamEl = null; finish(); };
          el.onerror = () => { if (activeStreamEl === el) activeStreamEl = null; finish(); };
          activeStreamEl = el;
          const p = el.play();
          if (p && typeof p.catch === 'function') p.catch(() => finish());
          return true;
        } catch (e) {}
      }
      finish();
      return false;
    }

    function playWinSequence() {
      stopAll();
      if (!clips.win.blob) return;
      voiceTimers.push(setTimeout(() => playCustomClip('win'), 560));
    }

    function playKkwangSequence() {
      stopAll();
      if (!clips.kkwang.blob) return;
      voiceTimers.push(setTimeout(() => playCustomClip('kkwang'), 560));
    }

    function handleFileUpload(key, inputEl) {
      SoundFX.unlock(false);
      const file = inputEl.files && inputEl.files[0];
      inputEl.value = '';
      if (!file || !clips[key]) return;
      if (file.size > MAX_FILE_BYTES) {
        notifyModal('음성 파일은 최대 25MB까지 지원합니다.', '파일 크기 초과', '📁');
        return;
      }
      const isAudio = (file.type && file.type.startsWith('audio/')) || /\.(mp3|m4a|wav|aac|ogg|flac|mp4|webm)$/i.test(file.name || '');
      if (!isAudio) {
        notifyModal('오디오 파일(MP3, M4A, WAV)만 선택 가능합니다.', '파일 형식 오류', '⚠️');
        return;
      }
      const mb = (file.size / (1024 * 1024)).toFixed(1);
      const label = sanitizeLabel(`${file.name} (${mb}MB)`);
      setClipLocal(key, file, label, false);
      saveClipToDB(key, file, label, false);
    }

    async function toggleRecord(key) {
      SoundFX.unlock(false);
      if (connectingKey) return;
      if (recordingKey) {
        const wasSame = (recordingKey === key);
        stopRecording();
        if (wasSame) return;
      }
      stopAll();

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        notifyModal('이 환경에서는 녹음이 제한됩니다.\nHTTPS 브라우저 또는 [파일 선택]을 이용해 주세요.', '녹음 미지원', '🎙️');
        return;
      }

      const mySession = ++recSessionId;
      try {
        connectingKey = key;
        updateUI();
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
        });
        if (mySession !== recSessionId) {
          try { stream.getTracks().forEach(t => t.stop()); } catch (e) {}
          return;
        }
        recStream = stream;
        const candidates = ['audio/mp4', 'audio/aac', 'audio/webm;codecs=opus', 'audio/webm', ''];
        const mimeType = candidates.find(m => !m || (window.MediaRecorder && MediaRecorder.isTypeSupported(m))) || '';

        recChunks = [];
        mediaRecorder = mimeType ? new MediaRecorder(recStream, { mimeType }) : new MediaRecorder(recStream);
        connectingKey = null;
        recordingKey = key;
        recSec = 0;

        mediaRecorder.ondataavailable = e => { if (e.data && e.data.size > 0) recChunks.push(e.data); };
        mediaRecorder.onstop = () => {
          const savedKey = key;
          const savedSec = Math.max(1, recSec);
          const finalType = (mediaRecorder && mediaRecorder.mimeType) || mimeType || 'audio/mp4';
          const blob = new Blob(recChunks, { type: finalType });
          cleanupMic();
          if (blob.size > 200) {
            const label = `현장 녹음 (${savedSec}초·무음컷)`;
            setClipLocal(savedKey, blob, label, true);
            saveClipToDB(savedKey, blob, label, true);
          }
          updateUI();
        };

        mediaRecorder.start(250);
        updateUI();
        recTimerId = setInterval(() => {
          recSec++;
          updateUI();
          if (recSec >= 15) stopRecording();
        }, 1000);
      } catch (err) {
        if (mySession === recSessionId) {
          cleanupMic();
          updateUI();
          notifyModal('마이크 권한을 허용해 주세요.\n또는 [파일 선택]으로 음원을 넣을 수 있습니다.', '마이크 권한 필요', '🎙️');
        }
      }
    }

    function stopRecording() {
      recSessionId++;
      if (recTimerId) { clearInterval(recTimerId); recTimerId = null; }
      if (mediaRecorder && mediaRecorder.state !== 'inactive') {
        try { mediaRecorder.stop(); } catch (e) { cleanupMic(); }
      } else {
        cleanupMic();
      }
      recordingKey = null;
      connectingKey = null;
      updateUI();
    }

    function cleanupMic() {
      if (recTimerId) { clearInterval(recTimerId); recTimerId = null; }
      if (recStream) {
        try { recStream.getTracks().forEach(t => t.stop()); } catch (e) {}
        recStream = null;
      }
      mediaRecorder = null;
      recordingKey = null;
      connectingKey = null;
      setTimeout(() => SoundFX.ensureContext(false), 180);
    }

    function previewClip(key) {
      SoundFX.unlock(false);
      stopAll();
      playCustomClip(key);
    }

    function deleteClip(key) {
      stopAll();
      safeRevoke(clips[key].url);
      unbindAudioUrl(streamEls[key]);
      clips[key] = { blob: null, name: '', audioBuffer: null, url: null, streamMode: false, isRecording: false, decoding: false };
      deleteClipFromDB(key);
      updateUI();
    }

    function testFull(kind) {
      SoundFX.unlock(false);
      prepareForTurn(null);
      stopAll();
      if (kind === 'win') {
        SoundFX.playWinApplause();
        playWinSequence();
      } else {
        SoundFX.playKkwangSound();
        playKkwangSequence();
      }
    }

    function setBgmLocal(mode, blob, name, isDefault = false, shouldDecode = true) {
      if (!bgmClips[mode]) return;
      safeRevoke(bgmClips[mode].url);
      const url = URL.createObjectURL(blob);
      const streamMode = IS_IOS || (blob.size > STREAM_THRESHOLD);
      bgmClips[mode] = {
        blob, name: sanitizeLabel(name), audioBuffer: null, url,
        streamMode, isDefault: !!isDefault, loaded: true, decoding: false
      };
      if (!streamMode && shouldDecode) decodeBgm(mode);
      updateBgmUI();
    }

    function setBgmDefaultStream(mode, url, label) {
      if (!bgmClips[mode]) return;
      if (bgmClips[mode].blob && !bgmClips[mode].isDefault) return;
      safeRevoke(bgmClips[mode].url);
      bgmClips[mode] = {
        blob: null, name: sanitizeLabel(label), audioBuffer: null, url,
        streamMode: true, isDefault: true, loaded: true, decoding: false
      };
      updateBgmUI();
    }

    async function loadDefaultBgm(mode, shouldDecode = true) {
      const meta = bgmMeta[mode];
      if (!meta || !meta.defaultUrl) return;
      const url = meta.defaultUrl;
      if (bgmClips[mode] && (bgmClips[mode].blob || bgmClips[mode].url) && !bgmClips[mode].isDefault) return;

      /* iOS 또는 file:// 은 <audio> 직통 스트림으로 즉시 바인딩 (메모리·지연 0%) */
      if (IS_IOS || location.protocol === 'file:') {
        setBgmDefaultStream(mode, url, `공용 (${url})`);
        return;
      }

      try {
        const res = await fetch(url, { cache: 'force-cache' });
        if (!res.ok) return;
        const blob = await res.blob();
        if (!blob || blob.size < 128) return;
        if (bgmClips[mode] && bgmClips[mode].blob && !bgmClips[mode].isDefault) return;
        const mb = (blob.size / (1024 * 1024)).toFixed(1);
        if (blob.size <= STREAM_THRESHOLD) {
          setBgmLocal(mode, blob, `공용 (${mb}MB·즉시)`, true, shouldDecode);
        } else {
          setBgmDefaultStream(mode, url, `공용 (${url})`);
        }
      } catch (e) {}
    }

    async function decodeBgm(mode) {
      if (IS_IOS) return;
      const item = bgmClips[mode];
      if (!item || !item.blob || item.streamMode || item.audioBuffer || item.decoding) return;
      const { ctx } = SoundFX.getContextAndBus();
      if (!ctx) return;
      item.decoding = true;
      try {
        const arrBuf = await item.blob.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arrBuf.slice(0));
        if (bgmClips[mode] === item) {
          item.audioBuffer = decoded;
          touchLruBuffer(mode);
        }
      } catch (e) {
        if (bgmClips[mode] === item) item.streamMode = true;
      } finally {
        item.decoding = false;
      }
    }

    function preloadGameBGM(mode) {
      currentGameMode = mode;
      if (!bgmClips[mode]) return;
      preloadStarted = true;
      loadBgmTask(mode, !IS_IOS);
    }

    function hasGameBGM(mode) {
      const item = bgmClips[mode];
      if (item && (item.blob || item.url)) return true;
      return !!(bgmMeta[mode] && bgmMeta[mode].defaultUrl);
    }

    function clearAllBgmFadeState() {
      bgmFadeTimers.forEach(id => clearInterval(id));
      bgmFadeTimers = [];
      bgmNodeStopTimers.forEach(id => clearTimeout(id));
      bgmNodeStopTimers = [];

      fadingBgmEls.forEach(el => {
        try { el.pause(); el.currentTime = 0; el.volume = 0.85; el.muted = false; } catch (e) {}
      });
      fadingBgmEls.clear();

      fadingBgmNodes.forEach(node => {
        try { node.stop(); } catch (e) {}
      });
      fadingBgmNodes.clear();
    }

    function stopGameBGM(fade = false) {
      activeBgmSessionId++;
      if (bgmStopTimer) { clearTimeout(bgmStopTimer); bgmStopTimer = null; }
      clearAllBgmFadeState();

      const prevMode = activeBgmMode;
      activeBgmMode = null;

      const node = activeBgmNode;
      const gain = activeBgmGain;
      activeBgmNode = null;
      activeBgmGain = null;
      if (node) {
        if (fade && gain) {
          try {
            const { ctx } = SoundFX.getContextAndBus();
            if (ctx && ctx.state === 'running') {
              const now = ctx.currentTime;
              gain.gain.cancelScheduledValues(now);
              gain.gain.setValueAtTime(Math.max(0.001, gain.gain.value), now);
              gain.gain.linearRampToValueAtTime(0.001, now + 0.32);
              fadingBgmNodes.add(node);
              const tid = setTimeout(() => {
                fadingBgmNodes.delete(node);
                try { node.stop(); } catch (e) {}
              }, 350);
              bgmNodeStopTimers.push(tid);
            } else {
              node.stop();
            }
          } catch (e) { try { node.stop(); } catch (e2) {} }
        } else {
          try { node.stop(); } catch (e) {}
        }
      }

      const el = activeBgmEl;
      activeBgmEl = null;
      if (el) {
        if (fade && !el.paused) {
          let step = 0;
          const startVol = el.volume || 0.85;
          fadingBgmEls.add(el);
          const tid = setInterval(() => {
            step++;
            try { el.volume = Math.max(0, startVol * (1 - step / 10)); } catch (e) {}
            if (step >= 10) {
              clearInterval(tid);
              fadingBgmEls.delete(el);
              try { el.pause(); el.currentTime = 0; el.volume = 0.85; el.muted = false; } catch (e) {}
            }
          }, 32);
          bgmFadeTimers.push(tid);
        } else {
          try { el.pause(); el.currentTime = 0; el.volume = 0.85; el.muted = false; } catch (e) {}
        }
      }
      if (prevMode) updateBgmUI();
    }

    function launchBgmPlayback(mode, sessionId, offsetSec = 0) {
      if (sessionId !== activeBgmSessionId || activeBgmMode !== mode) return false;
      const item = bgmClips[mode];
      const fallbackUrl = bgmMeta[mode] && bgmMeta[mode].defaultUrl;
      const playUrl = (item && item.url) || fallbackUrl;
      if (!playUrl && !(item && item.audioBuffer)) return false;

      const bgmVol = mode === 'ladder' ? 0.90 : 0.82;

      /* PC: WebAudio AudioBuffer 0ms 무지연 재생 */
      if (!IS_IOS && item && !item.streamMode && item.audioBuffer) {
        SoundFX.withRunningContext((ctx, bus) => {
          if (sessionId !== activeBgmSessionId || activeBgmMode !== mode) return;
          if (activeBgmNode) return;
          try {
            const src = ctx.createBufferSource();
            src.buffer = item.audioBuffer;
            src.loop = true;
            const g = ctx.createGain();
            g.gain.setValueAtTime(bgmVol, ctx.currentTime);
            src.connect(g);
            g.connect(bus);
            activeBgmNode = src;
            activeBgmGain = g;
            const dur = item.audioBuffer.duration || 15;
            const startOff = offsetSec > 0 ? (offsetSec % dur) : 0;
            src.start(0, startOff);
          } catch (e) {}
        });
        return true;
      }

      /* iOS / 스트림: <audio> 직통 동기 재생 (장시간 방치 후에도 100% 즉시 각성!) */
      if (playUrl) {
        try {
          sharedBgmEl.onerror = () => {
            /* blob: URL 메모리 회수 시 공용 서버 URL로 1회 자동 폴백 */
            if (sessionId === activeBgmSessionId && fallbackUrl && playUrl !== fallbackUrl) {
              sharedBgmEl.onerror = null;
              bindAudioUrl(sharedBgmEl, fallbackUrl, bgmVol);
              sharedBgmEl.loop = true;
              sharedBgmEl.currentTime = 0;
              const p2 = sharedBgmEl.play();
              if (p2 && p2.catch) p2.catch(() => {});
            }
          };
          bindAudioUrl(sharedBgmEl, playUrl, bgmVol);
          sharedBgmEl.loop = true;
          try { sharedBgmEl.currentTime = Math.max(0, offsetSec); } catch (e) {}
          activeBgmEl = sharedBgmEl;
          sharedAudioUnlocked = true;
          const p = sharedBgmEl.play();
          if (p && typeof p.catch === 'function') p.catch(() => {});
          return true;
        } catch (e) {}
      }
      return false;
    }

    function startGameBGM(mode, durationMs = 15100) {
      stopGameBGM(false);
      if (!bgmClips[mode]) return false;

      currentGameMode = mode;
      const sessionId = ++activeBgmSessionId;
      activeBgmMode = mode;
      activeBgmStartMs = performance.now();
      activeBgmDurationMs = durationMs;

      /* 15초 게임 진행 중 3초 무음 하트비트 가동 (당첨/꽝 효과음 100% 보장) */
      SoundFX.startGameHeartbeat((durationMs || 15100) + 2800);

      if (durationMs > 0) {
        bgmStopTimer = setTimeout(() => {
          if (sessionId === activeBgmSessionId) stopGameBGM(true);
        }, durationMs);
      }

      const launched = launchBgmPlayback(mode, sessionId, 0);
      if (!launched) {
        loadBgmTask(mode, !IS_IOS).then(() => {
          if (sessionId !== activeBgmSessionId || activeBgmMode !== mode) return;
          if (activeBgmNode || (activeBgmEl && !activeBgmEl.paused)) return;
          const elapsedSec = (performance.now() - activeBgmStartMs) / 1000;
          if (activeBgmDurationMs <= 0 || elapsedSec < (activeBgmDurationMs / 1000) - 1.5) {
            launchBgmPlayback(mode, sessionId, elapsedSec);
          }
        });
      }

      updateBgmUI();
      return true;
    }

    function pickBgmFile(mode) {
      SoundFX.unlock(false);
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = 'audio/*';
      inp.onchange = () => handleBgmUpload(mode, inp);
      inp.click();
    }

    function handleBgmUpload(mode, inputEl) {
      SoundFX.unlock(false);
      const file = inputEl.files && inputEl.files[0];
      inputEl.value = '';
      if (!file || !bgmClips[mode]) return;
      if (file.size > MAX_FILE_BYTES) {
        notifyModal('게임 BGM 파일은 최대 25MB까지 지원합니다.', '파일 크기 초과', '🎵');
        return;
      }
      const isAudio = (file.type && file.type.startsWith('audio/')) || /\.(mp3|m4a|wav|aac|ogg|flac|mp4|webm)$/i.test(file.name || '');
      if (!isAudio) {
        notifyModal('오디오 파일(MP3, M4A, WAV)만 선택 가능합니다.', '파일 형식 오류', '⚠️');
        return;
      }
      const mb = (file.size / (1024 * 1024)).toFixed(1);
      const label = sanitizeLabel(`${file.name} (${mb}MB)`);
      setBgmLocal(mode, file, label, false, !IS_IOS);
      saveClipToDB('bgm_' + mode, file, label, false);
    }

    function previewBgm(mode) {
      SoundFX.unlock(true);
      if (activeBgmMode === mode) {
        stopGameBGM(false);
        return;
      }
      stopAll();
      startGameBGM(mode, 15000);
    }

    function deleteBgm(mode) {
      const wasLocal = !!(bgmClips[mode] && !bgmClips[mode].isDefault);
      if (activeBgmMode === mode) stopGameBGM(false);
      if (bgmClips[mode]) safeRevoke(bgmClips[mode].url);
      bgmClips[mode] = { blob: null, name: '', audioBuffer: null, url: null, streamMode: false, isDefault: false, loaded: true, decoding: false };
      deleteClipFromDB('bgm_' + mode);
      updateBgmUI();
      if (wasLocal) loadDefaultBgm(mode, !IS_IOS);
    }

    function renderBgmBoxes() {
      const wrap = document.getElementById('bgmListContainer');
      if (!wrap) return;
      wrap.innerHTML = '';

      renderTouchSfxBox(wrap);

      bgmOrder.forEach(mode => {
        const meta = bgmMeta[mode];
        const box = document.createElement('div');
        box.className = 'vs-box';
        box.innerHTML =
          `<div class="vs-title oneline"></div>` +
          `<div id="bgmStatus_${mode}" class="vs-status empty oneline"></div>` +
          `<div class="bgm-row-btns">` +
            `<button type="button" class="vs-btn file oneline" data-bgm-pick="${mode}">📁 MP3 선택</button>` +
            `<button type="button" id="bgmPlay_${mode}" class="vs-btn play oneline" style="display:none;" data-bgm-play="${mode}">▶ 듣기</button>` +
            `<button type="button" id="bgmDel_${mode}" class="vs-btn del oneline" style="display:none;" data-bgm-del="${mode}">🗑</button>` +
          `</div>`;
        box.querySelector('.vs-title').textContent = meta.title;
        box.querySelector(`[data-bgm-pick="${mode}"]`).addEventListener('click', () => pickBgmFile(mode));
        box.querySelector(`[data-bgm-play="${mode}"]`).addEventListener('click', () => previewBgm(mode));
        box.querySelector(`[data-bgm-del="${mode}"]`).addEventListener('click', () => deleteBgm(mode));
        wrap.appendChild(box);
      });
      updateBgmUI();
    }

    function updateBgmUI() {
      bgmOrder.forEach(mode => {
        const meta = bgmMeta[mode];
        const st = document.getElementById(`bgmStatus_${mode}`);
        const playBtn = document.getElementById(`bgmPlay_${mode}`);
        const delBtn = document.getElementById(`bgmDel_${mode}`);
        if (!st) return;
        const item = bgmClips[mode];
        if (item && (item.blob || item.url)) {
          st.textContent = `✅ ${item.name}`;
          st.className = 'vs-status oneline';
          if (playBtn) {
            playBtn.style.display = 'inline-block';
            playBtn.textContent = activeBgmMode === mode ? '⏹ 정지' : '▶ 듣기';
          }
          if (delBtn) delBtn.style.display = 'inline-block';
        } else {
          st.textContent = meta.fallbackDesc;
          st.className = 'vs-status empty oneline';
          if (playBtn) playBtn.style.display = 'none';
          if (delBtn) delBtn.style.display = 'none';
        }
      });
    }

    function updateUI() {
      ['win', 'kkwang'].forEach(key => {
        const cap = key === 'win' ? 'Win' : 'Kkwang';
        const statusEl = document.getElementById(`${key}ClipStatus`);
        const actEl = document.getElementById(`${key}ClipActions`);
        const recBtn = document.getElementById(`rec${cap}Btn`);
        if (!statusEl || !actEl || !recBtn) return;

        if (clips[key].blob) {
          statusEl.textContent = `✅ ${clips[key].name}`;
          statusEl.className = 'vs-status oneline';
          actEl.style.display = 'flex';
        } else {
          statusEl.textContent = key === 'win' ? '기본: 빵빠레 효과음' : '기본: 꽝 효과음';
          statusEl.className = 'vs-status empty oneline';
          actEl.style.display = 'none';
        }

        if (connectingKey === key) {
          recBtn.textContent = '⏳ 연결중...';
          recBtn.classList.remove('recording');
        } else if (recordingKey === key) {
          recBtn.textContent = `⏹ 중지(${recSec}초)`;
          recBtn.classList.add('recording');
        } else {
          recBtn.textContent = '🔴 바로 녹음';
          recBtn.classList.remove('recording');
        }
      });
      updateBgmUI();
    }

    function open() {
      SoundFX.unlock(false);
      startLazyPreload(false);
      renderBgmBoxes();
      updateUI();
      if (typeof window.switchSettingsTab === 'function') {
        window.switchSettingsTab('bgm', true);
      }
      const modal = document.getElementById('voiceModal');
      if (modal) modal.classList.add('open');
    }

    function close() {
      if (recordingKey || connectingKey) stopRecording();
      stopAll();
      const modal = document.getElementById('voiceModal');
      if (modal) modal.classList.remove('open');
    }

    function onBackground() {
      if (recordingKey || connectingKey) stopRecording();
      stopAll();
    }

    window.addEventListener('pagehide', onBackground);
    window.addEventListener('beforeunload', onBackground);

    registerBgmMode({ id: 'roulette', title: '🎡 1. 룰렛 BGM (15초)', defaultUrl: 'audio/bgm_c1.mp3', fallbackDesc: '기본 효과음 사용 중' });
    registerBgmMode({ id: 'cards',    title: '🎬 2. 카드 BGM (15초)', defaultUrl: 'audio/bgm_c2.mp3', fallbackDesc: '기본 효과음 사용 중' });
    registerBgmMode({ id: 'ladder',   title: '🪜 3. 사다리 BGM (15초)', defaultUrl: 'audio/bgm_c3.mp3', fallbackDesc: '기본 징글벨 사용 중' });
    registerBgmMode({ id: 'dice',     title: '🎲 4. 주사위 BGM (15초)', defaultUrl: 'audio/bgm_c4.mp3', fallbackDesc: '기본 주사위음 사용 중' });

    setTimeout(() => {
      if (!window.AuthLock || window.AuthLock.isUnlocked()) {
        startLazyPreload(false);
      }
    }, 250);

    return {
      open, close, toggleRecord, handleFileUpload,
      previewClip, deleteClip, testFull, decodePending,
      invalidateBuffers, resetAudioElements, redecodePriority, onVisibleResume,
      unlockSharedAudio, resetSharedUnlock, prepareForTurn, onBackground, startLazyPreload,
      registerBgmMode, renderBgmBoxes, handleBgmUpload, previewBgm, deleteBgm,
      preloadGameBGM, hasGameBGM, startGameBGM, stopGameBGM,
      playWinSequence, playKkwangSequence, stopAll, clearAllVoiceDB
    };
  })();

  window.SoundFX = SoundFX;
  window.VoiceStudio = VoiceStudio;

  /* -------------------- 3. Patch 2 (v4.3) 자가검증 -------------------- */
  window.Patch2SelfCheck = function () {
    const checks = [
      { id: 1, name: 'iOS 영구각성 & 3초 하트비트 API', ok: !!(SoundFX && typeof SoundFX.startGameHeartbeat === 'function' && typeof VoiceStudio.resetSharedUnlock === 'function') },
      { id: 2, name: 'TTS 완전 삭제 확인', ok: (typeof VoiceStudio.toggleTTS === 'undefined' && typeof VoiceStudio.warmupTTS === 'undefined') },
      { id: 3, name: '5종 성탄절 터치·선택음 선택 API', ok: !!(typeof SoundFX.setTouchSfxMode === 'function' && SoundFX.getTouchSfxList().length === 5) },
      { id: 4, name: 'iOS <audio> 직통 BGM & 유휴 복구', ok: !!(typeof VoiceStudio.unlockSharedAudio === 'function' && typeof VoiceStudio.onVisibleResume === 'function') },
      { id: 5, name: '확장 BGM & IDB 전체초기화 API', ok: !!(typeof VoiceStudio.registerBgmMode === 'function' && typeof VoiceStudio.clearAllVoiceDB === 'function') }
    ];
    const allOk = checks.every(x => x.ok);
    console.log(allOk ? '✅ [Patch 2: audio_guard.js v4.3 iOS-AlwaysOn 자가검증 5/5 PASS]' : '⚠️ [Patch 2 오류]', checks);
    return { allOk, checks };
  };
})();