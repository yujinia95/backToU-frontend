/**
 * Item — wraps a raw item object from the API response (ItemResponse schema on the backend)
 * so the rest of the frontend works with a consistent shape instead of raw fetch data.
 */
class Item {
    constructor({ id, user_id, type, status, date, end_date = null, title, description, category, colors, brand, location, created_at, returned_at = null, poster = null, photo_url = null }) {
        this.id = id;
        this.user_id = user_id;
        this.type = type;
        this.status = status;
        this.date = date;
        this.end_date = end_date;
        this.title = title;
        this.description = description;
        this.category = category;
        this.colors = colors;
        this.brand = brand;
        this.location = location;
        this.created_at = created_at;
        this.returned_at = returned_at;
        this.poster = poster;
        this.photo_url = photo_url;
    }

    // URL to this item's details page
    get detailsUrl() {
        return `item-details.html?id=${this.id}`;
    }

    // Secondary line shown on the card (category + location)
    get metaLine() {
        return `${this.category} · ${this.location}`;
    }

    // CSS modifier class for the badge (appended after "badge "). Returned items
    // show a "Returned" badge in place of the usual Found/Lost one.
    get badgeClass() {
        if (this.isReturned) return 'badge-returned';
        return `badge-${this.type}`;
    }

    // Human-readable badge text ("Found" / "Lost" / "Returned")
    get badgeLabel() {
        if (this.isReturned) return 'Returned';
        return this.type === 'found' ? 'Found' : 'Lost';
    }

    // Whether this item has already been returned to its owner
    get isReturned() {
        return this.status === 'returned';
    }

    // When the item went back to its owner, or null when that is unknown.
    // Items returned before the returned_at column existed have no timestamp.
    get returnedAt() {
        if (!this.returned_at) return null;
        const returned = new Date(this.returned_at);
        return Number.isNaN(returned.getTime()) ? null : returned;
    }

    // Opening step of the case history. A found item can be returned too,
    // so this follows the item's type rather than assuming it was lost.
    get reportedLabel() {
        return this.type === 'found' ? 'Reported found' : 'Reported lost';
    }

    // How long the case stayed open, or null when there is no return date
    // to measure against.
    get resolvedLabel() {
        const returned = this.returnedAt;
        if (!returned) return null;

        const parts = String(this.date).split('-').map(Number);
        if (parts.length !== 3 || parts.some(Number.isNaN)) return null;

        const [year, month, day] = parts;
        const reportedDay = new Date(year, month - 1, day);
        const returnedDay = new Date(returned.getFullYear(), returned.getMonth(), returned.getDate());
        const days = Math.round((returnedDay - reportedDay) / 86400000);

        if (days < 0) return null;
        if (days === 0) return 'Resolved same day';
        return `Resolved in ${days} day${days === 1 ? '' : 's'}`;
    }

    // Relative description of how long ago this item was posted (e.g. "3 days ago")
    get postedAgo() {
        return Utils.formatRelativeTime(this.created_at);
    }

    // Image URL for the card thumbnail, if any
    get imageUrl() {
        return this.photo_url;
    }

    // Display name for the user who posted the item
    get posterName() {
        if (!this.poster) return `User #${this.user_id}`;
        const firstName = (this.poster.first_name || '').trim();
        const lastName = (this.poster.last_name || '').trim();
        const lastInitial = lastName ? `${lastName.charAt(0).toUpperCase()}.` : '';
        return [firstName, lastInitial].filter(Boolean).join(' ');
    }

    /**
     * Comparator for displaying a list of items: active items first
     * (most recent first), then returned items (most recent first).
     * Shared by any page that lists items, so returned items always
     * sink below active ones regardless of how recently they were posted.
     */
    static compareForDisplay(a, b) {
        if (a.isReturned !== b.isReturned) return a.isReturned ? 1 : -1;
        return new Date(b.created_at) - new Date(a.created_at);
    }
}

/**
 * Message — wraps a chat message from the API (MessageResponse schema on the backend).
 * The same shape arrives from the history request and from the WebSocket.
 */
class Message {
    constructor({ id, conversation_id, sender_id, content, created_at }) {
        this.id = id;
        this.conversation_id = conversation_id;
        this.sender_id = sender_id;
        this.content = content;
        this.created_at = created_at;
    }

    get sentAt() {
        return new Date(this.created_at);
    }

    // Short clock time shown under the bubble (e.g. "3:05 PM")
    get timeLabel() {
        return this.sentAt.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    }

    // Day heading above the first message of each day ("Today", "Yesterday", "Nov 3, 2026")
    get dayLabel() {
        const relative = Utils.formatRelativeTime(this.created_at);
        return relative === 'Today' || relative === 'Yesterday' ? relative : Utils.formatDate(this.created_at);
    }

    isFrom(userId) {
        return Number(this.sender_id) === Number(userId);
    }

    // Time shown in the chat list: clock time today, "Yesterday", or a short date
    get listTimeLabel() {
        const relative = Utils.formatRelativeTime(this.created_at);
        if (relative === 'Today') return this.timeLabel;
        if (relative === 'Yesterday') return relative;
        return this.sentAt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    }
}

/**
 * Conversation — one row of the chat list (GET /conversations).
 * Expected shape:
 *   { id, item: { id, title, type, status },
 *     other_user: { id, first_name, last_name },
 *     last_message: { id, conversation_id, sender_id, content, created_at },
 *     is_unread }
 */
class Conversation {
    constructor({ id, item, other_user, last_message, is_unread = false }) {
        this.id = id;
        this.item = new Item(item);
        this.other_user = other_user;
        this.last_message = new Message(last_message);
        this.is_unread = is_unread;
    }

    // URL of this conversation's chat page
    get chatUrl() {
        return `chat.html?id=${this.id}&item=${this.item.id}`;
    }

    // The other person's name, written like Item.posterName ("Ana F.")
    get otherName() {
        const firstName = (this.other_user?.first_name || '').trim();
        const lastName = (this.other_user?.last_name || '').trim();
        const lastInitial = lastName ? `${lastName.charAt(0).toUpperCase()}.` : '';
        return [firstName, lastInitial].filter(Boolean).join(' ') || `User #${this.other_user?.id}`;
    }

    get otherInitial() {
        return this.otherName.charAt(0).toUpperCase();
    }

    // Last message as shown in the list, with "You: " when we sent it
    previewFor(userId) {
        const prefix = this.last_message.isFrom(userId) ? 'You: ' : '';
        return prefix + this.last_message.content;
    }
}

const MATCH_REASON_LABELS = {
    category: 'Same category',
    color: 'Same color',
    brand: 'Same brand',
    location: 'Near location',
    date: 'Close date',
};

class Match {
    constructor({ item, score, reasons }) {
        this.item = new Item(item);
        this.score = score;
        this.reasons = reasons;
    }

    get isStrong() {
        return this.score >= 70;
    }

    // Reason codes translated to display copy; unknown codes are dropped.
    get reasonLabels() {
        return this.reasons
            .map((reason) => MATCH_REASON_LABELS[reason])
            .filter(Boolean);
    }
}

class MatchGroup {
    constructor({ item, matches }) {
        this.item = new Item(item);
        this.matches = matches.map((match) => new Match(match));
    }

    get sourceLabel() {
        return this.item.type === 'lost' ? 'Your lost report' : 'Your found report';
    }

    get countLabel() {
        const count = this.matches.length;
        return count === 1 ? '1 possible match' : `${count} possible matches`;
    }

    // Groups with matches sort first; ties break by the report's own recency.
    static compareForDisplay(a, b) {
        const aHasMatches = a.matches.length > 0;
        const bHasMatches = b.matches.length > 0;
        if (aHasMatches !== bHasMatches) return aHasMatches ? -1 : 1;
        return new Date(b.item.created_at) - new Date(a.item.created_at);
    }
}
