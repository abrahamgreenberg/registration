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

## Why It Exists

Registration at colleges for good/popular classes can often fill up in a matter of seconds. This extension aims to provide students with a structured, fast and easy way to prepare themselves for registration day building up a schedule they want in an elegant solution.

Another consideration in this extension is acceptable-use policies. Most schools tend to ban automated registration schools under unfair advantage/IT resource drain. This extension only provides an organized decision tree built into the chrome browser with convenient clipboard functionality. It does NOT automate the process entirely.

## Features

### Auto-copy

![Auto-copy automatically coping the next CRN](docs/demo/autocopy.gif)

Auto-copy will automatically copy the next CRN to be registered once the user enters the decision from the previous course.

### Decision Tree

![Demonstration of the decision tree and possible decisions that can be made](docs/demo/decisions.gif)

There is a simple list of 4 possible decisions after a course has been attempted to be registered:

- `Registered` - The course was successfully registered.
- `Waitlisted`- Count the course as something that was temporarily registered for now, may be dropped later depending on the rest of the tree.
- `Full` - Both the course and the waitlist are full. Users can choose to attempt this course again at the end of the full list.
- `Skip` - Ignore this course and move on.

### Rules

![Demonstration of the rules that can be predetermined for a course](docs/demo/rules.gif)

Courses can have various behaviours set before registration for example:

- `Group` - Groups are to be used when to have backups of a requirement be dropped when a course is full.
  - For example I can have an `Elective` group that needs `2 of 4` courses (course A, B, C, D). Course A is waitlisted, and I register for course B and C. The extension will tell you to drop course A and D because the group requirements have been fulfilled.
- `When I register` - drop these other courses/the other courses in this category.
- `When I'm waitlisted` - count this course as registered or keep trying other courses in this group.
- `When it's full` - Move on or try this course again.

### Keyboard Shortcuts

![Demonstration of shortcuts on the extension pane](docs/demo/keyboard.gif)

Shortcuts can be used in order to quickly mark a class as registered/waitlisted/full:

- `r` - Class marked as registered.
- `w` - Class marked as waitlisted.
- `f` - Class marked as full.

### Global Shortcuts

![Demonstration of global shortcuts](docs/demo/global-shortcuts.gif)

Shortcuts can also be registered using chromes global extension shortcut registration. This means CRNs can be copied from anywhere in the chrome window.

### Dry Run

![Demonstration of dry run feature](docs/demo/dryrun.gif)

Users can run a dry run in order to practice scenarios for registration day and ensure they have all their rules setup correctly.

### Run Summary

![Demonstration of run summary](docs/demo/summary.gif)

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

The extension has three parts that share one set of pure logic:

```
 Options page ──┐                               ┌── chrome.storage.local
 (plan courses) │   typed messages   ┌────────┐ │   (cycles, plans, run)
                ├──────────────────▶ │Service │ ├── chrome.storage.session
 Side panel  ───┘                    │ worker │ │   (dry runs)
 (run it)                            └───┬────┘ └── Offscreen page
                                         │              (clipboard)
 Global shortcuts ───────────────────────┘
                       src/core: pure decision engine
```

- **Core (`src/core`)**: the decision engine, rules, groups and run summary. It has no browser APIs, so it runs and is tested in plain Node.
- **Service worker (`src/background`)**: owns the run. The side panel and the global shortcuts both go through the same handlers, so every route marks a course the same way. A lock stops two rapid shortcuts from overwriting each other.
- **UI (`src/entrypoints`)**: the options page, where you plan, and the side panel, where you run. Both read the run through hooks and send changes as typed messages.
- **Data (`src/data`)**: storage repositories that validate everything with Zod when it is read or written.
- **Offscreen page**: Chrome's service workers cannot touch the clipboard, so the copy happens in a hidden document created on demand.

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
scripts/
  bump-version.mjs  Sets the date version (YYYY.M.D.rev)
  demo/             Procedural demo videos and GIFs
docs/demo/       Generated README media
.github/workflows/ci.yml  Lint, typecheck, test and build on every PR
```

## Development

This project was largely developed with UX in mind. In early stages of the project and early mock implementations there was a lot of complexity added by creating unneccessary views such as a decision tree preview in the form of nodes and spans. This functionality was cut as the added complexity did not have any immediate benefit to the functionality of the program.

### Scripts

- `pnpm version:bump` - Bump the global version stored in package.json. This package uses a date version format i.e `yyyy.m.d.REV`, e.g.`2026.11.30.2`
- `python3 make-icons.py` - Procedurally generate icons for the extension in various sizes.

### Testing

- `pnpm test` - This project defines a number of unit tests with vitest.

### Regenerating the Demo Media (requires FFMPEG)

- `pnpm demo` - Generate demo videos/gifs proceduraly with playwright. This allows the demo videos to easily be updated with any future functionality/UI changes.

## License

This project is licensed under GNU GPL 3.0

## Author

Abraham Greenberg: [`agreen21@mail.yu.edu`](mailto:agreen21@mail.yu.edu)
