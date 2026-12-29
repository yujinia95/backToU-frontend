class Api {
    static BASE_URL = ["localhost", "127.0.0.1"].includes(window.location.hostname)
        ? "http://localhost:8000/api/v1"
        : `${window.location.origin}/api/v1`;

    /**
     * Send an HTTP request to the API and return the parsed JSON.
     * Returns null for 204 responses.
     * Adds the token for requests marked authRequired.
     * On a 401 response, clears the session and redirects to login with the current page as next.
     * Throws an Error with the server's message and status when the response fails.
     */
    static async request(path, options = {}) {
        const { authRequired = false, ...fetchOptions } = options;
        const headers = new Headers(fetchOptions.headers);

        if (authRequired) {
            const token = Auth.getToken();

            if (token) {
                headers.set("Authorization", `Bearer ${token}`);
            }
        }

        const response = await fetch(`${this.BASE_URL}${path}`, {
            ...fetchOptions,
            headers,
        });

        if (authRequired && response.status === 401) {
            Auth.clearSession();
            Utils.requireAuth();
            throw new Error("Please log in to continue.");
        }

        if (!response.ok) {
            const errorData = await response.json();
            const message = Array.isArray(errorData.detail)
                ? errorData.detail.map((e) => e.msg).join(", ")
                : errorData.detail || "Request failed";
            const error = new Error(message);
            error.status = response.status;
            throw error;
        }

        // 204: No content
        if (response.status === 204) {
            return null;
        }

        return response.json();
    }

    static async signup(data) {
        return this.request("/auth/signup", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(data),
        });
    }

    static async login(data) {
        return this.request("/auth/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(data),
        });
    }

    static async createItem(data) {
        return this.request("/items", {
            authRequired: true,
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(data),
        });
    }

    static async getItems() {
        return this.request("/items");
    }

    static async getItem(id) {
        return this.request(`/items/${id}`);
    }

    static async uploadItemPhoto(id, file) {
        const form = new FormData();
        form.append("photo", file);
        return this.request(`/items/${id}/photo`, {
            authRequired: true,
            method: "PUT",
            body: form,
        });
    }

    static async patchItem(id, data) {
        return this.request(`/items/${id}`, {
            authRequired: true,
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(data),
        });
    }

    static async deleteItem(id) {
        return this.request(`/items/${id}`, {
            authRequired: true,
            method: "DELETE",
        });
    }

    static async getMatches() {
        return this.request("/users/matches", {
            authRequired: true,
        });
    }

    static async createConversation(itemId) {
        return this.request("/conversations", {
            authRequired: true,
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ "item_id": itemId }),
        });
    }

    static async getConversations() {
        return this.request("/conversations", {
            authRequired: true,
        });
    }

    static async markConversationAsRead(id) {
        return this.request(`/conversations/${id}/read`, {
            authRequired: true,
            method: "POST",
        });
    }

    static async getConversation(id) {
        return this.request(`/conversations/${id}`, { authRequired: true });
    }

    static async getMessages(id) {
        return this.request(`/conversations/${id}/messages`, { authRequired: true });
    }

    /** WebSocket address for a conversation. Browsers cannot set headers here. */
    static chatSocketUrl(id) {
        const server = this.BASE_URL.replace(/^http/, "ws").replace("/api/v1", "");
        const token = encodeURIComponent(Auth.getToken());
        return `${server}/ws/conversations/${id}?token=${token}`;
    }
}
