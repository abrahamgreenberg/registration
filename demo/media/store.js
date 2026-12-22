// Chrome Web Store art: text beside real extension pages, at exact sizes.
// film.mjs calls window.store.compose(spec) once per image.

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const put = (node, box) => {
  for (const [k, v] of Object.entries(box)) node.style[k] = `${v}px`;
  return node;
};

/** A browser window holding real pages scaled to fit: spec.win has the box. */
function windowOf(spec) {
  const { win } = spec;
  const w = put(el('div', 'win'), win);
  const bar = el('div', 'bar');
  const dots = el('div', 'dots');
  for (let i = 0; i < 3; i++) dots.append(el('i'));
  const ext = el('div', 'ext');
  const icon = el('img');
  icon.src = 'icon/48.png';
  icon.alt = '';
  ext.append(icon, Object.assign(el('span', 'badge'), { id: 'badge' }));
  bar.append(dots, el('div', 'url', spec.url ?? ''), ext);
  const body = el('div', 'body');
  for (const p of spec.panes) {
    const pane = put(el('div', 'pane'), {
      width: p.w ?? p.nw * p.scale,
      height: p.nh * p.scale,
    });
    const f = el('iframe');
    f.id = p.id;
    f.title = p.id;
    f.src = p.src;
    put(f, { width: p.nw, height: p.nh });
    f.style.transform = `scale(${p.scale})`;
    pane.append(f);
    body.append(pane);
  }
  w.append(bar, body);
  return w;
}

function bullets(list) {
  const ul = el('ul', 'bul');
  for (const [head, rest] of list) {
    const li = el('li');
    const b = el('b', null, head);
    const span = el('span');
    span.append(b, rest ? ` ${rest}` : '');
    li.append(el('div', 'tick'), span);
    ul.append(li);
  }
  return ul;
}

function chips(list, box) {
  const c = put(el('div', 'chips'), box);
  for (const t of list) c.append(el('span', 'chip', t));
  return c;
}

const layouts = {
  // 1280 x 800: copy on the left, a real window on the right.
  shot(spec, root) {
    root.classList.add('light');
    const copy = put(el('div', 'copy'), { left: 56, top: 54, width: 412 });
    const k = el('div', 'kicker');
    k.append(el('i', null, spec.n), spec.kicker);
    copy.append(k, el('h1', null, spec.title), el('p', 'sub', spec.sub));
    copy.append(bullets(spec.bullets));
    root.append(copy, windowOf(spec));
    root.append(chips(spec.chips, { left: 56, right: 56, bottom: 30 }));
    root.append(
      put(el('div', 'keys'), {
        left: spec.win.left + 18,
        top: spec.win.top + spec.win.height - 64,
      }),
    );
  },

  // 440 x 280: name, promise, feature pills, and a peek at the side panel.
  tile(spec, root) {
    root.classList.add('blue', 'tile');
    const copy = put(el('div', 'copy'), { left: 24, top: 22, width: 236 });
    const brand = el('div', 'brand');
    const logo = el('img');
    logo.src = 'icon/128.png';
    logo.alt = '';
    const name = el('h2', null, 'Registration Copilot');
    name.style.fontSize = '19px';
    name.style.lineHeight = '1.1';
    brand.append(logo, name);
    const tag = el('p', 'tag', spec.sub);
    tag.style.cssText =
      'font-size:17px;line-height:1.28;margin:14px 0 8px;font-weight:700;';
    const note = el('p', null, spec.note);
    note.style.cssText =
      'font-size:12.5px;line-height:1.4;margin:0;opacity:.82;font-weight:500;';
    copy.append(brand, tag, note);
    root.append(copy);
    root.append(chips(spec.chips, { left: 24, bottom: 20, width: 226 }));
    const p = spec.panes[0];
    const wrap = put(el('div', 'win'), spec.win);
    wrap.style.borderRadius = '12px 12px 0 0';
    const pane = put(el('div', 'pane'), {
      width: p.nw * p.scale,
      height: p.nh * p.scale,
    });
    const f = el('iframe');
    f.id = p.id;
    f.title = p.id;
    f.src = p.src;
    put(f, { width: p.nw, height: p.nh });
    f.style.transform = `scale(${p.scale})`;
    pane.append(f);
    wrap.append(pane);
    root.append(wrap);
  },

  // 1400 x 560: big promise, six feature cards, a window bleeding off the edge.
  marquee(spec, root) {
    root.classList.add('dark');
    const copy = put(el('div', 'copy'), { left: 56, top: 44, width: 640 });
    const brand = el('div', 'brand');
    const logo = el('img');
    logo.src = 'icon/128.png';
    logo.alt = '';
    brand.append(logo, el('h2', null, 'Registration Copilot'));
    const h = el('h1', null, spec.title);
    h.style.cssText = 'font-size:46px;line-height:1.05;margin:22px 0 10px;';
    const sub = el('p', 'sub', spec.sub);
    sub.style.color = 'rgba(255,255,255,.78)';
    sub.style.margin = '0 0 22px';
    const grid = el('div', 'feat');
    for (const [t, d] of spec.features) {
      const c = el('div');
      c.append(el('b', 't', t), el('span', 'd', d));
      grid.append(c);
    }
    copy.append(brand, h, sub, grid);
    root.append(copy, windowOf(spec));
  },
};

window.store = {
  /** Draws one image. Resolves once every real page inside has loaded. */
  async compose(spec) {
    const root = document.getElementById('root');
    root.textContent = '';
    root.className = '';
    root.style.width = `${spec.w}px`;
    root.style.height = `${spec.h}px`;
    layouts[spec.layout](spec, root);
    const frames = [...root.querySelectorAll('iframe')];
    await Promise.all(
      frames.map(
        (f) =>
          new Promise((done) => {
            f.addEventListener('load', () => {
              // The real side panel opens from a browser API; here it is
              // always open, so the call does nothing.
              try {
                f.contentWindow.chrome.sidePanel.open = async () => {};
              } catch {}
              done();
            });
          }),
      ),
    );
  },
};

// The same hooks the demo stage has, so the director's helpers work here too.
window.stage = {
  caption() {},
  tab() {},
  panel() {},
  card() {},
  cursorTo() {},
  ripple() {},
  keys(list, hit = false) {
    const k = document.querySelector('.keys');
    if (!k) return;
    if (!list) {
      k.classList.remove('show');
      return;
    }
    k.textContent = '';
    list.forEach((key, i) => {
      const cap = el('kbd', hit && i === list.length - 1 ? 'hit' : '', key);
      k.append(cap);
    });
    k.classList.add('show');
  },
  badge(text, color) {
    const b = document.getElementById('badge');
    if (!b) return;
    b.textContent = text;
    b.style.display = text ? 'block' : 'none';
    if (color) b.style.background = color;
  },
};
