/**
 * The chat list: every conversation the user is in, newest first,
 * with a dot on the ones that have a reply the user has not read yet.
 *
 * UI only for now: the page shows sample data.
 *
 * Preview the empty list with: messages.html?preview=empty
 */

// Sample rows in the shape GET /conversations is expected to return (see Conversation in models.js).
const SAMPLE_CONVERSATIONS = (() => {
  const now = new Date();
  const ago = (minutes) => new Date(now.getTime() - minutes * 60000).toISOString();

  return [
    {
      id: 3,
      item: { id: 7, title: 'Black leather wallet', type: 'lost', status: 'active' },
      other_user: { id: 4, first_name: 'Chris', last_name: 'Park' },
      last_message: { id: 31, conversation_id: 3, sender_id: 4, content: 'I think I found your wallet near the gym. Does it have a student card inside?', created_at: ago(12) },
      is_unread: true,
    },
    {
      id: 1,
      item: { id: 1, title: 'Blue water bottle', type: 'found', status: 'active' },
      other_user: { id: 2, first_name: 'Ana', last_name: 'Finder' },
      last_message: { id: 24, conversation_id: 1, sender_id: 2, content: 'That matches. I can bring it to the library front desk at 2pm.\nDoes that work?', created_at: ago(95) },
      is_unread: true,
    },
    {
      id: 2,
      item: { id: 5, title: 'AirPods Pro case', type: 'found', status: 'active' },
      other_user: { id: 3, first_name: 'Dana', last_name: 'Lee' },
      last_message: { id: 18, conversation_id: 2, sender_id: 1, content: 'Thanks, I will check the lost and found desk tomorrow.', created_at: ago(60 * 26) },
      is_unread: false,
    },
    {
      id: 4,
      item: { id: 2, title: 'Silver house keys', type: 'lost', status: 'returned' },
      other_user: { id: 5, first_name: 'Eli', last_name: 'Moreno' },
      last_message: { id: 9, conversation_id: 4, sender_id: 5, content: 'Glad you got them back!', created_at: ago(60 * 24 * 6) },
      is_unread: false,
    },
  ];
})();

class MessagesPage {
  constructor() {
    this.list = Utils.qs('[data-inbox-list]');
    this.summary = Utils.qs('[data-inbox-summary]');
  }

  init() {
    if (!this.list) return;

    // The sample chats belong to user 1, so preview as user 1.
    this.currentUser = Auth.getCurrentUser() ?? { id: 1 };

    const rows = Utils.getParam('preview') === 'empty' ? [] : SAMPLE_CONVERSATIONS;
    this.#render(rows.map((row) => new Conversation(row)));
  }

  /**
   * Draws the list, newest message first, or the empty state.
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

    const sorted = [...conversations].sort((a, b) => b.last_message.id - a.last_message.id);
    const unread = sorted.filter((conversation) => conversation.is_unread).length;
    const total = `${sorted.length} conversation${sorted.length === 1 ? '' : 's'}`;
    this.summary.textContent = unread ? `${total} · ${unread} unread` : total;

    this.list.innerHTML = `
      <ul class="inbox-list">
        ${sorted.map((conversation) => this.#rowMarkup(conversation)).join('')}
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
