/**
 * Chat between the two people in a conversation (the item's founder and claimant).
 * History is loaded over REST, new messages arrive over the WebSocket.
 */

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
        this.socket = null;
        this.conversationId = Utils.getParam('id');
    }

    async init() {
        if (!this.content || !Utils.requireAuth()) return;

        if (!/^\d+$/.test(this.conversationId || '')) {
            this.#renderError('The chat link is missing a valid id.');
            return;
        }
        this.currentUser = Auth.getCurrentUser();

        try {
            const conversation = await Api.getConversation(this.conversationId);
            const [item, messages] = await Promise.all([
                Api.getItem(conversation.item_id),
                Api.getMessages(this.conversationId),
            ]);
            this.item = new Item(item);
            this.#renderHeader(this.item);
            this.#addMessages(messages);
            Api.markConversationAsRead(this.conversationId).catch(() => { });
        } catch (error) {
            this.#renderError(error?.message || 'Unable to load this chat.');
            return;
        }

        this.returnButton.addEventListener('click', () => this.#handleMarkReturned());
        this.form.addEventListener('submit', (event) => this.#handleSubmit(event));
        this.input.addEventListener('keydown', (event) => this.#handleKeydown(event));
        this.input.addEventListener('input', () => this.#handleInput());

        if (!this.item.isReturned) {
            this.#connect();
            this.#watchReturned();
        }
    }

    #connect() {
        this.socket = new WebSocket(Api.chatSocketUrl(this.conversationId));

        this.socket.addEventListener('open', async () => {
            this.#setStatus('online');
            // Pick up anything sent while we were disconnected.
            try {
                this.#addMessages(await Api.getMessages(this.conversationId));
            } catch {
                // Live messages still work; a reload brings the history back.
            }
        });

        this.socket.addEventListener('message', (event) => {
            const data = JSON.parse(event.data);
            if (data.error) {
                this.hint.textContent = data.error;
                return;
            }
            this.#addMessages([data]);
            Api.markConversationAsRead(this.conversationId).catch(() => { });
        });

        this.socket.addEventListener('close', () => this.#handleDisconnect());
    }
    
    // The server does not announce a return, so check every few seconds.
    #watchReturned() {
        const timer = setInterval(async () => {
            try {
                const item = new Item(await Api.getItem(this.item.id));
                if (!item.isReturned) return;
                clearInterval(timer);
                this.item = item;
                this.#renderHeader(this.item);
                this.socket?.close();
            } catch {
                // Try again next time.
            }
        }, 5000);
    }

    async #handleDisconnect() {
        if (this.item.isReturned) return;
        this.#setStatus('offline');
        if (!Utils.requireAuth()) return;

        try {
            const data = await Api.getItem(this.item.id);
            this.item = new Item(data);
        } catch {
            // The server is unreachable. Keep retrying.
        }

        if (this.item.isReturned) {
            this.#renderHeader(this.item);
            return;
        }
        setTimeout(() => this.#connect(), 3000);
    }

    /**
     * Asks the poster to confirm, then marks the item returned and closes the chat.
     */
    async #handleMarkReturned() {
        if (!await this.#confirm(this.returnConfirm)) return;

        this.returnButton.disabled = true;

        try {
            const data = await Api.patchItem(this.item.id, { status: 'returned' });
            this.item = new Item({ ...data, poster: this.item.poster });
            this.#renderHeader(this.item);
            this.socket?.close();
        } catch (error) {
            alert(error?.message || 'Unable to update this item. Please try again.');
            this.returnButton.disabled = false;
        }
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

        this.socket.send(content);
        this.hint.textContent = 'Press Enter to send, Shift + Enter for a new line.';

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
            ? 'Connection lost. Reconnecting...'
            : 'Press Enter to send, Shift + Enter for a new line.';
        this.#updateComposer();
    }

    #renderError(message) {
        this.content.innerHTML = `
      <div class="chat-empty" role="alert">
        <strong>Unable to open this chat</strong>
        <p>${Utils.escapeHtml(message)}</p>
      </div>
    `;
    }

    #updateComposer() {
        this.input.disabled = !this.isOnline;
        this.sendButton.disabled = !this.isOnline || !Utils.isNonEmpty(this.input.value);
    }
}

document.addEventListener('DOMContentLoaded', () => new ChatPage().init());
