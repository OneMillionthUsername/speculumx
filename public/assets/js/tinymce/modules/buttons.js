// Custom Buttons Module
// "Zitat mit Quelle": quotes a passage and names its source

const BLOCK_START = /^\s*<(?:p|h[1-6]|ul|ol|dl|div|pre|table|figure|blockquote|section|aside)\b/i;

/** Plain text as HTML: an empty line starts a new paragraph, a line break stays one */
function textToHtml(editor, text) {
  return text.trim().split(/\n\s*\n/)
    .map(paragraph => `<p>${paragraph.trim().split('\n').map(line => editor.dom.encode(line)).join('<br>')}</p>`)
    .join('');
}

const sourceHtml = (editor, source, dash = '— ') => `<footer><cite>${dash}${editor.dom.encode(source)}</cite></footer>`;

function openDialog(editor, { title, items, initialData, submit, onSubmit }) {
  editor.windowManager.open({
    title,
    body: { type: 'panel', items },
    initialData,
    buttons: [
      { type: 'cancel', text: 'Abbrechen' },
      { type: 'submit', text: submit, primary: true },
    ],
    onSubmit(api) {
      const data = api.getData();
      api.close();
      onSubmit(data);
    },
  });
}

const sourceField = { type: 'input', name: 'source', label: 'Autor/Quelle (optional)', placeholder: 'Name, Werk oder Seite' };

/** Add, change or (when left empty) remove the source of an existing quote; its text is edited in the post itself */
function openSourceDialog(editor, quote) {
  const footer = editor.dom.select('footer', quote)[0];
  const current = footer ? footer.textContent.replace(/^\s*[—–-]\s*/, '').trim() : '';
  openDialog(editor, {
    title: 'Quelle des Zitats',
    items: [sourceField],
    initialData: { source: current },
    submit: 'Übernehmen',
    onSubmit(data) {
      const source = data.source.trim();
      if (source === current) return;
      editor.undoManager.transact(() => {
        if (footer) editor.dom.remove(footer);
        // A motto ("Gestaltung" menu) shows its source without a dash
        const dash = editor.dom.hasClass(quote, 'pc-epigraph') ? '' : '— ';
        if (source) quote.insertAdjacentHTML('beforeend', sourceHtml(editor, source, dash));
      });
      editor.nodeChanged();
    },
  });
}

/** Put the cursor behind the quote, otherwise further typing would end up in the source */
function continueAfter(editor, quote) {
  if (!quote.nextElementSibling) editor.dom.insertAfter(editor.dom.create('p', {}, '<br data-mce-bogus="1">'), quote);
  editor.selection.setCursorLocation(quote.nextElementSibling, 0);
}

/** Turn the selected text, or text typed into the dialog, into a quote */
function openQuoteDialog(editor) {
  const selectedText = editor.selection.getContent({ format: 'text' }).trim();
  const selectedHtml = editor.selection.getContent();
  openDialog(editor, {
    title: 'Zitat einfügen',
    items: [
      { type: 'textarea', name: 'quote', label: 'Zitat', placeholder: 'Text des Zitats' },
      sourceField,
    ],
    initialData: { quote: selectedText, source: '' },
    submit: 'Einfügen',
    onSubmit(data) {
      const text = data.quote.trim();
      if (!text) return;
      let quote = textToHtml(editor, text);
      // Selected text that was not changed in the dialog keeps its links, bold type etc.
      if (selectedText && text === selectedText) quote = BLOCK_START.test(selectedHtml) ? selectedHtml : `<p>${selectedHtml}</p>`;
      const source = data.source.trim();
      const id = editor.dom.uniqueId();
      editor.undoManager.transact(() => {
        editor.insertContent(`<blockquote id="${id}">${quote}${source ? sourceHtml(editor, source) : ''}</blockquote>`);
        const inserted = editor.dom.get(id);
        if (!inserted) return;
        inserted.removeAttribute('id');
        continueAfter(editor, inserted);
      });
    },
  });
}

/**
 * Setup custom buttons for TinyMCE editor
 * @param {Object} editor - TinyMCE editor instance
 */
export function setupCustomButtons(editor) {
  editor.ui.registry.addButton('customblockquote', {
    icon: 'quote',
    text: 'Zitat mit Quelle',
    tooltip: 'Zitat mit Quelle einfügen; im Zitat: Quelle ergänzen oder ändern',
    onAction() {
      const quote = editor.dom.getParent(editor.selection.getNode(), 'blockquote');
      if (quote) openSourceDialog(editor, quote);
      else openQuoteDialog(editor);
    },
  });
}
