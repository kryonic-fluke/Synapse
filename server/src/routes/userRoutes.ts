import { Router } from "express";
import { createOrUpdateUser } from "../controllers/userControl";
import { protect } from "../middleware/authMiddleWare";

const router = Router();

router.post("/", protect, createOrUpdateUser);

export default router;
