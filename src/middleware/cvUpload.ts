import multer from "multer";
import { NextFunction, Request, Response } from "express";
import { AppError } from "../errors";

const MAX_CV_BYTES = 5 * 1024 * 1024;
const pdfMimeTypes = new Set(["application/pdf"]);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_CV_BYTES, files: 1 },
  fileFilter: (_request, file, callback) => {
    if (!pdfMimeTypes.has(file.mimetype) || !file.originalname.toLowerCase().endsWith(".pdf")) {
      callback(new AppError(400, "Upload a PDF file only.", "CV_INVALID_FILE"));
      return;
    }
    callback(null, true);
  },
});

export function receiveCv(request: Request, response: Response, next: NextFunction) {
  upload.single("file")(request, response, (error: unknown) => {
    if (error instanceof multer.MulterError) {
      if (error.code === "LIMIT_FILE_SIZE") {
        next(new AppError(400, "CV must be 5MB or smaller.", "CV_TOO_LARGE"));
        return;
      }
      if (error.code === "LIMIT_UNEXPECTED_FILE") {
        next(new AppError(400, "Upload one PDF file using the file field.", "CV_INVALID_FILE"));
        return;
      }
      next(new AppError(400, "The CV upload could not be read.", "CV_INVALID_FILE"));
      return;
    }
    if (error) {
      next(error);
      return;
    }
    if (!request.file) {
      next(new AppError(400, "Select a PDF file to upload.", "CV_FILE_REQUIRED"));
      return;
    }
    if (request.file.size < 4 || request.file.buffer.subarray(0, 4).toString("ascii") !== "%PDF") {
      next(new AppError(400, "The file must be a valid PDF document.", "CV_INVALID_FILE"));
      return;
    }
    next();
  });
}
