// A stand-in for the browser's extension APIs, so the real, built extension
// (options page, side panel and background worker) runs on a plain web page.
//
// The top page owns the one shared state: storage, message listeners, badge.
// Every frame (the options page, the side panel, the fake registration site)
// gets its own `chrome` object that talks to that core, which is why all of
// them are served from the same origin. Nothing leaves the page; a reload
// starts over.
(() => {
  const clone = (v) => (v === undefined ? v : structuredClone(v));

  const COMMANDS = [
    ['copy-next', 'Copy the next CRN', 'Alt+Shift+C'],
    ['mark-registered', 'Mark the next course registered', 'Alt+Shift+R'],
    ['mark-waitlisted', 'Mark the next course waitlisted', 'Alt+Shift+W'],
    ['mark-full', 'Mark the next course full', 'Alt+Shift+F'],
  ];
  const KEY_TO_COMMAND = {
    KeyC: 'copy-next',
    KeyR: 'mark-registered',
    KeyW: 'mark-waitlisted',
    KeyF: 'mark-full',
  };

  function createCore() {
    const core = {
      areas: { local: {}, session: {} },
      changeListeners: new Set(),
      messageListeners: new Set(),
      commandListeners: new Set(),
      actionListeners: new Set(),
      offscreen: [],
      /** The page around the extension; set by site.js. */
      ui: null,
      badge: { text: '', color: '' },
    };
    core.fireCommand = (name) => {
      for (const fn of [...core.commandListeners]) {
        try {
          fn(name);
        } catch (e) {
          console.warn(e);
        }
      }
    };
    core.fireAction = () => {
      for (const fn of [...core.actionListeners]) {
        try {
          fn({ id: 1 });
        } catch (e) {
          console.warn(e);
        }
      }
    };
    return core;
  }

  const isTop = window === window.top;
  if (isTop && !window.__rc) window.__rc = createCore();
  const core = window.top.__rc;
  const frameId = Math.random().toString(36).slice(2);

  // ------------------------------------------------------------------ events

  function event(set) {
    return {
      addListener: (fn) => set.add(fn),
      removeListener: (fn) => set.delete(fn),
      hasListener: (fn) => set.has(fn),
    };
  }
  const noEvent = {
    addListener() {},
    removeListener() {},
    hasListener: () => false,
  };

  /** Chrome's APIs take a callback or return a promise; this does both. */
  function api(fn) {
    return (...args) => {
      const cb = typeof args.at(-1) === 'function' ? args.pop() : null;
      const p = Promise.resolve().then(() => fn(...args));
      if (!cb) return p;
      p.then(
        (r) => cb(r),
        () => cb(),
      );
      return undefined;
    };
  }

  // ----------------------------------------------------------------- storage

  function area(name) {
    const store = () => core.areas[name];
    const pick = (keys) => {
      const all = store();
      if (keys == null) return clone(all);
      const out = {};
      if (typeof keys === 'string') {
        if (keys in all) out[keys] = clone(all[keys]);
      } else if (Array.isArray(keys)) {
        for (const k of keys) if (k in all) out[k] = clone(all[k]);
      } else {
        for (const [k, dflt] of Object.entries(keys)) {
          out[k] = k in all ? clone(all[k]) : dflt;
        }
      }
      return out;
    };
    const emit = (changes) => {
      if (Object.keys(changes).length === 0) return;
      // Like Chrome: listeners hear about it a moment later, not inline.
      setTimeout(() => {
        for (const fn of [...core.changeListeners]) {
          try {
            fn(clone(changes), name);
          } catch (e) {
            console.warn(e);
          }
        }
      }, 0);
    };
    return {
      get: api(pick),
      set: api((items) => {
        const changes = {};
        for (const [k, v] of Object.entries(items)) {
          changes[k] = { oldValue: clone(store()[k]), newValue: clone(v) };
          store()[k] = clone(v);
        }
        emit(changes);
      }),
      remove: api((keys) => {
        const changes = {};
        for (const k of Array.isArray(keys) ? keys : [keys]) {
          if (k in store()) {
            changes[k] = { oldValue: clone(store()[k]) };
            delete store()[k];
          }
        }
        emit(changes);
      }),
      clear: api(() => {
        const changes = {};
        for (const k of Object.keys(store())) {
          changes[k] = { oldValue: clone(store()[k]) };
        }
        core.areas[name] = {};
        emit(changes);
      }),
      setAccessLevel: api(() => {}),
    };
  }

  // ----------------------------------------------------------------- runtime

  const runtime = {
    id: 'registration-copilot-demo',
    lastError: undefined,
    getURL: (path) => `/${String(path).replace(/^\//, '')}`,
    getManifest: () => ({ name: 'Registration Copilot', manifest_version: 3 }),
    onMessage: {
      addListener: (fn) => core.messageListeners.add({ fn, frameId }),
      removeListener: (fn) => {
        for (const l of core.messageListeners) {
          if (l.fn === fn && l.frameId === frameId) {
            core.messageListeners.delete(l);
          }
        }
      },
      hasListener: (fn) =>
        [...core.messageListeners].some(
          (l) => l.fn === fn && l.frameId === frameId,
        ),
    },
    onInstalled: noEvent,
    onStartup: noEvent,
    openOptionsPage: api(() => core.ui?.showOptions()),
    getContexts: api(() =>
      core.offscreen.map(() => ({ contextType: 'OFFSCREEN_DOCUMENT' })),
    ),
    // Delivered to every other frame's listeners, the first reply wins.
    sendMessage(message, ...rest) {
      const cb = typeof rest.at(-1) === 'function' ? rest.at(-1) : null;
      const data = clone(message);
      const promise = new Promise((resolve, reject) => {
        let done = false;
        const respond = (r) => {
          if (done) return;
          done = true;
          resolve(clone(r));
        };
        queueMicrotask(() => {
          const others = [...core.messageListeners].filter(
            (l) => l.frameId !== frameId,
          );
          if (others.length === 0) {
            reject(
              new Error(
                'Could not establish connection. Receiving end does not exist.',
              ),
            );
            return;
          }
          let waiting = false;
          for (const l of others) {
            try {
              const keep = l.fn(
                clone(data),
                { id: runtime.id, url: location.href },
                respond,
              );
              if (keep === true) waiting = true;
            } catch (e) {
              console.warn(e);
            }
          }
          if (!waiting && !done) {
            done = true;
            resolve(undefined);
          }
        });
      });
      if (!cb) return promise;
      promise.then(
        (r) => {
          runtime.lastError = undefined;
          cb(r);
        },
        (e) => {
          runtime.lastError = { message: e.message };
          cb();
          runtime.lastError = undefined;
        },
      );
      return undefined;
    },
  };

  // ------------------------------------------------------------------ the rest

  const fake = {
    runtime,
    storage: {
      local: area('local'),
      session: area('session'),
      onChanged: event(core.changeListeners),
    },
    action: {
      onClicked: event(core.actionListeners),
      setBadgeText: api(({ text }) => {
        core.badge.text = text ?? '';
        core.ui?.badge(core.badge.text, core.badge.color);
      }),
      setBadgeBackgroundColor: api(({ color }) => {
        core.badge.color = Array.isArray(color)
          ? `rgb(${color.slice(0, 3).join(',')})`
          : color;
        core.ui?.badge(core.badge.text, core.badge.color);
      }),
      setTitle: api(() => {}),
    },
    commands: {
      onCommand: event(core.commandListeners),
      getAll: api(() =>
        COMMANDS.map(([name, description, shortcut]) => ({
          name,
          description,
          shortcut,
        })),
      ),
    },
    sidePanel: {
      open: api(() => core.ui?.showPanel()),
      setOptions: api(() => {}),
      setPanelBehavior: api(() => {}),
    },
    windows: { getCurrent: api(() => ({ id: 1 })) },
    // chrome:// pages cannot be opened from a web page.
    tabs: { create: api(() => {}), sendMessage: api(() => undefined) },
    offscreen: {
      createDocument: api(({ url }) => {
        const frame = window.top.document.createElement('iframe');
        frame.src = `/${url}`;
        frame.hidden = true;
        frame.title = 'offscreen';
        window.top.document.body.appendChild(frame);
        core.offscreen.push(frame);
      }),
      hasDocument: api(() => core.offscreen.length > 0),
    },
  };

  for (const name of ['chrome', 'browser']) {
    Object.defineProperty(window, name, {
      value: fake,
      configurable: true,
      writable: true,
    });
  }

  // The real shortcuts are global to Chrome; here they work wherever the
  // visitor's keyboard focus is on the page.
  window.addEventListener(
    'keydown',
    (e) => {
      const name = e.altKey && e.shiftKey && KEY_TO_COMMAND[e.code];
      if (!name || e.repeat) return;
      e.preventDefault();
      // The demo's tutorial can hold back a shortcut that would go wrong.
      if (core.allowCommand?.(name) === false) return;
      core.fireCommand(name);
    },
    true,
  );
})();
