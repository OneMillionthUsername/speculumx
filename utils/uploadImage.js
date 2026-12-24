import sharp from 'sharp';

const MAX_WIDTH = 1600;
const WEBP_QUALITY = 80;
// All frames together, about 100 at 800x600: longer animations would keep the server busy for too long
const MAX_ANIMATION_PIXELS = 50_000_000;

/** An upload that cannot be used; the message is meant for the author. */
export class UploadImageError extends Error {}

/**
 * Turns an uploaded image into the WebP file that is stored: upright (EXIF), at most 1600 px wide.
 * An animation (GIF, WebP) keeps its frames.
 *
 * @param {Buffer} buffer
 * @param {Object} [options]
 * @param {number} [options.maxAnimationPixels] - Limit for all frames together.
 * @returns {Promise<{data: Buffer, width: number, height: number}>}
 * @throws {UploadImageError} When an animation is too long.
 */
export async function optimizeUploadImage(buffer, { maxAnimationPixels = MAX_ANIMATION_PIXELS } = {}) {
  const { pages = 1, width, height, format } = await sharp(buffer, { failOn: 'none' }).metadata();
  const animated = pages > 1 && ['gif', 'webp'].includes(format);
  if (animated && pages * width * height > maxAnimationPixels) {
    throw new UploadImageError(`Die Animation ist zu groß (${pages} Bilder mit ${width} × ${height} Pixeln). Bitte kürzen oder verkleinern.`);
  }
  const { data, info } = await sharp(buffer, { failOn: 'none', animated })
    .rotate()
    .resize({ width: MAX_WIDTH, withoutEnlargement: true })
    .webp({ quality: WEBP_QUALITY })
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.pageHeight ?? info.height };
}
