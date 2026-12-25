/* ==========================================================================
   26년도 성탄절 가족 나눔 이벤트 - v8.0 Module: title_editor.js (v1.0)
   - 이벤트 타이틀 실시간 수정 / 미리보기 / 기본값 복원 / 영구 저장
   - 8개 화면(.event-title) + document.title 일괄 동기화
   - iOS Safari 입력창 줌인 차단(16px) + 전역 user-select:none 우회 + 키보드 회피
   - XSS 방어(100% textContent 주입, DOM 직접 생성, 제어문자/태그문자 제거)
   ========================================================================== */
(function () {
  'use strict';

  const STORAGE_KEY = 'xmas2026_custom_title_v1';
  const DEFAULT_SAVE_KEY = 'xmas2026_default_title_v1';
  const DEFAULT_TITLE = '교회학교 즐거운 나눔 이벤트';
  const MAX_LEN = 24;

  function getDefaultTitle() {
    try {
      const d = sanitizeTitle(localStorage.getItem(DEFAULT_SAVE_KEY));
      return d || DEFAULT_TITLE;
    } catch (e) { return DEFAULT_TITLE; }
  }

  function setDefaultTitle(rawTitle) {
    const clean = sanitizeTitle(rawTitle);
    if (!clean) return false;
    try {
      localStorage.setItem(DEFAULT_SAVE_KEY, clean);
      localStorage.setItem(STORAGE_KEY, clean);
    } catch (e) {}
    applyTitle(clean);
    return true;
  }

  let modalEl = null;
  let inputEl = null;
  let previewEl = null;
  let countEl = null;
  let noticeEl = null;
  let currentTitle = DEFAULT_TITLE;

  function sanitizeTitle(raw) {
    return String(raw == null ? '' : raw)
      .replace(/[\u0000-\u001F\u007F<>]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, MAX_LEN);
  }

  function loadSavedTitle() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      const clean = sanitizeTitle(saved);
      return clean || getDefaultTitle();
    } catch (e) {
      return getDefaultTitle();
    }
  }

  function applyTitle(rawTitle) {
    const clean = sanitizeTitle(rawTitle) || DEFAULT_TITLE;
    currentTitle = clean;
    const nodes = document.querySelectorAll('.event-title');
    for (let i = 0; i < nodes.length; i++) {
      nodes[i].textContent = clean;
    }
    document.title = clean;
    const meta = document.querySelector('meta[name="apple-mobile-web-app-title"]');
    if (meta) meta.setAttribute('content', clean.slice(0, 14));
    return clean;
  }

  function saveTitle(rawTitle) {
    const clean = sanitizeTitle(rawTitle);
    if (!clean) return false;
    try {
      if (clean === DEFAULT_TITLE) localStorage.removeItem(STORAGE_KEY);
      else localStorage.setItem(STORAGE_KEY, clean);
    } catch (e) {}
    applyTitle(clean);
    return true;
  }

  function resetTitle() {
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
    return applyTitle(DEFAULT_TITLE);
  }

  function getTitle() {
    return currentTitle;
  }

  function playSfx(pitch, vol) {
    if (window.SoundFX && typeof window.SoundFX.unlock === 'function') {
      window.SoundFX.unlock();
      if (typeof window.SoundFX.playTick === 'function') {
        window.SoundFX.playTick(pitch, vol);
      }
    }
  }

  function injectStyles() {
    if (document.getElementById('titleEditorCSS')) return;
    const st = document.createElement('style');
    st.id = 'titleEditorCSS';
    st.textContent = [
      '.title-modal-backdrop {',
      '  position: fixed; inset: 0; z-index: 115;',
      '  background: rgba(6, 2, 12, 0.84);',
      '  backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px);',
      '  display: none; align-items: flex-start; justify-content: center;',
      '  padding: calc(clamp(28px, 11dvh, 92px) + env(safe-area-inset-top, 0px)) 14px 16px;',
      '}',
      '.title-modal-backdrop.open { display: flex; }',
      '.title-modal-box {',
      '  width: 100%; max-width: 376px; border-radius: 22px; padding: 18px 14px 14px;',
      '  background: linear-gradient(165deg, #2b0d24 0%, #150c24 62%, #0c241b 100%);',
      '  border: 2.5px solid #ffd54f; box-shadow: 0 20px 50px rgba(0, 0, 0, 0.78);',
      '  color: #fff; text-align: center;',
      '}',
      '.title-modal-head {',
      '  font-size: 18px; font-weight: 900; color: #ffd54f; margin-bottom: 10px;',
      '  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;',
      '}',
      '.title-preview-wrap {',
      '  background: rgba(0, 0, 0, 0.36); border: 1px solid rgba(255, 213, 79, 0.36);',
      '  border-radius: 12px; padding: 8px 10px; margin-bottom: 10px;',
      '}',
      '.title-preview-lbl {',
      '  font-size: 11px; font-weight: 700; color: #cbd5e1; margin-bottom: 3px;',
      '}',
      '.title-preview-txt {',
      '  font-size: clamp(16px, 4.6vw, 22px); font-weight: 900; line-height: 1.25;',
      '  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;',
      '  background: linear-gradient(180deg, #fff8dc 0%, #ffd54f 55%, #f59e0b 100%);',
      '  -webkit-background-clip: text; -webkit-text-fill-color: transparent;',
      '}',
      '.title-edit-input {',
      '  width: 100%; padding: 11px 12px; border-radius: 12px;',
      '  border: 2px solid rgba(255, 213, 79, 0.75);',
      '  background: rgba(255, 255, 255, 0.12); color: #fff;',
      '  font-size: 16px !important; font-weight: 800; outline: none;',
      '  -webkit-user-select: text !important; user-select: text !important;',
      '  touch-action: manipulation !important;',
      '}',
      '.title-edit-input:focus {',
      '  border-color: #38bdf8; box-shadow: 0 0 12px rgba(56, 189, 248, 0.5);',
      '}',
      '.title-meta-row {',
      '  display: flex; justify-content: space-between; align-items: center;',
      '  margin: 6px 2px 10px; font-size: 11.5px; font-weight: 700;',
      '}',
      '.title-notice { color: #fda4af; min-height: 16px; }',
      '.title-count { color: #fde68a; white-space: nowrap; }',
      '.title-reset-btn {',
      '  width: 100%; padding: 9px; border-radius: 11px; margin-bottom: 8px;',
      '  border: 1px solid rgba(255, 255, 255, 0.28);',
      '  background: rgba(255, 255, 255, 0.10); color: #e2e8f0;',
      '  font-size: 13px; font-weight: 800; cursor: pointer;',
      '}',
      '.title-btn-row { display: grid; grid-template-columns: 1fr 1.35fr; gap: 8px; }',
      '.title-act-btn {',
      '  padding: 12px 10px; border-radius: 13px; border: none;',
      '  font-size: 14.5px; font-weight: 900; cursor: pointer; white-space: nowrap;',
      '}',
      '.title-act-btn:active, .title-reset-btn:active { transform: scale(0.96); }',
      '.title-act-btn.cancel {',
      '  background: rgba(255, 255, 255, 0.14); color: #fff;',
      '  border: 1px solid rgba(255, 255, 255, 0.3);',
      '}',
      '.title-act-btn.save {',
      '  background: linear-gradient(180deg, #ffd54f, #f59e0b); color: #3a0b1b;',
      '}'
    ].join('\n');
    document.head.appendChild(st);
  }

  function mk(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  function syncPreview() {
    if (!inputEl || !previewEl || !countEl) return;
    const raw = inputEl.value || '';
    const clean = sanitizeTitle(raw);
    previewEl.textContent = clean || DEFAULT_TITLE;
    countEl.textContent = raw.length + ' / ' + MAX_LEN + '자';
    if (noticeEl) noticeEl.textContent = '';
  }

  function handleSave() {
    if (!inputEl) return;
    const ok = saveTitle(inputEl.value);
    if (!ok) {
      if (noticeEl) noticeEl.textContent = '1글자 이상 입력해 주세요.';
      playSfx(0.75, 0.3);
      inputEl.focus();
      return;
    }
    playSfx(1.35, 0.35);
    close();
  }

  function ensureModalDOM() {
    if (modalEl) return modalEl;
    injectStyles();

    const backdrop = mk('div', 'title-modal-backdrop');
    backdrop.id = 'titleEditModal';

    const box = mk('div', 'title-modal-box');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');

    const head = mk('div', 'title-modal-head', '✏️ 이벤트 타이틀 수정');

    const prevWrap = mk('div', 'title-preview-wrap');
    prevWrap.appendChild(mk('div', 'title-preview-lbl', '실시간 미리보기'));
    previewEl = mk('div', 'title-preview-txt', currentTitle);
    prevWrap.appendChild(previewEl);

    inputEl = mk('input', 'title-edit-input');
    inputEl.id = 'titleEditInput';
    inputEl.type = 'text';
    inputEl.maxLength = MAX_LEN;
    inputEl.placeholder = DEFAULT_TITLE;
    inputEl.autocomplete = 'off';
    inputEl.setAttribute('aria-label', '이벤트 타이틀 입력');

    const metaRow = mk('div', 'title-meta-row');
    noticeEl = mk('span', 'title-notice', '');
    countEl = mk('span', 'title-count', '0 / ' + MAX_LEN + '자');
    metaRow.appendChild(noticeEl);
    metaRow.appendChild(countEl);

    const resetBtn = mk('button', 'title-reset-btn', '⭐ 기본 타이틀로 설정');
    resetBtn.type = 'button';
    resetBtn.addEventListener('click', () => {
      const clean = sanitizeTitle(inputEl.value);
      if (!clean) {
        if (noticeEl) noticeEl.textContent = '1글자 이상 입력해 주세요.';
        playSfx(0.75, 0.3);
        inputEl.focus();
        return;
      }
      setDefaultTitle(clean);
      playSfx(1.35, 0.35);
      syncPreview();
      if (noticeEl) {
        noticeEl.style.color = '#86efac';
        noticeEl.textContent = '✅ 기본 타이틀로 설정 및 적용 완료!';
      }
      setTimeout(() => { if (noticeEl) noticeEl.style.color = ''; }, 1800);
    });

    const btnRow = mk('div', 'title-btn-row');
    const cancelBtn = mk('button', 'title-act-btn cancel', '취소');
    cancelBtn.type = 'button';
    cancelBtn.addEventListener('click', close);

    const saveBtn = mk('button', 'title-act-btn save', '저장 적용');
    saveBtn.type = 'button';
    saveBtn.addEventListener('click', handleSave);

    btnRow.appendChild(cancelBtn);
    btnRow.appendChild(saveBtn);

    box.appendChild(head);
    box.appendChild(prevWrap);
    box.appendChild(inputEl);
    box.appendChild(metaRow);
    box.appendChild(resetBtn);
    box.appendChild(btnRow);
    backdrop.appendChild(box);

    backdrop.addEventListener('click', e => {
      if (e.target === backdrop) close();
    });
    inputEl.addEventListener('input', syncPreview);
    inputEl.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); handleSave(); }
      else if (e.key === 'Escape') { e.preventDefault(); close(); }
    });

    document.body.appendChild(backdrop);
    modalEl = backdrop;
    return modalEl;
  }

  function open() {
    playSfx(1.2, 0.28);
    ensureModalDOM();
    inputEl.value = currentTitle;
    syncPreview();
    modalEl.classList.add('open');
    setTimeout(() => {
      try {
        inputEl.focus();
        inputEl.setSelectionRange(inputEl.value.length, inputEl.value.length);
      } catch (e) {}
    }, 80);
  }

  function close() {
    if (inputEl) try { inputEl.blur(); } catch (e) {}
    if (modalEl) modalEl.classList.remove('open');
  }

  function init() {
    applyTitle(loadSavedTitle());
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }

  window.TitleEditor = {
    open, close, getTitle, applyTitle, saveTitle, resetTitle, sanitizeTitle,
    DEFAULT_TITLE, MAX_LEN
  };

  window.PatchTitleSelfCheck = function () {
    const cleanTest = sanitizeTitle('  <b>테스트\u0007 타이틀</b>  ');
    const lenTest = sanitizeTitle('123456789012345678901234567890');
    const titles = document.querySelectorAll('.event-title');
    const allSynced = titles.length >= 8 && Array.from(titles).every(el => el.textContent === currentTitle);
    const checks = [
      { id: 1, name: '타이틀 XSS/제어문자 필터 & 24자 제한', ok: (cleanTest === 'b테스트 타이틀/b' && lenTest.length === MAX_LEN) },
      { id: 2, name: 'TitleEditor 공개 API 정상 노출', ok: !!(window.TitleEditor && typeof open === 'function' && typeof saveTitle === 'function') },
      { id: 3, name: '전체 화면(.event-title 8곳) 실시간 동기화', ok: allSynced }
    ];
    const allOk = checks.every(x => x.ok);
    console.log(allOk ? '✅ [v8.0 Module: title_editor.js 자가검증 3/3 PASS]' : '⚠️ [title_editor.js 오류]', checks);
    return { allOk, checks };
  };
})();
