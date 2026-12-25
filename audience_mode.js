/* ==========================================================================
   교회학교 즐거운 나눔 이벤트 - v13.0 Module: audience_mode.js (v1.0)
   - 5종 행사 대상 설정 (어린이 / 청년 / 어른 / 어르신 / 공통)
   - 대상 선택 시 상단 이모지, 룰렛 노브, 홈 SVG, 게임 캐릭터 이모지 자동 반영
   ========================================================================== */
(function () {
  'use strict';

  const STORAGE_KEY = 'xmas2026_audience_v1';
  const PRESETS = [
    { id: 'kids',   name: '어린이', desc: '유·초등부 교회학교', icon: '👧👦', topIcon: '⛪🎁👧👦', knob: '🧒', riders: ['👧', '👦', '🧒'], hair: ['#291711', '#3b2012', '#1e1b18'], acc: ['ribbon', 'cap', 'band'] },
    { id: 'youth',  name: '청년',   desc: '중고등·청년부 모임', icon: '🧑👩', topIcon: '⛪🎁🧑👩', knob: '🧑‍🎓', riders: ['🧑', '👩', '🧑‍🎓'], hair: ['#1e1b18', '#3f2314', '#451a03'], acc: ['cap', 'band', 'cap'] },
    { id: 'adult',  name: '어른',   desc: '장년부·성인 모임',   icon: '👨👩', topIcon: '⛪🎁👨👩', knob: '😊', riders: ['👨', '👩', '🧔'], hair: ['#1f2937', '#291711', '#374151'], acc: ['band', 'band', 'cap'] },
    { id: 'senior', name: '어르신', desc: '시니어·실버부 모임', icon: '👴👵', topIcon: '⛪🎁👴👵', knob: '👴', riders: ['👴', '👵', '🧓'], hair: ['#cbd5e1', '#e2e8f0', '#94a3b8'], acc: ['band', 'cap', 'band'] },
    { id: 'all',    name: '공통',   desc: '온 가족·전교인 함께', icon: '👨‍👩‍👧‍👦', topIcon: '⛪🎁👨‍👩‍👧‍👦', knob: '🤗', riders: ['👧', '🧑', '👩', '👵', '👴'], hair: ['#291711', '#1e1b18', '#cbd5e1'], acc: ['ribbon', 'cap', 'band'] }
  ];
  const BY_ID = {};
  PRESETS.forEach(p => { BY_ID[p.id] = p; });

  let currentId = 'kids';
  let modalEl = null;
  let listEl = null;

  function loadSaved() {
    try {
      const v = localStorage.getItem(STORAGE_KEY);
      if (v && BY_ID[v]) return v;
    } catch (e) {}
    return 'kids';
  }

  function getPreset() {
    return BY_ID[currentId] || PRESETS[0];
  }

  function pickRider() {
    const arr = getPreset().riders;
    const idx = window.SecureUtil ? window.SecureUtil.randomInt(arr.length) : Math.floor(Math.random() * arr.length);
    return arr[idx % arr.length];
  }

  function getSingleEmoji() {
    return getPreset().knob;
  }

  function getHairPalette() {
    return getPreset().hair.slice();
  }

  function getAccPalette() {
    return getPreset().acc.slice();
  }

  function playSfx(pitch, vol) {
    if (window.SoundFX && typeof window.SoundFX.unlock === 'function') {
      window.SoundFX.unlock();
      if (typeof window.SoundFX.playTick === 'function') window.SoundFX.playTick(pitch, vol);
    }
  }

  function applyAudience() {
    const p = getPreset();
    const topEl = document.querySelector('#screen-setup .setup-icon');
    if (topEl) topEl.textContent = p.topIcon;
    const btnIcon = document.getElementById('setupAudienceIcon');
    if (btnIcon) btnIcon.textContent = p.icon;
    const rKnob = document.getElementById('rouletteKnob');
    if (rKnob) rKnob.textContent = p.knob;
    const ladderSvgText = document.querySelector('.ladder-choice .choice-graphic svg text');
    if (ladderSvgText) ladderSvgText.textContent = p.riders[0];
    const raceSvgTexts = document.querySelectorAll('.race-choice .choice-graphic svg text');
    if (raceSvgTexts && raceSvgTexts.length >= 3) raceSvgTexts[2].textContent = p.riders[p.riders.length > 1 ? 1 : 0];
    refreshChips();
  }

  function set(id) {
    if (!BY_ID[id]) return false;
    currentId = id;
    try { localStorage.setItem(STORAGE_KEY, id); } catch (e) {}
    applyAudience();
    playSfx(1.25, 0.32);
    return true;
  }

  function mk(tag, cls, text) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  }

  function injectCSS() {
    if (document.getElementById('audienceModeCSS')) return;
    const st = document.createElement('style');
    st.id = 'audienceModeCSS';
    st.textContent = [
      '.aud-backdrop { position: fixed; inset: 0; z-index: 118; background: rgba(6, 2, 12, 0.84); backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); display: none; align-items: center; justify-content: center; padding: 14px; }',
      '.aud-backdrop.open { display: flex; }',
      '.aud-box { width: 100%; max-width: 390px; border-radius: 22px; padding: 18px 14px 14px; background: linear-gradient(165deg, #2b0d24 0%, #150c24 62%, #0c241b 100%); border: 2.5px solid #ffd54f; box-shadow: 0 20px 50px rgba(0,0,0,0.78); color: #fff; text-align: center; }',
      '.aud-head { font-size: 18px; font-weight: 900; color: #ffd54f; margin-bottom: 4px; }',
      '.aud-sub { font-size: 12px; font-weight: 700; color: #fde68a; margin-bottom: 12px; }',
      '.aud-list { display: flex; flex-direction: column; gap: 7px; margin-bottom: 12px; }',
      '.aud-item { display: flex; align-items: center; gap: 10px; width: 100%; padding: 10px 12px; border-radius: 13px; border: 1.5px solid rgba(255,255,255,0.22); background: rgba(255,255,255,0.08); color: #fff; cursor: pointer; text-align: left; }',
      '.aud-item:active { transform: scale(0.97); }',
      '.aud-item.active { background: linear-gradient(135deg, rgba(255,213,79,0.28), rgba(245,158,11,0.34)); border-color: #ffd54f; box-shadow: 0 0 14px rgba(255,213,79,0.35); }',
      '.aud-emo { font-size: 24px; line-height: 1; min-width: 44px; text-align: center; }',
      '.aud-info { flex: 1; min-width: 0; }',
      '.aud-name { font-size: 15px; font-weight: 900; color: #fff; }',
      '.aud-desc { font-size: 11.5px; font-weight: 700; color: #cbd5e1; margin-top: 1px; }',
      '.aud-chk { font-size: 16px; font-weight: 900; color: #ffd54f; }',
      '.aud-close { width: 100%; padding: 12px; border-radius: 14px; border: none; background: linear-gradient(180deg, #ffd54f, #f59e0b); color: #3a0b1b; font-size: 15px; font-weight: 900; cursor: pointer; }'
    ].join('\n');
    document.head.appendChild(st);
  }

  function refreshChips() {
    if (!listEl) return;
    const items = listEl.querySelectorAll('.aud-item');
    for (let i = 0; i < items.length; i++) {
      const on = items[i].dataset.audId === currentId;
      items[i].classList.toggle('active', on);
      const chk = items[i].querySelector('.aud-chk');
      if (chk) chk.textContent = on ? '✅' : '';
    }
  }

  function ensureModal() {
    if (modalEl) return modalEl;
    injectCSS();
    const bd = mk('div', 'aud-backdrop'); bd.id = 'audienceModal';
    const box = mk('div', 'aud-box');
    box.appendChild(mk('div', 'aud-head', '👥 행사 대상 설정'));
    box.appendChild(mk('div', 'aud-sub', '선택한 대상에 맞게 전체 이모지가 자동 변경됩니다'));
    listEl = mk('div', 'aud-list');
    PRESETS.forEach(p => {
      const btn = mk('button', 'aud-item'); btn.type = 'button'; btn.dataset.audId = p.id;
      btn.appendChild(mk('span', 'aud-emo', p.icon));
      const info = mk('div', 'aud-info');
      info.appendChild(mk('div', 'aud-name', p.name));
      info.appendChild(mk('div', 'aud-desc', p.desc));
      btn.appendChild(info);
      btn.appendChild(mk('span', 'aud-chk', ''));
      btn.addEventListener('click', () => set(p.id));
      listEl.appendChild(btn);
    });
    box.appendChild(listEl);
    const closeBtn = mk('button', 'aud-close', '설정 완료 (닫기)'); closeBtn.type = 'button';
    closeBtn.addEventListener('click', close);
    box.appendChild(closeBtn); bd.appendChild(box);
    bd.addEventListener('click', e => { if (e.target === bd) close(); });
    document.body.appendChild(bd);
    modalEl = bd; refreshChips();
    return modalEl;
  }

  function open() {
    playSfx(1.18, 0.28);
    ensureModal(); refreshChips();
    modalEl.classList.add('open');
  }

  function close() {
    if (modalEl) modalEl.classList.remove('open');
  }

  function init() {
    currentId = loadSaved();
    applyAudience();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();

  window.AudienceMode = { open, close, set, get: () => currentId, getPreset, pickRider, getSingleEmoji, getHairPalette, getAccPalette, applyAudience, PRESETS };

  window.PatchAudienceSelfCheck = function () {
    const checks = [
      { id: 1, name: '5종 대상 프리셋(어린이/청년/어른/어르신/공통) 확인', ok: (PRESETS.length === 5 && !!BY_ID.kids && !!BY_ID.youth && !!BY_ID.adult && !!BY_ID.senior && !!BY_ID.all) },
      { id: 2, name: 'AudienceMode API 노출 확인', ok: !!(window.AudienceMode && typeof open === 'function' && typeof pickRider === 'function') }
    ];
    const allOk = checks.every(x => x.ok);
    console.log(allOk ? '✅ [v13.0 Module: audience_mode.js 자가검증 2/2 PASS]' : '⚠️ [audience_mode.js 오류]', checks);
    return { allOk, checks };
  };
})();
