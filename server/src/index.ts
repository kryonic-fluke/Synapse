import express, { Request, Response } from "express";
import cors from "cors";
import dotenv from "dotenv";
import mongoose from "mongoose";
import * as admin from "firebase-admin";

import userRoutes from "./routes/userRoutes";
import canvasRoutes from "./routes/canvasRoutes";
import aiRoutes from "./routes/aiRoutes";
import {
  createRateLimiter,
  errorHandler,
  securityHeaders,
} from "./middleware/security";

dotenv.config();

if (admin.apps.length === 0) {
  let appOptions: admin.AppOptions = {};

  if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    appOptions = {};
    console.log(
      "Firebase credentials sourced from GOOGLE_APPLICATION_CREDENTIALS."
    );
  } else if (process.env.FIREBASE_SERVICE_ACCOUNT) {
    appOptions = {
      credential: admin.credential.cert(
        JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)
      ),
    };
  } else if (process.env.NODE_ENV !== "production" && !process.env.NETLIFY) {
    const candidates = [
      "../../serviceAccountKey.json",
      "../../../serviceAccountKey.json",
    ];

    let serviceAccount: admin.ServiceAccount | undefined;
    for (const candidate of candidates) {
      try {
        // Local development fallback only.
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        serviceAccount = require(candidate);
        break;
      } catch {
        // Try the next local path.
      }
    }

    if (!serviceAccount) {
      throw new Error("Firebase credentials not configured properly.");
    }

    appOptions = {
      credential: admin.credential.cert(serviceAccount),
    };
  } else {
    throw new Error(
      "FIREBASE_SERVICE_ACCOUNT or GOOGLE_APPLICATION_CREDENTIALS must be set."
    );
  }

  admin.initializeApp(appOptions);
  console.log("Firebase Admin SDK Initialized.");
}

export const firestoreDb = admin.firestore();

export const app = express();
app.disable("x-powered-by");

const port = process.env.PORT || 5001;

const allowedOrigins = Array.from(
  new Set(
    [
      ...(process.env.ALLOWED_ORIGINS
        ? process.env.ALLOWED_ORIGINS.split(",").map((o) => o.trim())
        : []),
      process.env.CLIENT_URL,
      process.env.URL,
      "https://synapse-workspace.netlify.app",
      ...(process.env.NODE_ENV !== "production"
        ? ["http://localhost:5174"]
        : []),
    ].filter((origin): origin is string => Boolean(origin))
  )
);

app.use(securityHeaders);
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error("Origin not allowed by CORS."));
    },
    credentials: true,
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);
app.use(express.json({ limit: "256kb" }));

const apiLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 300,
});
app.use(apiLimiter);

app.use("/users", userRoutes);
app.use("/canvases", canvasRoutes);
app.use("/ai", aiRoutes);

app.get("/", (_req: Request, res: Response) => {
  res.json({ message: "API is working", timestamp: new Date().toISOString() });
});

app.use(errorHandler);

let cachedConnection: mongoose.Connection | null = null;

export const connectToDatabase = async () => {
  if (cachedConnection && mongoose.connection.readyState === 1) {
    return cachedConnection;
  }

  const mongoURI =
    process.env.MONGODB_URI ||
    (process.env.MONGO_USER && process.env.MONGO_PASSWORD
      ? `mongodb+srv://${encodeURIComponent(process.env.MONGO_USER)}:${encodeURIComponent(process.env.MONGO_PASSWORD)}@clustercanva0.4bwgyeq.mongodb.net/creative-canvas-db`
      : undefined);

  if (!mongoURI) {
    throw new Error(
      "MONGODB_URI (or MONGO_USER and MONGO_PASSWORD) must be configured."
    );
  }

  const connection = await mongoose.connect(mongoURI);
  cachedConnection = connection.connection;
  console.log("Database connection established successfully.");

  return cachedConnection;
};

if (!process.env.NETLIFY) {
  connectToDatabase()
    .then(() => {
      app.listen(port, () => {
        console.log(`[server]: Server is running at http://localhost:${port}`);
      });
    })
    .catch((err) => {
      console.error("Failed to start server:", err);
      process.exit(1);
    });
}
