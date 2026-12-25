/* ==========================================================================
   교회학교 즐거운 나눔 이벤트 - v11.0 Module: responsive_stage.js (v1.0)
   - 모바일 / 태블릿 / 노트북 / PC / 대형 프로젝터 자동 반응형 최적화
   - 행사 진행자 전용 툴바 (전체화면 / 큰글씨 모드 / 진행 안내 모달)
   - 키보드 & 무선 프리젠터 단축키 (Space / Enter / ESC / F)
   ========================================================================== */
(function () {
  'use strict';

  const LARGE_KEY = 'xmas2026_proj_large_v1';
  let toolbarEl = null, fsBtn = null, largeBtn = null, guideEl = null;
  let largeMode = false;

  function mk(tag, cls, text) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  }

  function injectCSS() {
    if (document.getElementById('responsiveStageCSS')) return;
    const st = document.createElement('style');
    st.id = 'responsiveStageCSS';
    st.textContent = [
      '.host-toolbar { display: none; }',
      '.host-guide-backdrop { position: fixed; inset: 0; z-index: 130; background: rgba(6, 2, 14, 0.84); backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); display: none; align-items: center; justify-content: center; padding: 18px; }',
      '.host-guide-backdrop.open { display: flex; }',
      '.host-guide-box { width: 100%; max-width: 520px; border-radius: 22px; padding: 22px 20px 18px; background: linear-gradient(165deg, #1e1b4b 0%, #2b0d24 58%, #0c241b 100%); border: 2.5px solid #ffd54f; box-shadow: 0 22px 56px rgba(0,0,0,0.8); color: #fff; text-align: left; }',
      '.host-guide-title { font-size: 20px; font-weight: 900; color: #ffd54f; margin-bottom: 12px; text-align: center; }',
      '.host-guide-sec { background: rgba(255,255,255,0.08); border: 1px solid rgba(255,213,79,0.35); border-radius: 13px; padding: 11px 13px; margin-bottom: 10px; }',
      '.host-guide-h { font-size: 14px; font-weight: 900; color: #fde047; margin-bottom: 6px; }',
      '.host-guide-li { font-size: 13px; font-weight: 700; color: #f8fafc; line-height: 1.55; margin-bottom: 4px; }',
      '.host-guide-close { width: 100%; padding: 12px; border-radius: 14px; border: none; background: linear-gradient(180deg, #ffd54f, #f59e0b); color: #3a0b1b; font-size: 15px; font-weight: 900; cursor: pointer; }',
      '@media (min-width: 768px) {',
      '  .host-toolbar { position: fixed; top: 10px; right: 12px; z-index: 90; display: flex; align-items: center; gap: 6px; padding: 5px 8px; border-radius: 999px; background: rgba(15, 23, 42, 0.78); border: 1.5px solid rgba(255, 213, 79, 0.55); backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); box-shadow: 0 6px 20px rgba(0,0,0,0.45); }',
      '  .host-tbtn { padding: 6px 11px; border-radius: 999px; border: 1px solid rgba(255,255,255,0.24); background: rgba(255,255,255,0.10); color: #fff; font-size: 12.5px; font-weight: 900; cursor: pointer; white-space: nowrap; }',
      '  .host-tbtn:hover { background: rgba(255,255,255,0.22); }',
      '  .host-tbtn.on { background: linear-gradient(180deg, #ffd54f, #f59e0b); color: #3a0b1b; border-color: #fff8dc; }',
      '  .screen { padding: 14px 22px 16px; }',
      '  .event-title { font-size: clamp(26px, 3.0vw, 42px); }',
      '  .status-pill { font-size: 14.5px; padding: 6px 16px; }',
      '  .nav-btn { font-size: 14px; padding: 7px 16px; }',
      '  .setup-card { max-width: 540px; padding: 24px 26px; border-radius: 28px; }',
      '  .setup-icon { font-size: 46px; }',
      '  .quick-action-btn { min-height: 52px; font-size: 14px; gap: 6px; }',
      '  .step-val { font-size: 36px; }',
      '  .primary-btn { font-size: 19px; padding: 15px; }',
      '  .home-top-actions { max-width: 740px; width: 100%; margin: 8px auto 12px; gap: 10px; }',
      '  .top-mini-btn { font-size: 14px; padding: 10px 12px; }',
      '  .home-center { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; max-width: 1080px; width: 100%; margin: 0 auto; align-content: start; padding: 6px 4px 14px; }',
      '  .game-choice-btn { min-height: 108px; padding: 14px 16px; }',
      '  .choice-text h2 { font-size: 21px; }',
      '  .choice-text p { font-size: 13.5px; }',
      '  .sub-bar { max-width: 1260px; width: 100%; margin: 6px auto 0; }',
      '  .roulette-stage, .card-stage, .ladder-stage, .dice-stage, .race-stage { width: 100%; max-width: 1240px; margin: 6px auto; }',
      '  .claw-stage, .pinball-stage, .bowling-stage, .fishing-stage, .starlight-stage { width: 100%; max-width: 760px; margin: 6px auto; }',
      '  .power-meter-wrap { width: 100%; max-width: 580px; height: 26px; margin: 2px auto 5px; }',
      '  .power-meter-lbl { font-size: 12.5px; }',
      '  .swipe-area { width: 100%; max-width: 580px; margin: 0 auto; }',
      '  .swipe-track { height: 58px; }',
      '  .swipe-knob { width: 48px; height: 48px; font-size: 24px; }',
      '  .swipe-hint { font-size: 16.5px; }',
      '  .dice-sum-badge { font-size: 15.5px; padding: 6px 16px; }',
      '  .result-card { max-width: 540px; padding: 28px 24px 22px; }',
      '  .res-big-emoji { font-size: 98px; }',
      '  .res-title { font-size: clamp(42px, 4.6vw, 60px); }',
      '  .res-msg { font-size: 20px; }',
      '  .res-next-btn { font-size: 18px; padding: 15px; }',
      '}',
      '@media (min-width: 1200px) {',
      '  .home-center { grid-template-columns: repeat(5, 1fr); gap: 14px; max-width: 1480px; align-content: center; }',
      '  .game-choice-btn { flex-direction: column; text-align: center; justify-content: center; min-height: 186px; padding: 16px 12px; gap: 10px; }',
      '  .choice-graphic { width: 78px; height: 78px; }',
      '  .choice-text { width: 100%; }',
      '  .choice-text h2 { font-size: 19px; }',
      '  .choice-text p { font-size: 12.5px; }',
      '  .result-card { max-width: 600px; }',
      '  .res-title { font-size: 64px; }',
      '}',
      'body.projector-large .event-title { font-size: clamp(34px, 4.3vw, 58px) !important; }',
      'body.projector-large .status-pill { font-size: 18px !important; padding: 8px 20px !important; }',
      'body.projector-large .dice-sum-badge { font-size: 19px !important; padding: 7px 20px !important; }',
      'body.projector-large .res-title { font-size: 74px !important; }',
      'body.projector-large .res-msg { font-size: 24px !important; }',
      'body.projector-large .choice-text h2 { font-size: 22px !important; }'
    ].join('\n');
    document.head.appendChild(st);
  }

  function triggerResizeSync() {
    setTimeout(() => { try { window.dispatchEvent(new Event('resize')); } catch (e) {} }, 60);
    setTimeout(() => { try { window.dispatchEvent(new Event('resize')); } catch (e) {} }, 220);
  }

  function toggleFullscreen() {
    const doc = document;
    const el = doc.documentElement;
    if (!doc.fullscreenElement && !doc.webkitFullscreenElement) {
      if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
      else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
    } else {
      if (doc.exitFullscreen) doc.exitFullscreen().catch(() => {});
      else if (doc.webkitExitFullscreen) doc.webkitExitFullscreen();
    }
  }

  function updateFullscreenLabel() {
    if (!fsBtn) return;
    const active = !!(document.fullscreenElement || document.webkitFullscreenElement);
    fsBtn.textContent = active ? '🖥️ 창모드' : '🖥️ 전체화면';
    fsBtn.classList.toggle('on', active);
    triggerResizeSync();
  }

  function setLargeMode(flag) {
    largeMode = !!flag;
    document.body.classList.toggle('projector-large', largeMode);
    if (largeBtn) largeBtn.classList.toggle('on', largeMode);
    try { localStorage.setItem(LARGE_KEY, largeMode ? '1' : '0'); } catch (e) {}
    triggerResizeSync();
  }

  function openHostGuide() {
    if (!guideEl) buildGuideModal();
    guideEl.classList.add('open');
  }

  function closeHostGuide() {
    if (guideEl) guideEl.classList.remove('open');
  }

  function buildGuideModal() {
    const bd = mk('div', 'host-guide-backdrop');
    bd.id = 'hostGuideModal';
    const box = mk('div', 'host-guide-box');
    box.appendChild(mk('div', 'host-guide-title', '📽️ 행사 진행자 전용 툴바 · 단축키 안내'));

    const sec1 = mk('div', 'host-guide-sec');
    sec1.appendChild(mk('div', 'host-guide-h', '행사 진행자 전용 툴바 (노트북/PC 이상에서만 자동 표시)'));
    sec1.appendChild(mk('div', 'host-guide-li', '• [🖥️ 전체화면] 버튼: 브라우저 주소창·작업표시줄을 숨기고 프로젝터 100% 꽉 찬 화면 전환!'));
    sec1.appendChild(mk('div', 'host-guide-li', '• [📽️ 큰글씨 모드] 토글: 대형 강당 프로젝터용으로 타이틀/상태바/팝업 글자를 한 단계 더 크게 강조!'));
    box.appendChild(sec1);

    const sec2 = mk('div', 'host-guide-sec');
    sec2.appendChild(mk('div', 'host-guide-h', '키보드 & 무선 프리젠터 단축키 지원 (마우스 드래그 없이 리모컨/키보드만으로 진행 가능!)'));
    sec2.appendChild(mk('div', 'host-guide-li', '• Space / Enter: 현재 게임 바로 시작 (또는 결과 팝업 닫기 → 게임선택 복귀!)'));
    sec2.appendChild(mk('div', 'host-guide-li', '• ESC: 게임 중이 아닐 때 홈(게임선택)으로 복귀'));
    sec2.appendChild(mk('div', 'host-guide-li', '• F: 전체화면 켜기/끄기'));
    box.appendChild(sec2);

    const btn = mk('button', 'host-guide-close', '확인 (닫기)');
    btn.type = 'button';
    btn.addEventListener('click', closeHostGuide);
    box.appendChild(btn);
    bd.appendChild(box);
    bd.addEventListener('click', e => { if (e.target === bd) closeHostGuide(); });
    document.body.appendChild(bd);
    guideEl = bd;
  }

  function mountToolbar() {
    if (toolbarEl) return;
    const bar = mk('div', 'host-toolbar');
    bar.id = 'hostToolbar';
    fsBtn = mk('button', 'host-tbtn', '🖥️ 전체화면');
    fsBtn.type = 'button';
    fsBtn.addEventListener('click', toggleFullscreen);
    largeBtn = mk('button', 'host-tbtn', '📽️ 큰글씨 모드');
    largeBtn.type = 'button';
    largeBtn.addEventListener('click', () => setLargeMode(!largeMode));
    const infoBtn = mk('button', 'host-tbtn', 'ℹ️ 진행안내');
    infoBtn.type = 'button';
    infoBtn.addEventListener('click', openHostGuide);
    bar.appendChild(fsBtn); bar.appendChild(largeBtn); bar.appendChild(infoBtn);
    document.body.appendChild(bar);
    toolbarEl = bar;
    document.addEventListener('fullscreenchange', updateFullscreenLabel);
    document.addEventListener('webkitfullscreenchange', updateFullscreenLabel);
  }

  function isTypingTarget(target) {
    if (!target) return false;
    const tag = (target.tagName || '').toUpperCase();
    return tag === 'INPUT' || tag === 'TEXTAREA' || target.isContentEditable;
  }

  function triggerActiveGameByKey() {
    if (typeof isBusy !== 'undefined' && isBusy) return;
    const active = document.querySelector('.screen.active');
    if (!active) return;
    const id = active.id;
    if (id === 'screen-setup') { if (typeof startNewEvent === 'function') startNewEvent(); return; }
    if (id === 'screen-home') return;
    if (window.SoundFX) window.SoundFX.unlock();
    if (window.VoiceStudio) window.VoiceStudio.prepareForTurn();
    if (id === 'screen-bowling') {
      const sw = document.getElementById('bowlingSwipe');
      if (sw && sw.classList.contains('disabled')) {
        const cv = document.getElementById('bowlingCanvas');
        if (cv) cv.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
        return;
      }
      if (typeof startBowlingGame === 'function') startBowlingGame(1.05);
      return;
    }
    const map = {
      'screen-roulette': () => typeof spinRoulette === 'function' && spinRoulette(1.1),
      'screen-cards': () => typeof startCardGame === 'function' && startCardGame(),
      'screen-ladder': () => typeof startLadderGame === 'function' && startLadderGame(),
      'screen-dice': () => typeof startDiceGame === 'function' && startDiceGame(),
      'screen-claw': () => typeof startClawGame === 'function' && startClawGame(),
      'screen-race': () => typeof startRaceGame === 'function' && startRaceGame(),
      'screen-pinball': () => typeof startPinballGame === 'function' && startPinballGame(1.05),
      'screen-fishing': () => typeof startFishingGame === 'function' && startFishingGame(1.05),
      'screen-starlight': () => typeof startStarlightGame === 'function' && startStarlightGame()
    };
    if (map[id]) {
      const tr = active.querySelector('.swipe-track');
      if (tr) tr.classList.add('disabled');
      map[id]();
    }
  }

  function bindHotkeys() {
    window.addEventListener('keydown', e => {
      if (isTypingTarget(e.target)) return;
      if (document.getElementById('authLockOverlay')) return;
      const key = e.key;
      if (key === 'f' || key === 'F') {
        e.preventDefault(); toggleFullscreen(); return;
      }
      if (key === 'Escape') {
        if (guideEl && guideEl.classList.contains('open')) { closeHostGuide(); return; }
        const openModals = ['voiceModal', 'homeAddModal', 'overviewModal'];
        for (let i = 0; i < openModals.length; i++) {
          const m = document.getElementById(openModals[i]);
          if (m && m.classList.contains('open')) { m.classList.remove('open'); return; }
        }
        const rm = document.getElementById('resultModal');
        if (rm && rm.classList.contains('open')) { if (typeof closeResultAndGoHome === 'function') closeResultAndGoHome(); return; }
        if (!(typeof isBusy !== 'undefined' && isBusy) && typeof goHome === 'function') {
          const scr = document.querySelector('.screen.active');
          if (scr && scr.id !== 'screen-home' && scr.id !== 'screen-setup') goHome();
        }
        return;
      }
      if (key === ' ' || key === 'Enter') {
        if (guideEl && guideEl.classList.contains('open')) { e.preventDefault(); closeHostGuide(); return; }
        const rm = document.getElementById('resultModal');
        if (rm && rm.classList.contains('open')) { e.preventDefault(); if (typeof closeResultAndGoHome === 'function') closeResultAndGoHome(); return; }
        const active = document.querySelector('.screen.active');
        if (active && active.id !== 'screen-home') { e.preventDefault(); triggerActiveGameByKey(); }
      }
    });
  }

  function init() {
    injectCSS();
    mountToolbar();
    bindHotkeys();
    try { if (localStorage.getItem(LARGE_KEY) === '1') setLargeMode(true); } catch (e) {}
    window.addEventListener('orientationchange', triggerResizeSync);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();

  window.ResponsiveStage = { toggleFullscreen, setLargeMode, openHostGuide, closeHostGuide, triggerResizeSync };

  window.PatchResponsiveSelfCheck = function () {
    const checks = [
      { id: 1, name: '반응형/프로젝터 CSS 주입 확인', ok: !!document.getElementById('responsiveStageCSS') },
      { id: 2, name: '행사 진행자 툴바 마운트 확인', ok: !!document.getElementById('hostToolbar') },
      { id: 3, name: 'ResponsiveStage API 노출 확인', ok: !!(window.ResponsiveStage && typeof toggleFullscreen === 'function' && typeof openHostGuide === 'function') }
    ];
    const allOk = checks.every(x => x.ok);
    console.log(allOk ? '✅ [v11.0 Module: responsive_stage.js 자가검증 3/3 PASS]' : '⚠️ [responsive_stage.js 오류]', checks);
    return { allOk, checks };
  };
})();
