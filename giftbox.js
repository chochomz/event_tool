/* ==========================================================================
   26년도 성탄절 가족 나눔 이벤트 - Patch 1: giftbox.js (v1.0)
   1. SecureUtil : 암호학적 공정 난수 + XSS 안전 텍스트 처리
   2. GiftBoxFX  : 16종 서로 다른 밀봉 포장 선물박스 벡터 엔진 (SVG + Canvas)
   3. AppDialog  : 브라우저 alert/confirm 대체 커스텀 피드백 모달
   ========================================================================== */
(function () {
  'use strict';

  /* -------------------- 1. 보안 & 공정 난수 유틸 -------------------- */
  const SecureUtil = {
    random() {
      try {
        if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
          const buf = new Uint32Array(1);
          window.crypto.getRandomValues(buf);
          return buf[0] / 4294967296;
        }
      } catch (e) {}
      return Math.random();
    },
    randomInt(max) {
      const m = Math.floor(Number(max) || 0);
      if (m <= 1) return 0;
      return Math.floor(this.random() * m);
    },
    shuffle(arr) {
      const copy = arr.slice();
      for (let i = copy.length - 1; i > 0; i--) {
        const j = this.randomInt(i + 1);
        const tmp = copy[i];
        copy[i] = copy[j];
        copy[j] = tmp;
      }
      return copy;
    },
    escapeHtml(str) {
      return String(str == null ? '' : str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }
  };

  /* -------------------- 2. 16종 밀봉 포장 선물박스 엔진 -------------------- */
  const BOX_THEMES = [
    { box: '#e11d48', lid: '#be123c', ribbon: '#ffd54f', hi: '#fff8dc', pat: 'dots',   patC: 'rgba(255,255,255,0.28)' },
    { box: '#059669', lid: '#047857', ribbon: '#f43f5e', hi: '#fda4af', pat: 'stripes',patC: 'rgba(255,255,255,0.24)' },
    { box: '#2563eb', lid: '#1d4ed8', ribbon: '#fde047', hi: '#fef9c3', pat: 'stars',  patC: 'rgba(254,240,138,0.48)' },
    { box: '#7c3aed', lid: '#6d28d9', ribbon: '#38bdf8', hi: '#e0f2fe', pat: 'diag',   patC: 'rgba(255,255,255,0.22)' },
    { box: '#d97706', lid: '#b45309', ribbon: '#ffffff', hi: '#fef3c7', pat: 'grid',   patC: 'rgba(255,255,255,0.26)' },
    { box: '#db2777', lid: '#be185d', ribbon: '#a7f3d0', hi: '#ecfdf5', pat: 'dots',   patC: 'rgba(255,241,242,0.34)' },
    { box: '#0d9488', lid: '#0f766e', ribbon: '#fbbf24', hi: '#fef3c7', pat: 'zigzag', patC: 'rgba(255,255,255,0.26)' },
    { box: '#dc2626', lid: '#991b1b', ribbon: '#34d399', hi: '#d1fae5', pat: 'snow',   patC: 'rgba(255,255,255,0.42)' },
    { box: '#4f46e5', lid: '#3730a3', ribbon: '#fb7185', hi: '#ffe4e6', pat: 'stars',  patC: 'rgba(255,255,255,0.38)' },
    { box: '#16a34a', lid: '#15803d', ribbon: '#ffd54f', hi: '#fffbeb', pat: 'diag',   patC: 'rgba(254,240,138,0.32)' },
    { box: '#ea580c', lid: '#c2410c', ribbon: '#38bdf8', hi: '#e0f2fe', pat: 'stripes',patC: 'rgba(255,255,255,0.25)' },
    { box: '#9333ea', lid: '#7e22ce', ribbon: '#fde047', hi: '#fefce8', pat: 'dots',   patC: 'rgba(253,224,71,0.38)' },
    { box: '#0284c7', lid: '#0369a1', ribbon: '#f472b6', hi: '#fce7f3', pat: 'snow',   patC: 'rgba(255,255,255,0.44)' },
    { box: '#b91c1c', lid: '#7f1d1d', ribbon: '#f8fafc', hi: '#ffffff', pat: 'grid',   patC: 'rgba(255,213,79,0.34)' },
    { box: '#0f766e', lid: '#115e59', ribbon: '#fb923c', hi: '#ffedd5', pat: 'zigzag', patC: 'rgba(255,255,255,0.28)' },
    { box: '#ca8a04', lid: '#a16207', ribbon: '#e11d48', hi: '#ffe4e6', pat: 'stars',  patC: 'rgba(255,255,255,0.42)' }
  ];

  function normId(styleId) {
    const n = Number(styleId);
    if (!Number.isFinite(n)) return 0;
    const m = BOX_THEMES.length;
    return ((Math.floor(n) % m) + m) % m;
  }

  function buildPatternSVG(t) {
    const c = t.patC;
    switch (t.pat) {
      case 'dots':
        return `<circle cx="24" cy="48" r="3" fill="${c}"/><circle cx="40" cy="48" r="3" fill="${c}"/><circle cx="24" cy="60" r="3" fill="${c}"/><circle cx="40" cy="60" r="3" fill="${c}"/>`;
      case 'stripes':
        return `<rect x="19" y="38" width="4" height="28" fill="${c}"/><rect x="27" y="38" width="4" height="28" fill="${c}"/><rect x="35" y="38" width="4" height="28" fill="${c}"/><rect x="43" y="38" width="4" height="28" fill="${c}"/>`;
      case 'stars':
        return `<circle cx="23" cy="47" r="2.2" fill="${c}"/><circle cx="41" cy="47" r="2.2" fill="${c}"/><circle cx="23" cy="59" r="2.8" fill="${c}"/><circle cx="41" cy="59" r="2.8" fill="${c}"/>`;
      case 'diag':
        return `<line x1="16" y1="48" x2="28" y2="38" stroke="${c}" stroke-width="3"/><line x1="16" y1="62" x2="40" y2="38" stroke="${c}" stroke-width="3"/><line x1="28" y1="66" x2="48" y2="46" stroke="${c}" stroke-width="3"/>`;
      case 'grid':
        return `<line x1="16" y1="47" x2="48" y2="47" stroke="${c}" stroke-width="2.2"/><line x1="16" y1="57" x2="48" y2="57" stroke="${c}" stroke-width="2.2"/><line x1="24" y1="38" x2="24" y2="66" stroke="${c}" stroke-width="2.2"/><line x1="40" y1="38" x2="40" y2="66" stroke="${c}" stroke-width="2.2"/>`;
      case 'zigzag':
        return `<polyline points="16,49 22,44 28,49 34,44 40,49 46,44" fill="none" stroke="${c}" stroke-width="2.5"/><polyline points="16,60 22,55 28,60 34,55 40,60 46,55" fill="none" stroke="${c}" stroke-width="2.5"/>`;
      case 'snow':
        return `<line x1="20" y1="51" x2="26" y2="51" stroke="${c}" stroke-width="2"/><line x1="23" y1="48" x2="23" y2="54" stroke="${c}" stroke-width="2"/><line x1="38" y1="57" x2="44" y2="57" stroke="${c}" stroke-width="2"/><line x1="41" y1="54" x2="41" y2="60" stroke="${c}" stroke-width="2"/>`;
      default:
        return '';
    }
  }

  const GiftBoxFX = {
    getStyleCount() {
      return BOX_THEMES.length;
    },
    getStyle(styleId) {
      return BOX_THEMES[normId(styleId)];
    },
    renderSVG(styleId, size) {
      const t = BOX_THEMES[normId(styleId)];
      const sz = size ? `width:${Number(size)}px;height:${Number(size)}px;` : 'width:1em;height:1em;';
      const pat = buildPatternSVG(t);
      return (
        `<svg class="giftbox-svg" viewBox="0 0 64 72" style="${sz}display:inline-block;vertical-align:middle;flex-shrink:0;" aria-hidden="true">` +
        `<rect x="13" y="34" width="38" height="33" rx="5" fill="${t.box}" stroke="#fff8dc" stroke-width="2"/>` +
        `${pat}` +
        `<rect x="28" y="34" width="8" height="33" fill="${t.ribbon}"/>` +
        `<rect x="13" y="47" width="38" height="6" fill="${t.ribbon}" opacity="0.88"/>` +
        `<rect x="9" y="23" width="46" height="13" rx="4" fill="${t.lid}" stroke="#fff8dc" stroke-width="2"/>` +
        `<rect x="28" y="23" width="8" height="13" fill="${t.ribbon}"/>` +
        `<ellipse cx="24" cy="18" rx="9" ry="6" transform="rotate(-18 24 18)" fill="${t.ribbon}" stroke="${t.hi}" stroke-width="1.8"/>` +
        `<ellipse cx="40" cy="18" rx="9" ry="6" transform="rotate(18 40 18)" fill="${t.ribbon}" stroke="${t.hi}" stroke-width="1.8"/>` +
        `<circle cx="32" cy="21" r="4.8" fill="${t.hi}" stroke="${t.ribbon}" stroke-width="2"/>` +
        `</svg>`
      );
    },
    drawOnCanvas(ctx, cx, cy, size, styleId) {
      if (!ctx) return;
      const t = BOX_THEMES[normId(styleId)];
      const s = size / 64;
      ctx.save();
      ctx.translate(cx - 32 * s, cy - 36 * s);
      ctx.scale(s, s);
      ctx.shadowBlur = 0;

      // 상자 본체
      ctx.fillStyle = t.box;
      ctx.strokeStyle = '#fff8dc';
      ctx.lineWidth = 2.4;
      roundRectPath(ctx, 13, 34, 38, 33, 5);
      ctx.fill();
      ctx.stroke();

      // 패턴 장식 (클립 없이 상자 안쪽에 정확히 배치)
      ctx.fillStyle = t.patC;
      ctx.strokeStyle = t.patC;
      if (t.pat === 'dots' || t.pat === 'stars') {
        const r = t.pat === 'dots' ? 3 : 2.5;
        [[22, 46], [42, 46], [22, 59], [42, 59]].forEach(p => {
          ctx.beginPath();
          ctx.arc(p[0], p[1], r, 0, Math.PI * 2);
          ctx.fill();
        });
      } else if (t.pat === 'stripes') {
        [19, 27, 35, 43].forEach(x => ctx.fillRect(x, 37, 4, 27));
      } else {
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(16, 47); ctx.lineTo(48, 47);
        ctx.moveTo(16, 58); ctx.lineTo(48, 58);
        ctx.stroke();
      }

      // 본체 리본
      ctx.fillStyle = t.ribbon;
      ctx.fillRect(28, 34, 8, 33);
      ctx.fillRect(14, 48, 36, 5.5);

      // 뚜껑
      ctx.fillStyle = t.lid;
      ctx.strokeStyle = '#fff8dc';
      ctx.lineWidth = 2.4;
      roundRectPath(ctx, 9, 23, 46, 13, 4);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = t.ribbon;
      ctx.fillRect(28, 23, 8, 13);

      // 상단 리본 매듭 (좌/우 루프 + 중앙)
      ctx.fillStyle = t.ribbon;
      ctx.strokeStyle = t.hi;
      ctx.lineWidth = 2;

      ctx.save();
      ctx.translate(23, 17);
      ctx.rotate(-0.32);
      ctx.beginPath();
      ctx.ellipse(0, 0, 9.5, 5.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.save();
      ctx.translate(41, 17);
      ctx.rotate(0.32);
      ctx.beginPath();
      ctx.ellipse(0, 0, 9.5, 5.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = t.hi;
      ctx.strokeStyle = t.ribbon;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(32, 21, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.restore();
    }
  };

  function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /* -------------------- 3. 커스텀 다이얼로그 모달 (alert/confirm 대체) -------------------- */
  let dialogEl = null;
  let resolver = null;

  function injectDialogStyles() {
    if (document.getElementById('appDialogCSS')) return;
    const style = document.createElement('style');
    style.id = 'appDialogCSS';
    style.textContent = `
      .app-dlg-backdrop {
        position: fixed; inset: 0; z-index: 120;
        background: rgba(6, 2, 12, 0.84);
        backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px);
        display: none; align-items: center; justify-content: center;
        padding: 16px;
      }
      .app-dlg-backdrop.open { display: flex; }
      .app-dlg-box {
        width: 100%; max-width: 356px;
        border-radius: 22px; padding: 20px 16px 16px;
        background: linear-gradient(165deg, #2b0d24 0%, #150c24 62%, #0c241b 100%);
        border: 2.5px solid #ffd54f;
        box-shadow: 0 20px 50px rgba(0, 0, 0, 0.78);
        text-align: center; color: #fff;
      }
      .app-dlg-emoji { font-size: 40px; line-height: 1.1; margin-bottom: 6px; }
      .app-dlg-title {
        font-size: 19px; font-weight: 900; color: #ffd54f;
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
        margin-bottom: 10px;
      }
      .app-dlg-msg {
        font-size: 14px; font-weight: 700; color: #f8fafc;
        line-height: 1.48; white-space: pre-line;
        margin-bottom: 16px; word-break: keep-all;
      }
      .app-dlg-btns { display: flex; flex-direction: column; gap: 8px; }
      .app-dlg-btns.row { flex-direction: row; }
      .app-dlg-btn {
        flex: 1; padding: 12px 10px; border-radius: 13px; border: none;
        font-size: 14.5px; font-weight: 900; cursor: pointer;
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      }
      .app-dlg-btn:active { transform: scale(0.96); }
      .app-dlg-btn.primary {
        background: linear-gradient(180deg, #ffd54f, #f59e0b); color: #3a0b1b;
      }
      .app-dlg-btn.danger {
        background: linear-gradient(180deg, #f43f5e, #be123c); color: #fff;
      }
      .app-dlg-btn.ghost {
        background: rgba(255, 255, 255, 0.14);
        border: 1px solid rgba(255, 255, 255, 0.3); color: #fff;
      }
    `;
    document.head.appendChild(style);
  }

  function ensureDialogDOM() {
    if (dialogEl) return dialogEl;
    injectDialogStyles();
    const wrap = document.createElement('div');
    wrap.id = 'appDialogModal';
    wrap.className = 'app-dlg-backdrop';
    wrap.innerHTML =
      '<div class="app-dlg-box" role="dialog" aria-modal="true">' +
        '<div class="app-dlg-emoji" id="appDlgEmoji">🎄</div>' +
        '<div class="app-dlg-title" id="appDlgTitle">알림</div>' +
        '<div class="app-dlg-msg" id="appDlgMsg"></div>' +
        '<div class="app-dlg-btns" id="appDlgBtns"></div>' +
      '</div>';
    document.body.appendChild(wrap);
    dialogEl = wrap;
    return dialogEl;
  }

  function closeWith(val) {
    if (dialogEl) dialogEl.classList.remove('open');
    const fn = resolver;
    resolver = null;
    if (typeof fn === 'function') fn(val);
  }

  const AppDialog = {
    openCustom({ emoji = '⛪', title = '알림', message = '', buttons = [], row = false }) {
      return new Promise(resolve => {
        if (resolver) closeWith(null);
        const root = ensureDialogDOM();
        root.querySelector('#appDlgEmoji').textContent = emoji;
        root.querySelector('#appDlgTitle').textContent = title;
        root.querySelector('#appDlgMsg').textContent = message;

        const btnWrap = root.querySelector('#appDlgBtns');
        btnWrap.className = 'app-dlg-btns' + (row ? ' row' : '');
        btnWrap.innerHTML = '';

        buttons.forEach(b => {
          const el = document.createElement('button');
          el.type = 'button';
          el.className = 'app-dlg-btn ' + (b.style || 'primary');
          el.textContent = b.label;
          el.addEventListener('click', () => closeWith(b.value));
          btnWrap.appendChild(el);
        });

        resolver = resolve;
        root.classList.add('open');
      });
    },
    alert(message, title = '알림', emoji = '⛪') {
      return this.openCustom({
        emoji, title, message,
        buttons: [{ label: '확인', value: true, style: 'primary' }]
      }).then(() => {});
    },
    confirm(message, title = '확인', okText = '확인', cancelText = '취소', emoji = '❓') {
      return this.openCustom({
        emoji, title, message, row: true,
        buttons: [
          { label: cancelText, value: false, style: 'ghost' },
          { label: okText, value: true, style: 'primary' }
        ]
      }).then(v => v === true);
    },
    choose(message, title, buttons, emoji = '🧹') {
      return this.openCustom({ emoji, title, message, buttons, row: false });
    }
  };

  window.SecureUtil = SecureUtil;
  window.GiftBoxFX = GiftBoxFX;
  window.AppDialog = AppDialog;

  /* -------------------- 4. Patch 1 자가검증 -------------------- */
  window.Patch1SelfCheck = function () {
    let canvasOk = false;
    try {
      const c = document.createElement('canvas');
      c.width = 64; c.height = 64;
      GiftBoxFX.drawOnCanvas(c.getContext('2d'), 32, 32, 48, 5);
      canvasOk = true;
    } catch (e) {}

    const r = SecureUtil.randomInt(100);
    const checks = [
      { id: 1, name: 'SecureUtil 공정 난수/이스케이프', ok: (r >= 0 && r < 100 && SecureUtil.escapeHtml('<a>') === '&lt;a&gt;') },
      { id: 2, name: 'GiftBoxFX 16종 SVG 생성', ok: (GiftBoxFX.getStyleCount() === 16 && GiftBoxFX.renderSVG(3, 32).indexOf('<svg') === 0) },
      { id: 3, name: 'GiftBoxFX Canvas 벡터 렌더링', ok: canvasOk },
      { id: 4, name: 'AppDialog 커스텀 모달 API', ok: !!(AppDialog && typeof AppDialog.alert === 'function' && typeof AppDialog.confirm === 'function' && typeof AppDialog.choose === 'function') }
    ];
    const allOk = checks.every(x => x.ok);
    console.log(allOk ? '✅ [Patch 1: giftbox.js 자가검증 4/4 PASS]' : '⚠️ [Patch 1 오류]', checks);
    return { allOk, checks };
  };
})();