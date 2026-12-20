import { Request, Response, NextFunction } from "express";
import { z, ZodType } from "zod";
import { isValidObjectId } from "mongoose";

export const objectIdSchema = z
  .string()
  .trim()
  .refine((val) => isValidObjectId(val), { message: "Invalid resource ID." });

export const validate = <
  TBody extends ZodType = ZodType,
  TParams extends ZodType = ZodType,
>(schemas: {
  body?: TBody;
  params?: TParams;
}) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (schemas.params) {
      const parsedParams = schemas.params.safeParse(req.params);
      if (!parsedParams.success) {
        return res.status(400).json({
          message: parsedParams.error.issues[0]?.message || "Invalid URL parameters.",
        });
      }
      req.params = parsedParams.data as Record<string, string>;
    }

    if (schemas.body) {
      const parsedBody = schemas.body.safeParse(req.body);
      if (!parsedBody.success) {
        return res.status(400).json({
          message: parsedBody.error.issues[0]?.message || "Invalid request body.",
        });
      }
      req.body = parsedBody.data;
    }

    return next();
  };
};

export const canvasIdParamSchema = z.object({
  _id: objectIdSchema,
});

export const createCanvasBodySchema = z.object({
  name: z.string().trim().min(1, "Canvas name cannot be empty.").max(100).optional(),
});

export const requestAccessBodySchema = z.object({
  inviteToken: z.string().trim().min(16, "Invalid invite token.").max(256),
});

export const approveRequestBodySchema = z.object({
  userIdToApprove: objectIdSchema,
});

export const declineRequestBodySchema = z.object({
  userIdToDecline: objectIdSchema,
});

export const removeContributorParamsSchema = z.object({
  _id: objectIdSchema,
  userId: z.string().trim().min(1, "User ID is required.").max(128),
});

export const analyzeProjectBodySchema = z.object({
  stats: z.object({
    nodeCountsByType: z.record(z.string().max(64), z.number().int().min(0).max(10000)),
    nodeCountsByCategory: z.record(z.string().max(64), z.number().int().min(0).max(10000)),
    checklistProgress: z.object({
      totalTasks: z.number().int().min(0).max(50000),
      completedTasks: z.number().int().min(0).max(50000),
      incompleteTasks: z.number().int().min(0).max(50000),
      completionPercentage: z.number().min(0).max(100),
      details: z
        .array(
          z.object({
            id: z.string().max(128),
            title: z.string().max(200),
            total: z.number().int().min(0).max(10000),
            completed: z.number().int().min(0).max(10000),
            percentage: z.number().min(0).max(100),
          })
        )
        .max(200),
    }),
  }),
});

export const categorizeNodesBodySchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(128),
        text: z.string().trim().min(1).max(4000),
      })
    )
    .max(50, "You can categorize up to 50 nodes at once."),
});
