# Tiny Kanban

A minimal kanban view for Obsidian Bases.

- Three fixed columns: `to do`, `in progress`, `done`
- One board per value of a property (default `project`), all stacked in one view
- Priority per ticket: `high`, `medium` or `low`, shown as a badge on the card. A ticket without one is `medium`
- Tickets in each column are sorted by priority (high first), then by the order you drag them into
- Add a ticket with the **Add ticket** button at the bottom of any column
- Drag a ticket between columns or between boards, or right-click / long-press it
- The view settings are stored in the `.base` file. Tickets are plain notes with frontmatter:

```yaml
status: to do
project: Home
priority: high
manual_order: 1024
```

## Usage

Add a view to a `.base` file, or pick **Tiny Kanban** in the Bases view switcher:

```yaml
views:
  - type: tiny-kanban
    name: Kanban
    filters:
      and:
        - file.inFolder("ToDo")
    statusProperty: note.status
    boardProperty: note.project
    priorityProperty: note.priority
    orderProperty: manual_order
    newTicketFolder: ToDo
```

## Build

```sh
npm install
npm run build   # or `npm run dev` to watch
```

The build writes `main.js`, `manifest.json` and `styles.css` to `dist/`. Copy that folder to `<vault>/.obsidian/plugins/tiny-kanban/`, or symlink it there.
