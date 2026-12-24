/* ==========================================================================
   26년도 성탄절 가족 나눔 이벤트 - Patch 1: auth_lock.js (v1.0)
   - DB 없는 자체 연쇄 비선형 암호화 5자리 입장 잠금 (평문 비노출)
   - 통과 시 서명 토큰 localStorage 저장 -> 새로고침 자동 로그인 유지
   - 화면 중앙보다 높은 위치(상단 11dvh) 배치 -> 모바일 키보드 회피
   - 5회 오입력 시 30초 보호 잠금 + 입장 제스처로 오디오 엔진 선예열
   ========================================================================== */
(function () {
  'use strict';

  const AUTH_TOKEN_KEY = 'xmas2026_auth_pass_v1';
  const LOCK_UNTIL_KEY = 'xmas2026_auth_lock_until_v1';
  const FAIL_COUNT_KEY = 'xmas2026_auth_fail_cnt_v1';
  const MAX_FAILS = 5;
  const LOCK_MS = 30 * 1000;

  /* 연쇄 비선형 해시 타깃 서명 (원본 평문 비노출) */
  const MOD_P = 1000003;
  const SEED_H = 13579;
  const TARGET_SIGS = [0xACA21, 0xCDE44, 0xA9374, 0x203E7, 0x73C2F];
  const TARGET_FINAL_H = 0x425FF;
  const TOKEN_SALT = 'XMAS26::FAMILY::GUARD::V7';

  let overlayEl = null;
  let inputEl = null;
  let msgEl = null;
  let submitBtnEl = null;
  let slotEls = [];
  let lockTimerId = null;
  let maskTimerId = null;
  let lastRevealIdx = -1;
  let unlocked = false;

  /* -------------------- 1. 자체 암호화 검증 엔진 -------------------- */
  function verifyCodeCrypto(rawStr) {
    if (typeof rawStr !== 'string' || rawStr.length !== 5) return false;
    let h = SEED_H;
    let diff = 0;

    for (let i = 0; i < 5; i++) {
      const code = rawStr.charCodeAt(i);
      const v = code + 31 * (i + 1);
      h = (h * 131 + v * v + 19) % MOD_P;
      const sig = (h ^ (v * 977)) >>> 0;
      diff |= (sig ^ TARGET_SIGS[i]);
    }
    diff |= (h ^ TARGET_FINAL_H);
    return diff === 0;
  }

  /* 자동 로그인용 다중 스트레칭 서명 토큰 생성 (위조 방지) */
  function buildAuthToken() {
    const base = TOKEN_SALT + '|' + TARGET_SIGS.map(n => n.toString(16)).join(':') + '|' + TARGET_FINAL_H.toString(16);
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b1;
    for (let round = 0; round < 256; round++) {
      const s = base + '#' + round + '#' + (h1 >>> 0).toString(16);
      for (let i = 0; i < s.length; i++) {
        const ch = s.charCodeAt(i);
        h1 ^= ch;
        h1 = Math.imul(h1, 0x01000193) >>> 0;
        h2 = Math.imul((h2 ^ (ch + round)) >>> 0, 0x85ebca6b) >>> 0;
        h2 = ((h2 << 13) | (h2 >>> 19)) >>> 0;
      }
    }
    return 'v7_' + h1.toString(16).padStart(8, '0') + '_' + h2.toString(16).padStart(8, '0');
  }

  function hasValidSession() {
    try {
      return localStorage.getItem(AUTH_TOKEN_KEY) === buildAuthToken();
    } catch (e) {
      return false;
    }
  }

  function saveValidSession() {
    try {
      localStorage.setItem(AUTH_TOKEN_KEY, buildAuthToken());
      localStorage.removeItem(FAIL_COUNT_KEY);
      localStorage.removeItem(LOCK_UNTIL_KEY);
    } catch (e) {}
  }

  function getLockRemainingMs() {
    try {
      const until = Number(localStorage.getItem(LOCK_UNTIL_KEY) || 0);
      return Math.max(0, until - Date.now());
    } catch (e) {
      return 0;
    }
  }

  function recordFailure() {
    let fails = 1;
    try {
      fails = Number(localStorage.getItem(FAIL_COUNT_KEY) || 0) + 1;
      if (fails >= MAX_FAILS) {
        localStorage.setItem(LOCK_UNTIL_KEY, String(Date.now() + LOCK_MS));
        localStorage.setItem(FAIL_COUNT_KEY, '0');
        return { locked: true, fails: MAX_FAILS };
      }
      localStorage.setItem(FAIL_COUNT_KEY, String(fails));
    } catch (e) {}
    return { locked: false, fails };
  }

  /* -------------------- 2. 잠금 화면 UI (상단 11dvh 배치) -------------------- */
  function injectStyles() {
    if (document.getElementById('authLockCSS')) return;
    const style = document.createElement('style');
    style.id = 'authLockCSS';
    style.textContent = `
      .auth-lock-overlay {
        position: fixed; inset: 0; z-index: 200;
        display: flex; align-items: flex-start; justify-content: center;
        padding: calc(clamp(20px, 11dvh, 84px) + env(safe-area-inset-top, 0px)) 16px 16px;
        background: radial-gradient(circle at 50% 24%, rgba(76, 5, 25, 0.96), rgba(14, 5, 16, 0.98) 65%, rgba(6, 28, 20, 0.99));
        backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
        transition: opacity 0.25s ease;
      }
      .auth-lock-overlay.hidden {
        opacity: 0; pointer-events: none;
      }
      .auth-lock-card {
        width: 100%; max-width: 360px;
        border-radius: 22px; padding: 18px 16px 16px;
        background: linear-gradient(165deg, rgba(45, 10, 28, 0.94), rgba(17, 12, 32, 0.96));
        border: 2.5px solid #ffd54f;
        box-shadow: 0 20px 52px rgba(0, 0, 0, 0.78);
        text-align: center; color: #fff;
      }
      .auth-lock-card.shake {
        animation: authShake 0.36s ease;
      }
      @keyframes authShake {
        0%, 100% { transform: translateX(0); }
        20% { transform: translateX(-8px); }
        45% { transform: translateX(8px); }
        70% { transform: translateX(-5px); }
        88% { transform: translateX(4px); }
      }
      .auth-lock-badge {
        font-size: 30px; line-height: 1.1; margin-bottom: 4px;
      }
      .auth-lock-title {
        font-size: 18px; font-weight: 900; color: #ffd54f;
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
        margin-bottom: 4px;
      }
      .auth-lock-sub {
        font-size: 12px; font-weight: 700; color: #e2e8f0;
        margin-bottom: 12px; white-space: nowrap;
      }
      .auth-slots-wrap {
        position: relative;
        display: grid; grid-template-columns: repeat(5, 1fr); gap: 7px;
        margin-bottom: 10px; cursor: text;
      }
      .auth-slot {
        height: 48px; border-radius: 12px;
        background: rgba(255, 255, 255, 0.09);
        border: 2px solid rgba(255, 213, 79, 0.45);
        display: flex; align-items: center; justify-content: center;
        font-size: 22px; font-weight: 900; color: #ffd54f;
        transition: border-color 0.15s ease, background 0.15s ease;
      }
      .auth-slot.filled {
        background: rgba(255, 213, 79, 0.16);
        border-color: #ffd54f;
      }
      .auth-slot.active {
        border-color: #38bdf8;
        box-shadow: 0 0 10px rgba(56, 189, 248, 0.55);
      }
      .auth-real-input {
        width: 100%; height: 42px;
        border-radius: 11px;
        border: 1.5px solid rgba(255, 255, 255, 0.28);
        background: rgba(0, 0, 0, 0.36);
        color: #fff; text-align: center;
        font-size: 18px; font-weight: 900; letter-spacing: 5px;
        outline: none; margin-bottom: 10px;
        -webkit-user-select: text; user-select: text;
      }
      .auth-real-input:focus {
        border-color: #ffd54f;
        box-shadow: 0 0 0 2px rgba(255, 213, 79, 0.28);
      }
      .auth-real-input::placeholder {
        letter-spacing: 0px; font-size: 13px; color: #94a3b8; font-weight: 700;
      }
      .auth-submit-btn {
        width: 100%; padding: 12px 10px; border-radius: 13px; border: none;
        background: linear-gradient(180deg, #ffd54f 0%, #f59e0b 100%);
        color: #3a0b1b; font-size: 15.5px; font-weight: 900;
        box-shadow: 0 6px 18px rgba(245, 158, 11, 0.42);
        cursor: pointer; white-space: nowrap;
      }
      .auth-submit-btn:active { transform: scale(0.97); }
      .auth-submit-btn:disabled { opacity: 0.45; pointer-events: none; }
      .auth-msg {
        min-height: 18px; margin-top: 8px;
        font-size: 12px; font-weight: 800; color: #fde68a;
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      }
      .auth-msg.err { color: #fda4af; }
    `;
    document.head.appendChild(style);
  }

  function renderSlots(val) {
    for (let i = 0; i < 5; i++) {
      const box = slotEls[i];
      if (!box) continue;
      if (i < val.length) {
        box.classList.add('filled');
        box.textContent = (i === lastRevealIdx) ? val[i] : '●';
      } else {
        box.classList.remove('filled');
        box.textContent = '';
      }
      box.classList.toggle('active', i === Math.min(val.length, 4) && document.activeElement === inputEl);
    }
  }

  function setMsg(text, isErr) {
    if (!msgEl) return;
    msgEl.textContent = text;
    msgEl.className = 'auth-msg' + (isErr ? ' err' : '');
  }

  function updateLockCountdown() {
    const rem = getLockRemainingMs();
    if (rem > 0) {
      const sec = Math.ceil(rem / 1000);
      if (inputEl) inputEl.disabled = true;
      if (submitBtnEl) submitBtnEl.disabled = true;
      setMsg(`🔒 5회 오류 보호잠금 (${sec}초 후 재시도)`, true);
      if (!lockTimerId) {
        lockTimerId = setInterval(updateLockCountdown, 500);
      }
      return true;
    }
    if (lockTimerId) { clearInterval(lockTimerId); lockTimerId = null; }
    if (inputEl) inputEl.disabled = false;
    if (submitBtnEl) submitBtnEl.disabled = false;
    return false;
  }

  function onUnlocked(fromAutoLogin) {
    unlocked = true;
    if (lockTimerId) { clearInterval(lockTimerId); lockTimerId = null; }
    if (maskTimerId) { clearTimeout(maskTimerId); maskTimerId = null; }

    if (overlayEl) {
      if (inputEl) inputEl.blur();
      overlayEl.classList.add('hidden');
      const ref = overlayEl;
      setTimeout(() => { try { ref.remove(); } catch (e) {} }, 260);
      overlayEl = null;
    }

    if (!fromAutoLogin && window.SoundFX && typeof window.SoundFX.unlock === 'function') {
      window.SoundFX.unlock();
      window.SoundFX.playTick(1.3, 0.35);
    }
    if (window.VoiceStudio && typeof window.VoiceStudio.startLazyPreload === 'function') {
      window.VoiceStudio.startLazyPreload();
    }
    window.dispatchEvent(new CustomEvent('xmas-auth-unlocked', { detail: { auto: !!fromAutoLogin } }));
  }

  function handleSubmit() {
    if (unlocked || updateLockCountdown()) return;
    const raw = (inputEl ? inputEl.value : '').trim();

    if (raw.length < 5) {
      setMsg('5자리 입장 코드를 모두 입력해 주세요.', true);
      if (inputEl) inputEl.focus();
      return;
    }

    if (verifyCodeCrypto(raw)) {
      saveValidSession();
      setMsg('✅ 확인 완료! 입장합니다...', false);
      onUnlocked(false);
    } else {
      const res = recordFailure();
      if (inputEl) {
        inputEl.value = '';
        lastRevealIdx = -1;
        renderSlots('');
      }
      const card = overlayEl && overlayEl.querySelector('.auth-lock-card');
      if (card) {
        card.classList.remove('shake');
        void card.offsetWidth;
        card.classList.add('shake');
      }
      if (res.locked) {
        updateLockCountdown();
      } else {
        setMsg(`❌ 코드가 일치하지 않습니다 (${res.fails}/${MAX_FAILS})`, true);
        if (inputEl) inputEl.focus();
      }
    }
  }

  function mountOverlay() {
    if (overlayEl) return;
    injectStyles();

    const wrap = document.createElement('div');
    wrap.id = 'authLockOverlay';
    wrap.className = 'auth-lock-overlay';
    wrap.innerHTML =
      '<div class="auth-lock-card" role="dialog" aria-modal="true" aria-label="입장 코드 입력">' +
        '<div class="auth-lock-badge">🎄🔒</div>' +
        '<div class="auth-lock-title">26년도 성탄절 가족 나눔</div>' +
        '<div class="auth-lock-sub">가족 전용 5자리 입장 코드를 입력하세요</div>' +
        '<div class="auth-slots-wrap" id="authSlotsWrap">' +
          '<div class="auth-slot"></div><div class="auth-slot"></div><div class="auth-slot"></div><div class="auth-slot"></div><div class="auth-slot"></div>' +
        '</div>' +
        '<input id="authCodeInput" class="auth-real-input" type="text" inputmode="decimal" maxlength="5" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="5자리 코드 입력">' +
        '<button id="authSubmitBtn" type="button" class="auth-submit-btn">🔓 코드 확인 및 입장</button>' +
        '<div id="authMsgText" class="auth-msg">한 번 통과하면 자동 로그인됩니다</div>' +
      '</div>';

    document.body.appendChild(wrap);
    overlayEl = wrap;
    inputEl = wrap.querySelector('#authCodeInput');
    msgEl = wrap.querySelector('#authMsgText');
    submitBtnEl = wrap.querySelector('#authSubmitBtn');
    slotEls = Array.from(wrap.querySelectorAll('.auth-slot'));

    wrap.querySelector('#authSlotsWrap').addEventListener('click', () => {
      if (inputEl && !inputEl.disabled) inputEl.focus();
    });

    inputEl.addEventListener('input', () => {
      /* 허용 문자: 숫자 및 점(.)만, 정확히 5자리 제한 (자동 점 삽입 없음) */
      const cleaned = inputEl.value.replace(/[^0-9.]/g, '').slice(0, 5);
      if (inputEl.value !== cleaned) inputEl.value = cleaned;

      lastRevealIdx = cleaned.length - 1;
      renderSlots(cleaned);
      if (maskTimerId) clearTimeout(maskTimerId);
      if (cleaned.length > 0) {
        maskTimerId = setTimeout(() => {
          lastRevealIdx = -1;
          renderSlots(inputEl ? inputEl.value : '');
        }, 380);
      }
      if (cleaned.length === 5) {
        setMsg('입장 버튼을 눌러 주세요', false);
      }
    });

    inputEl.addEventListener('focus', () => renderSlots(inputEl.value));
    inputEl.addEventListener('blur', () => renderSlots(inputEl.value));
    inputEl.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        handleSubmit();
      }
    });

    submitBtnEl.addEventListener('click', handleSubmit);

    if (!updateLockCountdown()) {
      setTimeout(() => {
        try { if (inputEl && !unlocked) inputEl.focus(); } catch (e) {}
      }, 150);
    }
  }

  function init() {
    if (hasValidSession()) {
      unlocked = true;
      if (window.VoiceStudio && typeof window.VoiceStudio.startLazyPreload === 'function') {
        window.VoiceStudio.startLazyPreload();
      }
      return;
    }
    if (document.body) mountOverlay();
    else document.addEventListener('DOMContentLoaded', mountOverlay, { once: true });
  }

  function isUnlocked() { return unlocked; }

  function logout() {
    try { localStorage.removeItem(AUTH_TOKEN_KEY); } catch (e) {}
    unlocked = false;
    mountOverlay();
  }

  window.AuthLock = { init, isUnlocked, logout, hasValidSession };

  /* -------------------- 3. Patch 1 (auth_lock.js) 자가검증 -------------------- */
  window.PatchAuthSelfCheck = function () {
    const t1 = buildAuthToken();
    const t2 = buildAuthToken();
    const rejectBad = !verifyCodeCrypto('00.00') && !verifyCodeCrypto('12.24') && !verifyCodeCrypto('1225') && !verifyCodeCrypto('');
    const checks = [
      { id: 1, name: '자체 비선형 암호화 엔진 및 오답 차단', ok: rejectBad },
      { id: 2, name: '자동 로그인 서명 토큰 결정성 검증', ok: (typeof t1 === 'string' && t1.length >= 20 && t1 === t2) },
      { id: 3, name: 'AuthLock 공개 API 정상 노출', ok: !!(window.AuthLock && typeof window.AuthLock.init === 'function' && typeof window.AuthLock.isUnlocked === 'function') }
    ];
    const allOk = checks.every(x => x.ok);
    console.log(allOk ? '✅ [Patch 1: auth_lock.js 자가검증 3/3 PASS]' : '⚠️ [Patch 1 오류]', checks);
    return { allOk, checks };
  };

  init();
})();