# Privacy Policy

**Registration Copilot**
Last updated: December 1, 2026

Registration Copilot is a Chrome extension that helps students plan the order they register for classes. It is built to work entirely on your device. This policy explains what the extension stores and what it does not do.

## Summary

- Your data stays on your device.
- Nothing is sent to the developer or to any third party.
- There are no accounts, no analytics, no ads and no tracking.

## What the extension stores

The extension saves the following in your browser's extension storage (`chrome.storage`), on your device only:

- Your course plans: CRNs, course codes, optional titles, ranking and groups.
- The rules you set on each course, such as what to do when a course is registered, waitlisted or full.
- Your current and last run: which courses you have marked, and when.
- Your settings, such as whether auto-copy is on.

Practice (dry run) progress is held in temporary session storage, which Chrome clears when the browser closes.

This information is only used to run the extension's features. You can remove all of it at any time by deleting your plans in the extension, or by uninstalling the extension, which deletes its stored data.

## What the extension does not do

- It does not send any data over the network. The extension makes no requests to any server.
- It does not read, change or interact with any web page, including your school's registration site. It has no host permissions and runs no content scripts.
- It does not collect personal information, browsing history, credentials or login details.
- It does not use cookies, analytics, advertising or tracking of any kind.
- It does not sell, share or transfer data to anyone.
- It does not use remote code. All code ships inside the extension package.

## Permissions

| Permission       | Why it is needed                                                                                                          |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `storage`        | Saves your plans, rules and run progress on your device.                                                                  |
| `sidePanel`      | Shows the run panel beside your page.                                                                                     |
| `clipboardWrite` | Copies the next CRN to your clipboard so you can paste it. The extension only writes to the clipboard and never reads it. |
| `offscreen`      | Chrome does not let an extension's background service worker write to the clipboard, so a hidden extension page does it.  |

## Backups and exports

The extension can export your plans to a file and import them again. Exports are created on your device and saved where you choose. The extension does not upload them anywhere. Anyone who has the file can read what is in it, so keep it somewhere you trust.

## Children's privacy

The extension does not collect personal information from anyone, including children.

## Changes to this policy

If this policy changes, the updated version will be published in this file in the project's repository, with a new "Last updated" date at the top.

## Contact

Questions about this policy can be sent to Abraham Greenberg at [agreen21@mail.yu.edu](mailto:agreen21@mail.yu.edu), or opened as an issue at <https://github.com/abrahamgreenberg/registration/issues>.
