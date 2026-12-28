/**
 * The chat list: every conversation the user is in, newest first,
 * with a dot on the ones that have a reply the user has not read yet.
 */
class MessagesPage {
  constructor() {
    this.list = Utils.qs('[data-inbox-list]');
    this.summary = Utils.qs('[data-inbox-summary]');
  }

  /**
   * Sends signed-out visitors to the login page, then loads the user's chats.
   */
  async init() {
    if (!this.list) return;
    if (!Utils.requireAuth()) return;
    this.currentUser = Auth.getCurrentUser();

    try {
      const rows = await Api.getConversations();
      this.#render(rows.map((row) => new Conversation(row)));
    } catch (error) {
      console.error(error);
      CardRenderer.renderEmptyState(this.list, {
        title: 'Something went wrong',
        body: 'Failed to load your messages. Please try again later.',
      });
    }
  }

  /**
   * Draws the list, or the empty state. The API already sorts it newest first.
   */
  #render(conversations) {
    if (conversations.length === 0) {
      this.summary.textContent = '';
      CardRenderer.renderEmptyState(this.list, {
        title: 'No messages yet',
        body: 'When you message someone about an item, or someone messages you, the conversation shows up here.',
      });
      return;
    }

    const unread = conversations.filter((conversation) => conversation.is_unread).length;
    const total = `${conversations.length} conversation${conversations.length === 1 ? '' : 's'}`;
    this.summary.textContent = unread ? `${total} · ${unread} unread` : total;

    this.list.innerHTML = `
      <ul class="inbox-list">
        ${conversations.map((conversation) => this.#rowMarkup(conversation)).join('')}
      </ul>
    `;
  }

  /**
   * One conversation: avatar, name, item, last message, time, and the unread dot.
   */
  #rowMarkup(conversation) {
    const { item, last_message: last, is_unread: isUnread } = conversation;

    return `
      <li>
        <a class="inbox-row${isUnread ? ' inbox-row--unread' : ''}" href="${Utils.escapeHtml(conversation.chatUrl)}">
          <span class="inbox-avatar" aria-hidden="true">${Utils.escapeHtml(conversation.otherInitial)}</span>
          <span class="inbox-body">
            <span class="inbox-top">
              <strong class="inbox-name">${Utils.escapeHtml(conversation.otherName)}</strong>
              <time class="inbox-time" datetime="${Utils.escapeHtml(last.created_at)}">${Utils.escapeHtml(last.listTimeLabel)}</time>
            </span>
            <span class="inbox-item">
              ${CardRenderer.badgeMarkup(item)}
              <span class="inbox-item-title">${Utils.escapeHtml(item.title)}</span>
            </span>
            <span class="inbox-preview">${Utils.escapeHtml(conversation.previewFor(this.currentUser.id))}</span>
          </span>
          <span class="inbox-dot">${isUnread ? '<span class="visually-hidden">Unread</span>' : ''}</span>
        </a>
      </li>
    `;
  }
}

document.addEventListener('DOMContentLoaded', () => new MessagesPage().init());
