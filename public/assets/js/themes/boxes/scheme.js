// Dark and light in the "boxes" theme. views/layout.ejs sets <html data-scheme> before the first paint: the reader's
// own choice if there is one, otherwise the setting of the system. This file handles the button in the floating
// menu (the paperclip, common.js).
// Only a choice made with the button is stored, in the browser, under STORAGE_KEY.

const STORAGE_KEY = 'scheme';

function apply(scheme) {
  document.documentElement.dataset.scheme = scheme;
  // The post editor copies the colours into its iframe (tinymce/modules/theme.js)
  window.dispatchEvent(new Event('themeChanged'));
}

function storedScheme() {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null; // storage blocked: the button still works for this page
  }
}

document.addEventListener('click', (event) => {
  if (!(event.target instanceof Element) || !event.target.closest('[data-action="toggle-scheme"]')) return;
  const next = document.documentElement.dataset.scheme === 'dark' ? 'light' : 'dark';
  apply(next);
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch { /* see above */ }
});

// Follow the system while the page is open, and a choice made in another tab
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (event) => {
  if (!storedScheme()) apply(event.matches ? 'dark' : 'light');
});
window.addEventListener('storage', (event) => {
  if (event.key === STORAGE_KEY && (event.newValue === 'dark' || event.newValue === 'light')) apply(event.newValue);
});
