import { v2 as cloudinary } from "cloudinary";
import { config } from "../config";
import { AppError } from "../errors";

const cvFolder = config.CLOUDINARY_CV_FOLDER ?? "internstack/cvs";

function ensureConfigured() {
  if (
    !config.CLOUDINARY_CLOUD_NAME ||
    !config.CLOUDINARY_API_KEY ||
    !config.CLOUDINARY_API_SECRET
  ) {
    throw new AppError(
      503,
      "CV storage is not configured. Please try again later.",
      "FILE_STORAGE_NOT_CONFIGURED",
    );
  }
  cloudinary.config({
    cloud_name: config.CLOUDINARY_CLOUD_NAME,
    api_key: config.CLOUDINARY_API_KEY,
    api_secret: config.CLOUDINARY_API_SECRET,
    secure: true,
  });
}

export const cvPublicId = (userId: string) => `${cvFolder}/${userId}/cv.pdf`;

export async function uploadCvBuffer(buffer: Buffer, userId: string) {
  ensureConfigured();
  const publicId = cvPublicId(userId);
  const result = await new Promise<{ secure_url: string }>((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        resource_type: "raw",
        public_id: publicId,
        overwrite: true,
        invalidate: true,
        type: "upload",
      },
      (error, uploaded) => {
        if (error || !uploaded?.secure_url) {
          reject(error ?? new Error("Cloudinary did not return a secure URL."));
          return;
        }
        resolve({ secure_url: uploaded.secure_url });
      },
    );
    stream.end(buffer);
  });
  return { url: result.secure_url, publicId };
}

export async function deleteCvAsset(userId: string) {
  ensureConfigured();
  await new Promise<void>((resolve, reject) => {
    cloudinary.uploader.destroy(
      cvPublicId(userId),
      { resource_type: "raw", invalidate: true, type: "upload" },
      (error, result) => {
        if (error) {
          reject(error);
          return;
        }
        if (result?.result !== "ok" && result?.result !== "not found") {
          reject(new Error(`Cloudinary delete failed: ${result?.result ?? "unknown result"}`));
          return;
        }
        resolve();
      },
    );
  });
}
