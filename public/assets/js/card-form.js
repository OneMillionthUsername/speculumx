// Form of a card (views/cardCreate.ejs): shows the image while typing and uploads an own one.
// Without this script the form still works: the server draws the image or takes the address.

import { makeApiRequest } from './api.js';
import { drawMotif, motifLink } from './shared/cardMotifs.js';

const field = (id) => document.getElementById(id);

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
}
