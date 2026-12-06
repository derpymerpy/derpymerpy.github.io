const contourBackdrop = document.querySelector('.contour-backdrop');

function syncContourMotion() {
  contourBackdrop.classList.toggle('drifting', window.scrollY < 1 && !document.hidden);
}

window.addEventListener('scroll', syncContourMotion, {passive: true});
document.addEventListener('visibilitychange', syncContourMotion);
window.addEventListener('pageshow', syncContourMotion);
syncContourMotion();

// An affine map x ↦ ax + b represents (b, a) in C_n ⋊ ⟨q⟩.
// The buttons compose on the left: translation adds to b, scaling multiplies a and b.
const modulusSlider = document.querySelector('#modulus-slider');
const edges = document.querySelector('#orbit-edges');
const points = document.querySelector('#orbit-points');
const trace = document.querySelector('#orbit-trace');
const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
let modulus;
let multiplier;
let a;
let b = 0;
let start = 1;

function svgNode(tag, attributes) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  return node;
}

function position(x, radius = 94) {
  const angle = 2 * Math.PI * x / modulus - Math.PI / 2;
  return {x: 200 + radius * Math.cos(angle), y: 120 + radius * Math.sin(angle)};
}

function mapPoint(x) {
  return (a * x + b) % modulus;
}

function chooseAction(n) {
  // A unit whose third or fourth power is 1 and whose square is not 1
  // has exactly the requested order. Inversion is available for every n ≥ 3.
  for (const order of [3, 4]) {
    for (let q = 2; q < n; q++) {
      if (q ** order % n === 1 && q ** 2 % n !== 1) return {q, order};
    }
  }
  return {q: n - 1, order: 2};
}

function orbitOf(x) {
  const orbit = [];
  do {
    orbit.push(x);
    x = mapPoint(x);
  } while (x !== orbit[0]);
  return orbit;
}

function drawEdge(x, active) {
  const y = mapPoint(x);
  const from = position(x);
  const to = position(y);
  const midX = (from.x + to.x) / 2, midY = (from.y + to.y) / 2;
  const dx = to.x - from.x, dy = to.y - from.y;
  let segment;
  if (x === y) {
    const inner = position(x, 66);
    const ox = (inner.y - from.y) * .48, oy = (from.x - inner.x) * .48;
    segment = 'C ' + [inner.x + ox, inner.y + oy, inner.x - ox, inner.y - oy, to.x, to.y].join(' ');
  } else {
    // Offset the control point so opposite directions use different curves.
    const cx = 200 + .58 * (midX - 200) - .13 * dy;
    const cy = 120 + .58 * (midY - 120) + .13 * dx;
    segment = 'Q ' + [cx, cy, to.x, to.y].join(' ');
    const angle = Math.atan2(dy, dx) * 180 / Math.PI;
    edges.append(svgNode('path', {
      class: active ? 'edge-arrow active' : 'edge-arrow',
      d: 'M-3.5 -2.5 3.5 0 -3.5 2.5Z',
      transform: 'translate(' + [(midX + cx) / 2, (midY + cy) / 2].join(' ') + ') rotate(' + angle + ')'
    }));
  }
  edges.append(svgNode('path', {
    class: active ? 'orbit-edge active' : 'orbit-edge',
    d: 'M ' + from.x + ' ' + from.y + ' ' + segment
  }));
  return segment;
}

function drawPoint(x, active) {
  const pos = position(x), label = position(x, 110);
  const node = svgNode('g', {
    class: active ? 'residue active' : 'residue', 'data-point': x, role: 'radio',
    tabindex: x === start ? 0 : -1, 'aria-label': 'Residue ' + x, 'aria-checked': x === start
  });
  node.append(svgNode('circle', {class: 'hit', cx: pos.x, cy: pos.y, r: 14}));
  node.append(svgNode('circle', {class: 'dot', cx: pos.x, cy: pos.y, r: x === start ? 5 : 3.2}));
  const number = svgNode('text', {x: label.x, y: label.y});
  number.textContent = x;
  node.append(number);
  points.append(node);
}

function render(animate = false) {
  const orbit = orbitOf(start);
  const residues = Array.from({length: modulus}, (_, x) => x);
  const segments = [];
  edges.replaceChildren();
  points.replaceChildren();
  trace.replaceChildren();
  // Draw the selected orbit last so that its intersections stay legible.
  for (const x of [...residues.filter(x => !orbit.includes(x)), ...orbit]) {
    segments[x] = drawEdge(x, orbit.includes(x));
  }
  for (const x of residues) drawPoint(x, orbit.includes(x));
  document.querySelector('#affine-map').textContent = 'x ↦ ' + (a === 1 ? '' : a) + 'x' + (b ? ' + ' + b : '');
  document.querySelector('#product').textContent = [...orbit, start].join(' → ');
  if (animate && !motion.matches) {
    const pos = position(start);
    const particle = svgNode('circle', {class: 'orbit-particle', r: 4.2});
    const animation = svgNode('animateMotion', {
      path: 'M ' + pos.x + ' ' + pos.y + ' ' + orbit.map(x => segments[x]).join(' '),
      dur: Math.min(4, orbit.length * .7) + 's', begin: 'indefinite', fill: 'freeze'
    });
    particle.append(animation);
    trace.append(particle);
    animation.beginElement();
  }
}

function resetMap() {
  modulus = modulusSlider.valueAsNumber;
  const action = chooseAction(modulus);
  multiplier = action.q;
  a = multiplier;
  b = 0;
  start = 1;
  const scale = document.querySelector('#scale');
  document.querySelector('#modulus-value').textContent = modulus;
  document.querySelector('#cyclic-order').textContent = modulus;
  document.querySelector('#action-order').textContent = action.order;
  const multiplierLabel = a === modulus - 1 ? '−1' : String(a);
  scale.textContent = '× ' + multiplierLabel;
  scale.setAttribute('aria-label', 'Multiply each output by ' + multiplierLabel);
  render();
}

modulusSlider.addEventListener('input', resetMap);
document.querySelector('#group-reset').addEventListener('click', resetMap);
document.querySelector('#translate').addEventListener('click', () => {
  b = (b + 1) % modulus;
  render(true);
});
document.querySelector('#scale').addEventListener('click', () => {
  a = a * multiplier % modulus;
  b = b * multiplier % modulus;
  render(true);
});
points.addEventListener('click', event => {
  const node = event.target.closest('[data-point]');
  if (!node) return;
  start = Number(node.dataset.point);
  render(true);
  points.querySelector('[tabindex="0"]').focus({preventScroll: true});
});
points.addEventListener('keydown', event => {
  const forward = ['ArrowRight', 'ArrowDown'].includes(event.key);
  const backward = ['ArrowLeft', 'ArrowUp'].includes(event.key);
  if (!forward && !backward && !['Enter', ' '].includes(event.key)) return;
  event.preventDefault();
  if (forward || backward) start = (start + (forward ? 1 : modulus - 1)) % modulus;
  render(true);
  points.querySelector('[tabindex="0"]').focus({preventScroll: true});
});
resetMap();
document.querySelector('#group-controls').hidden = false;
for (const panel of document.querySelectorAll('.modulus-control, .group-plot, .group-console')) panel.hidden = false;
