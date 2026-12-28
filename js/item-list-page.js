/**
 * item-list-page.js
 * Base class for any page that's a searchable grid of items
 * (found-items.html, lost-items.html). Reads which type this page is for
 * from <body data-item-type="found|lost">,
 */
class ItemListPage {
    constructor() {
        this.itemType = document.body.dataset.itemType;
        this.grid = Utils.qs('#item-grid');
        this.countEl = Utils.qs('#results-count');
        this.searchForm = Utils.qs('#search-form');
        this.searchInput = Utils.qs('#search-input');
        this.mobileForm = Utils.qs('#search-form-mobile');
        this.mobileInput = this.mobileForm?.querySelector('input');
    }

    init() {
        // Public page — no auth required to browse.
        this.searchForm?.addEventListener('submit', (e) => this.#handleSearch(e, this.searchInput));
        this.mobileForm?.addEventListener('submit', (e) => this.#handleSearch(e, this.mobileInput));

        // Support arriving here with ?q= (e.g. from the dashboard search bar).
        const initialQuery = (Utils.getParam('q') || '').trim();
        if (this.searchInput) this.searchInput.value = initialQuery;
        if (this.mobileInput) this.mobileInput.value = initialQuery;
        this.load(initialQuery);
    }

    load(query = '') {
        this.grid.innerHTML = '';
        this.countEl.textContent = 'Loading\u2026';
        this.fetchItems(query)
            .then((items) => {
                const returnedCount = items.filter((item) => item.isReturned).length;
                this.countEl.textContent = this.countLabel(items.length, returnedCount);
                if (items.length === 0) {
                    CardRenderer.renderEmptyState(this.grid, this.emptyCopy());
                    return;
                }
                items.forEach((item) => this.grid.appendChild(CardRenderer.renderItemCard(item)));
            })
            .catch((err) => {
                console.error(err);
                this.countEl.textContent = '';
                CardRenderer.renderEmptyState(this.grid, {
                    title: 'Something went wrong',
                    body: 'Failed to load items. Please try again later.',
                });
            });
    }


    /** Fetch all items and return only ones matching this page's type and the search query. */
    async fetchItems(query) {
        const rawItems = await Api.getItems();
        const items = rawItems.map((data) => new Item(data));
        const words = ItemListPage.searchWords(query);
        const filtered = items.filter((item) => {
            const matchesType = item.type === this.itemType;
            return matchesType && ItemListPage.matchesWords(item, words);
        });
        // Active items first (most recent first), then returned items (most recent first).
        return filtered.sort(Item.compareForDisplay);
    }

    /** Lowercases text and drops quotes, so "Levi's", "Levi’s" and "levis" all compare equal. */
    static normalize(value) {
        return (value ?? '').toLowerCase().replace(/['"`\u2018\u2019\u201C\u201D]/g, '');
    }

    /** Splits a search into words, without punctuation around them. */
    static searchWords(query) {
        return ItemListPage.normalize(query)
            .split(/\s+/)
            .map((word) => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''))
            .filter(Boolean);
    }

    /** Whether every search word appears somewhere in the item, in any field and any order. */
    static matchesWords(item, words) {
        const mainFields = [item.title, item.location, item.category, item.brand]
            .map(ItemListPage.normalize);
        // Looser text, so a word must start here: "red" finds "red scarf" but not "covered".
        const detailFields = [...(item.colors ?? []), item.description]
            .map(ItemListPage.normalize);

        return words.every((word) =>
            mainFields.some((text) => text.includes(word))
            || detailFields.some((text) => ItemListPage.hasWordStart(text, word)));
    }

    /** Whether a word in the text starts with the given letters. */
    static hasWordStart(text, start) {
        let index = text.indexOf(start);
        while (index !== -1) {
            if (index === 0 || !/[\p{L}\p{N}]/u.test(text[index - 1])) return true;
            index = text.indexOf(start, index + 1);
        }
        return false;
    }

    countLabel(count, returnedCount = 0) {
        const base = `${count} item${count === 1 ? '' : 's'}`;
        return returnedCount > 0 ? `${base} (${returnedCount} returned)` : base;
    }

    emptyCopy() {
        return { title: 'No items found', body: 'There are no items to show right now.' };
    }

    #handleSearch(e, sourceInput) {
        e.preventDefault();
        const query = sourceInput.value.trim();
        this.load(query);
        if (this.searchInput) this.searchInput.value = query;
        if (this.mobileInput) this.mobileInput.value = query;
    }

}

document.addEventListener('DOMContentLoaded', () => new ItemListPage().init());
