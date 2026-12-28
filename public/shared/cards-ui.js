// 新版默认扑克牌面：复古羊皮纸 + 西班牙式四花色（剑/杯/棒/币）+ 古典宫廷牌
// 只生成 HTML/SVG 字符串，可在斗地主、拱猪、梭哈共用。

const SUIT_SHAPES = {
  '♠': `<path d="M20 2.5 25.5 11.5 22.3 26 17.7 26 14.5 11.5Z" fill="currentColor"/><path d="M9 23.5H31L28.8 27.6H11.2Z" fill="currentColor"/><rect x="18.3" y="26.5" width="3.4" height="8.2" rx="1" fill="currentColor"/><circle cx="20" cy="36" r="3.1" fill="currentColor"/><path d="M20 6.5 22.6 12 20 21 17.4 12Z" fill="#fff" opacity=".28"/>`,
  '♥': `<path d="M10 8.5H30V15.5C30 21.8 25.6 25.2 20 25.2 14.4 25.2 10 21.8 10 15.5Z" fill="currentColor"/><path d="M10 8.5H30" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/><rect x="18.1" y="25" width="3.8" height="7" fill="currentColor"/><path d="M11.5 34.5H28.5L26.5 31H13.5Z" fill="currentColor"/><path d="M20 3v5M17.5 5.5h5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M13.5 10.5v5c0 4.4 2.6 7 6.5 7.4" fill="none" stroke="#fff" stroke-width="1.6" opacity=".35" stroke-linecap="round"/>`,
  '♣': `<path d="M11.5 34.5 27.2 8.2" stroke="currentColor" stroke-width="6.2" stroke-linecap="round"/><path d="M11.5 34.5 27.2 8.2" stroke="#fff" stroke-width="1.4" opacity=".2" stroke-linecap="round"/><circle cx="25.5" cy="10" r="5.2" fill="currentColor"/><circle cx="16.2" cy="23.5" r="4.2" fill="currentColor"/><circle cx="29.2" cy="16.2" r="3.6" fill="currentColor"/><path d="M21 9.5c2.8-3.8 6.5-4.6 9.4-3.4-2 3.4-4.6 4.8-8 4.8Z" fill="currentColor"/><path d="M14 26c-2.8 2-3.8 4.8-3.1 7.5 2.8-.8 4.8-3 5.4-6.2Z" fill="currentColor"/>`,
  '♦': `<g fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M20 2.8v5M20 32.2v5M4.8 20h5M30.2 20h5M9.2 9.2l3.5 3.5M27.3 27.3l3.5 3.5M30.8 9.2l-3.5 3.5M12.7 27.3l-3.5 3.5"/></g><circle cx="20" cy="20" r="11.3" fill="currentColor"/><circle cx="20" cy="20" r="8.4" fill="none" stroke="#fff" stroke-width="1.4" opacity=".42"/><path d="M20 12.5 27.5 20 20 27.5 12.5 20Z" fill="none" stroke="#fff" stroke-width="1.8" opacity=".55"/><circle cx="20" cy="20" r="2.1" fill="#fff" opacity=".62"/>`
};

const COURT_PALETTE = {
  '♠': { ink: '#1f2c3b', robe: '#355d8c', accent: '#d1a341', bg: '#e7d9ba', light: '#f4ead2' },
  '♥': { ink: '#711c23', robe: '#b32f38', accent: '#d4a343', bg: '#edd9b9', light: '#f6e7cf' },
  '♣': { ink: '#223927', robe: '#3f704b', accent: '#c79b39', bg: '#e5d9b8', light: '#f3ead1' },
  '♦': { ink: '#75291c', robe: '#c1542d', accent: '#d0a344', bg: '#eedcbd', light: '#f6e8d0' }
};

const PIP_LAYOUTS = {
  A: [[50, 50]],
  2: [[50, 24], [50, 76]],
  3: [[50, 19], [50, 50], [50, 81]],
  4: [[29, 24], [71, 24], [29, 76], [71, 76]],
  5: [[29, 23], [71, 23], [50, 50], [29, 77], [71, 77]],
  6: [[29, 19], [71, 19], [29, 50], [71, 50], [29, 81], [71, 81]],
  7: [[29, 18], [71, 18], [50, 34], [29, 50], [71, 50], [29, 82], [71, 82]],
  8: [[29, 18], [71, 18], [50, 34], [29, 50], [71, 50], [50, 66], [29, 82], [71, 82]],
  9: [[29, 16], [71, 16], [29, 39], [71, 39], [50, 50], [29, 61], [71, 61], [29, 84], [71, 84]],
  10: [[29, 16], [71, 16], [50, 28], [29, 39], [71, 39], [29, 61], [71, 61], [50, 72], [29, 84], [71, 84]]
};

function suitShape(suit) {
  return SUIT_SHAPES[suit] || SUIT_SHAPES['♠'];
}

export function suitIconHtml(suit, cls = '') {
  return `<span class="suit-icon ${cls}" aria-hidden="true"><svg viewBox="0 0 40 40" focusable="false">${suitShape(suit)}</svg></span>`;
}

function courtFigure(rankLabel, suit) {
  const p = COURT_PALETTE[suit] || COURT_PALETTE['♠'];
  const crown = rankLabel === 'K'
    ? `<path d="M38 43 38 28 47 36 60 22 73 36 82 28 82 43Z" fill="${p.accent}" stroke="${p.ink}" stroke-width="2.2" stroke-linejoin="round"/><circle cx="38" cy="27" r="3" fill="${p.light}" stroke="${p.ink}" stroke-width="1.4"/><circle cx="60" cy="21" r="3.5" fill="${p.light}" stroke="${p.ink}" stroke-width="1.4"/><circle cx="82" cy="27" r="3" fill="${p.light}" stroke="${p.ink}" stroke-width="1.4"/>`
    : rankLabel === 'Q'
      ? `<path d="M40 44 Q43 28 54 28 Q60 22 66 28 Q77 28 80 44Z" fill="${p.accent}" stroke="${p.ink}" stroke-width="2.2"/><circle cx="60" cy="25" r="5" fill="${p.light}" stroke="${p.ink}" stroke-width="1.8"/><path d="M34 45 Q60 36 86 45" fill="none" stroke="${p.accent}" stroke-width="3.4" stroke-linecap="round"/>`
      : `<path d="M42 44 Q44 34 51 36 L52 26 Q60 20 68 26 L69 36 Q76 34 78 44Z" fill="${p.accent}" stroke="${p.ink}" stroke-width="2.2" stroke-linejoin="round"/><path d="M60 21 66 30 60 33 54 30Z" fill="${p.light}" stroke="${p.ink}" stroke-width="1.4"/>`;
  return `<svg class="court-svg" viewBox="0 0 120 150" aria-hidden="true" focusable="false">
    <rect x="3" y="3" width="114" height="144" rx="10" fill="${p.bg}" stroke="${p.ink}" stroke-width="2.4"/>
    <rect x="8" y="8" width="104" height="134" rx="7" fill="none" stroke="${p.accent}" stroke-width="1.4"/>
    <path d="M8 48 Q60 10 112 48 L112 8 L8 8Z" fill="${p.robe}" opacity=".14"/>
    <g opacity=".55" fill="none" stroke="${p.accent}" stroke-width="1.1">
      <path d="M14 134 34 114 M106 134 86 114 M14 18 34 36 M106 18 86 36"/>
      <circle cx="20" cy="120" r="7"/><circle cx="100" cy="120" r="7"/><circle cx="20" cy="30" r="7"/><circle cx="100" cy="30" r="7"/>
    </g>
    <path d="M26 132 Q22 86 44 61 Q60 50 76 61 Q98 86 94 132Z" fill="${p.robe}" stroke="${p.ink}" stroke-width="2.4"/>
    <path d="M42 132 Q37 100 52 82 Q60 74 68 82 Q83 100 78 132Z" fill="${p.light}" stroke="${p.ink}" stroke-width="1.8"/>
    <path d="M47 72 Q60 82 73 72 L77 82 Q60 94 43 82Z" fill="${p.accent}" stroke="${p.ink}" stroke-width="1.8"/>
    <circle cx="60" cy="57" r="13.5" fill="#e8bf99" stroke="${p.ink}" stroke-width="2.2"/>
    <path d="M47 53 Q48 42 60 42 Q72 42 73 53 Q66 47 60 47 Q54 47 47 53Z" fill="${p.ink}"/>
    <circle cx="55" cy="58" r="1.5" fill="${p.ink}"/><circle cx="65" cy="58" r="1.5" fill="${p.ink}"/>
    <path d="M56 64 Q60 67 64 64" fill="none" stroke="${p.ink}" stroke-width="1.5" stroke-linecap="round"/>
    ${crown}
    <g transform="translate(41 88) scale(.95)" color="${p.ink}">${suitShape(suit)}</g>
    <path d="M17 139 H103" stroke="${p.ink}" stroke-width="2" opacity=".7"/>
    <text x="60" y="21" text-anchor="middle" font-family="Georgia,serif" font-weight="900" font-size="15" fill="${p.ink}" opacity=".82">${rankLabel}</text>
  </svg>`;
}

function jokerSvg(big) {
  const main = big ? '#b3262d' : '#252a31';
  const accent = big ? '#d5a33d' : '#8c96a3';
  return `<svg class="joker-svg" viewBox="0 0 120 150" aria-hidden="true" focusable="false">
    <rect x="4" y="4" width="112" height="142" rx="10" fill="#eee1c5" stroke="${main}" stroke-width="2.4"/>
    <rect x="9" y="9" width="102" height="132" rx="7" fill="none" stroke="${accent}" stroke-width="1.5"/>
    <g fill="none" stroke="${accent}" stroke-width="1.2" opacity=".8"><circle cx="24" cy="26" r="9"/><circle cx="96" cy="124" r="10"/><path d="M14 112 30 128 M106 22 90 38"/></g>
    <path d="M32 92 Q28 52 48 40 Q60 30 72 40 Q92 52 88 92 Q60 104 32 92Z" fill="${main}"/>
    <path d="M45 46 Q30 20 22 36 Q28 48 42 56Z M75 46 Q90 20 98 36 Q92 48 78 56Z M60 42 Q52 14 60 8 Q68 14 60 42Z" fill="${accent}" stroke="${main}" stroke-width="1.6"/>
    <circle cx="25" cy="38" r="4" fill="${main}"/><circle cx="95" cy="38" r="4" fill="${main}"/><circle cx="60" cy="10" r="4" fill="${main}"/>
    <circle cx="60" cy="68" r="20" fill="#f3e3c2" stroke="${main}" stroke-width="2"/>
    <path d="M49 65 h7 M64 65 h7" stroke="${main}" stroke-width="2.5" stroke-linecap="round"/>
    <path d="M51 77 Q60 85 69 77" fill="none" stroke="${main}" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M40 105 Q60 94 80 105 L86 134 H34Z" fill="${main}"/>
    <path d="M46 108 60 118 74 108" fill="none" stroke="${accent}" stroke-width="3" stroke-linejoin="round"/>
    <text x="60" y="27" text-anchor="middle" font-family="Georgia,serif" font-weight="900" font-size="11" fill="${main}">${big ? 'JOKER' : 'JOKER'}</text>
  </svg>`;
}

// 返回新牌面的内部 HTML
export function cardFaceHtml({ rankLabel, suit, red = false, joker = false, big = false }) {
  if (joker) {
    return `<span class="c-border"></span><span class="c-center-art joker-art">${jokerSvg(big)}</span><span class="c-joker-name">${big ? '大王' : '小王'}</span>`;
  }
  const labelKey = String(rankLabel).toUpperCase();
  let field = '';
  if (labelKey === 'J' || labelKey === 'Q' || labelKey === 'K') {
    field = `<span class="c-court">${courtFigure(labelKey, suit)}</span>`;
  } else if (PIP_LAYOUTS[labelKey]) {
    const pips = PIP_LAYOUTS[labelKey].map(([x, y]) => `<span class="c-pip" style="left:${x}%;top:${y}%">${suitIconHtml(suit)}</span>`).join('');
    field = `<span class="c-pip-field${labelKey === 'A' ? ' ace' : ''}">${pips}</span>`;
  } else {
    field = `<span class="c-pip-field"><span class="c-pip" style="left:50%;top:50%">${suitIconHtml(suit)}</span></span>`;
  }
  const corner = `<span class="c-corner tl"><b>${rankLabel}</b>${suitIconHtml(suit, 'corner-suit')}</span>`;
  const cornerBr = `<span class="c-corner br" aria-hidden="true"><b>${rankLabel}</b>${suitIconHtml(suit, 'corner-suit')}</span>`;
  return `<span class="c-border"></span>${corner}${cornerBr}${field}<span class="c-suit-seal">${suitIconHtml(suit)}</span>`;
}

export function applyCardFace(el, { rankLabel, suit, red = false, joker = false, big = false, extraClass = '' }) {
  if (!el) return el;
  el.classList.add('antique-card');
  el.classList.toggle('red', !!red);
  el.classList.toggle('joker', !!joker);
  if (joker) el.classList.add(big ? 'big' : 'small');
  else el.classList.remove('big', 'small');
  if (extraClass) el.classList.add(extraClass);
  el.innerHTML = cardFaceHtml({ rankLabel, suit, red, joker, big });
  return el;
}
