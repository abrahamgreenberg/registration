// A game-style tutorial for the demo. A speech bubble points at the one thing
// to do next, in the side panel or on the mock site (both are same-origin
// frames of this page), and wrong moves are blocked with a nudge. Help fades
// as the visitor gets the hang of each step and comes back after a mistake or
// a long pause. Everything here is demo-only; the extension is untouched.
const $ = (id) => document.getElementById(id);

const NAME = { R: 'Registered', W: 'Waitlisted', F: 'Full', X: 'Skip' };
const CHORD = { R: 'Alt+Shift+R', W: 'Alt+Shift+W', F: 'Alt+Shift+F' };
// What the mock site said -> what to tell the extension.
const RESULT = {
  ok: { letter: 'R', title: 'You’re in!' },
  wl: { letter: 'W', title: 'Waitlisted' },
  err: { letter: 'F', title: 'That section is full' },
};
const COMMAND_ACTION = {
  'copy-next': 'copy',
  'mark-registered': 'R',
  'mark-waitlisted': 'W',
  'mark-full': 'F',
};
const KEY_ACTION = { r: 'R', w: 'W', f: 'F', x: 'X', u: 'undo', c: 'copy' };
const IDLE_MS = 7000; // a quiet step brings its bubble back after this
const NUDGE_MS = 4500;
// Help drops a level after every two rounds done right: 0 says the most, 3 nothing.
const levelOf = (rounds) => Math.min(3, Math.floor(rounds / 2));

const FRAME_CSS = `
  @keyframes demo-pulse { 50% { box-shadow: 0 0 0 8px rgba(245,158,11,0); } }
  .demo-hl { outline: 3px solid #f59e0b !important; outline-offset: 2px; border-radius: 8px;
    box-shadow: 0 0 0 0 rgba(245,158,11,.6); animation: demo-pulse 1.3s ease-in-out infinite; }
  .demo-hl-st { background: #fff1c2; box-shadow: 0 0 0 4px #fff1c2; border-radius: 4px; }
  @media (prefers-reduced-motion: reduce) { .demo-hl { animation: none; } }
`;

// Bubble text is built from parts: strings, {b} for bold, {k} for a key.
const b = (text) => ({ b: text });
const k = (text) => ({ k: text });

function render(parts) {
  return parts.map((p) => {
    if (typeof p === 'string') return document.createTextNode(p);
    const el = document.createElement(p.k ? 'kbd' : 'b');
    el.textContent = p.k ?? p.b;
    return el;
  });
}

function injectCss(doc) {
  if (doc.getElementById('demo-style')) return;
  const s = doc.createElement('style');
  s.id = 'demo-style';
  s.textContent = FRAME_CSS;
  doc.head.appendChild(s);
}

const buttonStarting = (doc, label) =>
  [...doc.querySelectorAll('button')].find((el) =>
    el.textContent.trim().startsWith(label),
  );

const isTyping = (el) =>
  el?.isContentEditable ||
  el?.tagName === 'TEXTAREA' ||
  (el?.tagName === 'INPUT' && el.type !== 'checkbox');

/** The element's box in this page's coordinates, through its frame. */
function rectOf(el) {
  const r = el.getBoundingClientRect();
  const frame = el.ownerDocument.defaultView.frameElement;
  if (!frame) return r;
  const f = frame.getBoundingClientRect();
  return new DOMRect(f.left + r.left, f.top + r.top, r.width, r.height);
}

/** The speech bubble: one at a time, placed next to its target. */
function createBubble() {
  const box = $('coach');
  const card = box.querySelector('.card');
  const arrow = box.querySelector('.arrow');
  let target = null;
  let sides = [];
  let shown = '';

  function place() {
    requestAnimationFrame(place);
    if (box.hidden || !target?.isConnected) return;
    const t = rectOf(target);
    if (!t.width && !t.height) return;
    const bw = box.offsetWidth;
    const bh = box.offsetHeight;
    const vw = innerWidth;
    const vh = innerHeight;
    const gap = 14;
    const midX = t.left + t.width / 2 - bw / 2;
    const midY = t.top + t.height / 2 - bh / 2;
    const at = {
      left: [t.left - gap - bw, midY],
      right: [t.right + gap, midY],
      top: [midX, t.top - gap - bh],
      bottom: [midX, t.bottom + gap],
    };
    const fits = (side) => {
      const [x, y] = at[side];
      return side === 'left' || side === 'right'
        ? x >= 8 && x + bw <= vw - 8
        : y >= 8 && y + bh <= vh - 8;
    };
    const side = sides.find(fits) ?? sides[0];
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi));
    const x = clamp(at[side][0], 8, vw - bw - 8);
    const y = clamp(at[side][1], 8, vh - bh - 8);
    // Glide between targets, but appear in place the first time.
    box.style.transition = box.dataset.side ? '' : 'none';
    box.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    box.dataset.side = side;
    // The arrow points at the middle of the target, kept on the card.
    if (side === 'left' || side === 'right') {
      arrow.style.top = `${clamp(t.top + t.height / 2 - y, 16, bh - 16)}px`;
      arrow.style.left = '';
    } else {
      arrow.style.left = `${clamp(t.left + t.width / 2 - x, 16, bw - 16)}px`;
      arrow.style.top = '';
    }
  }
  requestAnimationFrame(place);

  return {
    show(tip, el, prefer) {
      target = el;
      sides = prefer;
      const key = JSON.stringify(tip);
      if (key === shown && !box.hidden) return;
      shown = key;
      box.className = tip.warn ? 'warn' : '';
      const title = document.createElement('p');
      title.className = 'title';
      title.replaceChildren(...render(tip.title));
      const parts = [title];
      for (const line of [tip.body, tip.tip]) {
        if (!line) continue;
        const p = document.createElement('p');
        p.className = line === tip.tip ? 'tip' : 'body';
        p.replaceChildren(...render(line));
        parts.push(p);
      }
      if (tip.action) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = tip.action.label;
        btn.addEventListener('click', tip.action.run);
        parts.push(btn);
      }
      card.replaceChildren(...parts);
      box.hidden = false;
    },
    hide() {
      box.hidden = true;
      delete box.dataset.side;
      shown = '';
    },
    shake() {
      box.classList.remove('shake');
      void box.offsetWidth; // restart the animation
      box.classList.add('shake');
    },
  };
}

export function startTutorial(core) {
  const bubble = createBubble();
  const panel = $('panel');
  // How many times each step has gone right: more means less help.
  const skill = { copy: 0, paste: 0, mark: 0 };
  const seenResult = new Set();
  const baselines = new Map(); // marks so far -> rows already filled then
  let step = null;
  let sawRun = false;
  let marks = 0;
  let copiedAt = -1; // the mark count when the "Copied" tick last showed
  let userCopiedAt = -1; // ...and when the visitor copied it themselves
  let autoExplained = false;
  let since = Date.now();
  let nudge = null; // { tip, until }

  /** Works out where the visitor is and what they should do next. */
  function read() {
    const side = $('side').contentDocument;
    const reg = $('reg').contentDocument;
    if (!side?.body || !reg?.getElementById('rows')) return null;
    const run = core.areas.local.currentRun;
    if (run) sawRun = true;
    if (!sawRun) return null;

    const store = side.querySelector('a[href*="chromewebstore"]');
    if (!run) return { kind: 'finale', target: store, frame: 'side' };

    marks = run.events.length;
    const card = side.querySelector('section[aria-label="Next up"]');
    const m = card
      ?.querySelector('h2')
      ?.textContent.match(/^(.*?)\s*·\s*(\d{5})$/);
    if (!m) {
      return {
        kind: 'done',
        target: buttonStarting(side, 'Done'),
        frame: 'side',
      };
    }
    const course = { label: m[1], crn: m[2] };
    const tick = [...card.querySelectorAll('span')].find((s) =>
      s.textContent.includes('Copied'),
    );
    if (tick && !tick.classList.contains('invisible')) copiedAt = marks;

    const rows = [...reg.querySelectorAll('#rows tr')].map((tr, i) => ({
      i,
      input: tr.querySelector('input'),
      st: tr.querySelector('.st'),
    }));
    const filled = rows.filter((r) => r.input.value.trim());
    if (!baselines.has(marks)) {
      baselines.set(marks, new Set(filled.map((r) => r.i)));
    }
    const baseline = baselines.get(marks);
    const entered = filled.find(
      (r) => !baseline.has(r.i) && r.input.value.trim() === course.crn,
    );

    if (!entered) {
      // With auto-copy on, the extension copies the next CRN after each mark.
      const copied = copiedAt === marks || (run.autoCopy && marks > 0);
      if (!copied) {
        return {
          kind: 'copy',
          ...course,
          target: buttonStarting(side, 'Copy'),
          frame: 'side',
        };
      }
      return {
        kind: 'paste',
        ...course,
        auto: userCopiedAt !== marks,
        // The first row not used before this course: it stays the target
        // while the CRN is typed into it digit by digit.
        target: rows.find((r) => !baseline.has(r.i))?.input,
        frame: 'reg',
      };
    }
    const cls = Object.keys(RESULT).find((c) =>
      entered.st.classList.contains(c),
    );
    if (!cls) return { kind: 'wait', ...course, target: null };
    const letter = RESULT[cls].letter;
    const button = buttonStarting(side, NAME[letter]);
    return {
      kind: 'mark',
      ...course,
      cls,
      letter,
      said: entered.st.textContent.replace(/^\S+\s/, ''),
      next: button?.querySelector('span.pl-6')?.textContent ?? '',
      status: entered.st,
      target: button,
      frame: 'side',
    };
  }

  /** The bubble for a step, with less said the better the visitor is at it. */
  function tipFor(s) {
    const idle = Date.now() - since > IDLE_MS;
    if (s.kind === 'copy') {
      const level = levelOf(skill.copy);
      if (level === 0) {
        return {
          title: [`Next up: ${s.label}`],
          body: [
            'Copilot shows the course to register next. Click ',
            b('Copy'),
            ' to copy its CRN.',
          ],
        };
      }
      if (level === 1) {
        return {
          title: ['Copy the next CRN'],
          tip: [
            'Shortcut: ',
            k('C'),
            ' here, or ',
            k('Alt+Shift+C'),
            ' anywhere',
          ],
        };
      }
      return level === 2 || idle ? { title: ['Copy'] } : null;
    }
    if (s.kind === 'paste') {
      if (s.auto && !autoExplained) {
        return {
          title: ['Already copied!'],
          body: [
            'After each answer, Copilot copies the next CRN for you. Paste ',
            b(s.crn),
            ' here.',
          ],
          tip: [k('Ctrl+V'), ' or ', k('⌘V')],
        };
      }
      const level = levelOf(skill.paste);
      if (level === 0) {
        return {
          title: ['Paste it into the site'],
          body: [
            'Click this box and press ',
            k('Ctrl+V'),
            ' (',
            k('⌘V'),
            ' on a Mac). The site checks it once all 5 digits are in.',
          ],
        };
      }
      if (level === 1) return { title: [`Paste ${s.crn} here`] };
      return level === 2 || idle ? { title: ['Paste'] } : null;
    }
    if (s.kind === 'mark') {
      // A kind of result not seen before always gets explained.
      const level = seenResult.has(s.letter)
        ? levelOf(skill.mark)
        : Math.min(levelOf(skill.mark), 1);
      const name = NAME[s.letter];
      if (level === 0) {
        return {
          title: [RESULT[s.cls].title],
          body: [
            'The site says “',
            s.said,
            '”. Press ',
            b(name),
            ' to tell Copilot.',
          ],
          tip: s.next ? [`Copilot will then: ${s.next}`] : null,
          warn: s.cls === 'err',
        };
      }
      if (level === 1) {
        return {
          title: [RESULT[s.cls].title],
          body: ['Press ', b(name), '.'],
          tip: [
            'Faster: ',
            k(s.letter),
            ' here, or ',
            k(CHORD[s.letter]),
            ' anywhere',
          ],
          warn: s.cls === 'err',
        };
      }
      return level === 2 || idle ? { title: [name] } : null;
    }
    if (s.kind === 'done') {
      return {
        title: ['Registration day: done!'],
        body: ['Look over the summary, then press ', b('Done'), '.'],
      };
    }
    if (s.kind === 'finale') {
      return {
        title: ['That’s Registration Copilot'],
        body: [
          'Want it for your real registration day? Add it to Chrome here.',
        ],
        action: { label: 'Play again', run: () => location.reload() },
      };
    }
    return null;
  }

  /** May the visitor do this now? True, or a nudge saying what to do instead. */
  function allow(action) {
    tick();
    const s = step;
    if (!s || s.kind === 'finale' || action === 'other') return true;
    const course = s.label ? `${s.label} (${s.crn})` : '';
    if (action === 'undo') {
      return ['No need to undo: you’re on track.'];
    }
    if (action === 'copy') {
      if (s.kind === 'copy' || s.kind === 'paste') {
        userCopiedAt = marks;
        return true;
      }
      return ['Nothing to copy yet.'];
    }
    if (action === 'done')
      return s.kind === 'done' ? true : ['Not finished yet.'];
    // An outcome: R, W, F or X.
    if (s.kind === 'mark') {
      if (action === s.letter) return true;
      if (action === 'X') {
        return [
          'No skipping: the site said “',
          s.said,
          '”. Press ',
          b(NAME[s.letter]),
          '.',
        ];
      }
      return [
        'Not quite: the site said “',
        s.said,
        '”. That means ',
        b(NAME[s.letter]),
        '.',
      ];
    }
    if (s.kind === 'done')
      return ['Every course is handled. Press ', b('Done'), '.'];
    return [
      `First enter ${course} on the site, then tell Copilot how it went.`,
    ];
  }

  function refuse(message, area) {
    if (area) skill[area] = Math.max(0, skill[area] - 2);
    nudge = {
      tip: { title: message, warn: true },
      until: Date.now() + NUDGE_MS,
    };
    show();
    bubble.shake();
  }

  /** Blocks clicks and keys in the side panel that would go wrong. */
  function guardPanel(win) {
    const actionOf = (el) => {
      const btn = el.closest?.('button');
      if (!btn) return 'other';
      const text = btn.textContent.trim();
      if (
        text.startsWith('Copy') ||
        btn.getAttribute('aria-label')?.startsWith('Copy CRN')
      ) {
        return 'copy';
      }
      if (text.startsWith('Undo')) return 'undo';
      if (text.startsWith('Done')) return 'done';
      const outcome = Object.keys(NAME).find((o) => text.startsWith(NAME[o]));
      return outcome ?? 'other';
    };
    const stop = (e, verdict) => {
      if (verdict === true) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      refuse(verdict, step?.kind === 'mark' ? 'mark' : null);
    };
    win.addEventListener(
      'click',
      (e) => stop(e, allow(actionOf(e.target))),
      true,
    );
    win.addEventListener(
      'keydown',
      (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
        if (isTyping(e.target)) return;
        const action = KEY_ACTION[e.key.toLowerCase()];
        if (action) stop(e, allow(action));
      },
      true,
    );
  }

  /** Only the highlighted box takes typing, and only the right CRN. */
  function guardSite(win) {
    win.addEventListener(
      'beforeinput',
      (e) => {
        if (e.target.tagName !== 'INPUT') return;
        tick();
        if (!step || step.kind === 'finale') return;
        if (step.kind === 'copy') {
          e.preventDefault();
          refuse(['First copy the CRN from Copilot.'], 'copy');
        } else if (step.kind !== 'paste') {
          e.preventDefault();
          refuse(
            step.kind === 'mark'
              ? ['First tell Copilot how ', b(step.crn), ' went.']
              : ['Hang on a moment.'],
          );
        } else if (e.target !== step.target) {
          e.preventDefault();
          step.target.focus();
          refuse(['Use the highlighted box.'], 'paste');
        }
      },
      true,
    );
    win.addEventListener(
      'input',
      (e) => {
        if (step?.kind !== 'paste' || e.target !== step.target) return;
        const value = e.target.value.trim();
        if (value.length < 5 || value === step.crn) return;
        e.target.value = '';
        e.stopImmediatePropagation();
        refuse(
          [b(value), ' isn’t the CRN Copilot is on. Paste ', b(step.crn), '.'],
          'paste',
        );
      },
      true,
    );
  }

  core.allowCommand = (name) => {
    const verdict = allow(COMMAND_ACTION[name] ?? 'other');
    if (verdict === true) return true;
    refuse(verdict, step?.kind === 'mark' ? 'mark' : null);
    return false;
  };

  /** Highlights the target and shows (or hides) its bubble. */
  function show() {
    const side = $('side').contentDocument;
    const reg = $('reg').contentDocument;
    for (const doc of [side, reg, document]) {
      for (const el of doc.querySelectorAll('.demo-hl, .demo-hl-st')) {
        el.classList.remove('demo-hl', 'demo-hl-st');
      }
    }
    const s = step;
    if (!s?.target) return bubble.hide();
    let target = s.target;
    let tip = tipFor(s);
    // The links sit at the top of the panel, so the last bubble hangs below
    // them instead of covering the GitHub one.
    let prefer =
      s.frame === 'reg'
        ? ['right', 'bottom', 'top']
        : s.kind === 'finale'
          ? ['bottom', 'left']
          : ['left', 'top', 'bottom'];
    if (s.frame === 'side' && !panel.classList.contains('open')) {
      target = $('ext');
      tip = {
        title: ['Open Copilot'],
        body: ['Click its icon to bring the side panel back.'],
      };
      prefer = ['bottom', 'left'];
    }
    if (nudge && Date.now() < nudge.until) tip = nudge.tip;
    target.classList.add('demo-hl');
    s.status?.classList.add('demo-hl-st');
    if (tip) bubble.show(tip, target, prefer);
    else bubble.hide();
  }

  function tick() {
    const next = read();
    const side = $('side').contentDocument;
    const reg = $('reg').contentDocument;
    if (side?.body && !side.__demoGuard) {
      side.__demoGuard = true;
      injectCss(side);
      guardPanel(side.defaultView);
    }
    if (reg?.body && !reg.__demoGuard) {
      reg.__demoGuard = true;
      injectCss(reg);
      guardSite(reg.defaultView);
    }
    if (!next) return;
    const key = `${next.kind}:${marks}`;
    if (key !== step?.key) {
      // The visitor finished a step without help being needed: less help.
      if (step?.kind === 'copy') skill.copy++;
      if (step?.kind === 'paste') {
        skill.paste++;
        if (step.auto) autoExplained = true;
      }
      if (step?.kind === 'mark' && next.kind !== 'mark') {
        skill.mark++;
        seenResult.add(step.letter);
      }
      since = Date.now();
      nudge = null;
      next.target?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
    step = { ...next, key };
    show();
  }

  setInterval(tick, 250);
  tick();
}
