class Login {
    static init() {
        const form = Utils.qs("#login-form");
        form.addEventListener("submit", Login.handleSubmit);
        Login.showSignupSuccess();
    }

    /**
   * Gets the page to open after logging in.
   * Only a plain page of this site (for example "create-item.html?id=3")
   * is allowed. Anything else, such as a full web address, goes to main.html.
   */
    static getNextPage() {
        const next = Utils.getParam("next");
        if (next && /^[\w-]+\.html(\?.*)?$/.test(next)) return next;
        return "main.html";
    }

    /**
     * Shows a confirmation message when arriving from a successful signup.
     * Removes the query parameter so a page refresh doesn't show it again.
     */
    static showSignupSuccess() {
        if (Utils.getParam("signup") !== "success") return;

        const alertEl = Utils.qs("[data-form-alert]");
        Utils.showAlert(alertEl, "Account created! Please log in.", "success");
        history.replaceState(null, "", window.location.pathname);
    }

    static async handleSubmit(event) {
        event.preventDefault();

        const submitButton = event.target.querySelector('button[type="submit"]');
        if (submitButton.disabled) return;
        submitButton.disabled = true;

        const email = Utils.qs("#email").value;
        const password = Utils.qs("#password").value;
        const alertEl = Utils.qs("[data-form-alert]");

        Utils.hideAlert(alertEl);

        if (!Utils.isValidEmail(email)) {
            Utils.showAlert(alertEl, "Enter a valid email address.");
            submitButton.disabled = false;
            return;
        }

        if (!Utils.isValidPassword(password)) {
            Utils.showAlert(alertEl, "Password must be at least 8 characters.");
            submitButton.disabled = false;
            return;
        }

        try {
            const { access_token, user } = await Api.login({ email, password });
            localStorage.setItem("access_token", access_token);
            localStorage.setItem("currentUser", JSON.stringify(user));
            window.location.href = Login.getNextPage();
        } catch (error) {
            const message =
                error instanceof TypeError
                    ? "Unable to connect to the server. Please try again later."
                    : error.message;
            Utils.showAlert(alertEl, message);
            submitButton.disabled = false;
        }
    }
}

Login.init();
