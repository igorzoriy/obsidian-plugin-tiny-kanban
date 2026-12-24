import { App, Modal, Setting, TextComponent } from "obsidian";

/** Asks for a ticket title; calls `onSubmit` with the trimmed, non-empty title. */
export class NewTicketModal extends Modal {
  private title = "";

  constructor(
    app: App,
    private heading: string,
    private onSubmit: (title: string) => void,
  ) {
    super(app);
  }

  onOpen(): void {
    this.setTitle(this.heading);
    this.modalEl.addClass("tk-new-ticket-modal");
    const submit = () => {
      const title = this.title.trim();
      if (!title) return;
      this.close();
      this.onSubmit(title);
    };

    const text = new TextComponent(this.contentEl)
      .setPlaceholder("Ticket title")
      .onChange((v) => (this.title = v));
    text.inputEl.addClass("tk-new-ticket-input");
    text.inputEl.addEventListener("keydown", (evt) => {
      if (evt.key === "Enter" && !evt.isComposing) {
        evt.preventDefault();
        submit();
      }
    });
    window.setTimeout(() => text.inputEl.focus(), 0);

    new Setting(this.contentEl)
      .addButton((btn) => btn.setButtonText("Cancel").onClick(() => this.close()))
      .addButton((btn) => btn.setButtonText("Create").setCta().onClick(submit));
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
