import { NextFunction, Request, Response } from "express";
import { Category } from "../models";
import { AppError } from "../errors";
import { invalidateAdminMetrics } from "../services/metrics/cache";

export async function listCategories(_request: Request, response: Response, next: NextFunction) {
  try {
    const categories = await Category.find({ active: true }).sort({ order: 1, key: 1 }).lean();
    response.json({ success: true, data: categories });
  } catch (error) {
    next(error);
  }
}

export async function createCategory(request: Request, response: Response, next: NextFunction) {
  try {
    const category = await Category.create(request.body);
    invalidateAdminMetrics();
    response.status(201).json({ success: true, data: category });
  } catch (error: any) {
    if (error?.code === 11000) return next(new AppError(409, "Category key already exists.", "CATEGORY_EXISTS"));
    next(error);
  }
}

export async function updateCategory(request: Request, response: Response, next: NextFunction) {
  try {
    const category = await Category.findOneAndUpdate(
      { key: request.params.key },
      { $set: request.body },
      { new: true, runValidators: true },
    );
    if (!category) throw new AppError(404, "Category not found.", "CATEGORY_NOT_FOUND");
    invalidateAdminMetrics();
    response.json({ success: true, data: category });
  } catch (error) {
    next(error);
  }
}
