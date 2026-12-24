// middleware/uploadMiddleware.js
import multer from 'multer';
import path from 'path';
import logger from '../utils/logger.js';

/**
 * Best practice for image optimization pipelines:
 * - Use memoryStorage so we can validate/process the actual bytes (file-type, sharp)
 * - Persist only the optimized derivative (e.g. WebP) to disk
 */

const imageFilter = (_req, file, cb) => {
  const allowedMimes = [
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
    'image/gif',
    'image/avif',
  ];

  // .jfif: the name Windows often gives to JPEGs saved from the browser
  const allowedExtensions = ['.jpg', '.jpeg', '.jfif', '.png', '.webp', '.gif', '.avif'];
  const fileExt = path.extname(file.originalname).toLowerCase();

  if (allowedMimes.includes(file.mimetype) && allowedExtensions.includes(fileExt)) {
    cb(null, true);
  } else {
    logger.warn('[SECURITY] Upload rejected – invalid file type', {
      originalname: file.originalname,
      mimetype: file.mimetype,
      extension: fileExt,
    });
    cb(new Error('Only image files are allowed (jpg, jpeg, png, webp, gif, avif)'), false);
  }
};

export const imageUpload = multer({
  storage: multer.memoryStorage(),
  fileFilter: imageFilter,
  limits: {
    // "gängiges" Limit: groß genug für Handyfotos, klein genug gegen DoS
    fileSize: 25 * 1024 * 1024, // 25MB
    files: 1,
  },
});