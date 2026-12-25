// The page around weights.js: reads what someone owns, keeps it in this browser,
// and draws what it can make. Nothing here talks to a server.
import {
  ADJUSTABLE, BAR_KINDS, cap, exact, fromHash, groups, inUnit, nearest, number, readList, toHash
} from './weights.js';

const $ = (id) => document.getElementById(id);
const KEY = 'home-gym-setup';
const SIZES = {
  lb: { 2: [45, 35, 25, 10, 5, 2.5, 1.25], 1: [25, 10, 5, 2.5, 1.25] },
  kg: { 2: [25, 20, 15, 10, 5, 2.5, 1.25], 1: [10, 5, 2.5, 1.25] }
};
const JUMPS = { lb: [2.5, 5, 10], kg: [1, 2.5, 5] };
const EXAMPLE = {
  lb: 'u=lb&j=5&bar=barbell,45lb,2,0&handle=2,10lb,2,5&p2=45lb*2,25lb*2,10lb*4&k=25lb*1,53lb*1',
  kg: 'u=kg&j=2.5&bar=barbell,20kg,2,0&handle=2,5kg,2,5&p2=20kg*2,10kg*2,5kg*4&k=12kg*1,24kg*1'
};
const NOTHING = { bars: [], handles: [], plates: { 2: [], 1: [] }, dumbbells: [], kettlebells: [] };

// ---- Small helpers ----

function el(tag, props = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k in node && !k.includes('-')) node[k] = v; else node.setAttribute(k, v);
  }
  node.append(...kids);
  return node;
}
const svg = (tag, props) => {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(props)) node.setAttribute(k, v);
  return node;
};
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const trim = (v) => String(Math.round(v * 1000) / 1000);
/** A total in the units shown: exact when it is a round number, else to a tenth. */
function show(x) {
  const v = inUnit(x, setup.unit);
  return Math.abs(v * 100 - Math.round(v * 100)) < 0.01 ? trim(v) : v.toFixed(1);
}
/** A size as stamped, with its unit when that isn't the one shown. */
const stamped = (p) => (p.u === setup.unit ? trim(p.v) : `${trim(p.v)} ${p.u}`);
const full = (p) => `${trim(p.v)} ${p.u}`;

// ---- What is owned ----

const store = {
  get() { try { return fromHash(localStorage.getItem(KEY) || ''); } catch { return null; } },
  set(text) { try { localStorage.setItem(KEY, text); } catch { /* private browsing: it lasts until the tab closes */ } },
  drop() { try { localStorage.removeItem(KEY); } catch { /* nothing was kept */ } }
};
// The app's own rule: pounds in the US, kilograms elsewhere.
const homeUnit = () => (/-US\b/i.test(navigator.language) || navigator.language === 'en' ? 'lb' : 'kg');

let setup;
let source; // 'mine', 'example', or 'shared'
let shown = null; // the group on screen, by id
let made = [];

function begin() {
  const shared = fromHash(location.hash);
  const mine = store.get();
  source = shared ? 'shared' : mine ? 'mine' : 'example';
  setup = shared || mine || fromHash(EXAMPLE[homeUnit()]);
  drawGear();
  drawResults();
}

/** Something about the gear changed. */
function changed() {
  if (source === 'example') source = 'mine';
  if (source === 'mine') store.set(toHash(setup));
  drawNote();
  drawHas();
  drawResults();
}

function drawNote() {
  const keys = [];
  const key = (text, act, second) => keys.push(el('button', { type: 'button', className: `key small${second ? ' second' : ''}`, textContent: text, onclick: act }));
  if (source === 'shared') {
    $('note-text').textContent = 'You’re looking at a setup someone shared. Yours hasn’t changed.';
    key('Keep this as mine', () => { leaveLink(); source = 'mine'; changed(); $('gear-title').focus(); });
    key(store.get() ? 'Back to mine' : 'Start my own', () => { leaveLink(); begin(); $('gear-title').focus(); }, true);
  } else if (source === 'example') {
    $('note-text').textContent = 'This is an example garage. Open a section and make it yours.';
    key('Start empty', () => { empty(); $('sec-bars').open = true; $('sec-bars').querySelector('summary').focus(); }, true);
  }
  $('note-keys').replaceChildren(...keys);
  $('note').hidden = !keys.length;
}
const leaveLink = () => history.replaceState(null, '', location.pathname);
const empty = () => {
  setup = { ...structuredClone(NOTHING), unit: setup.unit, jump: setup.jump };
  source = 'mine';
  leaveLink();
  drawGear();
  changed();
};

// ---- The gear, as controls ----

function drawGear() {
  drawNote();
  drawUnits();
  drawTools();
  drawPlates();
  drawLists();
  drawHas();
}

function drawUnits() {
  document.querySelectorAll('input[name="unit"]').forEach((r) => { r.checked = r.value === setup.unit; });
  const jumps = [...new Set([...JUMPS[setup.unit], setup.jump])].sort((a, b) => a - b);
  $('jumps').replaceChildren($('jumps').querySelector('legend'), ...jumps.map((j) => el('label', {},
    el('input', { type: 'radio', name: 'jump', value: j, checked: j === setup.jump, onchange: () => { setup.jump = j; changed(); } }),
    el('span', { textContent: `${j} ${setup.unit}` }))));
}

document.querySelectorAll('input[name="unit"]').forEach((radio) => {
  radio.addEventListener('change', () => {
    if (source === 'example') setup = fromHash(EXAMPLE[radio.value]);
    else {
      const jump = JUMPS[radio.value][JUMPS[setup.unit].indexOf(setup.jump)] || JUMPS[radio.value][1];
      setup = { ...setup, unit: radio.value, jump };
    }
    const was = source;
    drawGear();
    changed();
    // Changing the units of the example isn't making it yours.
    if (was === 'example') { source = was; store.drop(); drawNote(); }
  });
});

let ids = 0;
function labelled(text, control) {
  control.id = `f${ids += 1}`;
  return el('div', {}, el('label', { htmlFor: control.id, textContent: text }), control);
}
const options = (pairs, value) => pairs.map(([v, text]) => el('option', { value: v, textContent: text, selected: String(v) === String(value) }));

/** A number field that only passes on numbers it can use. */
function numberField(value, low, high, act, label) {
  const input = el('input', { type: 'text', inputMode: 'decimal', autocomplete: 'off', value });
  if (label) input.setAttribute('aria-label', label);
  input.addEventListener('input', () => {
    const v = input.value.trim() === '' ? low : number(input.value);
    const good = v >= low && v <= high;
    input.setAttribute('aria-invalid', String(!good));
    if (good) act(v);
  });
  return input;
}

function drawTools() {
  const row = (tool, list, i, isBar) => {
    const name = isBar ? 'bar' : 'handles';
    const unit = el('select', { ariaLabel: 'Unit' }, ...options([['lb', 'lb'], ['kg', 'kg']], tool.u));
    unit.addEventListener('change', () => { tool.u = unit.value; changed(); });
    const weight = numberField(trim(tool.v), 0, 300, (v) => { tool.v = v; changed(); });
    const hole = el('select', {}, ...options([[2, '2 inch'], [1, '1 inch']], tool.hole));
    hole.addEventListener('change', () => { tool.hole = Number(hole.value); drawPlates(); changed(); });
    const max = numberField(tool.max || '', 0, 30, (v) => { tool.max = Math.floor(v); changed(); });
    max.placeholder = 'Any';
    const first = isBar
      ? labelled('Kind', el('select', { onchange: (e) => { tool.kind = e.target.value; changed(); } }, ...options(Object.entries(BAR_KINDS), tool.kind)))
      : labelled('How many', numberField(tool.count, 1, 20, (v) => { tool.count = Math.floor(v); changed(); }));
    const weighs = labelled(isBar ? 'Weight' : 'Weight of each', weight);
    const beside = el('div', { className: 'weight' });
    weighs.append(beside);
    beside.append(weight, unit);
    return el('fieldset', { className: 'tool' },
      el('legend', { className: 'sr', textContent: isBar ? `Bar ${i + 1}` : `Handles ${i + 1}` }),
      first, weighs, labelled('Plate hole', hole), labelled('Most plates a side', max),
      el('button', {
        type: 'button', className: 'drop', textContent: `Remove ${isBar ? 'this bar' : 'these handles'}`,
        onclick: () => { list.splice(i, 1); drawTools(); drawPlates(); changed(); $(isBar ? 'add-bar' : 'add-handle').focus(); }
      }, el('span', { className: 'sr', textContent: ` (${name} ${i + 1})` })));
  };
  $('bars').replaceChildren(...setup.bars.map((b, i) => row(b, setup.bars, i, true)));
  $('handles').replaceChildren(...setup.handles.map((h, i) => row(h, setup.handles, i, false)));
  $('add-bar').disabled = setup.bars.length >= 8;
  $('add-handle').disabled = setup.handles.length >= 8;
}
const added = (list) => { drawTools(); drawPlates(); changed(); $(list).lastElementChild.querySelector('select, input').focus(); };
$('add-bar').onclick = () => {
  setup.bars.push({ kind: 'barbell', v: setup.unit === 'kg' ? 20 : 45, u: setup.unit, hole: 2, max: 0 });
  added('bars');
};
$('add-handle').onclick = () => {
  setup.handles.push({ count: 2, v: setup.unit === 'kg' ? 5 : 10, u: setup.unit, hole: 2, max: 5 });
  added('handles');
};

function drawPlates() {
  const holes = [2, 1].filter((h) => h === 2 ? !onlyThin() : usesThin());
  $('plates').replaceChildren(
    el('p', { className: 'fine', textContent: 'Count single plates, not pairs.' }),
    ...holes.flatMap((hole) => {
      const box = el('div');
      drawSizes(box, hole);
      return holes.length > 1 || hole === 1 ? [el('h3', { textContent: hole === 2 ? '2 inch plates' : '1 inch plates' }), box] : [box];
    })
  );
}
const tools = () => [...setup.bars, ...setup.handles];
const usesThin = () => tools().some((t) => t.hole === 1) || setup.plates[1].length > 0;
const onlyThin = () => usesThin() && !tools().some((t) => t.hole === 2) && !setup.plates[2].length;

const extra = { 2: [], 1: [] }; // sizes added by hand and not counted yet
function drawSizes(box, hole) {
  const list = setup.plates[hole];
  const sizes = [...SIZES[setup.unit][hole].map((v) => ({ v, u: setup.unit })), ...list, ...extra[hole]]
    .filter((s, i, all) => all.findIndex((o) => o.v === s.v && o.u === s.u) === i)
    .sort((a, b) => exact(b.v, b.u) - exact(a.v, a.u));
  const rows = sizes.map((size) => {
    const owned = () => list.find((p) => p.v === size.v && p.u === size.u);
    const set = (n) => {
      const has = owned();
      if (has && n) has.n = n;
      else if (has) list.splice(list.indexOf(has), 1);
      else if (n) list.push({ v: size.v, u: size.u, n });
      if (!n) extra[hole].push(size);
      row.classList.toggle('none', !n);
      changed();
    };
    const count = numberField(owned()?.n || 0, 0, 60, (n) => set(Math.floor(n)), `How many ${full(size)} plates`);
    count.inputMode = 'numeric';
    count.addEventListener('focus', () => count.select());
    const step = (by) => () => {
      const n = Math.min(60, Math.max(0, (owned()?.n || 0) + by));
      count.value = n;
      count.setAttribute('aria-invalid', 'false');
      set(n);
    };
    const row = el('div', { className: `many${owned() ? '' : ' none'}` },
      el('span', { className: 'num', textContent: full(size) }),
      el('div', { className: 'stepper' },
        el('button', { type: 'button', ariaLabel: `One fewer ${full(size)} plate`, textContent: '−', onclick: step(-1) }),
        count,
        el('button', { type: 'button', ariaLabel: `One more ${full(size)} plate`, textContent: '+', onclick: step(1) })));
    return row;
  });
  const v = el('input', { type: 'text', inputMode: 'decimal', autocomplete: 'off', id: `other${hole}` });
  const u = el('select', { ariaLabel: 'Unit' }, ...options([['lb', 'lb'], ['kg', 'kg']], setup.unit));
  const add = () => {
    const size = { v: number(v.value), u: u.value };
    const good = size.v > 0 && size.v <= 100;
    v.setAttribute('aria-invalid', String(!good));
    if (!good) return v.focus();
    extra[hole].push(size);
    drawSizes(box, hole);
    [...box.querySelectorAll('.stepper input')].find((i) => i.getAttribute('aria-label') === `How many ${full(size)} plates`).focus();
  };
  v.addEventListener('keydown', (e) => { if (e.key === 'Enter') add(); });
  box.replaceChildren(...rows, el('div', { className: 'other' },
    el('label', { htmlFor: v.id, textContent: 'Another size' }), v, u,
    el('button', { type: 'button', className: 'add', textContent: 'Add', onclick: add })));
}

// Dumbbells and kettlebells are typed as lists.
const repeat = (list, times) => list.flatMap((d) => Array(times(d.n)).fill(stamped(d))).join(', ');
function drawLists() {
  $('pairs').value = repeat(setup.dumbbells, (n) => Math.floor(n / 2));
  $('singles').value = repeat(setup.dumbbells, (n) => n % 2);
  $('bells').value = repeat(setup.kettlebells, (n) => n);
  ['pairs', 'singles', 'bells'].forEach((id) => { $(id).removeAttribute('aria-invalid'); $(`${id}-bad`).textContent = ''; });
}
function readField(id) {
  const { items, bad } = readList($(id).value, setup.unit);
  $(id).setAttribute('aria-invalid', String(bad.length > 0));
  // Wait for the end of the typing before calling something wrong.
  if (!bad.length) $(`${id}-bad`).textContent = '';
  return { items, bad };
}
function readDumbbells() {
  const all = new Map();
  for (const [id, each] of [['pairs', 2], ['singles', 1]]) {
    for (const d of readField(id).items) {
      const key = full(d);
      all.set(key, { ...d, n: Math.min(60, (all.get(key)?.n || 0) + d.n * each) });
    }
  }
  setup.dumbbells = [...all.values()].sort((a, b) => exact(a.v, a.u) - exact(b.v, b.u)).slice(0, 40);
  changed();
}
$('pairs').addEventListener('input', readDumbbells);
$('singles').addEventListener('input', readDumbbells);
$('bells').addEventListener('input', () => { setup.kettlebells = readField('bells').items.slice(0, 40); changed(); });
['pairs', 'singles', 'bells'].forEach((id) => $(id).addEventListener('change', () => {
  const { bad } = readField(id);
  $(`${id}-bad`).textContent = bad.length ? `Can’t read ${bad.map((b) => `“${b}”`).join(', ')}. Use numbers with commas between them.` : '';
}));

$('dial').append(...options(ADJUSTABLE.map(([name], i) => [i, name])));
$('add-dial').onclick = () => {
  const [name, kind, weights] = ADJUSTABLE[$('dial').value];
  const list = setup[kind];
  const each = kind === 'dumbbells' ? 2 : 1;
  for (const v of weights) {
    const has = list.find((d) => d.v === v && d.u === 'lb');
    if (has) has.n = Math.max(has.n, each); else list.push({ v, u: 'lb', n: each });
  }
  list.sort((a, b) => exact(a.v, a.u) - exact(b.v, b.u));
  drawLists();
  changed();
  say(`Added ${name}.`);
};

/** Each closed section says what is in it. */
function drawHas() {
  const many = (list, word) => (list.length > 4
    ? `${list.length} sizes, ${stamped(list[0])} to ${full(list[list.length - 1])}`
    : list.map((p) => stamped(p) + (word(p.n) > 1 ? `×${word(p.n)}` : '')).join(', '));
  const plates = [...setup.plates[2], ...setup.plates[1]].sort((a, b) => exact(b.v, b.u) - exact(a.v, a.u));
  $('has-bars').textContent = setup.bars.map(full).join(', ') || 'None';
  $('has-plates').textContent = plates.map((p) => `${stamped(p)}×${p.n}`).join(', ') || 'None';
  $('has-dumbbells').textContent = [
    ...setup.handles.map((h) => `${h.count} × ${full(h)} ${h.count === 1 ? 'handle' : 'handles'}`),
    ...(setup.dumbbells.length ? [many(setup.dumbbells, () => 1)] : [])
  ].join(', ') || 'None';
  $('has-kettlebells').textContent = many(setup.kettlebells, (n) => n) || 'None';
}

// ---- What it makes ----

function nameOf(g) {
  if (g.kind === 'one') return 'One dumbbell';
  if (g.kind === 'two') return 'Two dumbbells';
  if (g.kind === 'kettlebell') return 'Kettlebells';
  const name = BAR_KINDS[g.bar.kind];
  return setup.bars.filter((b) => b.kind === g.bar.kind).length > 1 ? `${name}, ${full(g.bar)}` : name;
}
const stepOf = (g) => `${show(g.step)} ${setup.unit}`;
const plates = (side) => side.map((p) => Array(p.k).fill(stamped(p)).join(' + ')).join(' + ');
const howTo = (item, g) => {
  if (item.fixed) {
    const own = item.u === setup.unit ? '' : ` (${full(item)})`;
    if (g.kind === 'kettlebell') return `Kettlebell${item.n > 1 ? `, you have ${item.n}` : ''}${own}`;
    return (g.kind === 'two' ? 'Fixed pair' : 'Fixed dumbbell') + own;
  }
  return item.side.length ? plates(item.side) : g.kind === 'bar' ? 'Empty bar' : 'Empty handle';
};

function drawResults() {
  made = groups(setup);
  const any = made.length > 0;
  $('empty').hidden = any;
  $('results').hidden = !any;
  if (!any) { $('summary').textContent = ''; stopLooking(); return; }
  if (!made.some((g) => g.id === shown)) shown = made[0].id;
  $('which').replaceChildren($('which').querySelector('legend'), ...made.map((g) => el('label', {},
    el('input', { type: 'radio', name: 'which', value: g.id, checked: g.id === shown, onchange: () => { shown = g.id; drawGroup(); } }),
    el('span', { textContent: nameOf(g) }))));
  $('which').hidden = made.length < 2;
  drawGroup();
  lookForBuys();
}

function drawGroup() {
  const g = made.find((m) => m.id === shown);
  const low = g.items[0].x;
  const high = g.items[g.items.length - 1].x;
  const u = setup.unit;
  const span = g.items.length > 1 ? `${show(low)} to ${show(high)} ${u}` : `${show(low)} ${u}`;
  $('range').textContent = span;
  $('range').dataset.name = nameOf(g); // a printed list says what it is for
  const widest = g.gaps.reduce((w, gap) => (!w || gap.to - gap.from > w.to - w.from ? gap : w), null);
  const each = g.kind === 'two' ? ' in each hand' : '';
  const count = `${plural(g.items.length, 'weight')}${each}.`;
  $('holes').textContent = widest
    ? `${count} ${plural(g.missing, 'step')} of ${stepOf(g)} missing. The biggest jump is ${show(widest.from)} to ${show(widest.to)}.`
    : g.items.length > 1 ? `${count} No jump bigger than ${stepOf(g)}.` : count;
  $('summary').textContent = `${nameOf(g)}: ${span}. ${$('holes').textContent}`;
  drawStrip(g, low, high);
  drawList(g);
  $('want-unit').textContent = u;
  answer();
}

function drawStrip(g, low, high) {
  if (g.items.length < 2) return $('strip').replaceChildren();
  const at = (x) => ((x - low) / (high - low)) * 1000;
  const art = svg('svg', { viewBox: '0 0 1000 56', preserveAspectRatio: 'none', 'aria-hidden': 'true' });
  g.gaps.forEach((gap) => art.append(svg('rect', { class: 'hole', x: at(gap.from), y: 8, width: at(gap.to) - at(gap.from), height: 40 })));
  art.append(svg('line', { class: 'axis', x1: 0, x2: 1000, y1: 48, y2: 48 }));
  g.items.forEach((i) => art.append(svg('line', { class: 'mark', x1: at(i.x), x2: at(i.x), y1: 8, y2: 48 })));
  $('strip').replaceChildren(art, el('div', { className: 'ends', ariaHidden: 'true' }, el('span', { textContent: show(low) }), el('span', { textContent: show(high) })));
}

function drawList(g) {
  // A jump of one missed step is on the line above and in the count. A row for each would
  // double the list, so only the wider ones get one.
  const holes = new Map(g.gaps.filter((gap) => gap.missing > 1).map((gap) => [gap.after, gap]));
  const loads = g.items.some((i) => !i.fixed);
  const body = el('tbody');
  g.items.forEach((item, i) => {
    const stack = el('span', { className: 'stack', ariaHidden: 'true' });
    (item.side || []).forEach((p) => {
      // As tall as it is heavy, up to a 45.
      const height = 10 + 24 * Math.min(1, inUnit(exact(p.v, p.u), 'lb') / 45) ** 0.6;
      for (let k = 0; k < p.k; k += 1) stack.append(el('i', { style: `height:${height.toFixed(0)}px` }));
    });
    body.append(el('tr', {},
      el('th', { scope: 'row', textContent: show(item.x) }),
      el('td', { className: item.side?.length ? '' : 'words', textContent: howTo(item, g) }),
      ...(loads ? [el('td', { className: 'drawn' }, ...(item.side?.length ? [stack] : []))] : [])));
    const gap = holes.get(i);
    if (gap) {
      body.append(el('tr', { className: 'gap' }, el('td', {
        colSpan: loads ? 3 : 2, textContent: `Nothing until ${show(gap.to)}. ${plural(gap.missing, 'step')} missing.`
      })));
    }
  });
  const head = [el('th', { scope: 'col', textContent: setup.unit }),
    el('th', { scope: 'col', textContent: !loads ? 'What it is' : g.kind === 'two' ? 'Each end of each dumbbell' : 'Each side' })];
  if (loads) head.push(el('td'));
  $('list').replaceChildren(el('table', {},
    el('caption', { className: 'sr', textContent: `${nameOf(g)}: every weight, lightest first` }),
    el('thead', {}, el('tr', {}, ...head)), body));
}

function answer() {
  const g = made.find((m) => m.id === shown);
  const v = number($('want').value);
  if (!g || !(v > 0)) { $('answer').textContent = ''; return; }
  const { hit, under, over } = nearest(g.items, exact(v, setup.unit));
  const how = (i) => {
    if (i.fixed || !i.side.length) return howTo(i, g).toLowerCase();
    return `${plates(i.side)} on each ${g.kind === 'bar' ? 'side' : 'end'}`;
  };
  const near = [under, over].filter(Boolean).map((i) => `${show(i.x)} (${how(i)})`);
  $('answer').textContent = hit ? `Yes: ${how(hit)}.` : `No. The nearest ${near.length > 1 ? 'are' : 'is'} ${near.join(' and ')}.`;
}
$('want').addEventListener('input', answer);

// ---- What to buy next, worked out on another thread ----

let looker = null;
let wait = 0;
function stopLooking() { clearTimeout(wait); looker?.terminate(); looker = null; }
function lookForBuys() {
  stopLooking();
  const missing = made.reduce((n, g) => n + g.missing, 0);
  if (!missing) return drawBuys([]);
  $('buy').setAttribute('aria-busy', 'true');
  wait = setTimeout(() => {
    looker = new Worker(new URL('./suggest.js', import.meta.url), { type: 'module' });
    looker.onmessage = ({ data }) => { stopLooking(); drawBuys(data); };
    looker.onerror = () => { stopLooking(); drawBuys([]); };
    looker.postMessage(setup);
  }, 150);
}

function nameBuy(b) {
  const size = full(b);
  if (b.what === 'kettlebell') return `a ${size} kettlebell`;
  if (b.what === 'dumbbell') return `a pair of ${size} dumbbells`;
  const thin = b.hole === 1 ? ' (1 inch)' : '';
  const how = { 1: `one more ${size} plate`, 2: `two ${size} plates`, 3: `three ${size} plates`, 4: `four ${size} plates` }[b.n];
  return how + thin;
}
function drawBuys(list) {
  const box = $('buy');
  box.removeAttribute('aria-busy');
  const missing = made.reduce((n, g) => n + g.missing, 0);
  if (!missing) {
    const lone = made.every((g) => g.items.length === 1);
    box.replaceChildren(el('p', { className: 'thing', textContent: lone ? 'Add a bit more to see your gaps.' : 'No gaps. Nothing to buy.' }),
      ...(lone ? [] : [el('p', { textContent: `Everything goes up by ${setup.jump} ${setup.unit} or less${made.some((g) => g.kind === 'kettlebell') ? ', kettlebells aside' : ''}.` })]));
    return;
  }
  if (!list.length) {
    const most = cap(setup.unit);
    box.replaceChildren(el('p', { className: 'thing', textContent: 'No cheap fix.' }),
      el('p', { textContent: `No single purchase up to ${full(most)} fills any of the ${plural(missing, 'missing step')}.` }));
    return;
  }
  const [best, ...rest] = list;
  const where = best.fills.map((f) => ({ ...f, g: made.find((g) => g.id === f.id) })).filter((f) => f.g);
  const shrunk = where.filter((f) => f.after < f.before);
  box.replaceChildren(
    el('p', { className: 'thing', textContent: `Buy next: ${nameBuy(best)}` }),
    el('p', { textContent: `Fills ${best.filled} of your ${plural(best.total, 'missing step')}.` }),
    ...(shrunk.length ? [el('ul', {}, ...shrunk.map((f) => el('li', { textContent: `${nameOf(f.g)}: biggest jump goes from ${show(f.before)} to ${show(f.after)} ${setup.unit}` })))] : []),
    ...(rest.length ? [el('p', { className: 'fine', textContent: `Also helps: ${rest.slice(0, 3).map((b) => `${nameBuy(b)} (fills ${b.filled})`).join(', ')}.` })] : []),
    el('button', { type: 'button', className: 'add', textContent: 'Try it in my gear', onclick: () => tryIt(best) }));
}
function tryIt(b) {
  const list = b.what === 'plate' ? setup.plates[b.hole] : b.what === 'dumbbell' ? setup.dumbbells : setup.kettlebells;
  const before = structuredClone(setup);
  const was = source;
  const has = list.find((p) => p.v === b.v && p.u === b.u);
  if (has) has.n += b.n; else list.push({ v: b.v, u: b.u, n: b.n });
  list.sort((x, y) => exact(x.v, x.u) - exact(y.v, y.u));
  drawPlates();
  drawLists();
  changed();
  $('makes-title').focus();
  undoable(`Added ${nameBuy(b)}.`, before, was);
}

// ---- Share, clear, print ----

const say = (text) => { $('said').textContent = text; };
/** Says what happened, at the top of the results and under the gear, with a way back. */
function undoable(text, before, was) {
  $('note-text').textContent = text;
  $('note-keys').replaceChildren(el('button', {
    type: 'button', className: 'key second small', textContent: 'Undo',
    onclick: () => {
      setup = before;
      source = was;
      if (was === 'mine') store.set(toHash(setup));
      else store.drop();
      drawGear();
      drawResults();
      $('gear-title').focus();
    }
  }));
  $('note').hidden = false;
}

$('share').onclick = async () => {
  const link = `${location.origin}${location.pathname}#${toHash(setup)}`;
  $('link-out').hidden = true;
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ title: 'My home gym', url: link }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  try {
    await navigator.clipboard.writeText(link);
    say('Link copied. Whoever opens it sees this setup.');
  } catch {
    $('link').value = link;
    $('link-out').hidden = false;
    $('link').focus();
    $('link').select();
  }
};
$('clear').onclick = () => {
  const before = structuredClone(setup);
  const was = source;
  empty();
  store.drop();
  undoable('Cleared.', before, was);
  $('note').querySelector('button').focus();
};
$('print').onclick = () => window.print();

// A link to another setup, opened in this tab.
addEventListener('hashchange', () => { if (fromHash(location.hash)) begin(); });

for (const id of ['gear-title', 'makes-title']) $(id).tabIndex = -1;
begin();
$('tool').hidden = false;
