# Registration Copilot

A Chrome extension for planning course registration. For each registration
cycle (for example "Spring 2027 priority") you keep a ranked list of the
courses you will try to register for: CRN, course code, title and an optional
group. Drag rows, or use the keyboard, to change the order. Everything is
stored locally in `chrome.storage.local`; the extension has no network access,
no host permissions, and never touches a web page (see
[The extension never clicks anything](#the-extension-never-clicks-anything)).

## What it does

**Phase 1.** Create, rename, duplicate and delete registration cycles (name,
kind, opening date and time). Inside a cycle, keep a ranked list of attempts
(CRN, course code, title, group). Reorder by dragging or with the keyboard.

**Phase 2.** Say what should happen after each outcome, and rehearse it.

- **Rules per course.** What to do when it is registered (also drop other
  courses), waitlisted (keep trying the rest, or secure the seat) and full
  (move on, or try once more after the rest). Shown as R / W / F chips on each
  row and edited in the side inspector.
- **Requirements.** Courses in the same group are one requirement. Each group
  has a need (how many you want). The Requirements panel renames groups, sets
  the need and ungroups.
- **Dry run.** From a cycle's checklist (or its "⋯" menu), press **Try a dry
  run**. A dry run is a run in every way: the side panel looks and works the
  same, the CRN is copied (and auto-copied), your Chrome shortcuts and the R,
  W, F, X, U and C keys work, and the toolbar badge follows it (in amber). The
  only difference is that it is never saved: it is kept in memory for this
  browser session, closing the browser forgets it, and it never touches a real
  run. It needs no checklist and can be started while a real run is in
  progress. **Leave dry run** (or Done at the end) discards it, and starting or
  resuming a real run discards it too. One you forget is dropped after three
  hours so it can never keep catching your shortcuts. The only thing kept is
  that you finished one (see the checklist below).
- **Ready checklist.** Each cycle has three steps: _added all your courses_
  (you tick it), _done a dry run_ (ticks itself when you answer every course;
  it un-ticks if you change the courses or rules afterwards) and _set a
  reminder for opening time_ (you tick it; the reminder is in your own phone or
  calendar, the extension sends none). All three done means **Ready**,
  otherwise **Not ready**. It is advice only: you can start a run at any time.
- **Cycle types.** Priority (an early window for some students), Open
  (everyone, first come first served), Add/drop (adjusting a schedule you have)
  and Custom. The type only labels the cycle. The app explains each one.
- **Help in the app.** Small "?" buttons explain terms (CRN, group, need, the
  R/W/F rules, the opening time), and the cycles page has a "How this works"
  guide.
- **Add sample data** on the cycles screen creates a cycle of made-up courses
  for trying things out.

**Registration-day assistant.** Start a _run_ on a cycle and work down your
list in a side panel while you register on the school's site yourself.

- **A run** freezes a copy of the cycle's plan when you start it. Later edits
  to the cycle never change a run in progress. Each outcome you record is saved,
  so closing the panel, restarting the browser or reloading the extension loses
  nothing. There is only ever one run. Starting a run stamps its cycle with the
  date it last ran; that date is all that is kept once the run is cleared.
- **The side panel** shows the next course with its CRN in large type, what each
  outcome will do, four big buttons (Registered, Waitlisted, Full, Skip), Undo,
  and the whole queue with a status on every course. When the run is over it
  shows a summary, including any waitlists you should release on the school's
  site.
- **The CRN is copied for you.** After every outcome (unless you turn
  Auto-copy off) the next course's CRN, digits only, is copied to the
  clipboard, ready to paste into the school's form.
- **Global shortcuts** work from any tab, so you never have to leave the
  registration page to record what happened.
- **The toolbar badge** shows the rank of the next course, and a check mark when
  the run is finished.
- Cycle rows show a "Run in progress" or "Ran Nov 24" chip with a Start,
  Resume or View last run button, and a "⋯" menu with Try a dry run, Start
  over (on the cycle that has the run), Duplicate and Delete. "Ran Nov 24" is
  the last time a run was started on that cycle; it is not saved in backups.
- **A run needs a Ready cycle.** Start run is disabled (and the service worker
  refuses) until the checklist is finished. Resuming a run in progress never
  needs it, because the run has its own frozen plan.
- **One run at a time.** The side panel, the toolbar badge and the global
  shortcuts follow it. Starting a run on another cycle while one is in progress
  asks first, then replaces it; a finished run is replaced without asking.
  **Start over** replaces this cycle's run, in progress or finished, after a
  warning. **Done** at the end of a run clears it. A **dry run** is always
  allowed, even with a run in progress, and never needs the checklist or sets
  the "Ran" date.
- Cycles are listed latest opening first.

## The rules

Outcomes: **R** registered, **W** waitlisted, **F** full, **X** skip.

A group's **held count** is its registered attempts plus its waitlisted
attempts set to _secure_. A group's **need** defaults to 1. An attempt with no
group acts as its own group with need 1.

| Outcome       | What happens                                                                                                                                                                                                                    |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R             | The attempt is registered. If its group's held count has reached its need, the group's other open or waitlisted attempts are dropped. Attempts listed under "also drop" are dropped too. Registered attempts are never dropped. |
| W, keep       | The attempt is waitlisted. Nothing else changes, and it does not count as held.                                                                                                                                                 |
| W, secure     | The attempt is waitlisted and counts as held. If the need is now met, the group's other open or waitlisted attempts are dropped (not the ones already held). "Also drop" does not apply.                                        |
| F, move on    | The attempt is full and finished.                                                                                                                                                                                               |
| F, retry once | The first F parks the attempt to be offered again after the rest. A second F makes it full for good.                                                                                                                            |
| X             | The attempt is skipped and never offered again.                                                                                                                                                                                 |

**Next up** is the first open attempt in rank order that is not waiting for a
retry; if none, the first one waiting for a retry; if none, the run is
finished. A dropped attempt that was waitlisted is flagged "drop this waitlist"
(on the school's site). Events on attempts that are no longer open are ignored.

## Registration day

The loop: open the panel, paste the CRN into the school's form, submit it
yourself, then tell Registration Copilot what happened.

1. The panel shows **Next up** and has already copied its CRN.
2. Switch to the school's site, paste the CRN, and register (or try to).
3. Press the shortcut for the result: **Alt+Shift+R** registered, **Alt+Shift+W**
   waitlisted, **Alt+Shift+F** full. The next CRN is copied automatically.
4. Repeat. Made a mistake? Open the panel and press **U** to undo.
5. At the end the summary lists what you got and which waitlists to release.

**Pre-flight checklist** (do this the day before, not at 6:59):

- [ ] **Shortcuts set.** Open `chrome://extensions/shortcuts` and check that all
      four Registration Copilot shortcuts show a key (see below).
- [ ] **Clipboard test.** Start a run, press **Alt+Shift+C**, click into any text
      field and paste. Only the CRN digits should appear.
- [ ] **Run started.** The cycle's row shows "Run in progress" and the toolbar
      badge shows 1.
- [ ] **Panel open.** Click **Run panel** (or **Resume run**) and keep the panel
      beside the registration page.
- [ ] **Courses are final.** The run uses the plan as it was when you started it.
      Edits made afterwards do not reach it; to pick them up, Start over.

## Run it

```sh
pnpm install
pnpm build          # production build in .output/chrome-mv3
```

Load it in Chrome: open `chrome://extensions`, turn on **Developer mode**,
choose **Load unpacked** and select `.output/chrome-mv3`. Click the toolbar
icon to open the app in a tab. After a rebuild, press the reload button on the
extension's card.

For development, `pnpm dev` rebuilds on change and opens a browser with the
extension loaded.

## Test and check

```sh
pnpm test      # Vitest (unit, property and storage tests)
pnpm check     # Biome lint/format + strict typecheck of src/core
pnpm compile   # full TypeScript typecheck (the build does not typecheck)
```

## Keyboard

**Course list**

| Key               | Does                                                                     |
| ----------------- | ------------------------------------------------------------------------ |
| Q                 | Jump to the CRN field (outside a text field)                             |
| Enter             | Save an edit, add a course, create a cycle                               |
| Esc               | Cancel an edit or form, clear quick add, close the inspector             |
| Alt+Up / Alt+Down | Move the selected row                                                    |
| Space             | On a selected row: pick up, arrows to move, Space to drop, Esc to cancel |
| W / F / Delete    | Toggle the selected row's waitlist or full rule / remove the row         |

**Dry run:** the same keys and shortcuts as a real run.

**Global shortcuts** (work from any tab or window; Alt is Option on a Mac)

| Shortcut    | Does                                                |
| ----------- | --------------------------------------------------- |
| Alt+Shift+C | Copy the next CRN                                   |
| Alt+Shift+R | Mark the next course registered, then copy the next |
| Alt+Shift+W | Mark the next course waitlisted, then copy the next |
| Alt+Shift+F | Mark the next course full, then copy the next       |

They always apply to whatever is next up right now. Pressing the same outcome
twice within 0.6 seconds counts once (a doubled keypress). The badge shows the
letter for a moment, a dash if no run is active, or a red "!" if the copy
failed. With no active run they do nothing else.

The run panel and the settings page list them with the keys Chrome has for
them right now (or "Not set"), and have a **Change shortcuts** button.

To change them, open `chrome://extensions/shortcuts`, find Registration
Copilot, and click the pencil next to a command. If another extension already
uses a combination, Chrome leaves it unset until you pick one.

**Run panel keys** (while the panel has focus, with no modifier held)

| Key           | Does                                                  |
| ------------- | ----------------------------------------------------- |
| R / W / F / X | Registered / Waitlisted / Full / Skip the next course |
| U             | Undo the last outcome                                 |
| C             | Copy the next CRN                                     |

Escape does nothing in the panel, so nothing can be lost by pressing it.

## Permissions

The manifest asks for exactly these, and nothing else:

| Permission       | Why                                                                                    |
| ---------------- | -------------------------------------------------------------------------------------- |
| `storage`        | Keeps cycles, plans and runs on your computer.                                         |
| `sidePanel`      | Shows the run panel beside the page you are registering on.                            |
| `clipboardWrite` | Copies the next CRN (digits only) so you can paste it.                                 |
| `offscreen`      | Chrome's service workers cannot always use the clipboard; a hidden page does the copy. |

There are no host permissions, no `tabs`, no `activeTab`, no `scripting` and no
content scripts.

## The extension never clicks anything

Registration Copilot **never clicks, types into, submits, reads or changes
anything on a web page.** It has no content scripts and no host permissions, so
it cannot. It only copies a CRN to your clipboard and keeps your own record of
what you told it. You paste and you submit; the school's site never knows the
extension exists.

## Layout

```
src/
  core/         pure TypeScript: schema, plan edits, rules engine (engine.ts),
                descriptions, readiness checklist, status, time. No browser, DOM or
                React. Has its own tsconfig with types: [].
  data/         keys.ts (every storage key), migrations.ts, repo.ts for
                cycles and plans, runRepo.read.ts and runRepo.write.ts for runs
  ui/           hooks (storage and hash-route hooks) and styles/tokens
  entrypoints/
    background.ts   toolbar click, message handlers, global shortcuts
    options/        the app (opens in a tab): screens and components. Light
                    theme; uses the run panel's design with light colors
    sidepanel/      the run panel, for runs and dry runs (dark)
    offscreen/      a hidden page that copies text for the service worker
  background/   the service worker's code: run handlers, the lock, the
                clipboard, the badge, the command map
  messaging/    the typed messages between the pages and the service worker
```

## Rules

1. Permissions are exactly `["storage", "sidePanel", "clipboardWrite",
   "offscreen"]`: no host permissions, tabs, activeTab or scripting.
2. The toolbar icon has no popup; the background script opens the options page,
   which opens in a tab.
3. `src/core` is pure TypeScript with no `chrome`, `browser`, `window`,
   `document` or React.
4. Only the repo files (`repo.ts`, `runRepo.read.ts`, `runRepo.write.ts`) call the
   storage API, and every key comes from `src/data/keys.ts`.
5. Every record read from storage goes through its Zod schema. Records that fail
   are skipped and logged, never deleted.
6. The version-1 schema includes the reserved fields.
7. Rank is array order; there is no rank field.
8. Plan edits are pure functions in `src/core/plan.ts`.
9. Routing is a small hash-route hook, with no router library.
10. The rules engine derives a run by replaying events over the plan. A dry
    run is never stored (only a fingerprint of the rehearsed plan is, so the checklist can tick).
11. There is one run (`currentRun`) and one record of when each cycle last ran
    (`lastRan`, kept out of cycles and backups). Only the service worker writes runs. `runRepo.write.ts` is imported only from
    `src/background`; a test enforces it. The service worker keeps no run state
    in memory: every action reads, changes and writes inside one lock.
12. The extension never clicks or submits anything on a website. No content
    scripts, no host permissions.
