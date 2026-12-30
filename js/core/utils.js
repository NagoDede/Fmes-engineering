(function (global) {
  'use strict';
  const SE = global.SE = global.SE || {};

  function uid(prefix) {
    const value = global.crypto && typeof global.crypto.randomUUID === 'function'
      ? global.crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
    return `${prefix || 'key'}_${value}`;
  }

  function clone(value) {
    if (value === undefined) return undefined;
    if (typeof global.structuredClone === 'function') return global.structuredClone(value);
    return JSON.parse(JSON.stringify(value));
  }

  function escapeHtml(value) {
    return String(value === null || value === undefined ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function parseLambda(value) {
    if (typeof value === 'number') {
      if (!Number.isFinite(value) || value < 0) throw new Error('Lambda must be a finite, non-negative number.');
      return value;
    }
    const text = String(value === null || value === undefined ? '' : value).trim();
    if (!/^[+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(text)) {
      throw new Error(`Invalid Lambda value: ${text || '(empty)'}. Use a number such as 1.0E-6.`);
    }
    const parsed = Number(text);
    if (!Number.isFinite(parsed) || parsed < 0) throw new Error('Lambda must be a finite, non-negative number.');
    return parsed;
  }

  function formatLambda(value) {
    if (value === null || value === undefined || value === '') return '';
    const number = typeof value === 'number' ? value : parseLambda(value);
    if (number === 0) return '0';
    return number.toExponential(6)
      .replace(/\.0+e/, 'e')
      .replace(/(\.\d*?[1-9])0+e/, '$1e')
      .toUpperCase();
  }

  function normaliseText(value) {
    return String(value === null || value === undefined ? '' : value).trim();
  }

  function compareIds(a, b) {
    return normaliseText(a).localeCompare(normaliseText(b), undefined, { numeric: true, sensitivity: 'base' });
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function safeFilename(value) {
    return normaliseText(value).replace(/[^a-z0-9._-]+/gi, '_').replace(/^_+|_+$/g, '') || 'Safety_Engineering';
  }

  function valuesEqual(a, b) {
    return JSON.stringify(a === undefined ? null : a) === JSON.stringify(b === undefined ? null : b);
  }

  SE.util = { uid, clone, escapeHtml, parseLambda, formatLambda, normaliseText, compareIds, downloadBlob, safeFilename, valuesEqual };
})(typeof window !== 'undefined' ? window : globalThis);
