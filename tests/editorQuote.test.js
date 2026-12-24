/** @jest-environment jsdom */
import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import { setupCustomButtons } from '../public/assets/js/tinymce/modules/buttons.js';

let editor;
let button;
let dialog;
let selected;

const encode = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const submit = (data) => dialog.onSubmit({ getData: () => ({ ...dialog.initialData, ...data }), close: jest.fn() });
const body = () => document.body.innerHTML;

beforeEach(() => {
  document.body.innerHTML = '';
  selected = { text: '', html: '', node: document.body };
  editor = {
    ui: { registry: { addButton: (_name, spec) => { button = spec; } } },
    windowManager: { open: (spec) => { dialog = spec; } },
    undoManager: { transact: (change) => change() },
    nodeChanged: jest.fn(),
    insertContent: (html) => document.body.insertAdjacentHTML('beforeend', html),
    selection: {
      getContent: (options) => (options?.format === 'text' ? selected.text : selected.html),
      getNode: () => selected.node,
      setCursorLocation: jest.fn(),
    },
    dom: {
      encode,
      uniqueId: () => 'mce_1',
      get: (id) => document.getElementById(id),
      getParent: (node, selector) => node.closest(selector),
      select: (selector, root) => [...root.querySelectorAll(selector)],
      remove: (node) => node.remove(),
      hasClass: (node, name) => node.classList.contains(name),
      create: (name, _attrs, html) => Object.assign(document.createElement(name), { innerHTML: html }),
      insertAfter: (node, reference) => reference.after(node),
    },
  };
  setupCustomButtons(editor);
});

describe('"Zitat mit Quelle" button of the editor', () => {
  it('keeps special characters and line breaks as typed', () => {
    button.onAction();
    submit({ quote: 'a<b & „c“ &quot;\nzweite Zeile\n\nAbsatz', source: 'Müller & <Sohn>' });
    const quote = document.querySelector('blockquote');
    expect([...quote.querySelectorAll('p')].map(p => p.innerHTML)).toEqual(['a&lt;b &amp; „c“ &amp;quot;<br>zweite Zeile', 'Absatz']);
    expect(quote.querySelector('footer cite').textContent).toBe('— Müller & <Sohn>');
    expect(quote.hasAttribute('id')).toBe(false);
  });

  it('continues behind the quote, not in the source', () => {
    button.onAction();
    submit({ quote: 'Text', source: 'Kant' });
    const next = document.querySelector('blockquote').nextElementSibling;
    expect(next.tagName).toBe('P');
    expect(editor.selection.setCursorLocation).toHaveBeenCalledWith(next, 0);
  });

  it('takes over the selected text with its formatting unless it was changed', () => {
    Object.assign(selected, { text: 'Hallo Welt', html: 'Hallo <em>Welt</em>' });
    button.onAction();
    expect(dialog.initialData.quote).toBe('Hallo Welt');
    submit({});
    expect(body()).toContain('<blockquote><p>Hallo <em>Welt</em></p></blockquote>');
    submit({ quote: 'Hallo du' });
    expect(body()).toContain('<blockquote><p>Hallo du</p></blockquote>');
  });

  it('inserts nothing without a text', () => {
    button.onAction();
    submit({ quote: '  ', source: 'Kant' });
    expect(body()).toBe('');
  });

  it('adds, changes and removes the source of an existing quote', () => {
    document.body.innerHTML = '<blockquote><p>Alt</p></blockquote>';
    selected.node = document.querySelector('p');
    button.onAction();
    submit({ source: 'Hegel & Söhne' });
    expect(body()).toBe('<blockquote><p>Alt</p><footer><cite>— Hegel &amp; Söhne</cite></footer></blockquote>');
    button.onAction();
    expect(dialog.initialData.source).toBe('Hegel & Söhne');
    submit({ source: '' });
    expect(body()).toBe('<blockquote><p>Alt</p></blockquote>');
  });
});
