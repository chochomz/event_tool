/* ==========================================================================
   26년도 성탄절 가족 나눔 이벤트 - Patch 3: ui_v7_patch.js (v1.1)
   - 카드번호 게임: 바둑판 격자 + 빈칸 선물상자 + 세로 동시회전 + 번호 2배 확대
   - 메인 게임선택 화면: 6종 게임 아이콘별 부드러운 미세 모션 (GPU 가속)
   - 음원·음성 설정 기본값: 15초 BGM 탭 자동 활성화 보강 + 백그라운드 절전
   ========================================================================== */
(function () {
  'use strict';

  function injectV7Styles() {
    if (document.getElementById('uiV7PatchCSS')) return;
    const style = document.createElement('style');
    style.id = 'uiV7PatchCSS';
    style.textContent = `
      /* ================= 5번: 카드게임 바둑판 격자 + 세로 동시회전 + 번호 2배 ================= */
      #screen-cards .card-stage {
        padding: 5px 4px;
      }
      #screen-cards .card-grid {
        gap: 0 !important;
        border: 3px solid #ffd54f;
        border-radius: 14px;
        overflow: hidden;
        background: linear-gradient(165deg, rgba(15, 23, 42, 0.72), rgba(30, 12, 34, 0.76));
        box-shadow: 0 10px 26px rgba(0, 0, 0, 0.58), inset 0 0 24px rgba(255, 213, 79, 0.14);
        perspective: 1100px;
      }
      #screen-cards .grid-card {
        border-radius: 0 !important;
        overflow: hidden;
        border-right: 1px solid rgba(255, 213, 79, 0.34);
        border-bottom: 1px solid rgba(255, 213, 79, 0.34);
        background: rgba(255, 255, 255, 0.02);
        perspective: 750px;
        transition: background 0.25s ease, opacity 0.25s ease, filter 0.25s ease;
      }
      #screen-cards .grid-card[data-last-col="1"] { border-right: none; }
      #screen-cards .grid-card[data-last-row="1"] { border-bottom: none; }
      #screen-cards .grid-card .mb-frame { display: none !important; }

      /* 세로 컴팩트 배치: 상단 미니 선물상자 + 중앙 2배 초대형 번호 */
      #screen-cards .grid-card .c-content {
        width: 100%;
        height: 100%;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 1px;
        padding: 2px;
        transform-style: preserve-3d;
        backface-visibility: visible;
        will-change: transform;
      }
      #screen-cards .grid-card .c-gift {
        font-size: clamp(14px, 3.8vw, 21px) !important;
        line-height: 1;
      }
      #screen-cards .grid-card .c-num {
        font-size: clamp(36px, 11.5vw, 66px) !important;
        font-weight: 900;
        line-height: 0.96;
        letter-spacing: -1.2px;
        text-shadow: 0 3px 10px rgba(0, 0, 0, 0.92);
      }
      #screen-cards .grid-card.kkwang-card .c-num {
        font-size: clamp(30px, 9.6vw, 54px) !important;
        line-height: 1;
      }
      /* 열 개수(3열/5열)에 따른 초대형 번호 자동 비례 */
      #screen-cards .card-grid[data-cols="3"] .grid-card .c-num {
        font-size: clamp(44px, 13.5vw, 76px) !important;
      }
      #screen-cards .card-grid[data-cols="5"] .grid-card .c-num {
        font-size: clamp(28px, 8.6vw, 48px) !important;
      }
      #screen-cards .card-grid[data-cols="5"] .grid-card.kkwang-card .c-num {
        font-size: clamp(24px, 7.2vw, 40px) !important;
      }

      /* 빈 바둑판 칸: 장식용 밀봉 선물상자 */
      #screen-cards .grid-card.filler-card {
        background: radial-gradient(circle at 50% 50%, rgba(255, 213, 79, 0.09), rgba(15, 23, 42, 0.34));
        pointer-events: none;
      }
      #screen-cards .grid-card.filler-card .c-gift {
        font-size: clamp(28px, 7.5vw, 44px) !important;
        opacity: 0.78;
      }

      /* 생존한 모든 카드가 0s 동일 위상으로 세로(rotateX) 동시 회전 */
      #screen-cards .grid-card.spinning {
        background: rgba(56, 189, 248, 0.09);
      }
      #screen-cards .grid-card.spinning .c-content {
        opacity: 0.94 !important;
        filter: none !important;
        animation: v7CardVertSpin 0.44s linear infinite !important;
        animation-delay: 0s !important;
      }
      #screen-cards .grid-card.spinning.slow-spin {
        background: rgba(255, 213, 79, 0.14);
      }
      #screen-cards .grid-card.spinning.slow-spin .c-content {
        animation-duration: 0.86s !important;
      }
      #screen-cards .grid-card.spinning.ultra-slow-spin {
        background: rgba(255, 213, 79, 0.24);
      }
      #screen-cards .grid-card.spinning.ultra-slow-spin .c-content {
        animation-duration: 1.48s !important;
      }
      @keyframes v7CardVertSpin {
        0%   { transform: rotateX(0deg) scaleY(1); }
        25%  { transform: rotateX(90deg) scaleY(0.88); }
        50%  { transform: rotateX(180deg) scaleY(1); }
        75%  { transform: rotateX(270deg) scaleY(0.88); }
        100% { transform: rotateX(360deg) scaleY(1); }
      }

      /* 탈락 칸 */
      #screen-cards .grid-card.eliminated {
        opacity: 1 !important;
        transform: none !important;
        filter: none !important;
        background: rgba(2, 6, 23, 0.54);
      }
      #screen-cards .grid-card.eliminated .c-content {
        opacity: 0.22;
        filter: grayscale(0.75) brightness(0.6);
        transform: scale(0.9);
      }

      /* 최종 당첨 칸 */
      #screen-cards .grid-card.winner-reveal {
        animation: none !important;
        background: radial-gradient(circle at 50% 50%, rgba(255, 213, 79, 0.56), rgba(225, 29, 72, 0.62)) !important;
        box-shadow: inset 0 0 22px #ffd54f, inset 0 0 8px #ffffff;
      }
      #screen-cards .grid-card.winner-reveal .c-content {
        opacity: 1 !important;
        filter: drop-shadow(0 0 10px rgba(255, 213, 79, 0.95)) !important;
        animation: v7CardWinPop 0.62s cubic-bezier(0.22, 1.4, 0.36, 1) forwards !important;
      }
      @keyframes v7CardWinPop {
        0%   { transform: rotateX(140deg) scale(0.78); }
        60%  { transform: rotateX(0deg) scale(1.18); }
        100% { transform: rotateX(0deg) scale(1.08); }
      }

      /* ================= 6번: 홈 화면 6종 게임 아이콘 미세 모션 ================= */
      .game-choice-btn[data-game-id="cards"] .choice-graphic svg {
        animation: v7IconCardTilt 3.6s ease-in-out infinite;
        transform-origin: 50% 50%;
      }
      .game-choice-btn[data-game-id="ladder"] .choice-graphic svg {
        animation: v7IconLadderBob 2.8s ease-in-out infinite;
        transform-origin: 50% 50%;
      }
      .game-choice-btn[data-game-id="dice"] .choice-graphic svg {
        animation: v7IconDiceFloat 2.6s ease-in-out infinite;
        transform-origin: 50% 50%;
      }
      .game-choice-btn[data-game-id="claw"] .choice-graphic svg {
        animation: v7IconClawSwing 3.1s ease-in-out infinite;
        transform-origin: 50% 18%;
      }
      .game-choice-btn[data-game-id="race"] .choice-graphic svg {
        animation: v7IconRaceDash 2.2s ease-in-out infinite;
        transform-origin: 50% 55%;
      }

      @keyframes v7IconCardTilt {
        0%, 100% { transform: perspective(220px) rotateX(0deg) scale(1); }
        45%      { transform: perspective(220px) rotateX(18deg) scale(1.03); }
        55%      { transform: perspective(220px) rotateX(-14deg) scale(1.03); }
      }
      @keyframes v7IconLadderBob {
        0%, 100% { transform: translateY(0px) rotate(0deg); }
        35%      { transform: translateY(-4px) rotate(-2.5deg); }
        70%      { transform: translateY(2px) rotate(2.5deg); }
      }
      @keyframes v7IconDiceFloat {
        0%, 100% { transform: translateY(0px) rotate(-3deg); }
        50%      { transform: translateY(-5px) rotate(4deg) scale(1.03); }
      }
      @keyframes v7IconClawSwing {
        0%, 100% { transform: rotate(-4.5deg); }
        50%      { transform: rotate(4.5deg); }
      }
      @keyframes v7IconRaceDash {
        0%, 100% { transform: translateX(-2px) translateY(0px); }
        30%      { transform: translateX(3px) translateY(-2.5px) skewX(-3deg); }
        65%      { transform: translateX(0px) translateY(1px); }
      }

      body.app-paused .mini-wheel-spin,
      body.app-paused .game-choice-btn .choice-graphic svg,
      body.app-paused .setup-icon {
        animation-play-state: paused !important;
      }
    `;
    document.head.appendChild(style);
  }

  function calcFillerCount(totalSlots, cols) {
    const c = Math.max(1, Number(cols) || 4);
    const rem = totalSlots % c;
    return rem === 0 ? 0 : (c - rem);
  }

  function enhanceCardGridBoard() {
    const grid = document.getElementById('cardGrid');
    if (!grid) return;

    const existingCards = Array.from(grid.querySelectorAll('.grid-card:not(.filler-card)'));
    const total = existingCards.length;
    if (!total) return;

    const cols = Number(grid.style.getPropertyValue('--cols')) || (total <= 12 ? 3 : (total <= 24 ? 4 : 5));
    grid.dataset.cols = String(cols);

    const fillerCount = calcFillerCount(total, cols);
    const boxStyles = window.GiftBoxFX ? window.GiftBoxFX.getStyleCount() : 16;

    for (let f = 0; f < fillerCount; f++) {
      const filler = document.createElement('div');
      filler.className = 'grid-card filler-card';
      filler.setAttribute('aria-hidden', 'true');
      const styleId = (total + f * 3) % boxStyles;
      const svg = window.GiftBoxFX ? window.GiftBoxFX.renderSVG(styleId) : '🎁';
      filler.innerHTML = `<div class="c-content"><span class="c-gift">${svg}</span></div>`;
      grid.appendChild(filler);
    }

    const allCells = Array.from(grid.querySelectorAll('.grid-card'));
    const totalCells = allCells.length;
    const rows = Math.ceil(totalCells / cols);

    allCells.forEach((cell, idx) => {
      const colIdx = idx % cols;
      const rowIdx = Math.floor(idx / cols);
      cell.dataset.lastCol = (colIdx === cols - 1) ? '1' : '0';
      cell.dataset.lastRow = (rowIdx === rows - 1) ? '1' : '0';
    });
  }

  function tagHomeGameCards() {
    const list = document.getElementById('homeGameList');
    if (!list || !window.GameRegistry) return;
    const games = window.GameRegistry.all();
    const btns = Array.from(list.querySelectorAll('.game-choice-btn'));
    btns.forEach((btn, idx) => {
      if (games[idx] && games[idx].id) {
        btn.dataset.gameId = games[idx].id;
      }
    });
  }

  function hookExistingFunctions() {
    if (typeof window.renderCardGrid === 'function' && !window.renderCardGrid.__v7Wrapped) {
      const origRender = window.renderCardGrid;
      const wrapped = function () {
        const res = origRender.apply(this, arguments);
        enhanceCardGridBoard();
        return res;
      };
      wrapped.__v7Wrapped = true;
      window.renderCardGrid = wrapped;
    }

    if (window.GameRegistry && typeof window.GameRegistry.renderHomeCards === 'function' && !window.GameRegistry.renderHomeCards.__v7Wrapped) {
      const origHome = window.GameRegistry.renderHomeCards;
      const wrappedHome = function () {
        const res = origHome.apply(this, arguments);
        tagHomeGameCards();
        return res;
      };
      wrappedHome.__v7Wrapped = true;
      window.GameRegistry.renderHomeCards = wrappedHome;
    }
    tagHomeGameCards();

    if (typeof window.switchSettingsTab === 'function' && !window.switchSettingsTab.__v7Wrapped) {
      window.switchSettingsTab = function (tab, silent) {
        if (!silent && window.SoundFX) {
          window.SoundFX.unlock();
          window.SoundFX.playTick(1.15, 0.2);
        }
        if (window.VoiceStudio) window.VoiceStudio.stopAll();
        const isBgm = (tab === 'bgm');
        const vBtn = document.getElementById('vsTabVoiceBtn');
        const bBtn = document.getElementById('vsTabBgmBtn');
        const vPan = document.getElementById('vsPanelVoice');
        const bPan = document.getElementById('vsPanelBgm');
        if (vBtn) vBtn.classList.toggle('active', !isBgm);
        if (bBtn) bBtn.classList.toggle('active', isBgm);
        if (vPan) vPan.classList.toggle('active', !isBgm);
        if (bPan) bPan.classList.toggle('active', isBgm);
        if (isBgm && window.VoiceStudio) window.VoiceStudio.renderBgmBoxes();
      };
      window.switchSettingsTab.__v7Wrapped = true;
    }
  }

  document.addEventListener('visibilitychange', () => {
    document.body.classList.toggle('app-paused', !!document.hidden);
  });

  function init() {
    injectV7Styles();
    hookExistingFunctions();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }

  window.UIV7Patch = { init, enhanceCardGridBoard, tagHomeGameCards, calcFillerCount };

  window.PatchUIv7SelfCheck = function () {
    const fillerOk = (calcFillerCount(17, 4) === 3 && calcFillerCount(20, 4) === 0 && calcFillerCount(10, 3) === 2);
    const taggedCount = document.querySelectorAll('#homeGameList .game-choice-btn[data-game-id]').length;
    const checks = [
      { id: 1, name: '바둑판 CSS & 초대형 번호 2배 스타일 주입', ok: !!document.getElementById('uiV7PatchCSS') },
      { id: 2, name: '빈 바둑판 선물상자 칸수 계산 검증', ok: fillerOk },
      { id: 3, name: '홈 6종 게임 아이콘 모션 태깅 확인', ok: taggedCount >= 6 }
    ];
    const allOk = checks.every(x => x.ok);
    console.log(allOk ? '✅ [Patch 3: ui_v7_patch.js v1.1 자가검증 3/3 PASS]' : '⚠️ [Patch 3 오류]', checks);
    return { allOk, checks };
  };
})();