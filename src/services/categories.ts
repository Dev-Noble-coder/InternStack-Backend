import { Category } from "../models";
import { AppError } from "../errors";

export async function assertActiveCategory(key: string) {
  const category = await Category.findOne({ key, active: true });
  if (!category) throw new AppError(400, "Category is not active or does not exist.", "VALIDATION_ERROR");
  return category;
}

export function categoryKey(value: unknown) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}
