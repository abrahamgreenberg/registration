# Registration Copilot

<!-- demo page: https://github.com/abrahamgreenberg/VPS/tree/main/skills/deploy-to-vps -->

[![Chrome Web Store](https://img.shields.io/chrome-web-store/v/hjeaoaggianlncimnolmbppeplabhaha?logo=googlechrome&logoColor=white&label=Chrome%20Web%20Store)](https://chromewebstore.google.com/detail/registration-copilot/hjeaoaggianlncimnolmbppeplabhaha)
[![CI](https://github.com/abrahamgreenberg/registration/actions/workflows/ci.yml/badge.svg)](https://github.com/abrahamgreenberg/registration/actions/workflows/ci.yml)
[![License: GPL v3](https://img.shields.io/github/license/abrahamgreenberg/registration)](LICENSE)
[![Version](https://img.shields.io/github/package-json/version/abrahamgreenberg/registration)](package.json)
![Chrome MV3](https://img.shields.io/badge/Chrome-Manifest%20V3-4285F4?logo=googlechrome&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Tests](https://img.shields.io/badge/tests-450%2B-brightgreen)

_A registration decision tree built into an easy-to-use chrome extension that enables students to register for competitive classes when it comes to registration day._

## Links

- [Demo Site](https://registration.abrahamgreenberg.co.uk) - a mock university registration page with a walkthrough on how to use the extension

- [Chrome download](https://chromewebstore.google.com/detail/registration-copilot/hjeaoaggianlncimnolmbppeplabhaha) - Download the extension on the chrome store

## Why It Exists

Registration at colleges for good/popular classes can often fill up in a matter of seconds. This extension aims to provide students with a structured, fast and easy way to prepare themselves for registration day building up a schedule they want in an elegant solution.

Another consideration in this extension is acceptable-use policies. Most schools tend to ban automated registration schools under unfair advantage/IT resource drain. This extension only provides an organized decision tree built into the chrome browser with convenient clipboard functionality. It does NOT automate the process entirely.

## Features

### Auto-copy

![Auto-copy automatically coping the next CRN](docs/media/autocopy.gif)

Auto-copy will automatically copy the next CRN to be registered once the user enters the decision from the previous course.

### Decision Tree

![Demonstration of the decision tree and possible decisions that can be made](docs/media/decisions.gif)

There is a simple list of 4 possible decisions after a course has been attempted to be registered:

- `Registered` - The course was successfully registered.
- `Waitlisted`- Count the course as something that was temporarily registered for now, may be dropped later depending on the rest of the tree.
- `Full` - Both the course and the waitlist are full. Users can choose to attempt this course again at the end of the full list.
- `Skip` - Ignore this course and move on.

### Rules

![Demonstration of the rules that can be predetermined for a course](docs/media/rules.gif)

Courses can have various behaviours set before registration for example:

- `Group` - Groups are to be used when to have backups of a requirement be dropped when a course is full.
  - For example I can have an `Elective` group that needs `2 of 4` courses (course A, B, C, D). Course A is waitlisted, and I register for course B and C. The extension will tell you to drop course A and D because the group requirements have been fulfilled.
- `When I register` - drop these other courses/the other courses in this category.
- `When I'm waitlisted` - count this course as registered or keep trying other courses in this group.
- `When it's full` - Move on or try this course again.

### Keyboard Shortcuts

![Demonstration of shortcuts on the extension pane](docs/media/keyboard.gif)

Shortcuts can be used in order to quickly mark a class as registered/waitlisted/full:

- `r` - Class marked as registered.
- `w` - Class marked as waitlisted.
- `f` - Class marked as full.

### Global Shortcuts

![Demonstration of global shortcuts](docs/media/global-shortcuts.gif)

Shortcuts can also be registered using chromes global extension shortcut registration. This means CRNs can be copied from anywhere in the chrome window.

### Dry Run

![Demonstration of dry run feature](docs/media/dryrun.gif)

Users can run a dry run in order to practice scenarios for registration day and ensure they have all their rules setup correctly.

### Run Summary

![Demonstration of run summary](docs/media/summary.gif)

Once a user has finished demonstrating for a cycle, the extension will display a summary of what actions a user needs to take including:

- What courses they should be registered for.
- What courses they can drop the waitlist for.

## Install

### From the Chrome Web Store

[**Install Registration Copilot from the Chrome Web Store**](https://chromewebstore.google.com/detail/registration-copilot/hjeaoaggianlncimnolmbppeplabhaha)

### From Source

1. Clone the repository:

```
git clone https://github.com/abrahamgreenberg/registration
```

2. Install the required dependencies using pnpm:

```
cd registration
pnpm install
```

3. Build the package

```
pnpm build
```

4. Install by loading unpacked in chrome developer settings with manifest `.../registration/.output/chrome-mv3/manifest.json`

## Permissions

The permission needs 4 built-in chrome permissions:

| Permission       | Justification                                                                                       |
| ---------------- | --------------------------------------------------------------------------------------------------- |
| `storage`        | Saves courses, rules and the current run on device.                                                 |
| `sidePanel`      | Shows the run panel next to the registration page.                                                  |
| `clipboardWrite` | Copies the next CRN so it can be pasted into the registration form.                                 |
| `offscreen`      | Chrome does not let a service worker write to the clipboard, so a hidden page does the copy for it. |

## Development

This project was largely developed with UX in mind. In early stages of the project and early mock implementations there was a lot of complexity added by creating unneccessary views such as a decision tree preview in the form of nodes and spans. This functionality was cut as the added complexity did not have any immediate benefit to the functionality of the program.

### Demo Site

- `pnpm demo:site` - Build the demo site. This builds and integrates the existing side panel code using `shim` to replace the chrome APIS.

### Procedural Demo Media (requires FFMPEG)

- `pnpm demo` - Procedurally generate demo videos/gifs proceduraly with playwright. This allows the demo videos to easily be updated with any future functionality/UI changes.

### Scripts

- `pnpm version:bump` - Bump the global version stored in package.json. This package uses a date version format i.e `yyyy.m.d.REV`, e.g.`2026.11.30.2`
- `python3 make-icons.py` - Procedurally generate icons for the extension in various sizes.

### Testing

- `pnpm test` - This project defines a number of unit tests with vitest.

## How It's Built

### Tech Stack

- **[WXT](https://wxt.dev)**: extension framework for Chrome Manifest V3, with a fast dev loop and a typed manifest.
- **React 19 + TypeScript**: the options page and side panel.
- **Tailwind CSS 4**: styling, with shared design tokens.
- **Zod**: validates everything read from storage, imports and messages.
- **dnd-kit**: drag-and-drop ordering of courses.
- **Vitest + fast-check**: unit and property-based tests.
- **Biome**: linting and formatting.
- **Playwright + ffmpeg**: generate the demo videos and GIFs from the real extension build.

### Architecture

The options page and side panel never change a run themselves. They send typed messages to the service worker, which owns the run and is the only thing that writes it. Every page re-reads storage when it changes, so the panel, the options page and the toolbar badge stay in sync.

```
 Options page ──── cycles & plans ───────────────┐
 (plan courses) ─┐                                ▼
                 │ run actions        ┌────────────────────────┐
 Side panel ─────┤                    │ chrome.storage.local   │
 (run it)        │                    │   cycles, plans, run   │
                 │                    │ chrome.storage.session │
 Global ─────────┤                    │   dry run              │
 shortcuts       ▼                    └───────────▲────────────┘
         ┌────────────────┐   writes run          │      │ storage.onChanged
         │ Service worker │───────────────────────┘      ▼
         │  (one lock)    │──▶ toolbar badge        pages re-render
         └────────────────┘──▶ offscreen page (clipboard)

        src/core: pure decision engine, used by every part
```

- **Core (`src/core`)**: the decision engine, rules, groups, run state, backup format and run summary. It has no browser APIs, so it runs and is tested in plain Node.
- **Service worker (`src/background`)**: owns the run. Panel buttons and global shortcuts call the same handlers, so a course is marked the same way whichever route you use. A lock stops two quick shortcuts from overwriting each other. It also keeps the toolbar badge up to date and flashes it when a shortcut lands, fails to copy, or has no run to act on.
- **UI (`src/entrypoints`, `src/ui`)**: the options page, where you plan, and the side panel, where you run. Hooks read storage and reload on `storage.onChanged`. Plan edits are saved straight to storage; run actions go to the service worker as messages.
- **Data (`src/data`)**: storage repositories that check everything with Zod on read and write, plus schema migrations. The dry run is kept in session storage, so it never touches disk and is gone when the browser closes.
- **Offscreen page**: Chrome's service workers cannot touch the clipboard, so the copy happens in a hidden document created on demand.

The [demo site](https://registration.abrahamgreenberg.co.uk) runs this same build on a plain web page. `demo/site/shim.js` stands in for the `chrome` APIs (storage, messages, shortcuts, badge) and shares one state between the options page, the side panel and the mock registration site. nginx serves the result from a Docker image.

### Project Structure

```
src/
  core/          Pure logic: engine, rules, run state, schemas (no browser APIs)
  background/    Service worker: command handlers, locking, clipboard
  data/          Storage repositories (chrome.storage.local / session)
  messaging/     Typed messages between the UI and the service worker
  entrypoints/
    background.ts  Service worker entry
    options/       Options page: plan courses, rules and groups
    sidepanel/     Side panel: the live run
    offscreen/     Hidden page used for clipboard writes
  ui/            Shared hooks, components and styles
public/          Extension icons (copied into the build as is)
scripts/
  bump-version.mjs  Sets the date version (YYYY.M.D.rev)
  make-icons.py     Generates the extension icons
demo/
  mock-registration/  The made-up university registration page
  media/              Films the README videos and GIFs from the real build
  site/               Demo site: chrome API shim, tutorial, build and serve
  deploy/             Dockerfile, nginx config and Swarm stack for the site
docs/
  media/         Generated README media
  store/         Chrome Web Store images
.github/workflows/
  ci.yml         Lint, typecheck, test and build on every PR
  release.yml    Upload to the Chrome Web Store and cut a GitHub release
  demo.yml       Build and push the demo site image
```

## License

This project is licensed under GNU GPL 3.0

## Author

Abraham Greenberg: [`agreen21@mail.yu.edu`](mailto:agreen21@mail.yu.edu)
