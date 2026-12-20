import { Response } from "express";
import { User } from "../models/userModel";
import { AuthenticatedRequest } from "../middleware/authMiddleWare";

const sanitizePhotoUrl = (raw: unknown): string => {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed.startsWith("https://") || trimmed.length > 500) return "";
  return trimmed;
};

export const createOrUpdateUser = async (
  req: AuthenticatedRequest,
  res: Response
) => {
  try {
    const firebaseUid = req.user?.uid;
    const tokenEmail = req.user?.email?.trim().toLowerCase();
    const tokenName =
      (typeof req.user?.name === "string" && req.user.name.trim()) ||
      (tokenEmail ? tokenEmail.split("@")[0] : "New User");
    const tokenPhotoURL = sanitizePhotoUrl(req.user?.picture);

    if (!firebaseUid) {
      return res.status(401).json({ message: "Not authorized." });
    }

    const updateSet: Record<string, string> = {
      displayName: tokenName.slice(0, 100),
    };
    if (tokenEmail) {
      updateSet.email = tokenEmail;
    }
    if (tokenPhotoURL) {
      updateSet.photoURL = tokenPhotoURL;
    }

    const user = await User.findOneAndUpdate(
      { firebaseUid },
      {
        $set: updateSet,
        $setOnInsert: { firebaseUid },
      },
      {
        new: true,
        upsert: true,
        setDefaultsOnInsert: true,
      }
    );

    return res.status(200).json(user);
  } catch (error) {
    console.error("Error in createOrUpdateUser:", error);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};
