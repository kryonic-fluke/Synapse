import { Router } from "express";
import { analyzeProject, categorizeNodes } from "../controllers/aiControl";
import { protect } from "../middleware/authMiddleWare";
import { createRateLimiter } from "../middleware/security";
import {
  analyzeProjectBodySchema,
  categorizeNodesBodySchema,
  validate,
} from "../middleware/validate";

const router = Router();

const aiLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: "AI rate limit reached. Please wait a few minutes and try again.",
});

router.post(
  "/analyze",
  protect,
  aiLimiter,
  validate({ body: analyzeProjectBodySchema }),
  analyzeProject
);

router.post(
  "/categorize",
  protect,
  aiLimiter,
  validate({ body: categorizeNodesBodySchema }),
  categorizeNodes
);

export default router;
