/** @jest-environment jsdom */
import { describe, it, expect, jest, beforeEach } from '@jest/globals';

const uploadImageMultipart = jest.fn();
const showNotification = jest.fn();
jest.unstable_mockModule('../public/assets/js/tinymce/modules/upload.js', () => ({ uploadImageMultipart }));
jest.unstable_mockModule('../public/assets/js/common.js', () => ({ showNotification }));
const { pickImageForDialog, setupImagePicker } = await import('../public/assets/js/tinymce/modules/image-picker.js');

const image = (name) => new window.File(['x'], name, { type: 'image/png' });
const input = () => document.querySelector('input[type="file"]');
const choose = async (...files) => {
  Object.defineProperty(input(), 'files', { value: files });
  input().dispatchEvent(new Event('change'));
  await new Promise(resolve => setTimeout(resolve, 0));
};

let editor;
let button;
beforeEach(() => {
  document.body.innerHTML = '';
  jest.spyOn(console, 'error').mockImplementation(() => {});
  uploadImageMultipart.mockImplementation(async (info) => {
    if (info.filename() === 'kaputt.png') throw new Error('zu groß');
    return `/assets/media/${info.filename()}`;
  });
  editor = {
    ui: { registry: { addButton: (_name, spec) => { button = spec; } } },
    dom: { encode: (text) => text },
    setProgressState: jest.fn(),
    insertContent: jest.fn(),
    focus: jest.fn(),
  };
  setupImagePicker(editor);
});

describe('image upload button of the editor', () => {
  it('opens the file dialog for several images of the accepted formats', () => {
    const click = jest.spyOn(window.HTMLInputElement.prototype, 'click').mockImplementation(() => {});
    button.onAction();
    expect(click).toHaveBeenCalledTimes(1);
    expect(input().multiple).toBe(true);
    expect(input().accept).toBe('.jpg,.jpeg,.jfif,.png,.webp,.gif,.avif');
  });

  it('inserts the images in the chosen order and names the one that failed', async () => {
    button.onAction();
    await choose(image('b.png'), image('kaputt.png'), image('a.png'));
    expect(editor.insertContent).toHaveBeenCalledWith('<p><img src="/assets/media/b.png" alt=""></p><p><img src="/assets/media/a.png" alt=""></p>');
    expect(showNotification).toHaveBeenCalledWith('kaputt.png: zu groß', 'error', 8000);
    expect(editor.setProgressState).toHaveBeenLastCalledWith(false);
    expect(input()).toBeNull();
  });

  it('changes nothing when the dialog is cancelled', () => {
    button.onAction();
    input().dispatchEvent(new Event('cancel'));
    expect(input()).toBeNull();
    expect(editor.insertContent).not.toHaveBeenCalled();
  });
});

describe('browse button of the image dialog', () => {
  it('fills in the address of one uploaded image', async () => {
    const callback = jest.fn();
    pickImageForDialog(callback);
    expect(input().multiple).toBe(false);
    await choose(image('a.png'));
    expect(callback).toHaveBeenCalledWith('/assets/media/a.png');
  });
});
