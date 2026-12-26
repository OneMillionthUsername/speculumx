// Form of a card (views/cardCreate.ejs): shows the image while typing, uploads an own one and lets
// the server suggest a subtitle.
// Without this script the form still works: the server draws the image or takes the address.

import { makeApiRequest } from './api.js';
import { drawMotif, motifLink } from './shared/cardMotifs.js';

const field = (id) => document.getElementById(id);

// Suggests the subtitle from the linked page. Only fills the field: saving stays with the admin.
function initializeDescribe(checkSubtitle) {
  const [title, link, subtitle, box, button, undo, status] = ['title', 'link', 'subtitle', 'card-describe', 'card-describe-btn', 'card-describe-undo', 'card-describe-status'].map(field);
  let previous = '';

  button.addEventListener('click', async () => {
    if (!link.value.trim()) {
      status.textContent = 'Bitte zuerst den Link eintragen.';
      link.focus();
      return;
    }
    button.disabled = true;
    status.textContent = 'Die Seite wird gelesen, das kann einige Sekunden dauern …';
    try {
      const result = await makeApiRequest('/cards/describe', {
        method: 'POST',
        body: JSON.stringify({ title: title.value.trim(), link: link.value.trim() }),
      });
      if (!result.success || !result.data?.subtitle) throw new Error(result.error || 'Keine Antwort erhalten.');
      previous = subtitle.value;
      subtitle.value = result.data.subtitle;
      checkSubtitle();
      undo.hidden = !previous.trim();
      status.textContent = 'Vorschlag eingefügt. Bitte prüfen und dann die Card speichern.';
    } catch (error) {
      status.textContent = `Kein Vorschlag: ${error.message}`;
    } finally {
      button.disabled = false;
    }
  });

  undo.addEventListener('click', () => {
    subtitle.value = previous;
    checkSubtitle();
    undo.hidden = true;
    status.textContent = 'Der vorherige Text ist wieder da.';
    subtitle.focus();
  });

  box.hidden = false;
}

// Says why a long subtitle cannot be saved, instead of cutting off pasted text like maxlength does.
// Returns the check, because text set by a script fires no input event.
function initializeSubtitleLength() {
  const [subtitle, message] = ['subtitle', 'subtitle-error'].map(field);
  const max = Number(subtitle.dataset.maxLength);
  const check = () => {
    const { length } = subtitle.value;
    const text = length > max ? `Der Untertitel ist zu lang: ${length} Zeichen, erlaubt sind höchstens ${max}. Bitte kürzen.` : '';
    message.textContent = text;
    message.hidden = !text;
    return !text;
  };
  subtitle.addEventListener('input', check);
  subtitle.form.addEventListener('submit', (event) => {
    if (check()) return;
    event.preventDefault();
    subtitle.focus();
  });
  check();
  return check;
}

export function initializeCardForm() {
  const form = field('card-form');
  if (!form) return;
  const [title, link, choice, address, file, own, preview, status] = ['title', 'link', 'motif', 'img_link', 'card-image-file', 'card-image-own', 'card-image-preview', 'card-image-status'].map(field);

  const show = () => {
    const value = choice.value;
    own.hidden = value !== 'own';
    let src = value === 'own' ? address.value.trim() : choice.selectedOptions[0].dataset.src;
    if (!src) {
      const [, , motif, seed] = motifLink({ title: title.value, link: link.value }, value).split('/');
      src = `data:image/svg+xml,${encodeURIComponent(drawMotif(motif, seed))}`;
    }
    preview.src = src;
  };

  file.addEventListener('change', async () => {
    if (!file.files[0]) return;
    const body = new FormData();
    body.append('image', file.files[0]);
    status.textContent = 'Wird hochgeladen …';
    const result = await makeApiRequest('/cards/image', { method: 'POST', body });
    if (result.success && result.data?.img_link) {
      address.value = result.data.img_link;
      status.textContent = 'Hochgeladen. Jetzt noch die Card speichern.';
    } else {
      status.textContent = `Hochladen fehlgeschlagen: ${result.error || 'unbekannter Fehler'}`;
    }
    file.value = '';
    show();
  });

  form.addEventListener('input', show);
  form.addEventListener('change', show);
  show();
  initializeDescribe(initializeSubtitleLength());
}
