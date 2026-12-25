// Original pixel lettering. Keep real accessible labels on the controls.
function drawTitle() {
  const letters = [
    'M1 0H7V2H2V3.5H6V4.5H7V8H6V9H0V7H5V5.5H1V4.5H0V1H1Z',
    'M0 0H2V1.5H3V3H4V4.5H5V0H7V9H5V7.5H4V6H3V4.5H2V9H0Z',
    'M1 0H6V1H7V9H5V6H2V9H0V1H1ZM2 2V4H5V2Z',
    'M0 0H2V3.5H3V2.5H4V1H5V0H7V2H6V3.5H5V5.5H6V7H7V9H5V8H4V6.5H3V5.5H2V9H0Z',
    'M0 0H7V2H2V3.5H6V5.5H2V7H7V9H0Z',
    'M0 0H6V1H7V4H6V5H7V8H6V9H0V7H5V5.5H2V3.5H5V2H0Z',
    'M0 0H5V1H6V2H7V7H6V8H5V9H0ZM2 2V7H4V6H5V3H4V2Z'
  ];
  const gradient = (id, colors) => `<linearGradient id="${id}" x2="0%" y2="100%">${colors.map(([offset, color]) => `<stop offset="${offset}%" stop-color="${color}"/>`).join('')}</linearGradient>`;
  const glyphs = letters.map((path, i) => {
    const gold = i >= 5;
    const edge = gold ? '#9c391d' : '#00656c';
    return `<g transform="translate(${8 * i + (gold ? 1.6 : 0)} 0)">
      <path d="${path}" transform="translate(0 1.25)" stroke="${edge}" stroke-width=".4" fill="${edge}"/>
      <path d="${path}" transform="translate(0 .55)" fill="${gold ? '#f16b24' : '#00af87'}"/>
      <path d="${path}" fill="url(#${gold ? 'gold' : 'green'})"/>
    </g>`;
  }).join('');
  const outline = letters.map((path, i) => `<path transform="translate(${i * 8 + (i >= 5 ? 1.6 : 0)} 0)" d="${path}"/>`).join('');
  document.getElementById('title').innerHTML = `<svg viewBox="0 0 56.6 10.5" aria-hidden="true" fill-rule="evenodd">
    <defs>
      ${gradient('green', [[0,'#dcffda'],[8,'#dcffda'],[8,'#81ffb4'],[50,'#54ff97'],[50,'#35f690'],[100,'#1ee59a']])}
      ${gradient('gold', [[0,'#fffad0'],[8,'#fffad0'],[8,'#ffe87d'],[50,'#ffcf53'],[50,'#ffbd39'],[100,'#ff9c2d']])}
      <g id="outline" fill="#0b0826" stroke="#0b0826" stroke-width="1.15">${outline}</g>
    </defs>
    <use href="#outline" y="1.65"/><use href="#outline" y=".8"/><use href="#outline"/>${glyphs}
    <path id="shine" fill="#fff8c8" d="M-3 1h.6v1.1h.9v.6h-.9v1.1H-3V2.7h-.9v-.6h.9z"/>
    <use href="#shine" x="62" y="4"/>
  </svg>`;
}

function lettering(element, text) {
  const font = {
    A:[14,27,27,31,27,27,27], E:[31,24,24,30,24,24,31], G:[15,24,24,27,27,27,15],
    I:[15,6,6,6,6,6,15], L:[24,24,24,24,24,24,31], M:[17,27,31,31,27,27,27],
    N:[19,27,31,31,31,27,25], P:[30,27,27,30,24,24,24], R:[30,27,27,30,28,30,27],
    S:[15,24,24,14,3,3,30], T:[31,31,6,6,6,6,6], U:[27,27,27,27,27,27,14],
    Y:[27,27,27,14,6,6,6], ' ':[]
  };
  let d = '';
  [...text].forEach((letter, i) => font[letter].forEach((row, y) => {
    for (let x = 0; x < 5; x++) if (row & (16 >> x)) d += `M${6 * i + x} ${y}h1v1h-1z`;
  }));
  element.innerHTML = `<svg viewBox="0 0 ${6 * text.length - 1} 7" aria-hidden="true"><path d="${d}" fill="currentColor"/></svg>`;
}

class UI {
  constructor(game) {
    this.game = game;
    this.sound = true;
    this.nodes = Object.fromEntries([...document.querySelectorAll('[id]')].map(el => [el.id, el]));
    drawTitle();
    lettering(document.querySelector('[data-pixel]'), 'START GAME');
    this.refresh();
  }

  updateStats() {
    const g = this.game, n = this.nodes;
    n.best.textContent = String(g.best).padStart(4, '0');
    n.score.textContent = String(g.score).padStart(4, '0');
    n.speed.textContent = g.speed * g.multiplier + '/s';
  }

  refresh() {
    const g = this.game, n = this.nodes;
    const running = g.state === 'playing', menu = g.state === 'menu';
    const paused = g.state === 'paused', ended = g.state === 'gameover';
    document.body.dataset.state = g.state;
    n.menu.hidden = !menu;
    n.scoreStat.hidden = n.speedStat.hidden = menu;
    n.pause.hidden = menu || ended;
    n.pause.setAttribute('aria-label', paused ? 'Resume' : 'Pause');
    n.pause.querySelector('path').setAttribute('d', paused ? 'M4 2v16l13-8z' : 'M4 3h4v14H4zm8 0h4v14h-4z');
    this.updateStats();
    for (const button of n.rates.children) {
      button.setAttribute('aria-pressed', Number(button.dataset.rate) === g.multiplier);
    }
    n.auto.setAttribute('aria-checked', g.auto);
    n.sound.setAttribute('aria-pressed', this.sound);
    n.badge.hidden = !g.auto || menu;
    n.overlay.hidden = menu || running;
    if (ended || paused) {
      n.message.textContent = paused ? 'Paused' : g.food === null ? 'Board cleared!' : 'Game over';
      n.result.textContent = `Score: ${g.score}` + (ended && g.record ? ' · New high score!' : ` · Best: ${g.best}`);
      const label = paused ? 'Resume' : 'Play Again';
      n.again.setAttribute('aria-label', label);
      lettering(n.againText, label.toUpperCase());
      if (ended) n.overlay.style.animationDelay = '.25s';
      else n.overlay.style.animationDelay = '0s';
    }
  }

  effect(name) {
    const n = this.nodes;
    if (name === 'eat') n.score.animate([{ transform: 'scale(1.45)' }, { transform: 'scale(1)' }], 240);
    if (name === 'die') n.arena.animate([0, -9, 7, -5, 3, 0].map(x => ({ transform: `translateX(${x}px)`, filter: `brightness(${1 + Math.abs(x) / 10})` })), 280);
    if (name === 'start') n.arena.animate([{ opacity: .4, transform: 'scale(.92)' }, { opacity: 1, transform: 'scale(1)' }], 260);
    if (!this.sound || !window.AudioContext) return;
    this.audio ??= new AudioContext();
    const ctx = this.audio;
    if (ctx.state === 'suspended') ctx.resume();
    const tones = { eat: [640, 1040], die: [250, 160, 90], start: [440, 660, 880], toggle: [550] };
    tones[name].forEach((frequency, i) => {
      const t = ctx.currentTime + i * .08;
      const osc = ctx.createOscillator(), volume = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = frequency;
      volume.gain.setValueAtTime(.14, t);
      volume.gain.exponentialRampToValueAtTime(.001, t + .16);
      osc.connect(volume).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + .17);
    });
  }
}
