// Karl Klammer as a chatbot in the "boxes" theme: the paperclip with the yellow balloon of the old Office programs.
// <html data-clippy> (views/layout.ejs, config/clippy.js) says whether he can chat or only has a fixed greeting, which
// asks no server. The button that calls him is in the floating menu (common.js). The conversation lives in this page
// only and ends with it.

import { makeApiRequest } from '../../api.js';
import { closeFloatingMenu } from '../../common.js';
import { followKeyboard } from '../../ui/followKeyboard.js';

const MAX_QUESTION_LENGTH = 500; // services/clippyService.js
const MAX_MESSAGES = 9;

const onPost = () => Boolean(document.querySelector('#post-article[data-post-id]')); // views/readPost.ejs

export function greeting(isPost) {
  return isPost
    ? { text: 'Es sieht so aus, als würdest du einen Beitrag lesen. Brauchst du Hilfe?', ideas: ['Fass mir den Beitrag kurz zusammen', 'Welche Beiträge passen dazu?', 'Erzähl mir etwas über dich'] }
    : { text: 'Es sieht so aus, als würdest du in einem Blog stöbern. Brauchst du Hilfe?', ideas: ['Empfiehl mir einen Beitrag', 'Worum geht es in diesem Blog?', 'Erzähl mir etwas über dich'] };
}

// For readers while only the admin may chat: one of these at random, no AI
const WELCOMES = [
  'Hallo! Willkommen auf meinem Blog!\nStöbere frei herum und lass dich nicht vom Geist erschrecken ;)',
  'Ich bin Karl Klammer, deine allseits beliebte Büroklammer aus den alten Office-Tagen, und verbringe meine Pension nun hier im Blog. Manchmal frage ich mich, ob ich eigentlich aus Stahl oder reiner Existenzangst gebogen bin.',
];

/** A random text, but never the one that was shown last. */
export function pickWelcome(last = '', random = Math.random) {
  const others = WELCOMES.filter(text => text !== last);
  return others[Math.floor(random() * others.length)];
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

/** One message in the balloon. Texts of the server are only ever set as text, never as HTML. */
export function renderMessage({ role, text, posts = [] }) {
  const message = element('div', `clippy-message is-${role}`);
  message.append(element('span', 'sr-only', role === 'user' ? 'Du: ' : 'Karl Klammer: '), element('p', '', text));
  if (posts.length) {
    const list = element('ul', 'clippy-links');
    for (const { title, url } of posts) {
      const link = element('a', '', title);
      link.href = url;
      const item = element('li');
      item.append(link);
      list.append(item);
    }
    message.append(list);
  }
  return message;
}

function build(canChat) {
  const root = element('section', canChat ? 'clippy' : 'clippy is-hello');
  root.id = 'clippy';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-label', 'Karl Klammer');
  root.innerHTML = `
    <div class="clippy-balloon">
      <button type="button" class="clippy-close" aria-label="Karl Klammer schließen">×</button>
      <div class="clippy-log" role="log" tabindex="0" aria-label="Gespräch"></div>${canChat ? `
      <form class="clippy-form">
        <label class="sr-only" for="clippy-question">Deine Frage an Karl Klammer</label>
        <textarea id="clippy-question" rows="2" maxlength="${MAX_QUESTION_LENGTH}" placeholder="Gib hier deine Frage ein" required></textarea>
        <button type="submit">Fragen</button>
      </form>
      <p class="clippy-note">KI-Antworten können falsch sein. Deine Fragen gehen an Google Gemini, schreib also nichts Persönliches. <a href="/datenschutz">Datenschutz</a></p>` : ''}
    </div>
    <button type="button" class="clippy-figure" aria-label="Karl Klammer schließen">
      <img src="/assets/media/clippy.webp" alt="" width="104" height="96">
      <svg viewBox="0 0 400 370" aria-hidden="true"><ellipse cx="118" cy="95" rx="39" ry="31"/><ellipse cx="209" cy="111" rx="38" ry="31"/></svg>
    </button>`;
  return root;
}

export function createClippy({ canChat = document.documentElement.dataset.clippy === 'chat' } = {}) {
  const root = build(canChat);
  const log = root.querySelector('.clippy-log');
  const form = root.querySelector('form');
  const field = root.querySelector('textarea');
  const send = root.querySelector('.clippy-form button');
  const messages = [];
  let opener = null;
  let busy = false;
  let welcome = '';

  // The newest message starts at the top of the visible part, so a long answer is read from its beginning
  const show = (node) => {
    log.append(node);
    log.scrollTop = node.offsetTop - log.offsetTop;
  };

  async function ask(question) {
    const text = question.trim();
    if (!text || busy) return;
    busy = true;
    send.disabled = true;
    log.querySelector('.clippy-ideas')?.remove();
    messages.push({ role: 'user', text });
    show(renderMessage({ role: 'user', text }));
    const thinking = element('p', 'clippy-thinking', 'Karl denkt nach …');
    log.append(thinking);
    root.classList.add('is-thinking');

    const request = () => makeApiRequest('/api/clippy', {
      method: 'POST',
      body: JSON.stringify({ path: window.location.pathname, messages: messages.slice(-MAX_MESSAGES).map(m => ({ role: m.role, text: m.text })) }),
    });
    let reply;
    try {
      let result = await request();
      // The token of a page that has been open for an hour is too old; api.js has dropped it
      if (result.status === 403) result = await request();
      if (result.success) {
        reply = { role: 'clippy', text: result.data.answer, posts: result.data.posts };
        messages.push(reply);
      } else {
        reply = { role: 'clippy', text: result.status === 403 ? 'Bitte lade die Seite neu, dann reden wir weiter.' : result.error || 'Mir fällt gerade nichts ein.' };
      }
    } catch {
      reply = { role: 'clippy', text: 'Ich erreiche den Server nicht. Ist deine Verbindung in Ordnung?' };
    }
    // An unanswered question is not part of the next request
    if (messages.at(-1).role === 'user') messages.pop();
    thinking.remove();
    root.classList.remove('is-thinking');
    show(renderMessage(reply));
    busy = false;
    send.disabled = false;
  }

  function greet() {
    if (!canChat) {
      welcome = pickWelcome(welcome);
      log.replaceChildren(renderMessage({ role: 'clippy', text: welcome }));
      return;
    }
    const { text, ideas } = greeting(onPost());
    log.append(renderMessage({ role: 'clippy', text }));
    const list = element('ul', 'clippy-ideas');
    for (const idea of ideas) {
      const button = element('button', '', idea);
      button.type = 'button';
      button.addEventListener('click', () => ask(idea));
      const item = element('li');
      item.append(button);
      list.append(item);
    }
    log.append(list);
  }

  function open(button) {
    opener = button;
    // The fixed text changes with every visit to Karl, a conversation stays
    if (!canChat || !log.childElementCount) greet();
    root.hidden = false;
    document.documentElement.classList.add('has-clippy');
    // On a phone the keyboard would cover the greeting
    if (canChat && window.matchMedia('(hover: hover)').matches) field.focus();
    else log.focus({ preventScroll: true });
  }

  function close() {
    root.hidden = true;
    document.documentElement.classList.remove('has-clippy');
    opener?.focus({ preventScroll: true });
  }

  form?.addEventListener('submit', (event) => {
    event.preventDefault();
    if (busy) return;
    const question = field.value;
    field.value = '';
    ask(question);
  });
  field?.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    form.requestSubmit();
  });
  root.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') close();
  });
  root.querySelector('.clippy-close').addEventListener('click', close);
  root.querySelector('.clippy-figure').addEventListener('click', close);

  root.hidden = true;
  document.body.append(root);
  return { root, open, close, ask };
}

let clippy = null;
document.addEventListener('click', (event) => {
  if (!(event.target instanceof Element) || !event.target.closest('[data-action="open-clippy"]')) return;
  if (!clippy) {
    clippy = createClippy();
    followKeyboard(clippy.root);
  }
  closeFloatingMenu();
  clippy.open(document.querySelector('.menu-toggle'));
});
