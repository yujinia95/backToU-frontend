class Auth {
    /**
     * Gets the currently logged-in user from local storage.
     * Returns null when no user is logged in.
     */
    static getCurrentUser() {
        const storedUser = localStorage.getItem("currentUser");

        if (!storedUser) {
            return null;
        }

        return JSON.parse(storedUser);
    }

    /**
     * Gets the access token used for authenticated API requests.
     */
    static getToken() {
        return localStorage.getItem("access_token");
    }

    /**
   * Reads the payload of a JWT without verifying it.
   * Returns null when the token cannot be read.
   */
    static #getTokenPayload(token) {
        try {
            const base64 = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
            return JSON.parse(atob(base64));
        } catch {
            return null;
        }
    }

    /**
     * Whether a user is saved and the access token has not expired yet.
     * This only helps the UI decide early. The server still checks the token.
     */
    static isLoggedIn() {
        const token = Auth.getToken();
        if (!token || !Auth.getCurrentUser()) return false;

        const payload = Auth.#getTokenPayload(token);
        if (!payload || !payload.exp) return false;

        return payload.exp * 1000 > Date.now();;
    }

    /**
     * Gets the current user only while their login is still valid.
     * Use this to decide what a page shows. Returns null once the token expires.
     */
    static getActiveUser() {
        return Auth.isLoggedIn() ? Auth.getCurrentUser() : null;
    }

    /**    
    ** Removes the saved token and user without leaving the page.
    */
    static clearSession() {
        localStorage.removeItem("access_token");
        localStorage.removeItem("currentUser");
    }


    /**
     * Logs out the current user and returns to the login page.
     */
    static logout() {
        Auth.clearSession();
        window.location.href = "login.html";
    }
}
