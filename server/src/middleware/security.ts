import { Request, Response, NextFunction } from "express";
import { AuthenticatedRequest } from "./authMiddleWare";

export const securityHeaders = (
  _req: Request,
  res: Response,
  next: NextFunction
) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=()"
  );
  next();
};

interface RateLimitOptions {
  windowMs: number;
  max: number;
  message?: string;
}

interface Bucket {
  count: number;
  resetAt: number;
}

export const createRateLimiter = ({
  windowMs,
  max,
  message = "Too many requests, please try again later.",
}: RateLimitOptions) => {
  const store = new Map<string, Bucket>();
  const MAX_ENTRIES = 5000;

  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const now = Date.now();

    if (store.size > MAX_ENTRIES) {
      for (const [key, bucket] of store.entries()) {
        if (bucket.resetAt <= now) {
          store.delete(key);
        }
      }
    }

    const identity = req.user?.uid || req.ip || "anonymous";
    const key = `${req.baseUrl}:${identity}`;
    const existing = store.get(key);

    if (!existing || existing.resetAt <= now) {
      store.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    if (existing.count >= max) {
      const retryAfterSeconds = Math.ceil((existing.resetAt - now) / 1000);
      res.setHeader("Retry-After", String(Math.max(1, retryAfterSeconds)));
      return res.status(429).json({ message });
    }

    existing.count += 1;
    return next();
  };
};

export const errorHandler = (
  err: Error,
  _req: Request,
  res: Response,
  _next: NextFunction
) => {
  console.error("Unhandled server error:", err);

  if (err.name === "SyntaxError" && "body" in err) {
    return res.status(400).json({ message: "Invalid JSON payload." });
  }

  return res.status(500).json({ message: "Internal Server Error" });
};
