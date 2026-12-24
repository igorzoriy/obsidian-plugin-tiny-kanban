import {
  BasesEntry,
  BasesView,
  Keymap,
  Menu,
  Notice,
  QueryController,
  TFile,
  TFolder,
  normalizePath,
  setIcon,
} from "obsidian";
import { NewTicketModal } from "./NewTicketModal";

export const VIEW_TYPE = "tiny-kanban";

export const COLUMNS = [
  { id: "to do", title: "To do" },
  { id: "in progress", title: "In progress" },
  { id: "done", title: "Done" },
] as const;

export const PRIORITIES = [
  { id: "high", title: "High" },
  { id: "medium", title: "Medium" },
  { id: "low", title: "Low" },
] as const;

const DEFAULT_PRIORITY = "medium";

const NO_BOARD = "";
const BOARD_COLORS = ["blue", "purple", "green", "orange", "cyan", "pink", "yellow", "red"];
const ORDER_STEP = 1024;

interface Card {
  entry: BasesEntry;
  file: TFile;
  board: string;
  status: string;
  priority: string;
  order: number | null;
}

export class KanbanView extends BasesView {
  type = VIEW_TYPE;

  private rootEl: HTMLElement;
  private cards: Card[] = [];
  private dragged: Card | null = null;
  private dropIndicator: HTMLElement;

  constructor(controller: QueryController, containerEl: HTMLElement) {
    super(controller);
    this.rootEl = containerEl.createDiv({ cls: "tiny-kanban" });
    this.dropIndicator = createDiv({ cls: "tk-drop-indicator" });
  }

  onDataUpdated(): void {
    this.render();
  }

  // ---- config ---------------------------------------------------------

  private propKey(optionKey: string, fallback: string): string {
    const id = this.config.getAsPropertyId(optionKey) ?? fallback;
    return id.replace(/^note\./, "");
  }

  private get statusKey() {
    return this.propKey("statusProperty", "note.status");
  }

  private get boardKey() {
    return this.propKey("boardProperty", "note.project");
  }

  private get priorityKey() {
    return this.propKey("priorityProperty", "note.priority");
  }

  private get orderKey() {
    const v = this.config.get("orderProperty");
    return typeof v === "string" && v.trim() ? v.trim() : "manual_order";
  }

  /** Folder for new tickets: the view option, else next to the board's tickets, else Obsidian's default. */
  private newTicketFolder(board: string): string {
    const v = this.config.get("newTicketFolder");
    if (typeof v === "string" && v.trim()) return normalizePath(v.trim());
    const sibling = this.cards.find((c) => c.board === board) ?? this.cards[0];
    const parent = sibling?.file.parent ?? this.app.fileManager.getNewFileParent("");
    return parent.path;
  }

  // ---- data -----------------------------------------------------------

  private readCards(): Card[] {
    const statusKey = this.statusKey;
    const boardKey = this.boardKey;
    const orderKey = this.orderKey;
    const priorityKey = this.priorityKey;
    const validStatuses: string[] = COLUMNS.map((c) => c.id);
    const validPriorities: string[] = PRIORITIES.map((p) => p.id);

    return this.data.data.map((entry) => {
      const fm = this.app.metadataCache.getFileCache(entry.file)?.frontmatter ?? {};
      const rawStatus = scalar(fm[statusKey]).toLowerCase();
      const rawPriority = scalar(fm[priorityKey]).toLowerCase();
      const rawOrder = fm[orderKey];
      return {
        entry,
        file: entry.file,
        board: scalar(fm[boardKey]),
        status: validStatuses.includes(rawStatus) ? rawStatus : COLUMNS[0].id,
        priority: validPriorities.includes(rawPriority) ? rawPriority : DEFAULT_PRIORITY,
        order: typeof rawOrder === "number" && isFinite(rawOrder) ? rawOrder : null,
      };
    });
  }

  private boardNames(): string[] {
    const names = [...new Set(this.cards.map((c) => c.board))];
    return names.sort((a, b) => {
      if (a === NO_BOARD) return 1;
      if (b === NO_BOARD) return -1;
      return a.localeCompare(b);
    });
  }

  private columnCards(board: string, status: string, exclude?: Card): Card[] {
    return this.cards
      .filter((c) => c.board === board && c.status === status && c !== exclude)
      .sort(compareCards);
  }

  // ---- rendering ------------------------------------------------------

  private render(): void {
    const scrollTop = this.rootEl.scrollTop;
    const scrollLeft = this.rootEl.scrollLeft;
    this.rootEl.empty();
    this.cards = this.readCards();

    if (this.cards.length === 0) {
      this.rootEl.createDiv({ cls: "tk-empty", text: "No tickets match this view." });
      return;
    }

    for (const board of this.boardNames()) {
      const boardCards = this.cards.filter((c) => c.board === board);
      const boardEl = this.rootEl.createDiv({ cls: "tk-board" });
      if (board === NO_BOARD) boardEl.addClass("is-unassigned");
      else boardEl.dataset.color = boardColor(board);
      const header = boardEl.createDiv({ cls: "tk-board-header" });
      header.createSpan({ cls: "tk-board-dot" });
      header.createSpan({ cls: "tk-board-title", text: board === NO_BOARD ? "No board" : board });
      header.createSpan({ cls: "tk-count", text: String(boardCards.length) });
      const done = boardCards.filter((c) => c.status === "done").length;
      header.createEl("progress", {
        cls: "tk-board-progress",
        attr: { value: done, max: boardCards.length, "aria-label": `${done} of ${boardCards.length} done` },
      });

      const columnsEl = boardEl.createDiv({ cls: "tk-columns" });
      for (const col of COLUMNS) {
        const cards = this.columnCards(board, col.id);
        const colEl = columnsEl.createDiv({ cls: "tk-column" });
        colEl.dataset.status = col.id;
        const colHeader = colEl.createDiv({ cls: "tk-column-header" });
        const colTitle = colHeader.createSpan({ cls: "tk-column-title" });
        colTitle.createSpan({ cls: "tk-status-dot" });
        colTitle.createSpan({ text: col.title });
        colHeader.createSpan({ cls: "tk-count", text: String(cards.length) });

        const listEl = colEl.createDiv({ cls: "tk-cards" });
        for (const card of cards) this.renderCard(listEl, card);
        this.attachDropTarget(listEl, board, col.id);

        const addBtn = colEl.createEl("button", { cls: "tk-add-card", attr: { "aria-label": "Add ticket" } });
        setIcon(addBtn.createSpan({ cls: "tk-add-card-icon" }), "plus");
        addBtn.createSpan({ text: "Add ticket" });
        addBtn.addEventListener("click", () => this.promptNewTicket(board, col.id, col.title));
      }
    }

    this.rootEl.scrollTop = scrollTop;
    this.rootEl.scrollLeft = scrollLeft;
  }

  private renderCard(parent: HTMLElement, card: Card): void {
    const el = parent.createDiv({ cls: "tk-card", attr: { draggable: "true" } });
    el.dataset.status = card.status;
    el.dataset.priority = card.priority;
    const titleRow = el.createDiv({ cls: "tk-card-title-row" });
    titleRow.createDiv({ cls: "tk-card-title", text: card.file.basename });
    const priority = PRIORITIES.find((p) => p.id === card.priority);
    if (priority) {
      titleRow.createSpan({
        cls: "tk-priority",
        text: priority.title,
        attr: { "aria-label": `${priority.title} priority` },
      });
    }
    let propsEl: HTMLElement | null = null;

    const skip = new Set([
      "file.name",
      "file.basename",
      `note.${this.statusKey}`,
      `note.${this.boardKey}`,
      `note.${this.priorityKey}`,
      `note.${this.orderKey}`,
    ]);
    for (const prop of this.config.getOrder()) {
      if (skip.has(prop)) continue;
      const value = card.entry.getValue(prop);
      if (!value || !value.isTruthy()) continue;
      propsEl ??= el.createDiv({ cls: "tk-card-props" });
      const propEl = propsEl.createDiv({ cls: "tk-card-prop" });
      propEl.createSpan({ cls: "tk-card-prop-name", text: this.config.getDisplayName(prop) });
      propEl.createSpan({ cls: "tk-card-prop-value", text: value.toString() });
    }

    el.addEventListener("click", (evt) => {
      void this.app.workspace.openLinkText(card.file.path, "", Keymap.isModEvent(evt));
    });
    el.addEventListener("contextmenu", (evt) => {
      evt.preventDefault();
      this.showCardMenu(card, evt);
    });
    el.addEventListener("dragstart", (evt) => {
      this.dragged = card;
      evt.dataTransfer?.setData("text/plain", card.file.path);
      if (evt.dataTransfer) evt.dataTransfer.effectAllowed = "move";
      el.addClass("is-dragging");
    });
    el.addEventListener("dragend", () => {
      this.dragged = null;
      el.removeClass("is-dragging");
      this.dropIndicator.detach();
    });
  }

  // ---- creating -----------------------------------------------------

  private promptNewTicket(board: string, status: string, statusTitle: string): void {
    const where = board === NO_BOARD ? statusTitle : `${board} · ${statusTitle}`;
    new NewTicketModal(this.app, `New ticket in ${where}`, (title) => {
      this.createTicket(board, status, title).catch((err) => {
        console.error("Tiny Kanban: could not create ticket", err);
        new Notice(`Could not create ticket: ${err instanceof Error ? err.message : String(err)}`);
      });
    }).open();
  }

  /** Create a note for a new ticket at the end of its priority group (medium). */
  private async createTicket(board: string, status: string, title: string): Promise<void> {
    const folder = this.newTicketFolder(board);
    if (folder !== "/" && !(this.app.vault.getAbstractFileByPath(folder) instanceof TFolder)) {
      await this.app.vault.createFolder(folder);
    }

    const name = title.replace(/[\\/:*?"<>|#^[\]]/g, " ").replace(/\s+/g, " ").trim() || "Untitled";
    const base = folder === "/" ? name : `${folder}/${name}`;
    let path = normalizePath(`${base}.md`);
    for (let i = 1; this.app.vault.getAbstractFileByPath(path); i++) path = normalizePath(`${base} ${i}.md`);

    const group = this.columnCards(board, status).filter((c) => c.priority === DEFAULT_PRIORITY);
    const lastOrder = group.reduce<number | null>((max, c) => (c.order !== null && (max === null || c.order > max) ? c.order : max), null);
    const order = (lastOrder ?? 0) + ORDER_STEP;

    const statusKey = this.statusKey;
    const boardKey = this.boardKey;
    const orderKey = this.orderKey;
    const file = await this.app.vault.create(path, "");
    await this.app.fileManager.processFrontMatter(file, (fm) => {
      fm[statusKey] = status;
      if (board !== NO_BOARD) fm[boardKey] = board;
      fm[orderKey] = order;
    });
  }

  // ---- moving ---------------------------------------------------------

  private attachDropTarget(listEl: HTMLElement, board: string, status: string): void {
    const indexAt = (clientY: number): number => {
      const els = Array.from(listEl.querySelectorAll<HTMLElement>(".tk-card:not(.is-dragging)"));
      const i = els.findIndex((e) => {
        const r = e.getBoundingClientRect();
        return clientY < r.top + r.height / 2;
      });
      return i === -1 ? els.length : i;
    };

    listEl.addEventListener("dragover", (evt) => {
      if (!this.dragged) return;
      evt.preventDefault();
      if (evt.dataTransfer) evt.dataTransfer.dropEffect = "move";
      const els = Array.from(listEl.querySelectorAll<HTMLElement>(".tk-card:not(.is-dragging)"));
      const idx = indexAt(evt.clientY);
      listEl.insertBefore(this.dropIndicator, els[idx] ?? null);
    });
    listEl.addEventListener("dragleave", (evt) => {
      if (!listEl.contains(evt.relatedTarget as Node)) this.dropIndicator.detach();
    });
    listEl.addEventListener("drop", (evt) => {
      const card = this.dragged;
      if (!card) return;
      evt.preventDefault();
      const idx = indexAt(evt.clientY);
      // Optimistic DOM move so the card doesn't jump back while the file is written.
      const cardEl = listEl.ownerDocument.querySelector<HTMLElement>(".tk-card.is-dragging");
      if (cardEl && this.dropIndicator.parentElement === listEl) {
        listEl.insertBefore(cardEl, this.dropIndicator);
        cardEl.dataset.status = status;
      }
      this.dropIndicator.detach();
      void this.moveCard(card, board, status, idx);
    });
  }

  private showCardMenu(card: Card, evt: MouseEvent): void {
    const menu = new Menu();
    for (const col of COLUMNS) {
      menu.addItem((item) =>
        item
          .setTitle(col.title)
          .setSection("status")
          .setChecked(card.status === col.id)
          .onClick(() => this.moveCard(card, card.board, col.id)),
      );
    }
    for (const p of PRIORITIES) {
      menu.addItem((item) =>
        item
          .setTitle(`${p.title} priority`)
          .setSection("priority")
          .setChecked(card.priority === p.id)
          .onClick(() => this.setPriority(card, p.id)),
      );
    }
    for (const board of this.boardNames()) {
      menu.addItem((item) =>
        item
          .setTitle(board === NO_BOARD ? "No board" : `Move to ${board}`)
          .setSection("board")
          .setChecked(card.board === board)
          .onClick(() => this.moveCard(card, board, card.status)),
      );
    }
    menu.addItem((item) =>
      item
        .setTitle("Open in new tab")
        .setIcon("file-plus")
        .setSection("open")
        .onClick(() => this.app.workspace.openLinkText(card.file.path, "", "tab")),
    );
    menu.showAtMouseEvent(evt);
  }

  private async setPriority(card: Card, priority: string): Promise<void> {
    if (card.priority === priority) return;
    const priorityKey = this.priorityKey;
    await this.app.fileManager.processFrontMatter(card.file, (fm) => {
      fm[priorityKey] = priority;
    });
  }

  /**
   * Move `card` into (board, status) at `index` (defaults to the end of the column).
   * Columns are sorted by priority first, so the card keeps its priority and is
   * placed among the cards of the same priority nearest to `index`.
   */
  private async moveCard(card: Card, board: string, status: string, index?: number): Promise<void> {
    const column = this.columnCards(board, status, card);
    const colIdx = Math.max(0, Math.min(index ?? column.length, column.length));
    const samePriority = (c: Card) => c.priority === card.priority;
    const others = column.filter(samePriority);
    const idx = column.slice(0, colIdx).filter(samePriority).length;

    // No-op: dropped back where it already was.
    if (card.board === board && card.status === status) {
      const current = this.columnCards(board, status).filter(samePriority).indexOf(card);
      if (current === idx) return;
    }

    const prev = others[idx - 1];
    const next = others[idx];
    const updates = new Map<Card, number | null>();

    const needsRenumber =
      (prev && prev.order === null) ||
      (next && next.order === null) ||
      (prev && next && (next.order as number) - (prev.order as number) < 1e-6);

    if (needsRenumber) {
      const ordered = [...others.slice(0, idx), card, ...others.slice(idx)];
      ordered.forEach((c, i) => {
        const order = (i + 1) * ORDER_STEP;
        if (c === card || c.order !== order) updates.set(c, order);
      });
    } else if (prev && next) {
      updates.set(card, ((prev.order as number) + (next.order as number)) / 2);
    } else if (prev) {
      updates.set(card, (prev.order as number) + ORDER_STEP);
    } else if (next) {
      updates.set(card, (next.order as number) - ORDER_STEP);
    } else {
      updates.set(card, card.order);
    }

    const statusKey = this.statusKey;
    const boardKey = this.boardKey;
    const orderKey = this.orderKey;

    for (const [c, order] of updates) {
      await this.app.fileManager.processFrontMatter(c.file, (fm) => {
        if (c === card) {
          fm[statusKey] = status;
          if (card.board !== board) {
            if (board === NO_BOARD) delete fm[boardKey];
            else fm[boardKey] = board;
          }
        }
        if (order !== null) fm[orderKey] = order;
      });
    }
  }
}

function scalar(v: unknown): string {
  if (Array.isArray(v)) v = v[0];
  if (v === null || v === undefined) return "";
  return String(v).trim();
}

/** Stable colour per board name, drawn from Obsidian's theme palette. */
function boardColor(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) | 0;
  return BOARD_COLORS[Math.abs(h) % BOARD_COLORS.length];
}

function priorityRank(priority: string): number {
  const i = PRIORITIES.findIndex((p) => p.id === priority);
  return i === -1 ? PRIORITIES.length : i;
}

/** High priority first, then manual order, then name. */
function compareCards(a: Card, b: Card): number {
  const byPriority = priorityRank(a.priority) - priorityRank(b.priority);
  if (byPriority !== 0) return byPriority;
  if (a.order !== b.order) {
    if (a.order === null) return 1;
    if (b.order === null) return -1;
    return a.order - b.order;
  }
  return a.file.basename.localeCompare(b.file.basename);
}
