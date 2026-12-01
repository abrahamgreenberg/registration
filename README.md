# Registration Copilot

_A registration decision tree built into an easy-to-use chrome extension that enables students to register for competitive classes when it comes to registration day._

## Demo

<table>
	<tr>
		<td>The main view of registration copilot is the setup view. This allows you to manage multiple decision trees, add courses and set your preferences if a course is full/waitlisted. </td>
		<td><video src="docs/demo/setup.mp4" controls width="500px"></video></td>
	</tr>
  <tr>
		<td><video src="docs/demo/registration.mp4" controls width="500px"></video></td>
		<td>When it comes to registration day itself, the registration view (utilising the sidebar feature built into chrome) allows you to quickly work you're way through the decision tree as you register for courses.</td>
	</tr>
</table>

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

<!-- ### Keyboard Shortcuts

### Global Shortcuts

### Dry Run

### Run Summary

## Install

### From the Chrome Web Store

### From Source

## Quick Start

## Shortcuts Reference

## Permissions

## Privacy

## How It's Built

### Tech Stack

### Architecture

### Project Structure

## Engineering Highlights

## Development

### Setup

### Scripts

### Testing

### CI and Versioning

### Regenerating the Demo Media

## Roadmap

## License

## Author -->
