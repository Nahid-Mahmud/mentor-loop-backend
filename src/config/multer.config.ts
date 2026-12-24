import path from 'path';
import type { Request, RequestHandler } from 'express';
import StatusCodes from 'http-status-codes';
import multer, { type FileFilterCallback } from 'multer';
import { AppError } from '../errors/AppError';

/** The image types we accept, with the file extensions that belong to each. */
const IMAGE_EXTENSIONS: Record<string, string[]> = {
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
  'image/webp': ['.webp'],
};

// Vercel refuses request bodies over 4.5 MB, so this must stay below that.
const MAX_IMAGE_SIZE = 4 * 1024 * 1024;

/**
 * Checks the type and extension that the browser sent. Both can be faked, so
 * Cloudinary checks the content of the file again. See cloudinary.ts.
 */
const imageFilter = (
  _req: Request,
  file: Express.Multer.File,
  cb: FileFilterCallback
) => {
  const extension = path.extname(file.originalname).toLowerCase();
  if (!IMAGE_EXTENSIONS[file.mimetype]?.includes(extension)) {
    return cb(
      new AppError(StatusCodes.BAD_REQUEST, 'Use a JPG, PNG or WebP image.')
    );
  }
  cb(null, true);
};

/** Keeps the file in memory as `req.file.buffer`, because Vercel does not keep files on disk. */
const imageUploader = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_SIZE, files: 1 },
  fileFilter: imageFilter,
});

/** Reads a form with one optional image. Sets `req.file` and `req.body`. */
export const uploadSingleImage = (fieldName: string): RequestHandler =>
  imageUploader.single(fieldName);
