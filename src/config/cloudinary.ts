import {
  v2 as cloudinary,
  type UploadApiErrorResponse,
  type UploadApiResponse,
} from 'cloudinary';
import StatusCodes from 'http-status-codes';
import { AppError } from '../errors/AppError';
import envVariables from './env';
import { logger } from './logger';

const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } =
  envVariables;

const isCloudinaryConfigured = Boolean(
  CLOUDINARY_CLOUD_NAME && CLOUDINARY_API_KEY && CLOUDINARY_API_SECRET
);

cloudinary.config({
  cloud_name: CLOUDINARY_CLOUD_NAME,
  api_key: CLOUDINARY_API_KEY,
  api_secret: CLOUDINARY_API_SECRET,
  secure: true,
});

const upload = (userId: string, photo: Buffer) =>
  new Promise<UploadApiResponse>((resolve, reject) => {
    cloudinary.uploader
      .upload_stream(
        {
          // One file per user, so a new photo replaces the old one.
          public_id: `mentor-loop/profile-photos/${userId}`,
          overwrite: true,
          invalidate: true,
          resource_type: 'image',
          // Cloudinary reads the content here, so a renamed file is refused.
          allowed_formats: ['jpg', 'png', 'webp'],
          transformation: {
            width: 400,
            height: 400,
            crop: 'fill',
            gravity: 'face',
          },
          format: 'webp',
        },
        (error, result) => {
          if (result) resolve(result);
          else reject(error);
        }
      )
      .end(photo);
  });

/** Saves the photo as a square around the face. Returns its public URL. */
export const uploadProfilePhoto = async (userId: string, photo: Buffer) => {
  if (!isCloudinaryConfigured) {
    throw new AppError(
      StatusCodes.SERVICE_UNAVAILABLE,
      'Photo uploads are not available right now.'
    );
  }

  try {
    // The URL holds a version number, so browsers never show the old photo.
    return (await upload(userId, photo)).secure_url;
  } catch (error) {
    if (
      (error as UploadApiErrorResponse | undefined)?.http_code ===
      StatusCodes.BAD_REQUEST
    ) {
      logger.warn({ err: error }, 'Cloudinary refused a photo.');
      throw new AppError(
        StatusCodes.BAD_REQUEST,
        'This file is not a valid image. Use a JPG, PNG or WebP image.'
      );
    }
    logger.error({ err: error }, 'A photo upload to Cloudinary failed.');
    throw new AppError(
      StatusCodes.BAD_GATEWAY,
      'The photo service did not respond as expected. Try again.'
    );
  }
};
