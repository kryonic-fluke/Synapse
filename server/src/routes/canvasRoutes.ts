import { Router } from "express";
import {
  approveRequest,
  createCanvas,
  declineRequest,
  deleteCanvas,
  getCanvases,
  getInviteLink,
  removeContributor,
  requestAccess,
} from "../controllers/canvasControl";
import { protect } from "../middleware/authMiddleWare";
import { createRateLimiter } from "../middleware/security";
import {
  approveRequestBodySchema,
  canvasIdParamSchema,
  createCanvasBodySchema,
  declineRequestBodySchema,
  removeContributorParamsSchema,
  requestAccessBodySchema,
  validate,
} from "../middleware/validate";

const router = Router();

const inviteLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 25,
  message: "Too many access requests. Please try again later.",
});

router.post(
  "/",
  protect,
  validate({ body: createCanvasBodySchema }),
  createCanvas
);

router.get("/", protect, getCanvases);

router.delete(
  "/:_id",
  protect,
  validate({ params: canvasIdParamSchema }),
  deleteCanvas
);

router.get(
  "/:_id/invite-link",
  protect,
  validate({ params: canvasIdParamSchema }),
  getInviteLink
);

router.post(
  "/:_id/request-access",
  protect,
  inviteLimiter,
  validate({ params: canvasIdParamSchema, body: requestAccessBodySchema }),
  requestAccess
);

router.post(
  "/:_id/approve-request",
  protect,
  validate({ params: canvasIdParamSchema, body: approveRequestBodySchema }),
  approveRequest
);

router.post(
  "/:_id/decline-request",
  protect,
  validate({ params: canvasIdParamSchema, body: declineRequestBodySchema }),
  declineRequest
);

router.delete(
  "/:_id/contributors/:userId",
  protect,
  validate({ params: removeContributorParamsSchema }),
  removeContributor
);

export default router;
