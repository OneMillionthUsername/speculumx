// Image Picker Module
// Opens the file dialog of the operating system and uploads the chosen images

import { showNotification } from '../../common.js';
import { uploadImageMultipart } from './upload.js';

// The formats the server accepts (middleware/uploadMiddleware.js)
const ACCEPT = '.jpg,.jpeg,.jfif,.png,.webp,.gif,.avif';

/**
 * Open the system's file dialog. Must be called directly from a click, otherwise the browser blocks it.
 * @param {Object} options
 * @param {boolean} options.multiple - Allow several files
 * @param {Function} onPick - Receives the chosen files; not called when the dialog is cancelled
 */
function openFileDialog({ multiple }, onPick) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = ACCEPT;
  input.multiple = multiple;
  input.hidden = true;
  input.addEventListener('change', () => {
    const files = [...input.files];
    input.remove();
    if (files.length) onPick(files);
  });
  input.addEventListener('cancel', () => input.remove());
  document.body.appendChild(input);
  input.click();
}

const uploadFile = (file) => uploadImageMultipart({ blob: () => file, filename: () => file.name });

/**
 * Upload files one after the other, so that their order in the text is the chosen one.
 * A failed file is reported by name and does not stop the others.
 * @param {File[]} files
 * @returns {Promise<string[]>} Image URLs of the successful uploads
 */
async function uploadFiles(files) {
  const urls = [];
  for (const file of files) {
    try {
      urls.push(await uploadFile(file));
    } catch (error) {
      console.error('Upload fehlgeschlagen:', error);
      showNotification(`${file.name}: ${error.message}`, 'error', 8000);
    }
  }
  return urls;
}

/**
 * file_picker_callback of the image dialog: uploads one file and fills in its address
 * @param {Function} callback - TinyMCE callback, takes the URL
 */
export function pickImageForDialog(callback) {
  openFileDialog({ multiple: false }, async (files) => {
    const [url] = await uploadFiles(files);
    if (url) callback(url);
  });
}

/**
 * Register the toolbar button that uploads images from the computer into the text
 * @param {Object} editor - TinyMCE editor instance
 */
export function setupImagePicker(editor) {
  editor.ui.registry.addButton('imageupload', {
    icon: 'upload',
    text: 'Bild hochladen',
    tooltip: 'Bilder vom Gerät auswählen und einfügen',
    onAction: () => openFileDialog({ multiple: true }, async (files) => {
      // Blocks the editor, so the images land where the cursor was
      editor.setProgressState(true);
      const urls = await uploadFiles(files);
      editor.setProgressState(false);
      if (!urls.length) return;
      const images = urls.map(url => `<img src="${editor.dom.encode(url)}" alt="">`);
      editor.insertContent(images.length === 1 ? images[0] : images.map(img => `<p>${img}</p>`).join(''));
      editor.focus();
    }),
  });
}
