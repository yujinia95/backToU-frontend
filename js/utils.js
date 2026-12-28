/**
 * Contains small helper functions that are used throughout the application.
 * These functions handle things like validation, DOM selection,
 * formatting, alerts, and authentication checks.
 */
class Utils {

  // BackToU serves Vancouver, so times are always shown in its time zone,
  // wherever the server or the visitor is.
  static TIME_ZONE = 'America/Vancouver';

  /**
   * The pages a user may be sent back to after logging in: a plain page of
   * this site, such as "create-item.html?id=3". Anything else, such as a full
   * web address, does not belong to us and is never used as a return page.
   */
  static RETURN_PAGE_PATTERN = /^[\w-]+\.html(\?.*)?$/;

  /**
   * Converts text into safe HTML.
   * Special HTML characters are escaped so they are displayed as text
   * instead of being treated as HTML.
   */
  static escapeHtml(value) {
    const div = document.createElement('div');
    div.textContent = value ?? '';
    return div.innerHTML;
  }

  /**
   * Checks whether a value looks like a valid email address.
   */
  static isValidEmail(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  }

  /**
   * Checks whether a password is at least 8 characters long.
   */
  static isValidPassword(value) {
    return typeof value === 'string' && value.length >= 8;
  }

  /**
   * Checks whether a string contains some text.
   * Spaces alone are not considered valid input.
   */
  static isNonEmpty(value) {
    return typeof value === 'string' && value.trim().length > 0;
  }

  /**
   * Finds the first HTML element that matches a CSS selector.
   */
  static qs(selector, scope = document) {
    return scope.querySelector(selector);
  }

  /**
   * Finds all HTML elements that match a CSS selector.
   * Returns them as a regular array.
   */
  static qsa(selector, scope = document) {
    return Array.from(scope.querySelectorAll(selector));
  }

  /**
   * Gets the calendar day of a moment in Vancouver, as "YYYY-MM-DD".
   */
  static vancouverDay(date) {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: Utils.TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
    }).formatToParts(date);
    const get = (type) => parts.find((part) => part.type === type).value;
    return `${get('year')}-${get('month')}-${get('day')}`;
  }

  /**
   * Today's date in Vancouver, as "YYYY-MM-DD".
   */
  static today() {
    return Utils.vancouverDay(new Date());
  }

  /**
   * Counts the days from one "YYYY-MM-DD" day to another.
   */
  static daysBetween(startDay, endDay) {
    return Math.round((Date.parse(endDay) - Date.parse(startDay)) / 86400000);
  }

  /**
   * Converts an ISO date string into a readable date in Vancouver time.
   *
   * Example:
   * "2026-09-08T10:30:00Z" → "Sep 8, 2026"
   */
  static formatDate(isoString) {
    if (!isoString) return '';
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return isoString;
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric', timeZone: Utils.TIME_ZONE });
  }

  /**
   * Converts an ISO date string into a relative description,
   * based on calendar-day difference from today in Vancouver.
   *
   * Examples: "Today", "Yesterday", "3 days ago"
   */
  static formatRelativeTime(isoString) {
    if (!isoString) return '';
    const then = new Date(isoString);
    if (Number.isNaN(then.getTime())) return '';
    const diffDays = Utils.daysBetween(Utils.vancouverDay(then), Utils.today());
    if (diffDays <= 0) return 'Today';
    if (diffDays === 1) return 'Yesterday';
    return `${diffDays} days ago`;
  }

  /**
   * Gets a value from the URL query parameters.
   *
   * Example:
   * page.html?id=123 → getParam('id') returns "123"
   */
  static getParam(name) {
    return new URLSearchParams(window.location.search).get(name);
  }

  /**
   * Displays an alert message on the page.
   *
   * @param {HTMLElement} el - The alert element.
   * @param {string} message - The message to display.
   * @param {string} kind - The type of alert, such as "error" or "success".
   */
  static showAlert(el, message, kind = 'error') {
    if (!el) return;
    el.textContent = message;
    el.className = `alert alert-${kind} is-visible`;
  }

  /**
   * Hides an alert message.
   */
  static hideAlert(el) {
    if (!el) return;
    el.classList.remove('is-visible');
  }

  /**
   * Makes sure the user is logged in with a token that has not expired.
   * If not, clears the saved login and sends them to the login page, with
   * the current page in "next" so they come back here after logging in.
   * Returns true when the user is logged in, so callers can stop with
   * `if (!Utils.requireAuth()) return;`.
   */
  static requireAuth() {
    if (Auth.isLoggedIn()) return true;

    Auth.clearSession();
    window.location.href = Utils.loginUrl();
    return false;
  }

  /**
   * The link to the login page, carrying the page being viewed in "next" so
   * the user returns to it after logging in. Every way into the login page
   * uses this, so the return page does not depend on the route taken.
   * The login and signup pages get a plain link: there is nothing to return to.
   */
  static loginUrl() {
    const page = window.location.pathname.split('/').pop() + window.location.search;
    if (!Utils.RETURN_PAGE_PATTERN.test(page)) return 'login.html';
    if (/^(login|signup)\.html/.test(page)) return 'login.html';
    return `login.html?next=${encodeURIComponent(page)}`;
  }
}
