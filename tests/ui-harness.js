'use strict';

const path = require('node:path');
const { JSDOM } = require('jsdom');

async function createUi() {
  const dom = await JSDOM.fromFile(path.resolve(__dirname, '..', 'index.html'), {
    resources: 'usable',
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    beforeParse(window) {
      window.URL.createObjectURL = () => 'blob:local-test';
      window.URL.revokeObjectURL = () => undefined;
      if (window.HTMLDialogElement) {
        window.HTMLDialogElement.prototype.showModal = function showModal() { this.setAttribute('open', ''); };
        window.HTMLDialogElement.prototype.close = function close() { this.removeAttribute('open'); this.dispatchEvent(new window.Event('close')); };
      }
      window.HTMLElement.prototype.setPointerCapture = function setPointerCapture() {};
      window.HTMLElement.prototype.releasePointerCapture = function releasePointerCapture() {};
    }
  });
  await new Promise((resolve) => {
    if (dom.window.document.readyState === 'complete') resolve();
    else dom.window.addEventListener('load', resolve, { once: true });
  });
  await new Promise((resolve) => setTimeout(resolve, 20));
  if (!dom.window.SE || !dom.window.SE.App || !dom.window.SE.App.storage) throw new Error('Application did not initialize in jsdom.');
  return dom;
}

function setControl(window, name, value) {
  const dialog = window.document.getElementById('app-dialog');
  const selector = `[name="${name}"]`;
  const control = (dialog && dialog.open && dialog.querySelector(selector)) || window.document.querySelector(selector);
  if (!control) throw new Error(`Control ${name} not found.`);
  if (control.type === 'checkbox') control.checked = Boolean(value);
  else if (control.multiple) Array.from(control.options).forEach((option) => { option.selected = Array.isArray(value) ? value.includes(option.value) : option.value === value; });
  else control.value = value;
}

async function submit(window, selector) {
  const form = window.document.querySelector(selector);
  if (!form) throw new Error(`Form ${selector} not found.`);
  form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
  await new Promise((resolve) => setTimeout(resolve, 30));
}

async function click(window, selector) {
  const element = window.document.querySelector(selector);
  if (!element) throw new Error(`Element ${selector} not found.`);
  element.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true }));
  await new Promise((resolve) => setTimeout(resolve, 20));
}

async function waitFor(window, predicate, timeoutMs) {
  const timeout = timeoutMs || 2000;
  const started = Date.now();
  while (!predicate()) {
    if (Date.now() - started > timeout) throw new Error('Timed out waiting for the UI condition.');
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

async function rightClick(window, selector) {
  const element = window.document.querySelector(selector);
  if (!element) throw new Error(`Element ${selector} not found.`);
  element.dispatchEvent(new window.MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 20, clientY: 20 }));
  await new Promise((resolve) => setTimeout(resolve, 20));
}

async function dragAndDrop(window, sourceSelector, targetSelector) {
  const source = window.document.querySelector(sourceSelector);
  const target = window.document.querySelector(targetSelector);
  if (!source || !target) throw new Error('Drag source or target not found.');
  const dataTransfer = { effectAllowed: '', dropEffect: '', setData() {} };
  const fire = (element, type) => {
    const event = new window.Event(type, { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'dataTransfer', { value: dataTransfer });
    element.dispatchEvent(event);
  };
  fire(source, 'dragstart');
  fire(target, 'dragover');
  fire(target, 'drop');
  await new Promise((resolve) => setTimeout(resolve, 30));
}

module.exports = { createUi, setControl, submit, click, rightClick, dragAndDrop, waitFor };
