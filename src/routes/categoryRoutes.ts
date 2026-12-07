import { Router } from "express";
import { listCategories } from "../controllers/categoryController";

export const createCategoryRouter = () => {
  const router = Router();
  router.get("/", listCategories);
  return router;
};
