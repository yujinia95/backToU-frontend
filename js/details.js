/**
 * Loads and displays a single item from the id in the page URL.
 */
class ItemDetailsPage {
    constructor() {
        this.content = Utils.qs('#details-content');
        this.ownerActions = Utils.qs('[data-owner-actions]');
        this.resolveButton = Utils.qs('[data-resolve-item]');
        this.editLink = Utils.qs('[data-edit-item]');
        this.resolveConfirm = Utils.qs('[data-resolve-confirm]');
        this.deleteButton = Utils.qs('[data-delete-item]');
        this.deleteConfirm = Utils.qs('[data-delete-confirm]');
        this.photoAlert = Utils.qs('[data-photo-alert]');
        this.item = null; // The item on this page, kept so button handlers can use it
    }

    /**
     * Validates the item id, fetches the item, and renders its details.
     */
    async init() {
        this.resolveButton?.addEventListener('click', () => this.#handleResolve());
        this.deleteButton?.addEventListener('click', () => this.#handleDelete());
        // Coming back with the Back button can restore the page with the button still disabled.
        window.addEventListener('pageshow', () => {
            const messageButton = Utils.qs('[data-message-poster]', this.content);
            if (messageButton) messageButton.disabled = false;
        });
        if (!this.content) return;

        const itemId = Utils.getParam('id');
        if (!this.#isValidId(itemId)) {
            this.#renderError('Invalid item', 'The item link is missing a valid id.');
            return;
        }

        // Show the photo upload failure once, then drop the flag from the URL
        // so a page refresh doesn't show it again.
        if (Utils.getParam('photo_error')) {
            Utils.showAlert(
                this.photoAlert,
                'Your item was posted, but the photo failed to upload. Use "Edit" below to try again.',
            );
            const url = new URL(window.location.href);
            url.searchParams.delete('photo_error');
            history.replaceState(null, '', url);
        }

        try {
            const data = await Api.getItem(itemId);
            this.item = new Item(data);
            this.#renderItem(this.item);
        } catch (error) {
            const message = error?.message || 'Unable to load this item. Please try again later.';
            this.#renderError('Unable to load item', message);
        }
    }

    /**
     * Marks the item as returned, then redraws the page with the updated item.
     */
    async #handleResolve() {
        if (!this.item) return;
        if (!await this.#confirm(this.resolveConfirm)) return;

        // Block double clicks while the request is in progress
        this.resolveButton.disabled = true;

        try {
            const data = await Api.patchItem(this.item.id, { status: 'returned' });
            // PATCH returns ItemResponse, which carries no poster. Keep the one the
            // detail request already gave us so the poster name does not fall back
            // to "User #id" after the update.
            this.item = new Item({ ...data, poster: this.item.poster });
            this.#renderItem(this.item);
        } catch (error) {
            alert(error?.message || 'Unable to update this item. Please try again.');
            this.resolveButton.disabled = false;
        }
    }

    /**
     * Deletes the post and leaves for the dashboard, since the page it was
     * showing no longer exists.
     */
    async #handleDelete() {
        if (!this.item) return;
        if (!await this.#confirm(this.deleteConfirm)) return;

        this.deleteButton.disabled = true;

        try {
            await Api.deleteItem(this.item.id);
            window.location.replace('main.html');
        } catch (error) {
            alert(error?.message || 'Unable to delete this post. Please try again.');
            this.deleteButton.disabled = false;
        }
    }

    /**
     * Opens one of the confirm dialogs. True only when the owner picks the
     * confirming button: Escape, Cancel, and a click outside all answer no.
     */
    async #confirm(dialog) {
        dialog.showModal();
        await new Promise((close) => {
            dialog.addEventListener('close', close, { once: true });
        });
        return dialog.returnValue === 'confirm';
    }

    /**
     * Checks that the URL id is a positive whole number.
     */
    #isValidId(value) {
        return /^\d+$/.test(value || '') && Number(value) > 0;
    }

    /**
     * Renders the item information inside the details container.
     */
    #renderItem(item) {
        const dateLabel = item.type === 'found'
            ? (item.end_date ? 'Found between' : 'Date found')
            : (item.end_date ? 'Lost between' : 'Date lost');
        const colors = item.colors.join(', ');
        const brand = item.brand || 'Not specified';
        const description = item.description || 'No description provided.';
        const isOwner = Number(Auth.getCurrentUser()?.id) === Number(item.user_id);
        const isReturned = item.isReturned;

        document.title = `BackToU: ${item.title}`;
        this.content.innerHTML = `
      <article class="details-card${isReturned ? ' details-card--returned' : ''}">
        ${isReturned ? this.#closedBanner(item) : '<span class="tag-hole"></span>'}
        <div class="details-top">
          ${this.#gallery(item)}
          <div>
            <h1 class="details-title">${Utils.escapeHtml(item.title)}</h1>
            ${CardRenderer.badgeMarkup(item)}
            ${isReturned ? this.#timeline(item) : ''}
          </div>
        </div>

        <dl class="details-facts">
          ${isReturned
                ? `${this.#fact(dateLabel, this.#formatDateRange(item))}
               ${this.#fact('Returned on', Utils.formatDate(item.returned_at))}`
                : `${this.#fact('Status', this.#capitalize(item.status))}
               ${this.#fact(dateLabel, this.#formatDateRange(item))}`}
          ${this.#fact('Category', item.category)}
          ${this.#fact('Location', item.location)}
          ${this.#fact('Colors', colors)}
          ${this.#fact('Brand', brand)}
        </dl>

        <section class="details-description">
          <h2>Description</h2>
          <p>${Utils.escapeHtml(description)}</p>
        </section>

        ${this.#posterFooter(item, isOwner, isReturned)}
      </article>
    `;
        Photo.renderPhoto(Utils.qs('.item-photo', this.content), item.imageUrl);
        const messageButton = Utils.qs('[data-message-poster]', this.content);
        messageButton?.addEventListener('click', () => this.#handleMessage(messageButton));

        if (this.ownerActions) this.ownerActions.hidden = !isOwner;
        if (this.resolveButton) this.resolveButton.hidden = isReturned;
        // A returned post is a closed record, so it is no longer editable.
        if (this.editLink) {
            this.editLink.hidden = isReturned;
            this.editLink.href = `create-item.html?id=${item.id}`;
        }
    }

    /**
     * Full-width banner announcing the outcome. It sits above the photo so the
     * closed state is the first thing read, not something found further down.
     */
    #closedBanner(item) {
        const headline = `Returned to its owner on ${Utils.formatDate(item.returned_at)}`;

        return `
      <div class="details-closed-banner" role="status">
        <span class="details-closed-mark" aria-hidden="true">${this.#checkIcon(22)}</span>
        <div class="details-closed-copy">
          <strong>${Utils.escapeHtml(headline)}</strong>
          <span>This case is closed. Messaging is turned off for this post.</span>
        </div>
        <span class="details-case-label">Case closed</span>
      </div>
    `;
    }

    /**
     * Two-step case history: when the item was reported, and when it came back.
     * The return date and the duration are dropped when there is no timestamp.
     */
    #timeline(item) {
        const returnedOn = Utils.formatDate(item.returned_at);
        const resolved = item.resolvedLabel;

        return `
      <div class="details-timeline">
        <div class="details-timeline-row">
          <span class="details-timeline-dot" aria-hidden="true"></span>
          <span class="details-timeline-label">${Utils.escapeHtml(item.reportedLabel)}</span>
          <span class="details-timeline-date">${Utils.escapeHtml(this.#formatDateRange(item))}</span>
        </div>
        <span class="details-timeline-rail" aria-hidden="true"></span>
        <div class="details-timeline-row details-timeline-row--done">
          <span class="details-timeline-dot" aria-hidden="true"></span>
          <span class="details-timeline-label">Returned to owner</span>
          <span class="details-timeline-date">${Utils.escapeHtml(returnedOn)}</span>
        </div>
        ${resolved ? `<p class="details-timeline-foot">${Utils.escapeHtml(resolved)}</p>` : ''}
      </div>
    `;
    }

    /**
     * Poster line plus whichever action still applies. A returned post cannot be
     * messaged, so it points to the items that are still open instead.
     */
    #posterFooter(item, isOwner, isReturned) {
        const activeListUrl = item.type === 'found' ? 'found-items.html' : 'lost-items.html';

        let action = '';
        if (isReturned) {
            action = `
        <div class="details-poster-actions">
          <div class="details-messaging-closed">
            ${this.#lockIcon()}
            Messaging closed
          </div>
          <a class="btn btn-ghost details-returned-cta" href="${activeListUrl}">
            Browse active items
            ${this.#arrowIcon()}
          </a>
        </div>
      `;
        } else if (!isOwner) {
            action = `
        <button
          type="button"
          class="btn btn-primary"
          data-message-poster
        >
          Message poster
        </button>
      `;
        }

        return `
      <div class="details-poster">
        <div>
          <span>Posted by</span>
          <strong>${Utils.escapeHtml(item.posterName)}</strong>
        </div>
        ${action}
      </div>
    `;
    }

    /**
     * Decorative icons. Each sits beside its own text label, so they are
     * hidden from assistive technology rather than given their own name.
     */
    #checkIcon(size = 16) {
        return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" stroke-width="2.6" stroke-linecap="round"
      stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`;
    }

    #lockIcon() {
        return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" stroke-width="2" stroke-linecap="round"
      stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>`;
    }

    #arrowIcon() {
        return `<svg width="16" height="16" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" stroke-width="2" stroke-linecap="round"
      stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="M12 5l7 7-7 7"/></svg>`;
    }

    /**
     * Creates the item's photo area. Shows a placeholder until the item has a photo.
     */
    #gallery(item) {
        return `
      <div class="details-gallery">
        <div class="details-thumb">
          ${CardRenderer.imageMarkup()}
        </div>
      </div>
    `;
    }

    /**
     * Creates one escaped label/value pair for the facts list.
     */
    #fact(label, value) {
        return `
      <div class="details-fact">
        <dt>${Utils.escapeHtml(label)}</dt>
        <dd>${Utils.escapeHtml(value)}</dd>
      </div>
    `;
    }

    /**
     * Formats the API's YYYY-MM-DD date without shifting time zones.
     */
    #formatDate(value) {
        const parts = String(value).split('-').map(Number);
        if (parts.length !== 3 || parts.some(Number.isNaN)) return value;

        const [year, month, day] = parts;
        const date = new Date(year, month - 1, day);
        return date.toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
        });
    }

    #formatDateRange(item) {
        const start = this.#formatDate(item.date);
        return item.end_date ? `${start} ~ ${this.#formatDate(item.end_date)}` : start;
    }

    /**
     * Converts an API enum value into a display label.
     */
    #capitalize(value) {
        if (!value) return '';
        return value.charAt(0).toUpperCase() + value.slice(1);
    }

    /**
     * Replaces the loading state with a helpful error message.
     */
    #renderError(title, message) {
        this.content.innerHTML = `
      <div class="details-error" role="alert">
        <h1>${Utils.escapeHtml(title)}</h1>
        <p>${Utils.escapeHtml(message)}</p>
      </div>
    `;
    }

    async #handleMessage(button) {
        if (!this.item) return;
        if (!Utils.requireAuth()) return;

        // Block double clicks after once starting a conversation
        button.disabled = true;

        try {
            const data = await Api.createConversation(this.item.id);
            window.location.href = `chat.html?id=${data.id}`;
        } catch (error) {
            alert(error?.message || 'Unable to start a chat');
            button.disabled = false;
        }
    }

}

document.addEventListener('DOMContentLoaded', () => new ItemDetailsPage().init());
