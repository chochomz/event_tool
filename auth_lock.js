/* ==========================================================================
   26년도 성탄절 가족 나눔 이벤트 - Patch 1: auth_lock.js (v2.0 Minimal)
   - 오직 5자리 코드 입력창만 표시 (제목/버튼/안내문 전부 제거)
   - 5자리 입력 완료 즉시 자동 검증 및 자동 입장 (새로고침 자동로그인 유지)
   - 모바일 키보드 회피(상단 16dvh) + iOS Safari 키보드 자동확대 방지
   ========================================================================== */
(function () {
  'use strict';

  const AUTH_TOKEN_KEY = 'xmas2026_auth_pass_v1';
  const LOCK_UNTIL_KEY = 'xmas2026_auth_lock_until_v1';
  const FAIL_COUNT_KEY = 'xmas2026_auth_fail_cnt_v1';
  const MAX_FAILS = 5;
  const LOCK_MS = 30 * 1000;

  const MOD_P = 1000003;
  const SEED_H = 13579;
  const TARGET_SIGS = [0xACA21, 0xCDE44, 0xA9374, 0x203E7, 0x73C2F];
  const TARGET_FINAL_H = 0x425FF;
  const TOKEN_SALT = 'XMAS26::FAMILY::GUARD::V7';

  let overlayEl = null;
  let inputEl = null;
  let boxWrapEl = null;
  let lockNoticeEl = null;
  let slotEls = [];
  let lockTimerId = null;
  let maskTimerId = null;
  let lastRevealIdx = -1;
  let unlocked = false;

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
    try { return localStorage.getItem(AUTH_TOKEN_KEY) === buildAuthToken(); }
    catch (e) { return false; }
  }

  function saveValidSession() {
    try {
      localStorage.setItem(AUTH_TOKEN_KEY, buildAuthToken());
      localStorage.removeItem(FAIL_COUNT_KEY);
      localStorage.removeItem(LOCK_UNTIL_KEY);
    } catch (e) {}
  }

  function getLockRemainingMs() {
    try { return Math.max(0, Number(localStorage.getItem(LOCK_UNTIL_KEY) || 0) - Date.now()); }
    catch (e) { return 0; }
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

  function injectStyles() {
    if (document.getElementById('authLockCSS')) return;
    const style = document.createElement('style');
    style.id = 'authLockCSS';
    style.textContent = `
      .auth-lock-overlay {
        position: fixed; inset: 0; z-index: 200;
        display: flex; flex-direction: column;
        align-items: center; justify-content: flex-start;
        padding: calc(clamp(44px, 17dvh, 120px) + env(safe-area-inset-top, 0px)) 20px 16px;
        background: radial-gradient(circle at 50% 24%, rgba(76, 5, 25, 0.96), rgba(14, 5, 16, 0.98) 65%, rgba(6, 28, 20, 0.99));
        backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
        transition: opacity 0.22s ease;
      }
      .auth-lock-overlay.hidden { opacity: 0; pointer-events: none; }
      .auth-slots-stage {
        position: relative;
        width: 100%; max-width: 310px;
      }
      .auth-slots-stage.shake { animation: authShake 0.34s ease; }
      @keyframes authShake {
        0%, 100% { transform: translateX(0); }
        20% { transform: translateX(-9px); }
        45% { transform: translateX(9px); }
        70% { transform: translateX(-5px); }
        88% { transform: translateX(4px); }
      }
      .auth-slots-wrap {
        display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px;
      }
      .auth-slot {
        height: 56px; border-radius: 14px;
        background: rgba(255, 255, 255, 0.09);
        border: 2.5px solid rgba(255, 213, 79, 0.55);
        box-shadow: 0 8px 20px rgba(0, 0, 0, 0.45);
        display: flex; align-items: center; justify-content: center;
        font-size: 24px; font-weight: 900; color: #ffd54f;
        transition: border-color 0.14s ease, background 0.14s ease;
      }
      .auth-slot.filled {
        background: rgba(255, 213, 79, 0.18);
        border-color: #ffd54f;
      }
      .auth-slot.active {
        border-color: #38bdf8;
        box-shadow: 0 0 14px rgba(56, 189, 248, 0.6);
      }
      .auth-slots-stage.err .auth-slot {
        border-color: #fb7185;
        background: rgba(244, 63, 94, 0.18);
      }
      /* 5칸 위에 투명 오버레이 배치 -> iOS Safari 터치 즉시 키보드 오픈 & 줌인 방지 */
      .auth-ghost-input {
        position: absolute; inset: 0;
        width: 100%; height: 100%;
        opacity: 0.01;
        font-size: 16px;
        border: none; outline: none; background: transparent; color: transparent;
        caret-color: transparent;
        -webkit-user-select: text; user-select: text;
      }
      .auth-lock-notice {
        margin-top: 12px;
        min-height: 18px;
        font-size: 12.5px; font-weight: 800; color: #fda4af;
        text-align: center;
      }
    `;
    document.head.appendChild(style);
  }

  function renderSlots(val) {
    const focused = (document.activeElement === inputEl);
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
      box.classList.toggle('active', focused && i === Math.min(val.length, 4));
    }
  }

  function updateLockCountdown() {
    const rem = getLockRemainingMs();
    if (rem > 0) {
      const sec = Math.ceil(rem / 1000);
      if (inputEl) inputEl.disabled = true;
      if (lockNoticeEl) lockNoticeEl.textContent = `🔒 ${sec}초 후 재시도`;
      if (!lockTimerId) lockTimerId = setInterval(updateLockCountdown, 500);
      return true;
    }
    if (lockTimerId) { clearInterval(lockTimerId); lockTimerId = null; }
    if (inputEl) inputEl.disabled = false;
    if (lockNoticeEl) lockNoticeEl.textContent = '';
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
      setTimeout(() => { try { ref.remove(); } catch (e) {} }, 240);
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

  function checkFiveChars(raw) {
    if (unlocked || updateLockCountdown()) return;
    if (verifyCodeCrypto(raw)) {
      saveValidSession();
      onUnlocked(false);
    } else {
      const res = recordFailure();
      if (boxWrapEl) {
        boxWrapEl.classList.remove('shake', 'err');
        void boxWrapEl.offsetWidth;
        boxWrapEl.classList.add('shake', 'err');
      }
      setTimeout(() => {
        if (boxWrapEl) boxWrapEl.classList.remove('err');
        if (inputEl) {
          inputEl.value = '';
          lastRevealIdx = -1;
          renderSlots('');
          if (!res.locked) try { inputEl.focus(); } catch (e) {}
        }
        if (res.locked) updateLockCountdown();
      }, 300);
    }
  }

  function mountOverlay() {
    if (overlayEl) return;
    injectStyles();

    const wrap = document.createElement('div');
    wrap.id = 'authLockOverlay';
    wrap.className = 'auth-lock-overlay';
    wrap.innerHTML =
      '<div class="auth-slots-stage" id="authSlotsStage">' +
        '<div class="auth-slots-wrap">' +
          '<div class="auth-slot"></div><div class="auth-slot"></div><div class="auth-slot"></div><div class="auth-slot"></div><div class="auth-slot"></div>' +
        '</div>' +
        '<input id="authCodeInput" class="auth-ghost-input" type="text" inputmode="decimal" maxlength="5" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" aria-label="5자리 코드">' +
      '</div>' +
      '<div id="authLockNotice" class="auth-lock-notice"></div>';

    document.body.appendChild(wrap);
    overlayEl = wrap;
    boxWrapEl = wrap.querySelector('#authSlotsStage');
    inputEl = wrap.querySelector('#authCodeInput');
    lockNoticeEl = wrap.querySelector('#authLockNotice');
    slotEls = Array.from(wrap.querySelectorAll('.auth-slot'));

    wrap.addEventListener('click', () => {
      if (inputEl && !inputEl.disabled) inputEl.focus();
    });

    inputEl.addEventListener('input', () => {
      if (window.SoundFX && typeof window.SoundFX.unlock === 'function') {
        window.SoundFX.unlock();
      }
      const cleaned = inputEl.value.replace(/[^0-9.]/g, '').slice(0, 5);
      if (inputEl.value !== cleaned) inputEl.value = cleaned;

      lastRevealIdx = cleaned.length - 1;
      renderSlots(cleaned);

      if (maskTimerId) clearTimeout(maskTimerId);
      if (cleaned.length > 0 && cleaned.length < 5) {
        maskTimerId = setTimeout(() => {
          lastRevealIdx = -1;
          renderSlots(inputEl ? inputEl.value : '');
        }, 320);
      }
      if (cleaned.length === 5) {
        setTimeout(() => checkFiveChars(cleaned), 80);
      }
    });

    inputEl.addEventListener('focus', () => renderSlots(inputEl.value));
    inputEl.addEventListener('blur', () => renderSlots(inputEl.value));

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

  window.PatchAuthSelfCheck = function () {
    const t1 = buildAuthToken();
    const t2 = buildAuthToken();
    const rejectBad = !verifyCodeCrypto('00.00') && !verifyCodeCrypto('12.24') && !verifyCodeCrypto('1225') && !verifyCodeCrypto('');
    const checks = [
      { id: 1, name: '자체 암호화 검증 및 오답 차단', ok: rejectBad },
      { id: 2, name: '자동 로그인 서명 토큰 결정성', ok: (typeof t1 === 'string' && t1.length >= 20 && t1 === t2) },
      { id: 3, name: '5칸 미니멀 자동입장 API 정상', ok: !!(window.AuthLock && typeof window.AuthLock.isUnlocked === 'function') }
    ];
    const allOk = checks.every(x => x.ok);
    console.log(allOk ? '✅ [Patch 1: auth_lock.js v2.0 자가검증 3/3 PASS]' : '⚠️ [Patch 1 오류]', checks);
    return { allOk, checks };
  };

  init();
})();