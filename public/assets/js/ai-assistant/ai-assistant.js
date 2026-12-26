// The AI assistant of the post editor: one button, a small window, and the author writes what is needed.
// The answer can bring proposals for title, tags and text (services/editorAssistantService.js); each gets into the
// form only by its button. The conversation lives in this page only and ends with it.

import { makeApiRequest } from '../api.js';
import { closeFloatingMenu, escapeHtml } from '../common.js';
import { registerAction } from '../actions/actionRegistry.js';
import { followKeyboard } from '../ui/followKeyboard.js';

const MAX_REQUEST_LENGTH = 4000; // services/editorAssistantService.js
const MAX_MESSAGES = 9;
const MAX_REMEMBERED = 20_000; // routes/aiRoutes.js

const GREETING = 'Was brauchst du? Zum Beispiel „Korrigiere die Rechtschreibung“, „Schlag mir drei Titel vor“ oder „Schreib einen Schlussabsatz“. Markierst du eine Stelle im Text, geht es nur um sie.';

// What gets lost most easily when a model writes a text again
const KEEPSAKES = 'img, video, audio, table, pre, a[href]';

// The model's answer is untrusted. DOMPurify is loaded by views/layout.ejs from this server.
function sanitizeAiHtml(html) {
  const DOMPurify = window.DOMPurify;
  // Without DOMPurify the text is kept, but as plain text
  if (!DOMPurify) return escapeHtml(html);
  return DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'form', 'input', 'button', 'textarea', 'select', 'option', 'meta', 'link'],
    ADD_ATTR: ['style', 'class', 'id', 'align'],
    ALLOW_DATA_ATTR: false,
  });
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

// Before it is initialized TinyMCE throws at every question about its content
const getEditor = () => {
  const editor = globalThis.tinymce?.get?.('content');
  return editor?.initialized ? editor : null;
};
const field = id => document.getElementById(id);

const plainText = html => new DOMParser().parseFromString(html, 'text/html').body.textContent.replace(/\s+/g, ' ').trim();
const countKeepsakes = html => new DOMParser().parseFromString(html, 'text/html').querySelectorAll(KEEPSAKES).length;

/** The post as it is now. Without TinyMCE the plain text field (its fallback) counts. */
export function readPost() {
  const editor = getEditor();
  const selection = editor ? editor.selection.getContent({ format: 'html' }) : '';
  return {
    title: field('title')?.value || '',
    tags: field('tags')?.value || '',
    html: editor ? editor.getContent() : field('content')?.value || '',
    // Marked blanks are no passage
    selection: plainText(selection) || countKeepsakes(selection) ? selection : '',
    bookmark: editor ? editor.selection.getBookmark(2, true) : null,
  };
}

/**
 * Puts the proposed text into the editor as one step that can be undone.
 * @param {string} html - Sanitized.
 * @param {'replace'|'start'|'end'|'cursor'} place
 * @param {Object} post - readPost() at the time of the request.
 * @returns {boolean} False when the post has changed since, so that the text to be replaced is no longer the same.
 */
export function insertHtml(html, place, post) {
  const editor = getEditor();
  if (!editor) {
    const area = field('content');
    if (place === 'replace' && area.value !== post.html) return false;
    area.value = place === 'replace' ? html : place === 'start' ? html + area.value : area.value + html;
    return true;
  }
  const current = editor.getContent();
  const unchanged = current === post.html;
  if (place === 'replace' && !unchanged) return false;
  // A post that was only loaded has no undo step yet; without this, undoing would empty the editor
  editor.undoManager.add();
  editor.undoManager.transact(() => {
    if (place === 'start') editor.setContent(html + current);
    else if (place === 'end') editor.setContent(current + html);
    else if (place === 'replace' && !post.selection) editor.setContent(html);
    else {
      if (unchanged) editor.selection.moveToBookmark(post.bookmark);
      if (place === 'cursor') editor.selection.collapse(false);
      editor.insertContent(html);
    }
  });
  return true;
}

function placeLabel(place, post) {
  if (place === 'start') return 'Am Anfang einfügen';
  if (place === 'end') return 'Am Ende einfügen';
  if (place === 'cursor') return post.selection ? 'Nach der Markierung einfügen' : 'An der Schreibmarke einfügen';
  if (post.selection) return 'Markierung ersetzen';
  return post.html ? 'Ganzen Beitrag ersetzen' : 'In den Beitrag einfügen';
}

function refreshPreview() {
  document.dispatchEvent(new CustomEvent('ai-assistant:refresh-preview'));
}

/** @param {() => string} takeOver - Does it and says what happened; an empty text means that it was not possible. */
function proposal(content, label, takeOver) {
  const box = element('div', 'ai-proposal');
  const button = element('button', 'btn btn-sm btn-outline-primary', label);
  button.type = 'button';
  const note = element('p', 'ai-proposal-note');
  note.setAttribute('role', 'status');
  button.addEventListener('click', () => {
    const done = takeOver();
    note.classList.toggle('is-warning', !done);
    note.textContent = done || 'Der Beitrag wurde inzwischen geändert. Bitte frag noch einmal.';
    refreshPreview();
  });
  box.append(content, button, note);
  return box;
}

function fieldProposal(id, value, label) {
  return proposal(element('div', 'ai-proposal-text', value), label, () => {
    const input = field(id);
    const before = input.value.trim();
    input.value = value;
    return before && before !== value ? `Übernommen. Vorher: ${before}` : 'Übernommen.';
  });
}

function htmlProposal(rawHtml, place, post) {
  const html = sanitizeAiHtml(rawHtml);
  const text = element('div', 'ai-proposal-text');
  text.tabIndex = 0;
  text.innerHTML = html;
  const box = proposal(text, placeLabel(place, post), () => (insertHtml(html, place, post)
    ? 'Übernommen. Der Pfeil „Rückgängig“ im Editor nimmt es zurück.' : ''));
  if (place === 'replace' && countKeepsakes(html) < countKeepsakes(post.selection || post.html)) {
    text.after(element('p', 'ai-proposal-note is-warning', 'Achtung: Im Vorschlag fehlen Bilder, Links, Tabellen oder Codeblöcke, die jetzt im Text stehen.'));
  }
  return box;
}

/** One message of the conversation. Only sanitized HTML of a proposal is ever set as HTML. */
export function renderMessage({ role, text, error = false, titles = [], tags = [], html = '', place = 'cursor' }, post) {
  const message = element('div', `ai-message is-${error ? 'error' : role}`);
  message.append(element('span', 'sr-only', role === 'user' ? 'Du: ' : 'KI-Assistent: '));
  if (text) message.append(element('p', '', text));
  for (const title of titles) message.append(fieldProposal('title', title, 'Als Titel übernehmen'));
  if (tags.length) message.append(fieldProposal('tags', tags.join(', '), 'Tags übernehmen'));
  if (html) message.append(htmlProposal(html, place, post));
  return message;
}

// The model has to know its own proposals for a request like "a bit shorter"
function remember({ answer, titles, tags, html }) {
  return [
    answer,
    titles.length && `Vorgeschlagene Titel: ${titles.join(' | ')}`,
    tags.length && `Vorgeschlagene Tags: ${tags.join(', ')}`,
    html && `Vorgeschlagener Text: ${html}`,
  ].filter(Boolean).join('\n').slice(0, MAX_REMEMBERED);
}

function build() {
  const root = element('section', 'ai-panel');
  root.id = 'ai-panel';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-labelledby', 'ai-panel-title');
  root.innerHTML = `
    <div class="ai-panel-head">
      <h2 id="ai-panel-title">KI-Assistent</h2>
      <button type="button" class="ai-panel-minimize" aria-label="Minimieren" title="Minimieren">–</button>
      <button type="button" class="ai-panel-close" aria-label="KI-Assistent schließen" title="Schließen">×</button>
    </div>
    <div class="ai-log" role="log" tabindex="0" aria-label="Gespräch"></div>
    <p class="ai-target"></p>
    <form class="ai-form">
      <label class="sr-only" for="ai-request">Was brauchst du?</label>
      <textarea id="ai-request" rows="2" maxlength="${MAX_REQUEST_LENGTH}" placeholder="Schreib, was du brauchst" required></textarea>
      <button type="submit" class="btn btn-sm btn-primary">Senden</button>
    </form>
    <p class="ai-note">Deine Nachricht und der Beitrag gehen an Google Gemini.</p>`;
  return root;
}

export function createAssistant() {
  const root = build();
  const log = root.querySelector('.ai-log');
  const target = root.querySelector('.ai-target');
  const form = root.querySelector('form');
  const input = root.querySelector('textarea');
  const send = form.querySelector('button');
  const minimizer = root.querySelector('.ai-panel-minimize');
  const messages = [];
  let opener = null;
  let busy = false;
  let watched = null;

  // The newest message starts at the top of the visible part, so a long answer is read from its beginning
  const show = (node) => {
    log.append(node);
    log.scrollTop = node.offsetTop - log.offsetTop;
  };

  function showTarget() {
    const editor = getEditor();
    if (editor && editor !== watched) {
      watched = editor;
      editor.on('SelectionChange SetContent', () => {
        if (!root.hidden) showTarget();
      });
    }
    const { selection } = readPost();
    target.textContent = selection ? `Markiert: ${plainText(selection) || 'Bild oder Tabelle'}` : 'Es geht um den ganzen Beitrag.';
  }

  async function ask(request) {
    const text = request.trim();
    if (!text || busy) return;
    busy = true;
    send.disabled = true;
    showTarget();
    const post = readPost();
    messages.push({ role: 'user', text });
    show(renderMessage({ role: 'user', text }));
    const thinking = element('p', 'ai-thinking', 'Einen Moment …');
    log.append(thinking);

    const call = () => makeApiRequest('/api/ai/assist', {
      method: 'POST',
      body: JSON.stringify({ title: post.title, tags: post.tags, html: post.html, selection: post.selection, messages: messages.slice(-MAX_MESSAGES) }),
    });
    let reply;
    try {
      let result = await call();
      // The token of a page that has been open for long is too old; api.js has dropped it
      if (result.status === 403) result = await call();
      if (result.success) {
        const { answer, ...proposals } = result.data;
        messages.push({ role: 'ai', text: remember(result.data) });
        reply = { role: 'ai', text: answer, ...proposals };
      } else if (result.status === 401 || result.status === 403) {
        reply = { role: 'ai', error: true, text: 'Du bist nicht mehr angemeldet. Speichere den Entwurf, melde dich neu an und lade ihn wieder.' };
      } else {
        reply = { role: 'ai', error: true, text: result.error || 'Das hat nicht geklappt. Bitte noch einmal versuchen.' };
      }
    } catch {
      reply = { role: 'ai', error: true, text: 'Der Server ist nicht erreichbar. Ist deine Verbindung in Ordnung?' };
    }
    if (reply.error) {
      // An unanswered request is not part of the next one, and nobody wants to type it again
      messages.pop();
      if (!input.value) input.value = text;
    }
    thinking.remove();
    show(renderMessage(reply, post));
    busy = false;
    send.disabled = false;
  }

  // Only the head and the line about the marked passage stay, so the text below can be read and marked
  function minimize(small) {
    root.classList.toggle('is-minimized', small);
    const label = small ? 'Fenster wieder öffnen' : 'Minimieren';
    minimizer.textContent = small ? '□' : '–';
    minimizer.title = label;
    minimizer.setAttribute('aria-label', label);
    if (!small) input.focus({ preventScroll: true });
  }

  function open(button) {
    opener = button || null;
    if (!log.childElementCount) log.append(renderMessage({ role: 'ai', text: GREETING }));
    showTarget();
    document.querySelector('#clippy:not([hidden]) .clippy-close')?.click(); // same corner
    root.hidden = false;
    document.documentElement.classList.add('has-ai-panel');
    minimize(false);
  }

  function close() {
    root.hidden = true;
    document.documentElement.classList.remove('has-ai-panel');
    opener?.focus({ preventScroll: true });
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (busy) return;
    const request = input.value;
    input.value = '';
    ask(request);
  });
  input.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    form.requestSubmit();
  });
  root.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') close();
  });
  root.querySelector('.ai-panel-close').addEventListener('click', close);
  minimizer.addEventListener('click', () => minimize(!root.classList.contains('is-minimized')));

  root.hidden = true;
  document.body.append(root);
  return { root, open, close, ask };
}

let assistant = null;

/** Called by page-initializers.js before the editor attaches the handlers of the registered actions. */
export function initAiAssistant() {
  registerAction('open-ai-assistant', () => {
    if (!assistant) {
      assistant = createAssistant();
      followKeyboard(assistant.root);
    }
    closeFloatingMenu();
    assistant.open(field('ai-assistant-btn'));
  });
}
