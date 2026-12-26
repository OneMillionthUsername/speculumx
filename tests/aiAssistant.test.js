/** @jest-environment jsdom */
import fs from 'fs';
import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';
import { createAssistant, insertHtml, readPost, renderMessage } from '../public/assets/js/ai-assistant/ai-assistant.js';

let content;
let selected;
const editor = {
  initialized: true,
  getContent: () => content,
  setContent: (html) => { content = html; },
  insertContent: jest.fn(),
  on: jest.fn(),
  undoManager: { add: jest.fn(), transact: jest.fn() },
  selection: { getContent: () => selected, getBookmark: () => 'mark', moveToBookmark: jest.fn(), collapse: jest.fn() },
};
const answer = data => ({ ok: true, status: 200, json: async () => ({ answer: '', titles: [], tags: [], html: '', place: 'cursor', ...data }) });
const sent = call => JSON.parse(global.fetch.mock.calls[call][1].body);
const buttons = () => [...document.querySelectorAll('.ai-proposal button')];

beforeEach(() => {
  jest.clearAllMocks();
  editor.undoManager.transact.mockImplementation(change => change());
  content = '<p>Alt</p>';
  selected = '';
  document.body.innerHTML = '<input id="title" value="Alter Titel"><input id="tags"><textarea id="content"></textarea>';
  global.tinymce = { get: () => editor };
  window.DOMPurify = { sanitize: html => html.replace(/<script.*?<\/script>/g, '') };
  global.fetch = jest.fn();
});
afterEach(() => {
  delete global.tinymce;
  delete window.DOMPurify;
});

it('is the only AI button of the editor, and the setup is gone', () => {
  const view = fs.readFileSync('views/createPost.ejs', 'utf8');
  expect(view.match(/class="[^"]*ai-btn/g)).toHaveLength(1);
  expect(view).toContain('data-action="open-ai-assistant"');
  expect(view).not.toMatch(/AI Setup|showApiKeySetup/);
});

describe('the window', () => {
  it('sends the post with the request and changes nothing until a proposal is taken over', async () => {
    global.fetch.mockResolvedValue(answer({ answer: 'Bitte.', titles: ['Neu', 'Neuer'], tags: ['Ethik', 'Stoa'] }));
    const { ask } = createAssistant();
    await ask('Titel und Tags');
    expect(sent(0)).toMatchObject({ title: 'Alter Titel', html: '<p>Alt</p>', selection: '', messages: [{ role: 'user', text: 'Titel und Tags' }] });
    expect(document.getElementById('title').value).toBe('Alter Titel');
    buttons()[1].click();
    buttons()[2].click();
    expect(document.getElementById('title').value).toBe('Neuer');
    expect(document.getElementById('tags').value).toBe('Ethik, Stoa');
    expect(document.querySelectorAll('.ai-proposal-note')[1].textContent).toContain('Vorher: Alter Titel');
  });

  it('remembers its proposals for the next request', async () => {
    global.fetch.mockResolvedValue(answer({ answer: 'Hier.', html: '<p>Schluss</p>', place: 'end' }));
    const { ask } = createAssistant();
    await ask('Schluss bitte');
    await ask('kürzer');
    expect(sent(1).messages.map(m => m.role)).toEqual(['user', 'ai', 'user']);
    expect(sent(1).messages[1].text).toContain('<p>Schluss</p>');
  });

  it('can be minimized without losing the request, and opens again with the button of the editor', () => {
    const { root, open } = createAssistant();
    open();
    const input = root.querySelector('textarea');
    input.value = 'Mach das';
    root.querySelector('.ai-panel-minimize').click();
    expect(root.classList.contains('is-minimized')).toBe(true);
    selected = '<b>Alt</b>';
    editor.on.mock.calls[0][1]();
    expect(root.querySelector('.ai-target').textContent).toBe('Markiert: Alt');
    open();
    expect(root.classList.contains('is-minimized')).toBe(false);
    expect([input.value, document.activeElement]).toEqual(['Mach das', input]);
  });

  it('gives a request back that failed', async () => {
    global.fetch.mockResolvedValue({ ok: false, status: 503, json: async () => ({ error: 'Gerade nicht.' }) });
    const { ask, root } = createAssistant();
    await ask('Hilf mir');
    expect(root.querySelector('.is-error').textContent).toContain('Gerade nicht.');
    expect(root.querySelector('textarea').value).toBe('Hilf mir');
  });
});

describe('insertHtml', () => {
  it('knows all places and makes each change one step to undo', () => {
    insertHtml('<p>A</p>', 'start', readPost());
    insertHtml('<p>Z</p>', 'end', readPost());
    expect(content).toBe('<p>A</p><p>Alt</p><p>Z</p>');
    insertHtml('<p>Neu</p>', 'replace', readPost());
    expect(content).toBe('<p>Neu</p>');
    expect(editor.undoManager.transact).toHaveBeenCalledTimes(3);
  });

  it('replaces only the marked passage, where it was at the time of the request', () => {
    selected = 'Alt';
    const post = readPost();
    selected = '';
    expect(insertHtml('Neu', 'replace', post)).toBe(true);
    expect(editor.selection.moveToBookmark).toHaveBeenCalledWith('mark');
    expect(editor.insertContent).toHaveBeenCalledWith('Neu');
    expect(content).toBe('<p>Alt</p>');
  });

  it('does not overwrite what was written since the request', () => {
    const post = readPost();
    content = '<p>Alt und mehr</p>';
    const message = renderMessage({ role: 'ai', text: '', html: '<p>Neu</p>', place: 'replace' }, post);
    message.querySelector('button').click();
    expect(content).toBe('<p>Alt und mehr</p>');
    expect(message.textContent).toContain('inzwischen geändert');
  });
});

describe('renderMessage', () => {
  it('shows answers as text and proposals sanitized', () => {
    const message = renderMessage({ role: 'ai', text: '<b>x</b>', html: '<p>ok</p><script>1</script>' }, readPost());
    expect(message.querySelector('b')).toBeNull();
    expect(message.querySelector('script')).toBeNull();
    delete window.DOMPurify;
    expect(renderMessage({ role: 'ai', html: '<img src=x>' }, readPost()).querySelector('img')).toBeNull();
  });

  it('warns when the new text has lost an image', () => {
    content = '<p>Alt</p><img src="/a.webp">';
    const warning = html => renderMessage({ role: 'ai', html, place: 'replace' }, readPost()).querySelector('.is-warning');
    expect(warning('<p>Neu</p>').textContent).toContain('fehlen');
    expect(warning('<p>Neu</p><img src="/a.webp">')).toBeNull();
  });
});
