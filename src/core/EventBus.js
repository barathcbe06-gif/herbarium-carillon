/**
 * Lightweight decoupled event bus for engine, asset, viewport, and UI lifecycle events.
 */
export class EventBus {
  constructor() {
    /** @type {Map<string, Set<Function>>} */
    this.listeners = new Map();
  }

  /**
   * Subscribe a handler to an event channel.
   * @param {string} eventName
   * @param {Function} handler
   * @returns {() => void} Unsubscribe callback
   */
  on(eventName, handler) {
    if (typeof handler !== 'function') {
      throw new TypeError(`Event handler for "${eventName}" must be a function.`);
    }
    if (!this.listeners.has(eventName)) {
      this.listeners.set(eventName, new Set());
    }
    this.listeners.get(eventName).add(handler);
    return () => this.off(eventName, handler);
  }

  /**
   * Subscribe a handler that automatically unsubscribes after its first invocation.
   * @param {string} eventName
   * @param {Function} handler
   * @returns {() => void} Unsubscribe callback
   */
  once(eventName, handler) {
    const unsubscribe = this.on(eventName, (payload) => {
      unsubscribe();
      handler(payload);
    });
    return unsubscribe;
  }

  /**
   * Remove a specific handler from an event channel.
   * @param {string} eventName
   * @param {Function} handler
   */
  off(eventName, handler) {
    const channel = this.listeners.get(eventName);
    if (!channel) return;
    channel.delete(handler);
    if (channel.size === 0) {
      this.listeners.delete(eventName);
    }
  }

  /**
   * Emit an event synchronously to all registered subscribers.
   * @param {string} eventName
   * @param {*} [payload]
   */
  emit(eventName, payload) {
    const channel = this.listeners.get(eventName);
    if (!channel) return;
    for (const handler of [...channel]) {
      handler(payload);
    }
  }

  /**
   * Remove all listeners across all event channels.
   */
  clear() {
    this.listeners.clear();
  }
}

