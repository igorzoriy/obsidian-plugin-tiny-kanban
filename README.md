# Tiny Kanban

A minimal kanban view for Obsidian Bases.

- Three fixed columns: `to do`, `in progress`, `done`
- One board per value of a property (default `project`), all stacked in one view
- Drag a ticket between columns or between boards, or right-click / long-press it
- The view settings are stored in the `.base` file. Tickets are plain notes with frontmatter:

```yaml
status: to do
project: Home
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
    orderProperty: manual_order
```

## Build

```sh
npm install
npm run build   # or `npm run dev` to watch
```

The build writes `main.js`, `manifest.json` and `styles.css` to `dist/`. Copy that folder to `<vault>/.obsidian/plugins/tiny-kanban/`, or symlink it there.
