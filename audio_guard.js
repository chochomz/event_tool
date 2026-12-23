/* ==========================================================================
   26년도 성탄절 가족 나눔 이벤트 - Patch 2: audio_guard.js (v2.0)
   - SoundFX (WebAudio + AudioGuard 자동복구 + 주사위/룰렛/카드/빵빠레)
   - VoiceStudio (무음버그 4대 원인 해결 + 확장형 15초 BGM + AppDialog 연동)
   ========================================================================== */
(function () {
  'use strict';

  function notifyModal(msg, title = '알림', emoji = '🔊') {
    if (window.AppDialog && typeof window.AppDialog.alert === 'function') {
      return window.AppDialog.alert(msg, title, emoji);
    }
    console.warn('[AppDialog 미로드]', title, msg);
    return Promise.resolve();
  }

  /* ========================================================================
     1. SoundFX + AudioGuard (suspended / interrupted 자동 복구)
     ======================================================================== */
  const SoundFX = (() => {
    let ctx = null;
    let masterBus = null;
    let ttsUnlocked = false;
    let stopLadderHook = () => {};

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
      ctx = c;
      return ctx;
    }

    function ensureContext() {
      if (!ctx || ctx.state === 'closed') {
        createContext();
      }
      if (ctx && ctx.state !== 'running') {
        try {
          const p = ctx.resume();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } catch (e) {}
      }
      return ctx;
    }

    async function recoverAudio() {
      try {
        if (window.VoiceStudio) window.VoiceStudio.stopAll(false);
        if (ctx && ctx.state !== 'closed') {
          try { await ctx.close(); } catch (e) {}
        }
        ctx = null;
        masterBus = null;
        createContext();
        if (ctx && ctx.state !== 'running') {
          try { await ctx.resume(); } catch (e) {}
        }
        if (window.VoiceStudio) {
          window.VoiceStudio.resetAudioElements();
          window.VoiceStudio.invalidateBuffers();
          window.VoiceStudio.decodePending();
        }
        playTick(1.25, 0.45);
        return true;
      } catch (e) {
        return false;
      }
    }

    function getContextAndBus() {
      const c = ensureContext();
      return { ctx: c, bus: masterBus };
    }

    function unlock() {
      const c = ensureContext();
      if (c) {
        try {
          const buf = c.createBuffer(1, 1, 22050);
          const src = c.createBufferSource();
          src.buffer = buf;
          src.connect(c.destination);
          src.start(0);
        } catch (e) {}
      }
      if (!ttsUnlocked && window.VoiceStudio && typeof window.VoiceStudio.warmupTTS === 'function') {
        window.VoiceStudio.warmupTTS();
        ttsUnlocked = true;
      }
      if (window.VoiceStudio) window.VoiceStudio.decodePending();
    }

    document.addEventListener('touchstart', unlock, { once: true, passive: true });
    document.addEventListener('mousedown', unlock, { once: true, passive: true });

    function playTick(pitchMul = 1, volume = 0.52) {
      const c = ensureContext();
      if (!c || !masterBus) return;
      const now = c.currentTime;

      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(980 * pitchMul, now);
      osc.frequency.exponentialRampToValueAtTime(190 * pitchMul, now + 0.042);

      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.048);

      osc.connect(gain);
      gain.connect(masterBus);
      osc.start(now);
      osc.stop(now + 0.052);

      const nLen = Math.floor(c.sampleRate * 0.018);
      const nBuf = c.createBuffer(1, nLen, c.sampleRate);
      const data = nBuf.getChannelData(0);
      for (let i = 0; i < nLen; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / nLen);

      const noise = c.createBufferSource();
      noise.buffer = nBuf;
      const filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1900 * pitchMul;
      const nGain = c.createGain();
      nGain.gain.setValueAtTime(volume * 0.8, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.018);

      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(masterBus);
      noise.start(now);
    }

    function playCardStop(remaining) {
      const c = ensureContext();
      if (!c || !masterBus) return;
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
        g.connect(masterBus);
        osc.start(now);
        osc.stop(now + 0.34);
        playTick(1.25, 0.58);
      } else {
        playTick(0.88 + Math.random() * 0.28, 0.42);
      }
    }

    function playDiceBounce(intensity = 0.7) {
      const c = ensureContext();
      if (!c || !masterBus) return;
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
      const c = ensureContext();
      if (!c || !masterBus) return;
      const now = c.currentTime;
      const osc = c.createOscillator();
      const g = c.createGain();
      osc.type = isKkwang ? 'sawtooth' : 'sine';
      osc.frequency.setValueAtTime(isKkwang ? 320 : 660, now);
      osc.frequency.exponentialRampToValueAtTime(isKkwang ? 180 : 990, now + 0.14);
      g.gain.setValueAtTime(0.42, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(g);
      g.connect(masterBus);
      osc.start(now);
      osc.stop(now + 0.19);
    }

    function playBrassNote(c, freq, startT, dur, vol = 0.24) {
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
      g.connect(masterBus);

      osc1.start(startT);
      osc2.start(startT);
      oscSub.start(startT);
      osc1.stop(startT + dur + 0.06);
      osc2.stop(startT + dur + 0.06);
      oscSub.stop(startT + dur + 0.06);
    }

    function playWinApplause() {
      const c = ensureContext();
      if (!c || !masterBus) return;
      const now = c.currentTime;

      playBrassNote(c, 392.00, now + 0.00, 0.14, 0.28);
      playBrassNote(c, 523.25, now + 0.14, 0.16, 0.30);
      playBrassNote(c, 329.63, now + 0.14, 0.16, 0.20);
      playBrassNote(c, 659.25, now + 0.30, 0.16, 0.32);
      playBrassNote(c, 392.00, now + 0.30, 0.16, 0.22);
      playBrassNote(c, 783.99, now + 0.46, 0.18, 0.34);
      playBrassNote(c, 523.25, now + 0.46, 0.18, 0.24);

      const finaleT = now + 0.64;
      playBrassNote(c, 1046.50, finaleT, 1.95, 0.34);
      playBrassNote(c, 783.99,  finaleT, 1.90, 0.28);
      playBrassNote(c, 659.25,  finaleT, 1.85, 0.24);
      playBrassNote(c, 523.25,  finaleT, 1.85, 0.26);
      playBrassNote(c, 261.63,  finaleT, 1.80, 0.30);

      [0.14, 0.64].forEach((offset, idx) => {
        const boom = c.createOscillator();
        const bg = c.createGain();
        boom.type = 'sine';
        boom.frequency.setValueAtTime(idx === 1 ? 140 : 120, now + offset);
        boom.frequency.exponentialRampToValueAtTime(42, now + offset + 0.42);
        bg.gain.setValueAtTime(idx === 1 ? 0.95 : 0.65, now + offset);
        bg.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.48);
        boom.connect(bg);
        bg.connect(masterBus);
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
      cymG.connect(masterBus);
      cymSrc.start(finaleT);

      [1046.5, 1318.5, 1568.0, 2093.0].forEach((f, idx) => {
        const bell = c.createOscillator();
        const bg = c.createGain();
        bell.type = 'sine';
        bell.frequency.setValueAtTime(f, finaleT + idx * 0.08);
        bg.gain.setValueAtTime(0.22, finaleT + idx * 0.08);
        bg.gain.exponentialRampToValueAtTime(0.001, finaleT + idx * 0.08 + 0.9);
        bell.connect(bg);
        bg.connect(masterBus);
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
        cg.connect(masterBus);
        src.start(now + delay);
      }
    }

    function playKkwangSound() {
      const c = ensureContext();
      if (!c || !masterBus) return;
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
        g.connect(masterBus);
        osc.start(now + n.t);
        osc2.start(now + n.t);
        osc.stop(now + n.t + n.d + 0.06);
        osc2.stop(now + n.t + n.d + 0.06);
      });
    }

    return {
      unlock, ensureContext, recoverAudio, getContextAndBus,
      playTick, playCardStop, playDiceBounce, playDiceLand,
      playWinApplause, playKkwangSound,
      get stopLadderMusic() { return stopLadderHook; },
      set stopLadderMusic(fn) { if (typeof fn === 'function') stopLadderHook = fn; }
    };
  })();

  /* ========================================================================
     2. VoiceStudio v5.0 (무음버그 4대 원인 제거 + 확장형 BGM 레지스트리)
     ======================================================================== */
  const VoiceStudio = (() => {
    const TTS_KEY = 'xmas2026_tts_enabled';
    const DB_NAME = 'xmas2026_voice_db';
    const STORE_NAME = 'clips';
    const MAX_FILE_BYTES = 25 * 1024 * 1024;
    const STREAM_THRESHOLD = 2.5 * 1024 * 1024;

    let ttsEnabled = localStorage.getItem(TTS_KEY) !== 'false';
    let cachedKoVoice = null;
    let activeUtterance = null;
    let keepAliveTimer = null;
    let dbLoaded = false;

    const clips = {
      win:    { blob: null, name: '', audioBuffer: null, url: null, streamMode: false, isRecording: false },
      kkwang: { blob: null, name: '', audioBuffer: null, url: null, streamMode: false, isRecording: false }
    };
    const streamEls = { win: createStreamAudio(), kkwang: createStreamAudio() };

    const bgmOrder = [];
    const bgmMeta = {};
    const bgmClips = {};
    const bgmEls = {};

    let activeSourceNode = null;
    let activeStreamEl = null;
    let voiceTimers = [];

    let activeBgmNode = null;
    let activeBgmGain = null;
    let activeBgmEl = null;
    let activeBgmMode = null;
    let bgmStopTimer = null;
    let bgmFadeTimers = [];

    let mediaRecorder = null;
    let recStream = null;
    let recChunks = [];
    let recordingKey = null;
    let connectingKey = null;
    let recTimerId = null;
    let recSec = 0;

    function createStreamAudio() {
      const a = new Audio();
      a.preload = 'auto';
      a.playsInline = true;
      a.setAttribute('playsinline', '');
      return a;
    }

    function safeRevoke(url) {
      if (url && typeof url === 'string' && url.startsWith('blob:')) {
        try { URL.revokeObjectURL(url); } catch (e) {}
      }
    }

    function registerBgmMode({ id, title, defaultUrl, fallbackDesc = '기본 효과음 사용 중' }) {
      if (!id || bgmMeta[id]) return;
      bgmOrder.push(id);
      bgmMeta[id] = { id, title, defaultUrl: defaultUrl || '', fallbackDesc };
      bgmClips[id] = { blob: null, name: '', audioBuffer: null, url: null, streamMode: false, isDefault: false };
      bgmEls[id] = createStreamAudio();
      if (dbLoaded) loadSingleBgmFromDB(id);
      renderBgmBoxes();
    }

    function pickKoreanVoice() {
      if (!('speechSynthesis' in window)) return null;
      const list = window.speechSynthesis.getVoices() || [];
      if (!list.length) return cachedKoVoice;
      const exact = list.find(v => v.lang && v.lang.toLowerCase().replace('_', '-') === 'ko-kr' && /yuna|sora|google|korean|한국/i.test(v.name || ''));
      const byLang = exact || list.find(v => v.lang && v.lang.toLowerCase().startsWith('ko'));
      const byName = byLang || list.find(v => /korean|한국|yuna|sora/i.test(v.name || ''));
      if (byName) cachedKoVoice = byName;
      return cachedKoVoice;
    }

    if ('speechSynthesis' in window) {
      pickKoreanVoice();
      try {
        window.speechSynthesis.addEventListener('voiceschanged', () => { pickKoreanVoice(); updateTTSDiag(); });
      } catch (e) {
        window.speechSynthesis.onvoiceschanged = () => { pickKoreanVoice(); updateTTSDiag(); };
      }
    }

    function openDB() {
      return new Promise((resolve, reject) => {
        if (!window.indexedDB) return reject(new Error('No IndexedDB'));
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = e => {
          const db = e.target.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME);
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    }

    async function saveClipToDB(key, blob, name, isRecording) {
      try {
        const db = await openDB();
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.onerror = () => {
          if (tx.error && tx.error.name === 'QuotaExceededError') {
            notifyModal('기기 저장 공간이 부족합니다.\n현재 화면에서는 정상 재생됩니다.', '저장 공간 안내', '💾');
          }
        };
        tx.objectStore(STORE_NAME).put({ blob, name, isRecording: !!isRecording }, key);
      } catch (e) {}
    }

    async function deleteClipFromDB(key) {
      try {
        const db = await openDB();
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(key);
      } catch (e) {}
    }

    async function clearAllVoiceDB() {
      stopAll(false);
      ['win', 'kkwang'].forEach(k => {
        safeRevoke(clips[k].url);
        clips[k] = { blob: null, name: '', audioBuffer: null, url: null, streamMode: false, isRecording: false };
      });
      bgmOrder.forEach(m => {
        safeRevoke(bgmClips[m].url);
        bgmClips[m] = { blob: null, name: '', audioBuffer: null, url: null, streamMode: false, isDefault: false };
      });
      try {
        const db = await openDB();
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).clear();
      } catch (e) {}
      updateUI();
    }

    async function loadSingleBgmFromDB(mode) {
      try {
        const db = await openDB();
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get('bgm_' + mode);
        req.onsuccess = () => {
          const item = req.result;
          if (item && item.blob) {
            setBgmLocal(mode, item.blob, item.name || '저장된 15초 BGM', false);
          } else {
            loadDefaultBgm(mode);
          }
        };
        req.onerror = () => loadDefaultBgm(mode);
      } catch (e) {
        loadDefaultBgm(mode);
      }
    }

    async function loadAllFromDB() {
      dbLoaded = true;
      try {
        const db = await openDB();
        ['win', 'kkwang'].forEach(key => {
          const tx = db.transaction(STORE_NAME, 'readonly');
          const req = tx.objectStore(STORE_NAME).get(key);
          req.onsuccess = () => {
            const item = req.result;
            if (item && item.blob) setClipLocal(key, item.blob, item.name || '저장된 음성', !!item.isRecording);
          };
        });
        bgmOrder.forEach(m => loadSingleBgmFromDB(m));
      } catch (e) {
        bgmOrder.forEach(m => loadDefaultBgm(m));
      }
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
      clips[key] = { blob, name, audioBuffer: null, url, streamMode, isRecording: !!isRecording };
      try {
        streamEls[key].pause();
        streamEls[key].muted = false;
        streamEls[key].volume = 1.0;
        streamEls[key].src = url;
        streamEls[key].load();
      } catch (e) {}
      if (!streamMode) decodeClip(key);
      updateUI();
    }

    async function decodeClip(key) {
      const item = clips[key];
      if (!item || !item.blob || item.streamMode || item.audioBuffer) return;
      const { ctx } = SoundFX.getContextAndBus();
      if (!ctx) return;
      try {
        const arrBuf = await item.blob.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arrBuf.slice(0));
        item.audioBuffer = item.isRecording ? trimLeadingSilence(ctx, decoded) : decoded;
      } catch (e) {
        item.streamMode = true;
      }
    }

    function invalidateBuffers() {
      ['win', 'kkwang'].forEach(k => { if (clips[k]) clips[k].audioBuffer = null; });
      bgmOrder.forEach(m => { if (bgmClips[m]) bgmClips[m].audioBuffer = null; });
    }

    function resetAudioElements() {
      ['win', 'kkwang'].forEach(k => {
        const el = streamEls[k];
        if (!el) return;
        try { el.pause(); el.currentTime = 0; el.muted = false; el.volume = 1.0; } catch (e) {}
      });
      bgmOrder.forEach(m => {
        const el = bgmEls[m];
        if (!el) return;
        try { el.pause(); el.currentTime = 0; el.muted = false; el.volume = 0.85; } catch (e) {}
      });
    }

    function decodePending() {
      decodeClip('win');
      decodeClip('kkwang');
      bgmOrder.forEach(m => decodeBgm(m));
    }

    function stopKeepAlive() {
      if (keepAliveTimer) { clearInterval(keepAliveTimer); keepAliveTimer = null; }
    }

    function startKeepAlive() {
      stopKeepAlive();
      if (!ttsEnabled || !('speechSynthesis' in window)) return;
      keepAliveTimer = setInterval(() => {
        try {
          const s = window.speechSynthesis;
          if (s && s.paused) s.resume();
        } catch (e) {}
      }, 4200);
    }

    function warmupTTS() {
      if (!('speechSynthesis' in window)) return;
      try {
        const synth = window.speechSynthesis;
        pickKoreanVoice();
        if (synth.paused) synth.resume();
        if (!synth.speaking && !synth.pending) {
          const u = new SpeechSynthesisUtterance(' ');
          u.lang = 'ko-KR';
          u.volume = 0.01;
          u.rate = 10;
          synth.speak(u);
        }
      } catch (e) {}
    }

    function primeElements(keys) {
      keys.forEach(key => {
        const item = clips[key];
        const el = streamEls[key];
        if (item && item.blob && el && el.src) {
          try {
            el.muted = true;
            el.currentTime = 0;
            const p = el.play();
            if (p && typeof p.then === 'function') {
              p.then(() => { el.pause(); el.currentTime = 0; el.muted = false; el.volume = 1.0; })
               .catch(() => { el.muted = false; el.volume = 1.0; });
            } else {
              el.pause(); el.currentTime = 0; el.muted = false; el.volume = 1.0;
            }
          } catch (e) { el.muted = false; el.volume = 1.0; }
        }
      });
    }

    function prepareForTurn() {
      SoundFX.ensureContext();
      warmupTTS();
      startKeepAlive();
      primeElements(['win', 'kkwang']);
    }

    /* 핵심 수정: 탭전환 등에서는 말하고 있을 때만 TTS cancel (데드락 방지) */
    function stopAll(forceCancelTTS = false) {
      stopGameBGM(false);
      stopKeepAlive();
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
      if ('speechSynthesis' in window) {
        try {
          const synth = window.speechSynthesis;
          if (forceCancelTTS || synth.speaking || synth.pending) {
            synth.cancel();
          }
        } catch (e) {}
      }
      activeUtterance = null;
    }

    function speakKorean(text) {
      if (!ttsEnabled || !('speechSynthesis' in window)) return;
      try {
        const synth = window.speechSynthesis;
        const wasBusy = synth.speaking || synth.pending;
        if (wasBusy) synth.cancel();

        const run = () => {
          try {
            if (synth.paused) synth.resume();
            const u = new SpeechSynthesisUtterance(text);
            u.lang = 'ko-KR';
            u.rate = 0.98;
            u.pitch = 1.06;
            u.volume = 1.0;
            const v = pickKoreanVoice();
            if (v) u.voice = v;
            activeUtterance = u;
            u.onend = () => { if (activeUtterance === u) activeUtterance = null; };
            u.onerror = () => { if (activeUtterance === u) activeUtterance = null; };
            synth.speak(u);
          } catch (e) {}
        };
        if (wasBusy) {
          voiceTimers.push(setTimeout(run, 90));
        } else {
          run();
        }
      } catch (e) {}
    }

    function playCustomClip(key, onEnded) {
      SoundFX.ensureContext();
      const item = clips[key];
      if (!item || !item.blob) {
        if (onEnded) onEnded();
        return false;
      }
      let done = false;
      const finish = () => { if (!done) { done = true; if (onEnded) onEnded(); } };

      const { ctx, bus } = SoundFX.getContextAndBus();
      if (!item.streamMode && ctx && bus && item.audioBuffer) {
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
          return true;
        } catch (e) {}
      }

      const el = streamEls[key];
      if (el && item.url) {
        try {
          if (el.src !== item.url) el.src = item.url;
          el.pause();
          el.muted = false;
          el.volume = 1.0;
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

    function isResultOpen() {
      const m = document.getElementById('resultModal');
      return !!(m && m.classList.contains('open'));
    }

    function playWinSequence(giftNum, isTest = false) {
      stopAll(false);
      const hasCustom = !!clips.win.blob;
      voiceTimers.push(setTimeout(() => {
        if (hasCustom) {
          playCustomClip('win', () => {
            if (ttsEnabled && (isTest || isResultOpen())) {
              speakKorean(`${giftNum}번 선물 당첨! 축하합니다!`);
            }
          });
        } else if (ttsEnabled) {
          speakKorean(`축하합니다! ${giftNum}번 선물에 당첨되셨습니다! 메리 크리스마스!`);
        }
      }, hasCustom ? 580 : 720));
    }

    function playKkwangSequence(isTest = false) {
      stopAll(false);
      const hasCustom = !!clips.kkwang.blob;
      voiceTimers.push(setTimeout(() => {
        if (hasCustom) {
          playCustomClip('kkwang', () => {
            if (ttsEnabled && (isTest || isResultOpen())) {
              speakKorean('아쉽지만 다음 기회에요!');
            }
          });
        } else if (ttsEnabled) {
          speakKorean('아이쿠! 꽝입니다! 아쉽지만 다음 기회에요!');
        }
      }, hasCustom ? 580 : 680));
    }

    function handleFileUpload(key, inputEl) {
      SoundFX.unlock();
      const file = inputEl.files && inputEl.files[0];
      inputEl.value = '';
      if (!file) return;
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
      const label = `${file.name} (${mb}MB)`;
      setClipLocal(key, file, label, false);
      saveClipToDB(key, file, label, false);
    }

    async function toggleRecord(key) {
      SoundFX.unlock();
      if (connectingKey) return;
      if (recordingKey) {
        const wasSame = (recordingKey === key);
        stopRecording();
        if (wasSame) return;
      }
      stopAll(false);

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        notifyModal('이 환경에서는 녹음이 제한됩니다.\nHTTPS 브라우저 또는 [파일 선택]을 이용해 주세요.', '녹음 미지원', '🎙️');
        return;
      }

      try {
        connectingKey = key;
        updateUI();
        recStream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
        });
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
        cleanupMic();
        updateUI();
        notifyModal('마이크 권한을 허용해 주세요.\n또는 [파일 선택]으로 음원을 넣을 수 있습니다.', '마이크 권한 필요', '🎙️');
      }
    }

    function stopRecording() {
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
      /* 핵심 수정: 녹음 종료 후 iOS 재생 세션 자동 복귀 */
      setTimeout(() => SoundFX.ensureContext(), 180);
    }

    function previewClip(key) {
      SoundFX.unlock();
      stopAll(false);
      playCustomClip(key);
    }

    function deleteClip(key) {
      stopAll(false);
      safeRevoke(clips[key].url);
      try { streamEls[key].pause(); streamEls[key].removeAttribute('src'); } catch (e) {}
      clips[key] = { blob: null, name: '', audioBuffer: null, url: null, streamMode: false, isRecording: false };
      deleteClipFromDB(key);
      updateUI();
    }

    function toggleTTS() {
      SoundFX.unlock();
      ttsEnabled = !ttsEnabled;
      localStorage.setItem(TTS_KEY, String(ttsEnabled));
      updateUI();
      if (ttsEnabled) {
        stopAll(false);
        speakKorean('한국어 자동 음성 안내가 켜졌습니다!');
      } else {
        stopAll(true);
      }
    }

    function testFull(kind) {
      SoundFX.unlock();
      primeElements([kind]);
      warmupTTS();
      stopAll(false);
      if (kind === 'win') {
        SoundFX.playWinApplause();
        playWinSequence(7, true);
      } else {
        SoundFX.playKkwangSound();
        playKkwangSequence(true);
      }
    }

    /* -------------------- 확장형 15초 게임 BGM 엔진 -------------------- */
    function setBgmLocal(mode, blob, name, isDefault = false) {
      if (!bgmClips[mode]) return;
      safeRevoke(bgmClips[mode].url);
      const url = URL.createObjectURL(blob);
      const streamMode = blob.size > STREAM_THRESHOLD;
      bgmClips[mode] = { blob, name, audioBuffer: null, url, streamMode, isDefault: !!isDefault };
      try {
        bgmEls[mode].pause();
        bgmEls[mode].loop = true;
        bgmEls[mode].muted = false;
        bgmEls[mode].volume = 0.85;
        bgmEls[mode].src = url;
        bgmEls[mode].load();
      } catch (e) {}
      if (!streamMode) decodeBgm(mode);
      updateBgmUI();
    }

    function setBgmDefaultStream(mode, url, label) {
      if (!bgmClips[mode]) return;
      if (bgmClips[mode].blob && !bgmClips[mode].isDefault) return;
      safeRevoke(bgmClips[mode].url);
      bgmClips[mode] = { blob: null, name: label, audioBuffer: null, url, streamMode: true, isDefault: true };
      try {
        bgmEls[mode].pause();
        bgmEls[mode].loop = true;
        bgmEls[mode].muted = false;
        bgmEls[mode].volume = 0.85;
        bgmEls[mode].src = url;
        bgmEls[mode].load();
      } catch (e) {}
      updateBgmUI();
    }

    /* 중복 fetch 찌꺼기 제거된 깔끔한 기본 BGM 로더 */
    async function loadDefaultBgm(mode) {
      const meta = bgmMeta[mode];
      if (!meta || !meta.defaultUrl) return;
      const url = meta.defaultUrl;
      if (bgmClips[mode] && (bgmClips[mode].blob || bgmClips[mode].url) && !bgmClips[mode].isDefault) return;

      if (location.protocol === 'file:') {
        const probe = new Audio();
        probe.preload = 'metadata';
        probe.onloadedmetadata = () => setBgmDefaultStream(mode, url, `공용 (${url})`);
        probe.src = url;
        return;
      }

      try {
        let res = await fetch(url, { method: 'HEAD', cache: 'no-cache' });
        let isGet = false;
        if (res.status === 405) {
          res = await fetch(url, { method: 'GET', cache: 'no-cache' });
          isGet = true;
        }
        if (!res.ok) return;
        const cLen = Number(res.headers.get('content-length') || 0);
        if (cLen > 0 && cLen <= STREAM_THRESHOLD) {
          const dataRes = isGet ? res : await fetch(url, { cache: 'force-cache' });
          if (!dataRes.ok) return;
          const blob = await dataRes.blob();
          if (bgmClips[mode] && bgmClips[mode].blob && !bgmClips[mode].isDefault) return;
          const mb = (blob.size / (1024 * 1024)).toFixed(1);
          setBgmLocal(mode, blob, `공용 (${mb}MB·즉시)`, true);
        } else {
          setBgmDefaultStream(mode, url, `공용 (${url})`);
        }
      } catch (e) {}
    }

    async function decodeBgm(mode) {
      const item = bgmClips[mode];
      if (!item || !item.blob || item.streamMode || item.audioBuffer) return;
      const { ctx } = SoundFX.getContextAndBus();
      if (!ctx) return;
      try {
        const arrBuf = await item.blob.arrayBuffer();
        item.audioBuffer = await ctx.decodeAudioData(arrBuf.slice(0));
      } catch (e) {
        item.streamMode = true;
      }
    }

    function preloadGameBGM(mode) {
      const item = bgmClips[mode];
      if (!item || (!item.blob && !item.url)) return;
      if (!item.streamMode && item.blob && !item.audioBuffer) decodeBgm(mode);
      const el = bgmEls[mode];
      if (el && item.url && el.readyState < 2) {
        try { if (!el.src || !el.src.endsWith(item.url)) el.src = item.url; el.load(); } catch (e) {}
      }
    }

    function hasGameBGM(mode) {
      const item = bgmClips[mode];
      return !!(item && (item.blob || item.url));
    }

    function clearAllBgmFadeTimers() {
      bgmFadeTimers.forEach(id => clearInterval(id));
      bgmFadeTimers = [];
    }

    function stopGameBGM(fade = false) {
      if (bgmStopTimer) { clearTimeout(bgmStopTimer); bgmStopTimer = null; }
      clearAllBgmFadeTimers();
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
            if (ctx) {
              const now = ctx.currentTime;
              gain.gain.cancelScheduledValues(now);
              gain.gain.setValueAtTime(Math.max(0.001, gain.gain.value), now);
              gain.gain.linearRampToValueAtTime(0.001, now + 0.35);
              setTimeout(() => { try { node.stop(); } catch (e) {} }, 380);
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
          const tid = setInterval(() => {
            step++;
            try { el.volume = Math.max(0, startVol * (1 - step / 10)); } catch (e) {}
            if (step >= 10) {
              clearInterval(tid);
              try { el.pause(); el.currentTime = 0; el.volume = 0.85; el.muted = false; } catch (e) {}
            }
          }, 34);
          bgmFadeTimers.push(tid);
        } else {
          try { el.pause(); el.currentTime = 0; el.volume = 0.85; el.muted = false; } catch (e) {}
        }
      }
      if (prevMode) updateBgmUI();
    }

    function startGameBGM(mode, durationMs = 15100) {
      SoundFX.ensureContext();
      stopGameBGM(false);
      const item = bgmClips[mode];
      if (!item || (!item.blob && !item.url)) return false;

      const bgmVol = mode === 'ladder' ? 0.90 : 0.82;
      const { ctx, bus } = SoundFX.getContextAndBus();
      let started = false;

      if (!item.streamMode && ctx && bus && item.audioBuffer) {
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
          activeBgmMode = mode;
          src.start(0);
          started = true;
        } catch (e) {}
      }

      if (!started) {
        const el = bgmEls[mode];
        if (el && item.url) {
          try {
            if (el.src !== item.url) el.src = item.url;
            el.loop = true;
            el.muted = false;
            el.volume = bgmVol;
            el.currentTime = 0;
            activeBgmEl = el;
            activeBgmMode = mode;
            const p = el.play();
            if (p && typeof p.catch === 'function') p.catch(() => {});
            started = true;
          } catch (e) {}
        }
      }

      if (started && durationMs > 0) {
        bgmStopTimer = setTimeout(() => stopGameBGM(true), durationMs);
      }
      updateBgmUI();
      return started;
    }

    function pickBgmFile(mode) {
      SoundFX.unlock();
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = 'audio/*';
      inp.onchange = () => handleBgmUpload(mode, inp);
      inp.click();
    }

    function handleBgmUpload(mode, inputEl) {
      SoundFX.unlock();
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
      const label = `${file.name} (${mb}MB)`;
      setBgmLocal(mode, file, label, false);
      saveClipToDB('bgm_' + mode, file, label, false);
    }

    function previewBgm(mode) {
      SoundFX.unlock();
      if (activeBgmMode === mode) {
        stopGameBGM(false);
        return;
      }
      stopAll(false);
      startGameBGM(mode, 15000);
    }

    function deleteBgm(mode) {
      const wasLocal = !!(bgmClips[mode] && !bgmClips[mode].isDefault);
      if (activeBgmMode === mode) stopGameBGM(false);
      if (bgmClips[mode]) safeRevoke(bgmClips[mode].url);
      try { bgmEls[mode].pause(); bgmEls[mode].removeAttribute('src'); } catch (e) {}
      bgmClips[mode] = { blob: null, name: '', audioBuffer: null, url: null, streamMode: false, isDefault: false };
      deleteClipFromDB('bgm_' + mode);
      updateBgmUI();
      if (wasLocal) loadDefaultBgm(mode);
    }

    /* 확장형 BGM 슬롯 동적 렌더링 (1줄 원칙 준수) */
    function renderBgmBoxes() {
      const wrap = document.getElementById('bgmListContainer');
      if (!wrap) return;
      wrap.innerHTML = '';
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

    function updateTTSDiag() {
      const el = document.getElementById('ttsDiagText');
      if (!el) return;
      if (!('speechSynthesis' in window)) {
        el.style.color = '#fca5a5';
        el.textContent = '⚠️ 자동방송 미지원 (Safari/Chrome 권장)';
        return;
      }
      const isInApp = /KAKAOTALK|NAVER|Instagram|FBAN|FBAV|Line/i.test(navigator.userAgent || '');
      const v = pickKoreanVoice();
      if (isInApp) {
        el.style.color = '#fbbf24';
        el.textContent = '⚠️ 인앱 제한 가능 (Safari/Chrome 권장)';
      } else if (v) {
        el.style.color = '#86efac';
        el.textContent = `✅ 한국어 음성 준비됨 (${v.name})`;
      } else {
        el.style.color = '#93c5fd';
        el.textContent = 'ℹ️ 한국어 기본 엔진 대기 중';
      }
    }

    function updateUI() {
      const ttsBtn = document.getElementById('ttsToggleBtn');
      if (ttsBtn) {
        ttsBtn.textContent = ttsEnabled ? 'ON' : 'OFF';
        ttsBtn.className = 'toggle-pill ' + (ttsEnabled ? 'on' : 'off');
      }
      updateTTSDiag();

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
          statusEl.textContent = key === 'win' ? '기본: 빵빠레 + 자동방송' : '기본: 효과음 + 자동방송';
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
      SoundFX.unlock();
      renderBgmBoxes();
      updateUI();
      const modal = document.getElementById('voiceModal');
      if (modal) modal.classList.add('open');
    }

    function close() {
      if (recordingKey) stopRecording();
      stopAll(false);
      const modal = document.getElementById('voiceModal');
      if (modal) modal.classList.remove('open');
    }

    function onBackground() {
      if (recordingKey) stopRecording();
      stopAll(false);
    }

    /* 보안 강화: 페이지 이탈/종료 시 마이크 스트림 강제 해제 */
    window.addEventListener('pagehide', onBackground);
    window.addEventListener('beforeunload', onBackground);

    /* 기본 4개 게임 BGM 자동 등록 */
    registerBgmMode({ id: 'roulette', title: '🎡 1. 룰렛 BGM (15초)', defaultUrl: 'audio/bgm_c1.mp3', fallbackDesc: '기본 효과음 사용 중' });
    registerBgmMode({ id: 'cards',    title: '🎬 2. 카드 BGM (15초)', defaultUrl: 'audio/bgm_c2.mp3', fallbackDesc: '기본 효과음 사용 중' });
    registerBgmMode({ id: 'ladder',   title: '🪜 3. 사다리 BGM (15초)', defaultUrl: 'audio/bgm_c3.mp3', fallbackDesc: '기본 징글벨 사용 중' });
    registerBgmMode({ id: 'dice',     title: '🎲 4. 주사위 BGM (15초)', defaultUrl: 'audio/bgm_c4.mp3', fallbackDesc: '기본 주사위음 사용 중' });

    loadAllFromDB();

    return {
      open, close, toggleTTS, toggleRecord, handleFileUpload,
      previewClip, deleteClip, testFull, decodePending,
      invalidateBuffers, resetAudioElements,
      warmupTTS, prepareForTurn, onBackground,
      registerBgmMode, renderBgmBoxes, handleBgmUpload, previewBgm, deleteBgm,
      preloadGameBGM, hasGameBGM, startGameBGM, stopGameBGM,
      playWinSequence, playKkwangSequence, stopAll, clearAllVoiceDB
    };
  })();

  window.SoundFX = SoundFX;
  window.VoiceStudio = VoiceStudio;

  /* -------------------- 3. Patch 2 자가검증 -------------------- */
  window.Patch2SelfCheck = function () {
    const checks = [
      { id: 1, name: 'SoundFX AudioGuard 복구 API', ok: !!(SoundFX && typeof SoundFX.recoverAudio === 'function' && typeof SoundFX.ensureContext === 'function') },
      { id: 2, name: 'SoundFX 주사위 효과음 내장', ok: !!(typeof SoundFX.playDiceBounce === 'function' && typeof SoundFX.playDiceLand === 'function') },
      { id: 3, name: 'VoiceStudio 확장형 BGM 레지스트리', ok: !!(VoiceStudio && typeof VoiceStudio.registerBgmMode === 'function' && typeof VoiceStudio.renderBgmBoxes === 'function') },
      { id: 4, name: 'VoiceStudio TTS 무음방지 & 테스트 API', ok: !!(typeof VoiceStudio.testFull === 'function' && typeof VoiceStudio.stopAll === 'function') },
      { id: 5, name: 'VoiceStudio IDB 전체초기화 API', ok: !!(typeof VoiceStudio.clearAllVoiceDB === 'function') }
    ];
    const allOk = checks.every(x => x.ok);
    console.log(allOk ? '✅ [Patch 2: audio_guard.js 자가검증 5/5 PASS]' : '⚠️ [Patch 2 오류]', checks);
    return { allOk, checks };
  };
})();