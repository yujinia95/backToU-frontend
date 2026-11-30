/**
 * Chat between the two people in a conversation (the item's founder and claimant).
 *
 * UI only for now: the page shows sample data and sending only adds the message
 * on screen.
 *
 * Preview other states with a URL parameter:
 *   chat.html?preview=empty     no messages yet
 *   chat.html?preview=returned  item returned, messaging closed
 *   chat.html?preview=offline   connection lost
 *   chat.html?preview=poster    seen by the item's poster, with "Mark as returned"
 */

// Sample rows in the same shape as the API, so real data can replace them as is.
const SAMPLE_ITEM = {
  id: 1, user_id: 2, type: 'found', status: 'active', date: '2026-11-27',
  title: 'Blue water bottle', category: 'Other', colors: ['blue'],
  location: 'Main library', created_at: '2026-11-27T10:00:00',
  poster: { first_name: 'Ana', last_name: 'Finder' },
};

const SAMPLE_MESSAGES = (() => {
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const at = (day, hours, minutes) => {
    const d = new Date(day);
    d.setHours(hours, minutes, 0, 0);
    return d.toISOString();
  };

  return [
    { id: 1, conversation_id: 1, sender_id: 1, content: 'Hi! I think this might be my water bottle. Is it a blue one with a dent near the bottom?', created_at: at(yesterday, 16, 42) },
    { id: 2, conversation_id: 1, sender_id: 2, content: 'Hi, yes it is blue! Can you tell me what sticker is on it?', created_at: at(yesterday, 17, 5) },
    { id: 3, conversation_id: 1, sender_id: 1, content: 'A small yellow star sticker on the lid.', created_at: at(today, 9, 12) },
    { id: 4, conversation_id: 1, sender_id: 2, content: 'That matches. I can bring it to the library front desk at 2pm.\nDoes that work?', created_at: at(today, 9, 20) },
  ];
})();

class ChatPage {
  constructor() {
    this.content = Utils.qs('#chat-content');
    this.title = Utils.qs('[data-chat-title]');
    this.itemLabel = Utils.qs('[data-chat-item-label]');
    this.list = Utils.qs('[data-chat-messages]');
    this.closedNote = Utils.qs('[data-chat-closed]');
    this.form = Utils.qs('[data-chat-form]');
    this.input = Utils.qs('[data-chat-input]');
    this.sendButton = Utils.qs('[data-chat-send]');
    this.hint = Utils.qs('[data-chat-hint]');
    this.returnButton = Utils.qs('[data-chat-mark-returned]');
    this.returnConfirm = Utils.qs('[data-return-confirm]');

    this.messages = new Map(); // message id -> Message, so a message that arrives twice is drawn once
    this.isOnline = false;
  }

  init() {
    if (!this.content) return;

    // The sample conversation is between users 1 and 2. Preview as user 1, or as
    // user 2 (the item's poster, who can mark it returned) with ?preview=poster.
    const preview = Utils.getParam('preview');
    this.currentUser = Auth.getCurrentUser() ?? { id: preview === 'poster' ? 2 : 1 };

    this.item = new Item({
      ...SAMPLE_ITEM,
      ...(preview === 'returned' && { status: 'returned', returned_at: new Date().toISOString() }),
    });

    this.#renderHeader(this.item);
    this.#addMessages(preview === 'empty' ? [] : SAMPLE_MESSAGES);

    this.returnButton.addEventListener('click', () => this.#handleMarkReturned());
    this.form.addEventListener('submit', (event) => this.#handleSubmit(event));
    this.input.addEventListener('keydown', (event) => this.#handleKeydown(event));
    this.input.addEventListener('input', () => this.#handleInput());

    if (!this.item.isReturned) this.#setStatus(preview === 'offline' ? 'offline' : 'online');
  }

  /**
   * Asks the poster to confirm, then marks the item returned and closes the chat.
   */
  async #handleMarkReturned() {
    if (!await this.#confirm(this.returnConfirm)) return;

    this.returnButton.disabled = true;
    this.item = new Item({ ...this.item, status: 'returned', returned_at: new Date().toISOString() });
    this.#renderHeader(this.item);
  }

  /**
   * Opens a confirm dialog. True only when the confirming button is picked:
   * Escape, Cancel, and a click outside all answer no.
   */
  async #confirm(dialog) {
    dialog.showModal();
    await new Promise((close) => {
      dialog.addEventListener('close', close, { once: true });
    });
    return dialog.returnValue === 'confirm';
  }

  /**
   * Sends the typed message.
   */
  #handleSubmit(event) {
    event.preventDefault();
    const content = this.input.value.trim();
    if (!content || !this.isOnline) return;

    this.#addMessages([{
      id: Date.now(),
      conversation_id: 1,
      sender_id: this.currentUser.id,
      content,
      created_at: new Date().toISOString(),
    }]);

    this.input.value = '';
    this.#handleInput();
    this.input.focus();
  }

  /**
   * Enter sends, Shift + Enter adds a new line. While a Korean, Japanese, or
   * Chinese input method is still composing a character, Enter belongs to it.
   */
  #handleKeydown(event) {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    this.form.requestSubmit();
  }

  /**
   * Grows the box with its text, up to the CSS max-height, and turns Send on
   * only when there is something to send.
   */
  #handleInput() {
    // scrollHeight leaves out the border, so add it back or a scrollbar appears.
    const border = this.input.offsetHeight - this.input.clientHeight;
    this.input.style.height = 'auto';
    this.input.style.height = `${this.input.scrollHeight + border}px`;
    this.#updateComposer();
  }

  /**
   * Adds message rows, skipping ones already shown, and redraws.
   * Stays at the bottom when the reader was already there or just sent a message.
   */
  #addMessages(rows) {
    rows.forEach((row) => {
      if (!this.messages.has(row.id)) this.messages.set(row.id, new Message(row));
    });

    const wasAtBottom = this.list.scrollHeight - this.list.scrollTop - this.list.clientHeight < 80;
    this.#renderMessages();
    const last = Array.from(this.messages.values()).at(-1);
    if (wasAtBottom || last?.isFrom(this.currentUser.id)) {
      this.list.scrollTop = this.list.scrollHeight;
    }
  }

  /**
   * Draws every message in order, with a day heading whenever the day changes.
   */
  #renderMessages() {
    const sorted = Array.from(this.messages.values()).sort((a, b) => a.id - b.id);
    this.messages = new Map(sorted.map((message) => [message.id, message]));

    if (sorted.length === 0) {
      this.list.innerHTML = `
        <div class="chat-empty">
          <strong>No messages yet</strong>
          <p>Say hi and describe the item so you can both confirm it's a match.</p>
        </div>
      `;
      return;
    }

    let lastDay = null;
    this.list.innerHTML = sorted.map((message) => {
      const day = message.dayLabel;
      const heading = day !== lastDay ? `<p class="chat-day"><span>${Utils.escapeHtml(day)}</span></p>` : '';
      lastDay = day;
      return heading + this.#messageMarkup(message);
    }).join('');
  }

  #messageMarkup(message) {
    const mine = message.isFrom(this.currentUser.id);
    return `
      <div class="chat-message${mine ? ' chat-message--mine' : ''}">
        <span class="visually-hidden">${mine ? 'You' : Utils.escapeHtml(this.otherName)}:</span>
        <p class="chat-bubble">${Utils.escapeHtml(message.content)}</p>
        <time class="chat-time" datetime="${Utils.escapeHtml(message.created_at)}">${Utils.escapeHtml(message.timeLabel)}</time>
      </div>
    `;
  }

  /**
   * Fills the header with the item and the other person.
   */
  #renderHeader(item) {
    // The item's poster is one side of the chat. When that is us, we only know
    // the other person's role: they lost our found item, or found our lost one.
    const isPoster = Number(item.user_id) === Number(this.currentUser.id);
    if (isPoster) {
      this.otherName = item.type === 'found' ? 'The owner' : 'The finder';
    } else {
      this.otherName = item.posterName;
    }

    document.title = `BackToU: Chat about ${item.title}`;
    this.title.textContent = isPoster ? `${this.otherName} of your item` : `Chat with ${this.otherName}`;
    this.itemLabel.innerHTML = `
      ${CardRenderer.badgeMarkup(item)}
      <a href="${Utils.escapeHtml(item.detailsUrl)}">${Utils.escapeHtml(item.title)}</a>
    `;

    // Only the poster can close the case, like on the item page.
    this.returnButton.hidden = !isPoster || item.isReturned;

    // A returned item is a closed case: the history stays readable, sending is off.
    if (item.isReturned) {
      this.closedNote.hidden = false;
      this.form.hidden = true;
      this.hint.hidden = true;
      this.#setStatus('offline');
    }
  }

  /**
   * Turns the composer on or off with the connection. Nothing about the
   * connection is shown, except a note when it is lost, so it is never
   * mistaken for the other person's online status.
   */
  #setStatus(state) {
    this.isOnline = state === 'online';
    this.hint.textContent = state === 'offline'
      ? 'Connection lost. Reload the page to try again.'
      : 'Press Enter to send, Shift + Enter for a new line.';
    this.#updateComposer();
  }

  #updateComposer() {
    this.input.disabled = !this.isOnline;
    this.sendButton.disabled = !this.isOnline || !Utils.isNonEmpty(this.input.value);
  }
}

document.addEventListener('DOMContentLoaded', () => new ChatPage().init());
