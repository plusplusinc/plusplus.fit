// The plate calculator's math. Run with: node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ADJUSTABLE, exact, fromHash, gapsIn, groups, inUnit, nearest, number, readList, sides, suggestions, toHash
} from '../public/tools/plate-calculator/weights.js';

const own = (text, u) => text.split(' ').filter(Boolean).map((t) => {
  const [v, n] = t.split('x').map(Number);
  return { v, u, n };
});
const setup = (more) => ({
  unit: 'lb', jump: 5, bars: [], handles: [], plates: { 2: [], 1: [] }, dumbbells: [], kettlebells: [], ...more
});
const bar = (v, u = 'lb', max = 0, hole = 2) => ({ kind: 'barbell', v, u, hole, max });
const handle = (v, count, u = 'lb', hole = 2, max = 0) => ({ v, u, count, hole, max });
const group = (s, id) => groups(s).find((g) => g.id === id);
const totals = (s, id, places = 2) => group(s, id).items.map((i) => Number(inUnit(i.x, s.unit).toFixed(places)));
const side = (s, id, v) => group(s, id).items.find((i) => Math.abs(i.x - exact(v, s.unit)) < 1e6)
  .side.map((p) => (p.k > 1 ? `${p.v}x${p.k}` : `${p.v}`)).join('+');
const every = (from, to, by) => Array.from({ length: Math.round((to - from) / by) + 1 }, (_, i) => from + i * by);

test('pounds: a 300 lb set makes every 5 from the empty bar up, biggest plates first', () => {
  const s = setup({ bars: [bar(45)], plates: { 2: own('45x2 35x2 25x2 10x2 5x4 2.5x2', 'lb') } });
  assert.deepEqual(totals(s, 'bar0'), every(45, 300, 5));
  assert.equal(side(s, 'bar0', 95), '25');
  assert.equal(side(s, 'bar0', 135), '45');
  assert.equal(side(s, 'bar0', 165), '45+10+5');
  assert.equal(side(s, 'bar0', 185), '45+25');
  assert.equal(side(s, 'bar0', 225), '45+35+10');
  assert.equal(group(s, 'bar0').missing, 0);
});

test('kilograms: a small set makes every 2.5, with no rounding crumbs', () => {
  const s = setup({ unit: 'kg', jump: 2.5, bars: [bar(20, 'kg')], plates: { 2: own('20x2 10x2 5x2 2.5x2 1.25x2', 'kg') } });
  assert.deepEqual(totals(s, 'bar0', 6), every(20, 97.5, 2.5));
});

test('odd plates: the one without a partner stays on the floor', () => {
  const s = setup({ bars: [bar(45)], plates: { 2: own('45x3 25x1 10x2 2.5x3', 'lb') } });
  assert.deepEqual(totals(s, 'bar0'), [45, 50, 65, 70, 135, 140, 155, 160]);
});

test('two dumbbells share the plates, so each size needs four', () => {
  const s = setup({ handles: [handle(5, 2)], plates: { 2: own('10x4 5x4 2.5x2', 'lb') } });
  assert.deepEqual(totals(s, 'two'), [5, 15, 25, 35]);
  assert.deepEqual(totals(s, 'one'), every(5, 70, 5));
  assert.equal(groups(setup({ handles: [handle(5, 1)], plates: { 2: own('10x4', 'lb') } })).some((g) => g.id === 'two'), false);
});

test('pound plates on a kilogram bar', () => {
  const s = setup({ bars: [bar(20, 'kg')], plates: { 2: own('45x2 10x2', 'lb') } });
  assert.deepEqual(totals(s, 'bar0', 1), [44.1, 64.1, 134.1, 154.1]);
});

test('pound and kilogram plates mixed on one bar', () => {
  const s = setup({ unit: 'kg', bars: [bar(20, 'kg')], plates: { 2: [...own('45x2', 'lb'), ...own('20x2', 'kg')] } });
  assert.deepEqual(totals(s, 'bar0', 1), [20, 60, 60.8, 100.8]);
});

test('weights under 0.05 kg apart are one weight', () => {
  // 11 lb is 4.99 kg, so a side of it is 10 g off a side of 5 kg.
  const s = setup({ unit: 'kg', bars: [bar(20, 'kg')], plates: { 2: [...own('11x2', 'lb'), ...own('5x2 2.5x2', 'kg')] } });
  assert.deepEqual(totals(s, 'bar0', 1), [20, 25, 30, 35, 40, 45]);
  assert.equal(group(s, 'bar0').items[2].side[0].u, 'kg');
});

test('plates only go on what they fit', () => {
  const s = setup({
    bars: [bar(45)], handles: [handle(5, 2, 'lb', 1)],
    plates: { 2: own('45x2', 'lb'), 1: own('10x4', 'lb') }
  });
  assert.deepEqual(totals(s, 'bar0'), [45, 135]);
  assert.deepEqual(totals(s, 'two'), [5, 25]);
});

test('big plates stay off dumbbells', () => {
  const s = setup({ bars: [bar(45)], handles: [handle(10, 2)], plates: { 2: own('45x4 35x4 25x4', 'lb') } });
  assert.deepEqual(totals(s, 'two'), [10, 60]);
});

test('with only 45s, the best buy splits the 90 lb jumps in the middle', () => {
  const [best] = suggestions(setup({ bars: [bar(45)], plates: { 2: own('45x4', 'lb') } }));
  assert.equal(best.v >= 10, true);
  assert.equal(inUnit(best.fills[0].before, 'lb'), 90);
  assert.equal(inUnit(best.fills[0].after, 'lb') <= 60, true);
});

test('a short sleeve limits the plates, and finds the way that fits', () => {
  const plates = { 2: own('45x2 35x2 25x2 10x2 5x2', 'lb') };
  assert.equal(side(setup({ bars: [bar(45)], plates }), 'bar0', 165), '45+10+5');
  assert.equal(side(setup({ bars: [bar(45, 'lb', 2)], plates }), 'bar0', 165), '35+25');
  assert.equal(totals(setup({ bars: [bar(45, 'lb', 1)], plates }), 'bar0').length, 6);
});

test('fixed dumbbells and loaded ones are one list, and a pair needs two', () => {
  const s = setup({ dumbbells: own('20x2 25x1', 'lb'), handles: [handle(10, 2)], plates: { 2: own('5x4', 'lb') } });
  assert.deepEqual(totals(s, 'one'), [10, 20, 25, 30]);
  assert.deepEqual(totals(s, 'two'), [10, 20]);
  assert.equal(group(s, 'two').items[1].fixed, true);
});

test('brute force agrees on 300 random garages', () => {
  let seed = 7;
  const roll = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % n; };
  for (let t = 0; t < 300; t += 1) {
    const u = roll(2) ? 'lb' : 'kg';
    const plates = [45, 35, 25, 10, 5, 2.5, 1.25].filter(() => roll(3)).map((v) => ({ v, u, n: roll(8) }));
    const copies = [1, 2, 4][roll(3)];
    let want = [[0, 0]];
    const max = roll(3) ? Infinity : 1 + roll(4);
    for (const p of plates) want = want.flatMap(([x, c]) => every(0, Math.floor(p.n / copies), 1).map((k) => [x + k * p.v, c + k]));
    want = [...new Set(want.filter(([, c]) => c <= max).map(([x]) => x))].sort((a, b) => a - b);
    const got = sides(plates, copies, max).sort((a, b) => a.x - b.x);
    assert.deepEqual(got.map((g) => inUnit(g.x, u)).map((x) => Number(x.toFixed(6))), want);
    for (const g of got) {
      assert.ok(g.count <= max);
      assert.equal(g.plates.reduce((n, p) => n + exact(p.v, p.u) * p.k, 0), g.x);
      for (const p of g.plates) assert.ok(p.k * copies <= plates.find((o) => o.v === p.v).n);
    }
  }
});

test('gaps count the steps missing inside a jump', () => {
  const items = [45, 50, 65, 95, 97.5, 105].map((v) => ({ x: exact(v, 'lb') }));
  assert.deepEqual(gapsIn(items, exact(5, 'lb')).map((g) => [inUnit(g.from, 'lb'), g.missing]), [[50, 2], [65, 5], [97.5, 1]]);
  // 2.5 kg plates go up by 5.5 lb. That is not a missing 5 lb step.
  assert.deepEqual(gapsIn(every(20, 40, 2.5).map((v) => ({ x: exact(v, 'kg') })), exact(5, 'lb')), []);
});

test('the best buy fills nearly the most steps for the least weight', () => {
  const s = setup({ bars: [bar(45)], plates: { 2: own('45x2 25x2 10x2 5x2', 'lb') } });
  const [best] = suggestions(s);
  assert.deepEqual([best.what, best.v, best.n], ['plate', 2.5, 2]);
  const after = setup({ ...s, plates: { 2: own('45x2 25x2 10x2 5x2 2.5x2', 'lb') } });
  const [low, high] = [exact(45, 'lb'), exact(215, 'lb')];
  const left = gapsIn(group(after, 'bar0').items.filter((i) => i.x >= low && i.x <= high), exact(5, 'lb')).reduce((n, g) => n + g.missing, 0);
  assert.equal(best.filled, group(s, 'bar0').missing - left);
});

test('one more plate is enough when it gives an odd one a partner', () => {
  const s = setup({ bars: [bar(45)], plates: { 2: own('45x2 25x2 10x2 5x2 2.5x1', 'lb') } });
  assert.deepEqual([suggestions(s)[0].v, suggestions(s)[0].n], [2.5, 1]);
});

test('a pair of dumbbells is told to buy four, or the two it is short', () => {
  const s = (small) => setup({ handles: [handle(5, 2)], plates: { 2: own(`10x4 ${small}`, 'lb') }, jump: 10 });
  assert.deepEqual(suggestions(s('')).map((b) => b.v).includes(5), true);
  const [best] = suggestions(setup({ handles: [handle(5, 2)], plates: { 2: own('10x4 5x4 2.5x2', 'lb') } }));
  assert.deepEqual([best.v, best.n], [2.5, 2]);
});

test('nothing to buy when no step is missing, and suggestions stay under the cap', () => {
  assert.deepEqual(suggestions(setup({ bars: [bar(45)], plates: { 2: own('5x4 2.5x2', 'lb') } })), []);
  const wide = setup({ bars: [bar(45)], plates: { 2: own('45x6', 'lb') }, kettlebells: own('18x1 53x1', 'lb'), dumbbells: own('10x2 40x2', 'lb') });
  for (const b of suggestions(wide)) assert.ok(b.v * b.n <= 50 && b.filled <= b.total);
});

test('kettlebells are held to 4 kg steps, not 2.5', () => {
  const s = setup({ unit: 'kg', jump: 2.5, kettlebells: own('8x1 12x1 16x1 24x1', 'kg') });
  assert.equal(group(s, 'kettlebell').missing, 1);
  assert.deepEqual([suggestions(s)[0].what, suggestions(s)[0].v], ['kettlebell', 20]);
});

test('nearest weights to a target', () => {
  const { items } = group(setup({ bars: [bar(45)], plates: { 2: own('45x2 25x2', 'lb') } }), 'bar0');
  const at = (v) => { const n = nearest(items, exact(v, 'lb')); return [n.under, n.over].map((i) => i && inUnit(i.x, 'lb')); };
  assert.deepEqual(at(135), [135, 135]);
  assert.deepEqual(at(100), [95, 135]);
  assert.deepEqual(at(500), [185, undefined]);
  assert.deepEqual(at(20), [undefined, 45]);
});

test('typed lists: repeats, ranges, units, and what cannot be read', () => {
  assert.deepEqual(readList('10, 15 15; 20lb', 'lb').items, [{ v: 10, u: 'lb', n: 1 }, { v: 15, u: 'lb', n: 2 }, { v: 20, u: 'lb', n: 1 }]);
  assert.deepEqual(readList('35, 16 kg, 24KG', 'lb').items.map((i) => `${i.v}${i.u}`), ['35lb', '16kg', '24kg']);
  assert.deepEqual(readList('5 - 20 by 5, 22.5', 'lb').items.map((i) => i.v), [5, 10, 15, 20, 22.5]);
  assert.deepEqual(readList('4 to 10', 'kg').items.map((i) => i.v), [4, 6, 8, 10]);
  assert.deepEqual(readList('4 to 12 kg by 4', 'lb').items.map((i) => `${i.v}${i.u}`), ['4kg', '8kg', '12kg']);
  assert.deepEqual(readList('ten, 0, 9999, 50-5, 12', 'lb').bad, ['ten', '0', '9999', '50-5']);
  assert.deepEqual(readList('', 'lb'), { items: [], bad: [] });
  assert.equal(number('2,5'), 2.5);
  assert.ok(Number.isNaN(number('')) && Number.isNaN(number('-5')) && Number.isNaN(number('1e3')));
});

test('a link carries the whole setup and back', () => {
  const s = setup({
    unit: 'kg', jump: 2.5, bars: [bar(20, 'kg', 6), { ...bar(17.5, 'lb', 0, 1), kind: 'ez' }], handles: [handle(2.5, 2, 'kg', 1, 5)],
    plates: { 2: own('20x2 1.25x3', 'kg'), 1: own('5x4', 'lb') }, dumbbells: own('10x2', 'lb'), kettlebells: own('16x1', 'kg')
  });
  assert.deepEqual(fromHash(`#${toHash(s)}`), s);
});

test('a broken or hostile link never gets through', () => {
  assert.equal(fromHash(''), null);
  assert.equal(fromHash('#main'), null);
  assert.equal(fromHash('#p2=<img src=x onerror=alert(1)>*4&bar=__proto__,45lb,2,0'), null);
  const s = fromHash('#u=stone&j=0&bar=barbell,45lb,2,0&bar=barbell,99999lb,2,0&p2=45lb*2,-5lb*2,10lb*9999,45lb*4');
  assert.deepEqual(s, setup({ bars: [bar(45)], plates: { 2: own('45x2', 'lb'), 1: [] } }));
});

test("the makers' uneven steps", () => {
  const list = (name) => ADJUSTABLE.find(([n]) => n === name)[2];
  assert.deepEqual(list('PowerBlock EXP, to 50'), [5, 7.5, 10, 15, 17.5, 20, 25, 27.5, 30, 35, 37.5, 40, 45, 47.5, 50]);
  assert.deepEqual(list('BowFlex 552 or 52'), [5, 7.5, 10, 12.5, 15, 17.5, 20, 22.5, 25, 30, 35, 40, 45, 50, 52.5]);
});

test('the worst garage a link can describe still answers quickly', () => {
  const mixed = [45, 35, 25, 15, 10, 5, 2.5, 1.25].flatMap((v) => [{ v, u: 'lb', n: 8 }, { v: v / 2.5, u: 'kg', n: 8 }]);
  const s = setup({ bars: [bar(45)], handles: [handle(5, 2)], plates: { 2: mixed } });
  const start = performance.now();
  groups(s);
  assert.ok(performance.now() - start < 2000, `${performance.now() - start} ms`);
});
