(function (global) {
  'use strict';
  const SE = global.SE = global.SE || {};
  const listeners = new Map();

  function on(eventName, listener) {
    if (!listeners.has(eventName)) listeners.set(eventName, new Set());
    listeners.get(eventName).add(listener);
    return () => listeners.get(eventName).delete(listener);
  }

  function emit(eventName, detail) {
    const eventListeners = listeners.get(eventName);
    if (eventListeners) eventListeners.forEach((listener) => listener(detail));
  }

  SE.events = { on, emit };
})(typeof window !== 'undefined' ? window : globalThis);
