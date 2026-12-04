/**
 * Lightweight DOM helpers for safe element lookup and text updates.
 */

/**
 * Query a required DOM element or throw a descriptive error at startup.
 * @param {string} selector
 * @param {ParentNode} [root=document]
 * @returns {Element}
 */
export function requireElement(selector, root = document) {
  const el = root.querySelector(selector);
  if (!el) {
    throw new Error(`Required DOM element not found: "${selector}"`);
  }
  return el;
}

/**
 * Safely update textContent if the element exists.
 * @param {string} selector
 * @param {string} text
 * @param {ParentNode} [root=document]
 */
export function setText(selector, text, root = document) {
  const el = root.querySelector(selector);
  if (el) {
    el.textContent = text;
  }
}

