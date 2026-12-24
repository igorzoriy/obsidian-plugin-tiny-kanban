import { Plugin } from "obsidian";
import { KanbanView, VIEW_TYPE } from "./KanbanView";

export default class TinyKanbanPlugin extends Plugin {
  async onload() {
    this.registerBasesView(VIEW_TYPE, {
      name: "Tiny Kanban",
      icon: "square-kanban",
      factory: (controller, containerEl) => new KanbanView(controller, containerEl),
      options: () => [
        {
          type: "property",
          key: "statusProperty",
          displayName: "Status property",
          default: "note.status",
          filter: (p) => p.startsWith("note."),
        },
        {
          type: "property",
          key: "boardProperty",
          displayName: "Board property",
          default: "note.project",
          filter: (p) => p.startsWith("note."),
        },
        {
          type: "property",
          key: "priorityProperty",
          displayName: "Priority property",
          default: "note.priority",
          filter: (p) => p.startsWith("note."),
        },
        {
          type: "text",
          key: "orderProperty",
          displayName: "Order property",
          default: "manual_order",
          placeholder: "manual_order",
        },
        {
          type: "folder",
          key: "newTicketFolder",
          displayName: "New ticket folder",
          default: "",
        },
      ],
    });
  }
}
