// The math behind the home gym plate calculator. No page code in here, so
// `node --test` can run it.
//
// A setup is what someone owns:
//   {
//     unit: 'lb' | 'kg',        what totals are shown in
//     jump: 5,                  the biggest step they are happy with, in `unit`
//     bars:    [{ kind, v, u, hole, max }],
//     handles: [{ v, u, count, hole, max }],
//     plates:  { 2: [{ v, u, n }], 1: [...] },   by hole size in inches, single plates
//     dumbbells:  [{ v, u, n }],
//     kettlebells: [{ v, u, n }]
//   }
// Every weight keeps the unit it is stamped with, so a 16 kg kettlebell stays 16 kg
// in a garage full of pound plates.

// Weights are added up as whole numbers, so 0.1 + 0.2 never shows up as a gap.
// One is a hundred-millionth of a gram, the size at which both 0.001 kg and
// 0.001 lb (exactly 0.45359237 g) come out whole.
const PER_THOUSANDTH = { kg: 1e8, lb: 45359237 };
const GRAM = 1e8;

export const exact = (v, u) => Math.round(v * 1000) * PER_THOUSANDTH[u];
export const inUnit = (x, u) => x / PER_THOUSANDTH[u] / 1000;

// Totals less than 0.05 kg apart are one weight, which only happens where pound and
// kilogram plates mix. Real plates are off by more.
const SAME = 50 * GRAM;

// A step up to 15% bigger than asked for doesn't count as missing one, so 2.5 kg
// plates (5.5 lb a step) don't fail someone who asked for 5 lb.
const SLACK = 0.15;

/**
 * Dumbbells and kettlebells with a dial or a pin, as [name, kind, weights in lb]. The weights are
 * the makers' own lists, because the steps are rarely even: checked December 24, 2026.
 */
const by = (from, to, step) => Array.from({ length: Math.round((to - from) / step) + 1 }, (_, i) => from + i * step);
const block = (top) => by(5, top, 2.5).filter((w) => w % 10 !== 2.5);
export const ADJUSTABLE = [
  ['BowFlex 552 or 52', 'dumbbells', [...by(5, 25, 2.5), 30, 35, 40, 45, 50, 52.5]],
  ['BowFlex 1090', 'dumbbells', by(10, 90, 5)],
  ['Ironmaster Quick-Lock 75', 'dumbbells', by(5, 75, 2.5)],
  ['NUOBELL 50', 'dumbbells', by(5, 50, 5)],
  ['NUOBELL 80', 'dumbbells', by(5, 80, 5)],
  ['PowerBlock EXP, to 50', 'dumbbells', block(50)],
  ['PowerBlock EXP, to 70', 'dumbbells', block(70)],
  ['PowerBlock EXP, to 90', 'dumbbells', block(90)],
  ['PowerBlock Sport 24', 'dumbbells', by(3, 24, 3)],
  ['REP QuickDraw 60', 'dumbbells', by(5, 60, 5)],
  ['BowFlex 840 kettlebell', 'kettlebells', [8, 12, 20, 25, 35, 40]]
];

export const BAR_KINDS = {
  barbell: 'Barbell', ez: 'EZ curl bar', trap: 'Trap bar', squat: 'Safety squat bar', other: 'Other bar'
};

/**
 * Every weight one side of a bar can hold, and the plates that make it: the biggest
 * first, so 60 is 45 + 10 + 5 and not 35 + 25.
 * `copies` is how many identical sides are loaded at once: 2 for a bar or one
 * dumbbell, 4 for a pair of dumbbells. A plate that can't be on every side is left out.
 */
export function sides(plates, copies, max = Infinity) {
  const sorted = plates
    .map((p) => ({ ...p, x: exact(p.v, p.u), most: Math.floor(p.n / copies) }))
    .filter((p) => p.x > 0 && p.most > 0)
    .sort((a, b) => b.x - a.x);
  const kilos = sorted.filter((p) => p.u === 'kg').length;
  const odd = kilos * 2 > sorted.length ? 'lb' : 'kg';
  // Totals within 5 g share a place. It bounds the work when pound and kilogram plates mix.
  // With a limit on plates, the same weight made of fewer plates has to be kept as well.
  const place = (s) => Math.round(s.x / (5 * GRAM)) * 32 + (max < 32 ? s.count : 0);
  let made = new Map([[0, { x: 0, count: 0, odd: 0, use: [] }]]);
  sorted.forEach((plate, i) => {
    const next = new Map(made);
    for (const side of made.values()) {
      for (let k = 1; k <= plate.most && side.count + k <= max; k += 1) {
        const use = side.use.slice();
        use[i] = k;
        const more = {
          x: side.x + k * plate.x, count: side.count + k, use,
          odd: side.odd + (plate.u === odd && kilos && kilos < sorted.length ? k : 0)
        };
        const there = next.get(place(more));
        if (!there || better(more, there)) next.set(place(more), more);
      }
    }
    made = next;
  });
  const best = new Map();
  for (const side of made.values()) {
    const key = Math.round(side.x / (5 * GRAM));
    if (!best.has(key) || better(side, best.get(key))) best.set(key, side);
  }
  return [...best.values()].map(({ x, count, odd: strays, use }) => ({
    x,
    count,
    odd: strays,
    // Heaviest first, the order they go on.
    plates: sorted.flatMap((p, i) => (use[i] ? [{ v: p.v, u: p.u, k: use[i] }] : []))
  }));
}

// Fewer plates in the garage's other unit, then the bigger plates.
function better(a, b) {
  if (a.odd !== b.odd) return a.odd < b.odd;
  for (let i = 0; i < Math.max(a.use.length, b.use.length); i += 1) {
    const d = (a.use[i] || 0) - (b.use[i] || 0);
    if (d) return d > 0;
  }
  return false;
}

/** Lightest first, one entry for each weight, keeping the one that is least work. */
function tidy(items) {
  const less = (a, b) => (a.fixed ? 0 : 1) - (b.fixed ? 0 : 1) || a.odd - b.odd || a.count - b.count;
  const out = [];
  for (const item of items.sort((a, b) => a.x - b.x || less(a, b))) {
    const last = out[out.length - 1];
    if (last && item.x - last.x < SAME) {
      if (less(item, last) < 0) out[out.length - 1] = item;
    } else out.push(item);
  }
  return out;
}

const loaded = (tool, plates, copies) => sides(plates[tool.hole] || [], copies, tool.max || Infinity)
  .map((s) => ({ x: exact(tool.v, tool.u) + 2 * s.x, count: s.count, odd: s.odd, side: s.plates, tool }));

// A 35 lb plate is over a foot across, too big to press beside your ear.
const HAND_SIZED = exact(30, 'lb');
const forHands = (plates) => Object.fromEntries(Object.entries(plates)
  .map(([hole, list]) => [hole, list.filter((p) => exact(p.v, p.u) < HAND_SIZED)]));

const fixed = (list, least) => list
  .filter((d) => d.n >= least)
  .map((d) => ({ x: exact(d.v, d.u), count: 0, odd: 0, fixed: true, v: d.v, u: d.u, n: d.n }));

/** What can be lifted, one group for each bar and way of holding things. */
export function groups(setup) {
  const step = exact(setup.jump, setup.unit);
  const small = forHands(setup.plates);
  const all = setup.bars.map((bar, i) => ({
    id: `bar${i}`, kind: 'bar', bar, step, items: loaded(bar, setup.plates, 2)
  }));
  all.push({
    id: 'one', kind: 'one', step,
    items: [...fixed(setup.dumbbells, 1), ...setup.handles.flatMap((h) => loaded(h, small, 2))]
  }, {
    id: 'two', kind: 'two', step,
    items: [
      ...fixed(setup.dumbbells, 2),
      ...setup.handles.filter((h) => h.count >= 2).flatMap((h) => loaded(h, small, 4))
    ]
  }, {
    // Kettlebells are made 4 kg or 10 lb apart, so a smaller step would call every set full of holes.
    id: 'kettlebell', kind: 'kettlebell', items: fixed(setup.kettlebells, 1),
    step: Math.max(step, setup.unit === 'kg' ? exact(4, 'kg') : exact(10, 'lb'))
  });
  return all.filter((g) => g.items.length).map((g) => {
    const items = tidy(g.items);
    const gaps = gapsIn(items, g.step);
    return { ...g, items, gaps, missing: gaps.reduce((n, gap) => n + gap.missing, 0) };
  });
}

/** The jumps bigger than one step, each with how many steps are missing inside it. */
export function gapsIn(items, step) {
  const gaps = [];
  for (let i = 1; i < items.length; i += 1) {
    const missing = Math.ceil((items[i].x - items[i - 1].x) / step - SLACK) - 1;
    if (missing > 0) gaps.push({ from: items[i - 1].x, to: items[i].x, after: i - 1, missing });
  }
  return gaps;
}

const SIZES = {
  lb: { plates: [1.25, 2.5, 5, 10, 15, 25], dumbbells: [5, 10, 15, 20, 25], kettlebells: [10, 15, 20, 25, 30, 35, 40, 45, 50], cap: 50 },
  kg: { plates: [0.5, 1.25, 2.5, 5, 10], dumbbells: [2, 4, 6, 8, 10, 12], kettlebells: [4, 6, 8, 10, 12, 16, 20, 24], cap: 25 }
};
/** The most a suggestion may weigh in all. Heavier usually costs more, and this is about cheap fixes. */
export const cap = (unit) => ({ v: SIZES[unit].cap, u: unit });

// How much a set of gaps gets in the way. Squared, because one 90 lb jump is worse than
// nine 10 lb ones: without it, two steps next to the empty bar beat two in the middle.
const hurt = (gaps) => gaps.reduce((n, gap) => n + gap.missing ** 2, 0);
const widest = (items) => items.reduce((w, item, i) => (i ? Math.max(w, item.x - items[i - 1].x) : 0), 0);

const plus = (list, v, u, n) => {
  const at = list.findIndex((p) => p.u === u && Math.abs(p.v - v) < 1e-9);
  return at < 0 ? [...list, { v, u, n }] : list.map((p, i) => (i === at ? { ...p, n: p.n + n } : p));
};

/**
 * What to buy next: each single purchase that fills missing steps. The first is the pick, and
 * the rest follow by how much they help.
 * Only steps between today's lightest and heaviest count, so a purchase can't
 * win by adding new weight on top.
 */
export function suggestions(setup) {
  const now = groups(setup);
  const total = now.reduce((n, g) => n + g.missing, 0);
  if (!total) return [];
  const unitOf = (list) => (list.length ? list[0].u : setup.unit);
  const tries = [];
  const consider = (what, v, u, n, next, hole) => {
    if (exact(v, u) * n <= exact(SIZES[u].cap, u)) tries.push({ what, v, u, n, hole, next });
  };
  for (const hole of [2, 1]) {
    const tools = [...setup.bars, ...setup.handles].filter((t) => t.hole === hole);
    if (!tools.length) continue;
    const owned = setup.plates[hole] || [];
    const u = unitOf(owned);
    // Sizes they own count too: one more can turn an odd plate into a pair.
    const sizes = new Set([...SIZES[u].plates, ...owned.filter((p) => p.u === u).map((p) => p.v)]);
    for (const v of sizes) {
      for (const n of [1, 2, 3, 4]) {
        consider('plate', v, u, n, { ...setup, plates: { ...setup.plates, [hole]: plus(owned, v, u, n) } }, hole);
      }
    }
  }
  if (setup.dumbbells.length) {
    const u = unitOf(setup.dumbbells);
    for (const v of SIZES[u].dumbbells) consider('dumbbell', v, u, 2, { ...setup, dumbbells: plus(setup.dumbbells, v, u, 2) });
  }
  if (setup.kettlebells.length) {
    const u = unitOf(setup.kettlebells);
    for (const v of SIZES[u].kettlebells) consider('kettlebell', v, u, 1, { ...setup, kettlebells: plus(setup.kettlebells, v, u, 1) });
  }
  const found = tries.map(({ next, ...buy }) => {
    const after = new Map(groups(next).map((g) => [g.id, g]));
    let ease = 0;
    const fills = now.map((g) => {
      const low = g.items[0].x - SAME;
      const high = g.items[g.items.length - 1].x + SAME;
      const items = after.get(g.id).items.filter((i) => i.x >= low && i.x <= high);
      const gaps = gapsIn(items, g.step);
      ease += hurt(g.gaps) - hurt(gaps);
      return {
        id: g.id,
        filled: g.missing - gaps.reduce((n, gap) => n + gap.missing, 0),
        before: widest(g.items),
        after: widest(items)
      };
    }).filter((f) => f.filled > 0);
    return { ...buy, ease, fills, filled: fills.reduce((n, f) => n + f.filled, 0), total, x: exact(buy.v, buy.u) * buy.n };
  }).filter((b) => b.filled > 0);
  // Four of a plate nearly always fill a step or two more than two do, for twice the price. So
  // take the lightest buy that does at least three quarters of what the best one does: first
  // among amounts of the same thing, then among things.
  const worthIt = (list) => {
    const most = Math.max(...list.map((b) => b.ease));
    return list.filter((b) => b.ease >= 0.75 * most).sort((a, b) => a.x - b.x || b.ease - a.ease || a.n - b.n)[0];
  };
  const things = {};
  for (const b of found) (things[`${b.what} ${b.v} ${b.hole}`] ||= []).push(b);
  const choices = Object.values(things).map(worthIt).sort((a, b) => b.ease - a.ease || a.x - b.x);
  if (!choices.length) return [];
  const best = worthIt(choices);
  return [best, ...choices.filter((b) => b !== best)];
}

/** The nearest weights at or under and at or over a target. */
export function nearest(items, target) {
  const under = items.filter((i) => i.x < target + SAME).pop();
  const over = items.find((i) => i.x > target - SAME);
  return { under, over, hit: under && under === over ? under : null };
}

// ---- Reading what was typed ----

export function number(text) {
  const t = String(text).trim().replace(',', '.');
  return /^\d{0,4}(\.\d{1,3})?$/.test(t) && t !== '' && t !== '.' ? Number(t) : NaN;
}

/**
 * A typed list of weights: "10, 15, 15", "5-50 by 5", "16 kg, 35 lb". A weight with no unit is
 * in `unit`. Repeats are counted.
 */
export function readList(text, unit) {
  const items = [];
  const bad = [];
  const words = text.toLowerCase()
    .replace(/(\d)\s*(lb|kg)s?\b/g, '$1$2')
    .replace(/\s*(?:-|–|\bto\b)\s*/g, '-')
    .replace(/\s*by\s*/g, 'by');
  for (const word of words.split(/[\s,;]+/).filter(Boolean)) {
    const u = (word.match(/lb|kg/) || [unit])[0];
    const plain = word.replace(/lb|kg/g, '');
    const range = plain.match(/^([\d.]+)-([\d.]+)(?:by([\d.]+))?$/);
    let weights = [number(plain)];
    if (range) {
      const [from, to, step] = [number(range[1]), number(range[2]), range[3] ? number(range[3]) : (u === 'kg' ? 2 : 5)];
      weights = step > 0 && to >= from && (to - from) / step <= 100
        ? Array.from({ length: Math.floor((to - from) / step + 1e-9) + 1 }, (_, i) => Math.round((from + i * step) * 1000) / 1000)
        : [NaN];
    }
    if (!weights.every((v) => v > 0 && v <= 500)) bad.push(word);
    else {
      for (const v of weights) {
        const there = items.find((i) => i.v === v && i.u === u);
        if (there) there.n += 1;
        else items.push({ v, u, n: 1 });
      }
    }
  }
  return { items: items.sort((a, b) => exact(a.v, a.u) - exact(b.v, b.u)), bad };
}

// ---- A setup as the part of a link after the "#", which browsers never send to a site ----

const LIMITS = { tools: 8, sizes: 40, plates: 60, copies: 20 };

export function toHash(setup) {
  const list = (items) => items.map((p) => `${p.v}${p.u}*${p.n}`).join(',');
  const parts = [`u=${setup.unit}`, `j=${setup.jump}`];
  setup.bars.forEach((b) => parts.push(`bar=${b.kind},${b.v}${b.u},${b.hole},${b.max || 0}`));
  setup.handles.forEach((h) => parts.push(`handle=${h.count},${h.v}${h.u},${h.hole},${h.max || 0}`));
  [['p2', setup.plates[2]], ['p1', setup.plates[1]], ['d', setup.dumbbells], ['k', setup.kettlebells]]
    .forEach(([key, items]) => { if (items && items.length) parts.push(`${key}=${list(items)}`); });
  return parts.join('&');
}

/** A setup from a link, or null. A link can hold anything, so whatever isn't a sane weight is dropped. */
export function fromHash(hash) {
  const setup = { unit: 'lb', jump: 5, bars: [], handles: [], plates: { 2: [], 1: [] }, dumbbells: [], kettlebells: [] };
  const weight = (text, least = 0) => {
    const m = /^(\d{1,4}(?:\.\d{1,3})?)(lb|kg)$/.exec(text || '');
    return m && Number(m[1]) >= least && Number(m[1]) <= 500 ? { v: Number(m[1]), u: m[2] } : null;
  };
  const whole = (text, low, high) => (/^\d{1,3}$/.test(text || '') && +text >= low && +text <= high ? +text : null);
  const list = (text, most) => {
    const out = [];
    for (const part of text.split(',').slice(0, LIMITS.sizes)) {
      const [w, n] = part.split('*');
      const [size, count] = [weight(w, 0.001), whole(n, 1, most)];
      if (size && count && !out.some((p) => p.v === size.v && p.u === size.u)) out.push({ ...size, n: count });
    }
    return out;
  };
  let known = 0;
  for (const part of String(hash).replace(/^#/, '').split('&')) {
    const at = part.indexOf('=');
    const [key, value] = [part.slice(0, at), part.slice(at + 1).replace(/%2C/gi, ',').replace(/%2A/gi, '*')];
    if (key === 'u' && (value === 'lb' || value === 'kg')) setup.unit = value;
    else if (key === 'j' && number(value) >= 0.5 && number(value) <= 50) setup.jump = number(value);
    else if (key === 'bar' || key === 'handle') {
      const [first, w, hole, max] = value.split(',');
      const tool = { ...weight(w), hole: whole(hole, 1, 2), max: whole(max, 0, 30) || 0 };
      if (tool.u === undefined || !tool.hole) continue;
      if (key === 'bar' && Object.hasOwn(BAR_KINDS, first) && setup.bars.length < LIMITS.tools) setup.bars.push({ kind: first, ...tool });
      else if (key === 'handle' && whole(first, 1, LIMITS.copies) && setup.handles.length < LIMITS.tools) setup.handles.push({ count: +first, ...tool });
      else continue;
      known += 1;
    } else if (['p2', 'p1', 'd', 'k'].includes(key)) {
      const items = list(value, LIMITS.plates);
      if (key === 'p2') setup.plates[2] = items;
      else if (key === 'p1') setup.plates[1] = items;
      else if (key === 'd') setup.dumbbells = items;
      else setup.kettlebells = items;
      known += items.length;
    }
  }
  return known ? setup : null;
}
