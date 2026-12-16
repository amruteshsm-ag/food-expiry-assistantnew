import multer from 'multer';
import { ApiError } from '../utils/validators.js';

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png']);
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: 1,
  },
  fileFilter(_req, file, cb) {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      return cb(
        new ApiError(
          400,
          'INVALID_IMAGE_TYPE',
          'Only JPG, JPEG, and PNG images are supported.'
        )
      );
    }
    return cb(null, true);
  },
});

export function hasValidImageSignature(buffer, mimeType) {
  if (!buffer || buffer.length < 8) return false;
  if (mimeType === 'image/jpeg' || mimeType === 'image/jpg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  return false;
}

export function uploadLabelMiddleware(req, res, next) {
  upload.single('image')(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(new ApiError(400, 'FILE_TOO_LARGE', 'Image must be 5 MB or smaller.'));
      }
      return next(new ApiError(400, 'UPLOAD_ERROR', err.message));
    }
    if (err) return next(err);

    if (!req.file) {
      return next(new ApiError(400, 'IMAGE_REQUIRED', 'Please choose a JPG or PNG image.'));
    }

    if (!hasValidImageSignature(req.file.buffer, req.file.mimetype)) {
      return next(
        new ApiError(400, 'INVALID_IMAGE_CONTENT', 'File is not a valid JPG or PNG image.')
      );
    }

    return next();
  });
}
