/* The playable demo of the PlusPlus iPhone app: one short workout, start to finish.

   To put it on any page, give an element a height and load this file:

     <div data-plusplus-demo style="height: 680px"></div>
     <script src="/demo/demo.js" defer></script>

   It fills the element, in a shadow root with its own stylesheet, so the page's styles and the
   demo's never meet. What the element holds before that shows only without JavaScript.
   The state is in memory only: nothing is stored, and nothing is sent.

   What it does is what the app does today: "Start in" before each exercise, a rest after a set,
   a superset done in rounds, a set's own numbers, and the finish. Two things are shorter so the
   whole workout takes about a minute, and the page says so: "Start in" counts 3 seconds, where
   the app counts 5, and the rests are 15 seconds. */
(() => {
  'use strict';

  const START_IN = 3;
  const HOLD = 1000;     // a count stands at 0:00 this long before the screen moves on
  const SKIP_HOLD = 250; // and a skipped rest at the time it had
  const REST = 15;

  const WORKOUT = {
    name: 'Lunch break',
    exercises: [
      { name: 'Goblet squat', sets: 2, reps: 8, weight: 35 },
      { name: 'Push-up', sets: 2, reps: 10, partner: 'Pull-up' },
      { name: 'Pull-up', sets: 2, reps: 5, partner: 'Push-up' },
    ],
  };
  // The order the sets are done in: the squats, then the superset round by round.
  const ORDER = [
    { ex: 0, round: 0, rest: REST }, { ex: 0, round: 1, rest: REST },
    { ex: 1, round: 0, rest: 0 }, { ex: 2, round: 0, rest: REST },
    { ex: 1, round: 1, rest: 0 }, { ex: 2, round: 1, rest: 0 },
  ];

  const ICON = {
    play: '<svg viewBox="0 0 17 19" fill="currentColor" aria-hidden="true"><path d="M1 2.2v14.6c0 1 1 1.6 1.9 1.1l12.3-7.3c.8-.5.8-1.7 0-2.2L2.9 1.1C2 .6 1 1.2 1 2.2Z"/></svg>',
    updown: '<svg viewBox="0 0 19 28" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 10l7-7 7 7M2.5 18l7 7 7-7"/></svg>',
    close: '<svg viewBox="0 0 16 16" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="m2 2 12 12M14 2 2 14"/></svg>',
  };
  const JOIN = '/#get'; // the site's one way in
  const STYLES = new URL('demo.css', document.currentScript.src).href;

  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
  const mono = (text) => text.replace(/\d+(\.\d+)?/g, '<span class="m">$&</span>');
  const buzz = (ms) => { try { navigator.vibrate?.(ms); } catch { /* not allowed here */ } };

  function planText(ex) {
    return `${ex.sets} × ${ex.reps} reps${ex.weight ? ` · ${ex.weight} lb` : ''}`;
  }

  /* Turns a number's digits: up when it grew, down when it fell. */
  function roll(el, text, way = 0) {
    const old = el.dataset.text ?? '';
    if (old === text) return;
    el.dataset.text = text;
    el.replaceChildren(...[...text].map((char, i) => {
      const cell = document.createElement('span');
      const now = document.createElement('b');
      now.style.cssText = 'display:inline-block;font-weight:inherit';
      now.textContent = char;
      cell.append(now);
      // Matched from the right, so a new digit in front doesn't turn the ones that stay.
      const was = old[old.length - text.length + i];
      if (way && !still.matches && was !== undefined && was !== char) {
        const gone = document.createElement('i');
        gone.textContent = was;
        cell.append(gone);
        const time = { duration: 450, easing: 'cubic-bezier(.3,.7,.3,1)' };
        now.animate([{ transform: `translateY(${way * 100}%)` }, { transform: 'none' }], time);
        gone.animate([{ transform: 'none' }, { transform: `translateY(${way * -100}%)` }], time)
          .onfinish = () => gone.remove();
      }
      return cell;
    }));
  }

  function mount(host) {
    if (host.shadowRoot) return;
    const shadow = host.attachShadow({ mode: 'open' });
    const styles = document.createElement('link');
    styles.rel = 'stylesheet';
    styles.href = STYLES;
    const root = document.createElement('div');
    root.className = 'ppd';
    root.hidden = true;
    styles.onload = () => { root.hidden = false; };
    shadow.append(styles, root);
    let run = 0; // Goes up when the demo starts over, which ends whatever was waiting.

    function begin(focus) {
      run += 1;
      const mine = run;
      const sets = WORKOUT.exercises.map((ex) => Array.from({ length: ex.sets }, () => (
        { reps: ex.reps, weight: ex.weight, logged: false })));
      let at = 0;            // where in ORDER the workout is
      let act = null;        // what the main key does now; nothing while the screen moves
      let addRest = null;
      let startedAt = null;  // the clock's start, as the first set begins
      let beganAt = null;

      root.classList.remove('sheeted');
      root.innerHTML = `
        <div class="ppd-workout">
          <div class="ppd-bar"><div class="ppd-time" role="timer" aria-label="Workout time" data-time>0:00</div></div>
          <div class="ppd-scroll" data-scroll>
            <div class="ppd-head">
              <h2 class="ppd-title">${WORKOUT.name}<i aria-hidden="true">_</i></h2>
              <span class="ppd-length"><span class="m">5</span> min</span>
            </div>
            <ol class="ppd-rail" data-rail>${WORKOUT.exercises.map(rowHTML).join('')}</ol>
          </div>
          <div class="ppd-keys">
            <div class="ppd-keyrow" data-keyrow>
              <button type="button" class="ppd-key" data-main>
                <span class="ppd-face"><span data-label></span><span class="ppd-fill" data-over aria-hidden="true"></span></span>
              </button>
              <button type="button" class="ppd-key gray plus" data-plus aria-label="+15 s, plus 15 seconds" hidden><span class="ppd-face">+15 s</span></button>
            </div>
          </div>
        </div>
        <div class="ppd-scrim" data-scrim></div>
        <div class="ppd-sheet" role="dialog" aria-modal="true" aria-label="Set" data-sheet></div>
        <p class="sr" aria-live="polite" data-live></p>`;

      const $ = (name) => root.querySelector(`[data-${name}]`);
      const screen = root.firstElementChild;
      const rows = [...root.querySelectorAll('.ppd-row')];
      const stop = root.querySelector('.ppd-stop');
      const main = $('main');
      const plus = $('plus');
      const keyrow = $('keyrow');
      const sheet = $('sheet');

      /* Waits, ending quietly if the demo has started over since. */
      const live = (step) => new Promise((done) => {
        step((value) => { if (mine === run && root.isConnected) done(value); });
      });
      const wait = (ms) => live((done) => setTimeout(done, ms));
      const frame = () => live((done) => requestAnimationFrame(done));
      const say = (text) => { $('live').textContent = text; };

      // MARK: Drawing

      function rowHTML(ex, i, all) {
        const isLast = i === all.length - 1;
        const rest = i === 0 ? `
          <li class="ppd-stop fold" aria-hidden="true"><span class="ppd-node"></span><div><div class="in">
            <div class="ppd-word">Rest</div><div class="ppd-count ppd-roll"></div></div></div></li>` : '';
        return `
          <li class="ppd-row${isLast ? ' last' : ''}" data-row="${i}">
            ${i === 1 ? '<span class="ppd-loop" aria-hidden="true"></span>' : ''}
            <span class="ppd-node" aria-hidden="true"></span>
            <h3 class="ppd-name">${ex.name}${ex.partner ? `<span class="sr">, superset with ${ex.partner}</span>` : ''}</h3>
            <div class="fold open" data-sum><div><p class="ppd-detail"><span>${mono(planText(ex))}</span><span class="ppd-bars" data-bars hidden></span></p></div></div>
            <div class="fold" data-room><div>
              <ol class="ppd-sets">${Array.from({ length: ex.sets }, (_, r) => `<li><button type="button" data-set="${r}"></button></li>`).join('')}</ol>
              <div class="ppd-slot">
                <div class="ppd-figs">
                  <div class="ppd-pair">
                    ${figureHTML('reps', 'reps')}${ex.weight ? figureHTML('weight', 'lb') : ''}
                  </div>
                  <p class="ppd-next"></p>
                </div>
                <div class="ppd-wait" data-off><div class="ppd-word">Start in</div><div class="ppd-count ppd-roll"></div></div>
              </div>
            </div></div>
          </li>${rest}`;
      }

      function figureHTML(part, unit) {
        return `<button type="button" class="ppd-fig" data-fig="${part}">
          <span class="ppd-num" aria-hidden="true"><span class="ppd-roll"></span>${ICON.updown}</span>
          <span class="ppd-unit" aria-hidden="true">${unit}</span></button>`;
      }

      const isInRounds = (i) => Boolean(WORKOUT.exercises[i].partner);
      const place = (i, r) => `${isInRounds(i) ? 'Round' : 'Set'} ${r + 1}`;
      const short = (set) => (set.weight ? `${set.reps}×${set.weight}` : `${set.reps}`);
      const spoken = (set) => count(set.reps, 'rep') + (set.weight ? `, ${count(set.weight, 'pound')}` : '');
      const upNext = ({ ex, round }) => `${WORKOUT.exercises[ex].name}, ${place(ex, round)} of `
        + `${WORKOUT.exercises[ex].sets}, ${spoken(sets[ex][round])}`;

      /* Draws an exercise's sets and numbers. `on` is the set whose turn it is, and `isUp`
         whether it has begun: its bar is green only then. */
      function drawSets(i, on, isUp, way = 0) {
        const row = rows[i];
        row.querySelectorAll('[data-set]').forEach((button, r) => {
          const set = sets[i][r];
          button.textContent = short(set);
          button.parentElement.className = set.logged ? 'in' : r === on && isUp ? 'now' : '';
          button.setAttribute('aria-label', `${short(set)}${set.weight ? ' lb' : ' reps'}, ${place(i, r)}${set.logged ? ', logged' : ''}. Change this set`);
        });
        const bars = row.querySelector('[data-bars]');
        const done = sets[i].filter((set) => set.logged).length;
        bars.hidden = done === 0 || done === sets[i].length;
        bars.innerHTML = sets[i].map((set) => `<i${set.logged ? ' class="on"' : ''}></i>`).join('')
          + `<span class="sr">${done} of ${count(sets[i].length, 'set')} logged</span>`;
        if (on === null) return;
        const set = sets[i][on];
        row.querySelectorAll('[data-fig]').forEach((button) => {
          const value = set[button.dataset.fig];
          const num = button.querySelector('.ppd-num');
          num.style.setProperty('--n', Math.max(2, String(value).length));
          roll(num.firstElementChild, String(value), way);
          button.setAttribute('aria-label', `${value} ${button.dataset.fig === 'reps' ? 'reps' : 'lb'}. Change this set`);
        });
        const step = ORDER.findIndex((s) => s.ex === i && s.round === on);
        row.querySelector('.ppd-next').innerHTML = step === ORDER.length - 1 ? '<span>last set</span>'
          : ORDER[step].rest ? `<span>next</span> rest ${clock(ORDER[step].rest)}` : '';
      }

      /* Sets which row is open, which waits next, and which are done. */
      function drawRail({ current = null, next = null, rest = false }) {
        rows.forEach((row, i) => {
          const isCurrent = i === current;
          row.classList.toggle('current', isCurrent);
          row.classList.toggle('up', i === next);
          row.classList.toggle('done', !isCurrent && sets[i].every((set) => set.logged));
          if (isCurrent) row.setAttribute('aria-current', 'step'); else row.removeAttribute('aria-current');
          row.querySelector('[data-sum]').classList.toggle('open', !isCurrent);
          row.querySelector('[data-room]').classList.toggle('open', isCurrent);
        });
        rows[1].style.setProperty('--ny2', current === 2 ? '25px' : '18px');
        stop.classList.toggle('open', rest);
        stop.setAttribute('aria-hidden', String(!rest));
      }

      const nodeOf = (el) => el.querySelector('.ppd-node');
      const dot = (el) => {
        root.querySelectorAll('.ppd-node.here').forEach((node) => node.classList.remove('here'));
        if (el) nodeOf(el).classList.add('here');
      };

      /* Shows the figures of the current row's set, or the wait standing in their place. */
      function slot(i, word) {
        const figs = rows[i].querySelector('.ppd-figs');
        const waits = rows[i].querySelector('.ppd-wait');
        figs.toggleAttribute('data-off', Boolean(word));
        waits.toggleAttribute('data-off', !word);
        if (word) waits.querySelector('.ppd-word').textContent = word;
        return waits.querySelector('.ppd-count');
      }

      /* Runs the green dot along the rail from one node to another, both read afresh each
         frame, since the rows move under it. Going back up, it takes the superset's loop. */
      async function travel(from, to, isBack) {
        const lands = () => {
          dot(to);
          if (still.matches) return;
          nodeOf(to).animate([
            { transform: 'scale(1)' }, { transform: 'scale(1.45, .8)', offset: 0.3 },
            { transform: 'scale(.85, 1.15)', offset: 0.6 }, { transform: 'scale(1)' },
          ], { duration: 350, easing: 'ease-out' });
        };
        if (still.matches) { lands(); return; }
        const rail = $('rail');
        const pulse = document.createElement('span');
        pulse.className = 'ppd-pulse';
        rail.append(pulse);
        dot(null);
        const length = isBack ? 440 : 270;
        const began = performance.now();
        const spot = (node) => {
          const a = node.getBoundingClientRect();
          const b = rail.getBoundingClientRect();
          return { x: a.left + a.width / 2 - b.left, y: a.top + a.height / 2 - b.top };
        };
        for (;;) {
          const t = Math.min(1, (performance.now() - began) / length);
          const p = isBack ? t * t * (3 - 2 * t) : t ** 4;
          const a = spot(nodeOf(from));
          const z = spot(nodeOf(to));
          let points = [a, z];
          if (isBack) {
            const top = spot(nodeOf(rows[1]));
            points = [a, { x: a.x - 12, y: a.y - 6 }, { x: a.x - 12, y: top.y + 6 }, top, z];
          }
          const legs = points.slice(1).map((q, i) => Math.hypot(q.x - points[i].x, q.y - points[i].y));
          let left = p * legs.reduce((sum, leg) => sum + leg, 0);
          let i = 0;
          while (i < legs.length - 1 && left > legs[i]) { left -= legs[i]; i += 1; }
          const share = legs[i] ? Math.min(1, left / legs[i]) : 1;
          pulse.style.transform = `translate(${points[i].x + (points[i + 1].x - points[i].x) * share}px, ${points[i].y + (points[i + 1].y - points[i].y) * share}px)`;
          if (t === 1) break;
          await frame();
        }
        pulse.remove();
        lands();
      }

      /* Scrolls only when what is up now is out of view. */
      function reveal(el) {
        const pane = $('scroll');
        const a = el.getBoundingClientRect();
        const b = pane.getBoundingClientRect();
        const by = a.top < b.top ? a.top - b.top - 8
          : a.bottom > b.bottom ? Math.min(a.bottom - b.bottom + 8, a.top - b.top - 8) : 0;
        if (by) pane.scrollBy({ top: by, behavior: still.matches ? 'auto' : 'smooth' });
      }

      // MARK: Keys

      function face({ label, icon = '', isRest = false }) {
        main.classList.toggle('gray', isRest);
        main.style.setProperty('--fill', '0%');
        $('label').innerHTML = label;
        if (icon) $('label').insertAdjacentHTML('beforebegin', icon);
        $('over').textContent = isRest ? label : '';
        plus.hidden = !isRest;
      }

      /* Changes the key. One kind giving way to another goes down out of sight, and the new one
         comes up; nothing shows no key, as while "Start in" counts. A keyboard's focus goes to
         `keeper`, the count, while there is no key, and comes back with it. */
      let isHeld = false;
      async function showKey(key, action, keeper) {
        act = null;
        addRest = null;
        const holds = () => {
          const el = shadow.activeElement;
          // Gone with the key, focus is nowhere: it was the key's, so it still is.
          return keyrow.contains(el) || (el && el === keeper)
            || (isHeld && !el && document.activeElement === document.body);
        };
        isHeld = holds();
        if (!key && isHeld) keeper?.focus({ preventScroll: true });
        if (!keyrow.classList.contains('away')) {
          keyrow.classList.add('away');
          await wait(200);
        }
        main.querySelector('.ppd-face > svg')?.remove();
        if (!key) return;
        face(key);
        keyrow.classList.remove('away');
        act = action;
        if (holds()) main.focus({ preventScroll: true });
      }

      function press(button) {
        const up = () => {
          button.classList.remove('down');
          removeEventListener('pointerup', up);
          removeEventListener('pointercancel', up);
          removeEventListener('keyup', up);
          removeEventListener('blur', up);
        };
        button.classList.add('down');
        addEventListener('pointerup', up);
        addEventListener('pointercancel', up);
        addEventListener('keyup', up);
        addEventListener('blur', up);
      }
      for (const button of [main, plus]) {
        button.addEventListener('pointerdown', () => press(button));
        button.addEventListener('keydown', (event) => {
          if (event.repeat) event.preventDefault(); // a held key logs one set, not many
          else if (event.key === 'Enter' || event.key === ' ') press(button);
        });
      }
      main.addEventListener('click', () => { const now = act; act = null; now?.(); });
      plus.addEventListener('click', () => addRest?.());

      // MARK: Counts

      /* Counts `length` seconds down in `el` and holds 0:00. A rest can be skipped or made
         longer, and fills its key as it runs. */
      async function countDown(el, length, isRest) {
        const start = performance.now();
        let total = length;
        let skipped = false;
        let shown = length;
        let way = 1; // time goes down: the new figure comes from above
        el.dataset.text = '';
        roll(el, clock(length));
        el.setAttribute('role', 'timer');
        el.setAttribute('aria-label', isRest ? 'Rest' : 'Start in');
        if (isRest) {
          act = () => { skipped = true; };
          addRest = () => { total += 15; way = -1; say('Plus 15 seconds'); buzz(8); };
        }
        for (;;) {
          const left = Math.max(0, start + total * 1000 - performance.now());
          if (skipped) break;
          const now = Math.ceil(left / 1000);
          if (now !== shown) {
            roll(el, clock(now), way === 1 ? -1 : 1);
            shown = now;
            way = 1;
          }
          if (isRest) main.style.setProperty('--fill', `${100 - left / total / 10}%`);
          if (left <= 0) break;
          await frame();
        }
        act = null;
        addRest = null;
        if (isRest) main.style.setProperty('--fill', '100%');
        await wait(skipped ? SKIP_HOLD : HOLD);
      }

      async function tick() {
        while (screen.isConnected) {
          $('time').textContent = clock(startedAt === null ? 0 : Math.floor((performance.now() - startedAt) / 1000));
          await wait(200);
        }
      }

      // MARK: The workout

      /* Opens the exercise the workout is on, on "Start in", then on its set. */
      async function open() {
        const { ex, round } = ORDER[at];
        drawSets(ex, round, false);
        const el = slot(ex, 'Start in');
        el.dataset.text = '';
        roll(el, clock(START_IN));
        el.tabIndex = -1;
        drawRail({ current: ex });
        const leaving = showKey(null, null, el);
        await wait(still.matches ? 200 : 480);
        await leaving;
        reveal(rows[ex]);
        await countDown(el, START_IN, false);
        startedAt ??= performance.now();
        buzz(8);
        say('Go');
        setUp(el);
      }

      /* The set is up: its numbers in their place, its bar green, its key at the bottom. */
      function setUp(keeper) {
        const { ex, round } = ORDER[at];
        slot(ex, null);
        drawSets(ex, round, true);
        showKey({ label: at === ORDER.length - 1 ? 'Log last set' : 'Log set' }, log, keeper);
      }

      async function log() {
        const from = ORDER[at];
        const to = ORDER[at + 1];
        sets[from.ex][from.round].logged = true;
        buzz(18);
        at += 1;
        drawSets(from.ex, from.round, false);

        if (!to) {
          rows[from.ex].style.setProperty('--shift', '.65s cubic-bezier(.42,0,.2,1)');
          dot(null);
          drawRail({});
          say('Finish workout');
          await showKey({ label: 'Finish workout' }, finish);
          return;
        }

        const isBack = to.ex < from.ex;
        if (from.rest) say(`Rest, ${count(from.rest, 'second')}`);
        const restKey = () => showKey({ label: 'Skip rest', isRest: true }, null);

        if (to.ex === from.ex) {
          // The rest takes the figures' place, then gives it back.
          const el = slot(from.ex, 'Rest');
          el.dataset.text = '';
          roll(el, clock(from.rest));
          await restKey();
          await countDown(el, from.rest, true);
          say(upNext(to));
          setUp();
          return;
        }

        if (from.rest) {
          // The rest is a stop on the way: the dot runs to it, waits, and goes on.
          const el = stop.querySelector('.ppd-count');
          el.dataset.text = '';
          roll(el, clock(from.rest));
          drawRail({ next: to.ex, rest: true });
          const keys = restKey();
          await Promise.all([travel(rows[from.ex], stop, isBack), keys]);
          setTimeout(() => { if (mine === run) reveal(stop); }, 300);
          await countDown(el, from.rest, true);
          say(upNext(to));
          await Promise.all([travel(stop, rows[to.ex], false), open()]);
          return;
        }

        // No rest inside a superset's round: straight on to the partner.
        say(upNext(to));
        const leaving = showKey(null, null);
        await travel(rows[from.ex], rows[to.ex], isBack);
        await Promise.all([wait(150), leaving]);
        await open();
      }

      async function start() {
        beganAt = new Date();
        buzz(18);
        $('time').classList.add('on');
        tick();
        say(upNext(ORDER[0]));
        dot(rows[0]);
        await open();
      }

      // MARK: One set's sheet

      function openSheet(i, r, part, opener) {
        const ex = WORKOUT.exercises[i];
        const set = sets[i][r];
        const parts = ex.weight ? ['reps', 'weight'] : ['reps'];
        const title = `${place(i, r)} of ${ex.sets}`;
        const name = { reps: 'Reps', weight: 'Weight' };
        let opened = part;
        let coasting = false;

        sheet.setAttribute('aria-label', `${ex.name}, ${title}`);
        sheet.innerHTML = `
          <div class="ppd-sheethead"><button type="button" class="ppd-close" aria-label="Close" data-close>${ICON.close}</button><span>${title}</span></div>
          ${parts.map((p) => `
            <div class="ppd-card" data-card="${p}">
              <button type="button" class="ppd-cardtop" data-top><span>${name[p]}</span><span class="m" data-value></span></button>
              <div class="fold" data-body><div>
                <div class="ppd-steps">
                  <button type="button" class="ppd-step" data-by="-1" aria-label="Less ${p}">−</button>
                  <button type="button" class="ppd-step" data-by="1" aria-label="More ${p}">+</button>
                </div>
                ${p === 'weight' ? `<div class="ppd-ruler"><div class="ppd-dial" role="slider" tabindex="0" aria-label="Weight" aria-valuemin="0" aria-valuemax="200" data-dial><div class="ppd-ticks" style="width:3200px">${Array.from({ length: 41 }, (_, n) => `<span style="left:${n * 80}px">${n * 5}</span>`).join('')}</div></div></div>` : ''}
              </div></div>
            </div>`).join('')}
          <p class="ppd-say">Changes this set. The plan stays ${mono(ex.weight ? `${ex.reps} × ${ex.weight} lb` : `${ex.reps} reps`)}.</p>`;

        const dial = sheet.querySelector('[data-dial]');
        const px = () => set.weight * 16;

        function draw() {
          for (const card of sheet.querySelectorAll('[data-card]')) {
            const p = card.dataset.card;
            card.querySelector('[data-value]').textContent = p === 'weight' ? `${set.weight} lb` : set.reps;
            card.querySelector('[data-body]').classList.toggle('open', p === opened);
            card.querySelector('[data-top]').setAttribute('aria-expanded', String(p === opened));
          }
          dial?.setAttribute('aria-valuenow', set.weight);
          dial?.setAttribute('aria-valuetext', count(set.weight, 'pound'));
        }

        function change(p, value) {
          const next = p === 'reps' ? Math.min(100, Math.max(1, value)) : Math.min(200, Math.max(0, value));
          if (next === set[p]) return;
          const way = next > set[p] ? 1 : -1;
          set[p] = next;
          draw();
          const now = ORDER[at];
          const isOn = now && now.ex === i;
          drawSets(i, isOn ? now.round : null,
            isOn && !rows[i].querySelector('.ppd-figs').hasAttribute('data-off'), way);
          return true;
        }

        draw();
        for (const card of sheet.querySelectorAll('[data-card]')) {
          const p = card.dataset.card;
          card.querySelector('[data-top]').addEventListener('click', () => {
            opened = opened === p ? null : p;
            draw();
          });
          for (const step of card.querySelectorAll('[data-by]')) {
            step.addEventListener('click', () => {
              const by = Number(step.dataset.by);
              // Weight goes to the next 5 lb mark, so 37.5 goes to 40, then 45.
              const value = p === 'reps' ? set.reps + by
                : by > 0 ? Math.floor(set.weight / 5) * 5 + 5 : Math.ceil(set.weight / 5) * 5 - 5;
              if (!change(p, value)) return;
              buzz(5);
              say(p === 'reps' ? count(set.reps, 'rep') : count(set.weight, 'pound'));
              if (p === 'weight') {
                coasting = true;
                dial.scrollTo({ left: px(), behavior: still.matches ? 'auto' : 'smooth' });
              }
            });
          }
        }

        if (dial) {
          let settle = 0;
          let grip = null;
          const byHand = () => { coasting = false; };
          dial.addEventListener('pointerdown', (event) => {
            byHand();
            if (event.pointerType !== 'mouse') return; // touch scrolls it by itself
            grip = { x: event.clientX, from: dial.scrollLeft };
            dial.setPointerCapture(event.pointerId);
          });
          dial.addEventListener('pointermove', (event) => {
            if (grip) dial.scrollLeft = grip.from + grip.x - event.clientX;
          });
          dial.addEventListener('pointerup', () => { grip = null; });
          dial.addEventListener('pointercancel', () => { grip = null; });
          dial.addEventListener('wheel', byHand, { passive: true });
          dial.addEventListener('scroll', () => {
            if (!coasting && sheet.contains(dial) && change('weight', Math.round(dial.scrollLeft / 8) / 2)) buzz(3);
            clearTimeout(settle);
            settle = setTimeout(() => {
              coasting = true;
              if (!grip && Math.abs(dial.scrollLeft - px()) > 1) dial.scrollLeft = px();
            }, 140);
          });
          dial.addEventListener('keydown', (event) => {
            const by = { ArrowRight: 0.5, ArrowUp: 0.5, ArrowLeft: -0.5, ArrowDown: -0.5, PageUp: 5, PageDown: -5 }[event.key];
            const to = { Home: 0, End: 200 }[event.key] ?? (by && set.weight + by);
            if (to === undefined) return;
            event.preventDefault();
            coasting = true;
            change('weight', to);
            dial.scrollLeft = px();
          });
          coasting = true;
          requestAnimationFrame(() => { dial.scrollLeft = px(); });
        }

        const close = () => {
          sheet.removeEventListener('keydown', keys);
          root.classList.remove('sheeted');
          screen.inert = false;
          (opener.checkVisibility?.({ visibilityProperty: true }) === false ? main : opener).focus({ preventScroll: true });
        };
        const keys = (event) => {
          if (event.key === 'Escape') { event.preventDefault(); close(); return; }
          if (event.key !== 'Tab') return;
          const stops = [...sheet.querySelectorAll('button, [tabindex="0"]')]
            .filter((el) => el.checkVisibility?.({ visibilityProperty: true }) ?? true);
          const edge = event.shiftKey ? stops[0] : stops.at(-1);
          if (shadow.activeElement === edge) {
            event.preventDefault();
            (event.shiftKey ? stops.at(-1) : stops[0]).focus();
          }
        };
        sheet.querySelector('[data-close]').addEventListener('click', close);
        $('scrim').onclick = close;
        sheet.addEventListener('keydown', keys);
        root.classList.add('sheeted');
        screen.inert = true;
        sheet.querySelector('[data-close]').focus({ preventScroll: true });
      }

      root.querySelectorAll('.ppd-row').forEach((row, i) => {
        row.addEventListener('click', (event) => {
          const label = event.target.closest('[data-set]');
          const figure = event.target.closest('[data-fig]');
          if (label) openSheet(i, Number(label.dataset.set), WORKOUT.exercises[i].weight ? 'weight' : 'reps', label);
          else if (figure) openSheet(i, ORDER[at].round, figure.dataset.fig, figure);
        });
      });

      // MARK: The finish

      async function finish() {
        const endedAt = new Date();
        const length = (performance.now() - startedAt) / 1000;
        buzz([18, 142, 18]);
        const burst = document.createElement('div');
        burst.className = 'ppd-burst';
        burst.setAttribute('aria-hidden', 'true');
        burst.innerHTML = '<i>+</i><i>+</i>';
        root.append(burst);
        [...burst.children].forEach((plusSign, i) => {
          const time = { delay: i * 160, duration: 1000 - i * 160, fill: 'both' };
          // They pop up a beat apart, meet as "++", hold, and fade as one.
          const at = (ms) => (ms - time.delay) / time.duration;
          plusSign.animate([
            { opacity: 0 }, { opacity: 1, offset: 50 / time.duration }, { opacity: 1, offset: at(510) }, { opacity: 0 },
          ], time);
          if (still.matches) return;
          plusSign.animate([{ transform: 'scale(.7)' }, { transform: 'translateY(-30px) scale(1.25)' }],
            { ...time, easing: 'cubic-bezier(.2,.7,.3,1)' });
        });
        await wait(120);
        keyrow.classList.add('away');
        await wait(1180);
        burst.remove();
        finished(endedAt, length);
      }

      function finished(endedAt, length) {
        const day = { weekday: 'short', month: 'short', day: 'numeric' };
        const time = { hour: 'numeric', minute: '2-digit' };
        const from = beganAt.toLocaleTimeString('en-US', time);
        const to = endedAt.toLocaleTimeString('en-US', time);
        // "8:34 to 9:16 AM": the first AM or PM goes when both are the same.
        const when = `${beganAt.toLocaleDateString('en-US', day)} · ${from.slice(-2) === to.slice(-2) ? from.slice(0, -3) : from} to ${to}`;
        const minutes = Math.round(length / 60);
        const [figure, unit] = length < 60
          ? [Math.floor(length), Math.floor(length) === 1 ? 'second' : 'seconds']
          : [minutes, minutes === 1 ? 'minute' : 'minutes'];

        const did = WORKOUT.exercises.map((ex, i) => {
          const line = (key, unitName) => {
            const values = sets[i].map((set) => set[key]);
            return values.every((v) => v === values[0])
              ? { text: `${values[0]} ${unitName}`, isAlike: true } : { text: `${values.join(', ')} ${unitName}` };
          };
          const reps = line('reps', 'reps');
          const text = (reps.isAlike ? `${ex.sets} × ${reps.text}` : reps.text)
            + (ex.weight ? ` · ${line('weight', 'lb').text}` : '');
          const off = ['reps', 'weight'].filter((key) => sets[i].some((set) => set[key] !== ex[key]));
          const more = off.some((key) => sets[i].some((set) => set[key] > ex[key]));
          const less = off.some((key) => sets[i].some((set) => set[key] < ex[key]));
          const planned = off.map((key) => `${ex[key]} ${key === 'reps' ? 'reps' : 'lb'}`).join(' · ');
          return { ex, text, planned, more, less };
        });

        main.blur();
        screen.remove();
        $('scrim').remove();
        sheet.remove();
        const page = document.createElement('div');
        page.className = 'ppd-finished';
        page.innerHTML = `
          <div class="ppd-page">
            <h2 class="ppd-title" tabindex="-1">${WORKOUT.name}</h2>
            <p class="ppd-when">${when}</p>
            <div class="ppd-totals">
              <div><b>${figure}</b>${unit}</div><div class="in"><b>${ORDER.length}</b>sets</div>
            </div>
            <p class="ppd-sub">${did.length} exercises<span>${did.some((d) => d.planned) ? '' : ', all as planned'}</span></p>
            <ol class="ppd-did">${did.map((d) => `
              <li><h3>${d.ex.name}<span>First time</span></h3>
                <p class="in">${mono(d.text)}</p>
                ${d.planned ? `<p>${d.more ? '<b class="ppd-more" aria-hidden="true">↑</b> ' : ''}${d.less ? '<b class="ppd-less" aria-hidden="true">↓</b> ' : ''}Planned ${mono(d.planned)}</p>` : ''}
              </li>`).join('')}</ol>
          </div>
          <div class="ppd-keys"><div class="ppd-keyrow"><button type="button" class="ppd-key"><span class="ppd-face">Done</span></button></div></div>`;
        root.prepend(page);
        page.querySelector('h2').focus({ preventScroll: true });
        const done = page.querySelector('button');
        done.addEventListener('pointerdown', () => press(done));
        done.addEventListener('click', () => { buzz(8); page.remove(); end(); });
      }

      function end() {
        const page = document.createElement('div');
        page.className = 'ppd-end';
        page.innerHTML = `
          <div class="ppd-page">
            <span class="ppd-mark" aria-hidden="true">++</span>
            <h2 tabindex="-1">That’s one workout.</h2>
            <p>This was a demo of the PlusPlus iPhone app. Nothing you did here was saved or sent.</p>
            <p>The app itself is in beta, and free while it is. You join with one email, and the invite comes through TestFlight, Apple’s free app for trying apps early.</p>
          </div>
          <div class="ppd-endkeys">
            <a class="ppd-key" href="${JOIN}" target="_top"><span class="ppd-face">Join the beta</span></a>
            <button type="button" class="ppd-key gray"><span class="ppd-face">Do it again</span></button>
          </div>`;
        root.prepend(page);
        page.querySelector('h2').focus({ preventScroll: true });
        for (const key of page.querySelectorAll('.ppd-key')) key.addEventListener('pointerdown', () => press(key));
        page.querySelector('button').addEventListener('click', () => begin(true));
      }

      WORKOUT.exercises.forEach((_, i) => drawSets(i, 0, false));
      drawRail({});
      face({ label: 'Start', icon: ICON.play });
      act = start;
      if (focus) main.focus({ preventScroll: true });
      root.scrollTop = 0;
    }

    begin(false);
  }

  const all = () => document.querySelectorAll('[data-plusplus-demo]').forEach(mount);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', all);
  else all();
})();
