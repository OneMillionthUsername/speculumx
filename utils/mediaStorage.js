import fs from 'fs/promises';
import path from 'path';

// The web server delivers public/ itself and is neither owner nor group of the files the app writes.
// Only adds the permission, so ACLs on the media directory stay in effect.
async function letOthersRead(target, bits) {
  try {
    const { mode } = await fs.stat(target);
    if ((mode & bits) !== bits) await fs.chmod(target, (mode & 0o7777) | bits);
  } catch { /* not the owner (an older directory): its permissions stay as they are */ }
}

/**
 * Stores an image as <prefix>-<n>.webp with the next free number and never replaces a file. Uploads that
 * arrive at the same moment each get their own number, because the file is created exclusively.
 *
 * @param {string} dir - Created when missing.
 * @param {string} prefix
 * @param {Buffer} data
 * @returns {Promise<string>} The file name.
 */
export async function storeNumberedImage(dir, prefix, data) {
  await fs.mkdir(dir, { recursive: true });
  await letOthersRead(path.dirname(dir), 0o005); // the year
  await letOthersRead(dir, 0o005); // the month

  // Behind the highest number, not into a gap: browsers may still have the deleted image in their cache
  const taken = (await fs.readdir(dir))
    .filter(name => name.startsWith(`${prefix}-`))
    .map(name => /^(\d+)\.webp$/.exec(name.slice(prefix.length + 1)))
    .filter(Boolean)
    .map(match => Number(match[1]));

  for (let n = Math.max(0, ...taken) + 1; ; n++) {
    const name = `${prefix}-${n}.webp`;
    const file = path.join(dir, name);
    try {
      await fs.writeFile(file, data, { flag: 'wx' });
    } catch (error) {
      if (error.code === 'EEXIST') continue;
      throw error;
    }
    await letOthersRead(file, 0o004);
    return name;
  }
}
