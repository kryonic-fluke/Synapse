import { Request, Response } from "express";
import * as admin from "firebase-admin";
import crypto from "crypto";
import { User } from "../models/userModel";
import { Canvas } from "../models/canvasModel";
import { firestoreDb } from "..";

const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const generateInviteToken = () => ({
  inviteToken: crypto.randomBytes(32).toString("hex"),
  inviteTokenExpiresAt: new Date(Date.now() + INVITE_TTL_MS),
});

const timingSafeEqualString = (a: string, b: string): boolean => {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
};

const syncCanvasAccessToFirestore = async (
  canvasId: string,
  ownerUid: string,
  collaboratorUids: string[]
) => {
  await firestoreDb
    .collection("canvases")
    .doc(canvasId)
    .set(
      {
        ownerUid,
        collaboratorUids: Array.from(new Set(collaboratorUids)),
      },
      { merge: true }
    );
};

const sendUserNotification = async (
  recipientFirebaseUid: string,
  payload: {
    type: "request_approved" | "request_declined" | "canvas_deleted";
    canvasId: string;
    canvasName: string;
    message: string;
  }
) => {
  await firestoreDb
    .collection("users")
    .doc(recipientFirebaseUid)
    .collection("notifications")
    .add({
      ...payload,
      createdAt: Date.now(),
    });
};

export const createCanvas = async (req: Request, res: Response) => {
  try {
    const { name } = req.body as { name?: string };
    const firebaseUid = req.user!.uid;

    const user = await User.findOne({ firebaseUid });
    if (!user) {
      return res
        .status(404)
        .json({ message: "Authenticated user not found in database." });
    }

    const canvasName = name || "Untitled Canvas";
    const { inviteToken, inviteTokenExpiresAt } = generateInviteToken();

    const newCanvas = await Canvas.create({
      name: canvasName,
      owner: user._id,
      collaborators: [user._id],
      inviteToken,
      inviteTokenExpiresAt,
    });

    const canvasId = newCanvas._id.toString();
    const canvasDocRef = firestoreDb.collection("canvases").doc(canvasId);

    try {
      await canvasDocRef.set({
        name: canvasName,
        ownerId: user._id.toString(),
        ownerUid: user.firebaseUid,
        collaboratorUids: [user.firebaseUid],
        createdAt: new Date(),
      });

      await Promise.all([
        canvasDocRef.collection("nodes").doc("_init").set({ initialized: true }),
        canvasDocRef.collection("edges").doc("_init").set({ initialized: true }),
        canvasDocRef
          .collection("pendingRequests")
          .doc("_init")
          .set({ initialized: true }),
      ]);
    } catch (firestoreError) {
      await Canvas.findByIdAndDelete(newCanvas._id).catch(() => {});
      throw firestoreError;
    }

    return res.status(201).json({
      _id: newCanvas._id,
      name: newCanvas.name,
      owner: { _id: user._id, firebaseUid: user.firebaseUid },
      collaborators: newCanvas.collaborators,
      createdAt: newCanvas.createdAt,
      updatedAt: newCanvas.updatedAt,
    });
  } catch (error) {
    console.error("Error creating canvas:", error);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

export const getInviteLink = async (req: Request, res: Response) => {
  try {
    const { _id } = req.params;

    const [requester, canvas] = await Promise.all([
      User.findOne({ firebaseUid: req.user!.uid }),
      Canvas.findById(_id).select("+inviteToken +inviteTokenExpiresAt"),
    ]);

    if (!requester || !canvas) {
      return res.status(404).json({ message: "Canvas not found." });
    }

    const isOwner = canvas.owner.toString() === requester._id.toString();
    const isCollaborator = canvas.collaborators.some(
      (id) => id.toString() === requester._id.toString()
    );

    if (!isOwner && !isCollaborator) {
      return res
        .status(403)
        .json({ message: "Forbidden: You do not have access to this canvas." });
    }

    const isExpired =
      !canvas.inviteToken ||
      !canvas.inviteTokenExpiresAt ||
      canvas.inviteTokenExpiresAt.getTime() <= Date.now();

    if (isExpired) {
      const freshInvite = generateInviteToken();
      canvas.inviteToken = freshInvite.inviteToken;
      canvas.inviteTokenExpiresAt = freshInvite.inviteTokenExpiresAt;
      await canvas.save();
    }

    const clientBaseUrl = process.env.CLIENT_URL || "http://localhost:5174";
    const inviteLink = `${clientBaseUrl}/join/${_id}/${canvas.inviteToken}`;
    return res.status(200).json({ inviteLink });
  } catch (error) {
    console.error("Error generating invite link:", error);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

export const requestAccess = async (req: Request, res: Response) => {
  const { _id } = req.params;
  const { inviteToken } = req.body as { inviteToken: string };
  const requestingFirebaseUid = req.user!.uid;

  try {
    const [canvas, requestingUser] = await Promise.all([
      Canvas.findById(_id).select("+inviteToken +inviteTokenExpiresAt"),
      User.findOne({ firebaseUid: requestingFirebaseUid }),
    ]);

    if (!canvas) {
      return res.status(404).json({ message: "Canvas not found." });
    }

    if (
      !canvas.inviteToken ||
      !canvas.inviteTokenExpiresAt ||
      canvas.inviteTokenExpiresAt.getTime() <= Date.now() ||
      !timingSafeEqualString(canvas.inviteToken, inviteToken)
    ) {
      return res
        .status(403)
        .json({ message: "Invalid or expired invite link." });
    }

    if (!requestingUser) {
      return res
        .status(404)
        .json({ message: "Requesting user profile not found." });
    }

    const alreadyCollaborator = canvas.collaborators.some(
      (id) => id.toString() === requestingUser._id.toString()
    );
    if (alreadyCollaborator) {
      return res
        .status(409)
        .json({ message: "You already have access to this canvas." });
    }

    const requestDocRef = firestoreDb
      .collection("canvases")
      .doc(_id)
      .collection("pendingRequests")
      .doc(requestingUser._id.toString());

    const tokenPhoto =
      typeof req.user?.picture === "string" &&
      req.user.picture.startsWith("https://")
        ? req.user.picture.slice(0, 500)
        : "";

    await requestDocRef.set({
      userId: requestingUser._id.toString(),
      userName: requestingUser.displayName,
      userEmail: requestingUser.email || "",
      userPhotoURL: tokenPhoto || requestingUser.photoURL || "",
      timestamp: new Date(),
    });

    return res.status(200).json({ message: "Access request sent successfully." });
  } catch (error) {
    console.error("Error in requestAccess controller:", error);
    return res
      .status(500)
      .json({ message: "Server error while processing your request." });
  }
};

export const approveRequest = async (req: Request, res: Response) => {
  const { _id: canvasId } = req.params;
  const { userIdToApprove } = req.body as { userIdToApprove: string };
  const ownerFirebaseUid = req.user!.uid;

  try {
    const canvas = await Canvas.findById(canvasId).populate<{
      owner: { _id: string; firebaseUid: string } | null;
    }>("owner", "firebaseUid");

    if (!canvas) {
      return res.status(404).json({ message: "Canvas not found." });
    }

    if (canvas.owner?.firebaseUid !== ownerFirebaseUid) {
      return res
        .status(403)
        .json({ message: "Forbidden: You are not the owner of this canvas." });
    }

    const userToApprove = await User.findById(userIdToApprove);
    if (!userToApprove) {
      return res
        .status(404)
        .json({ message: "User to approve was not found." });
    }

    await Promise.all([
      Canvas.updateOne(
        { _id: canvasId },
        { $addToSet: { collaborators: userToApprove._id } }
      ),
      User.updateOne(
        { _id: userToApprove._id },
        { $addToSet: { joinedCanvases: canvasId } }
      ),
    ]);

    const updatedCanvas = await Canvas.findById(canvasId).populate<{
      collaborators: { firebaseUid: string }[];
    }>("collaborators", "firebaseUid");

    await syncCanvasAccessToFirestore(
      canvasId,
      canvas.owner.firebaseUid,
      updatedCanvas?.collaborators.map((c) => c.firebaseUid) ?? []
    );

    await Promise.all([
      firestoreDb
        .collection("canvases")
        .doc(canvasId)
        .collection("pendingRequests")
        .doc(userIdToApprove)
        .delete(),
      sendUserNotification(userToApprove.firebaseUid, {
        type: "request_approved",
        canvasId,
        canvasName: canvas.name,
        message: `Your request to join "${canvas.name}" was approved!`,
      }).catch((err) => {
        console.warn("Failed to send approval notification:", err);
      }),
    ]);

    return res.status(200).json({ message: "User approved successfully." });
  } catch (error) {
    console.error("Error approving request:", error);
    return res
      .status(500)
      .json({ message: "Internal Server Error during approval." });
  }
};

export const declineRequest = async (req: Request, res: Response) => {
  const { _id: canvasId } = req.params;
  const { userIdToDecline } = req.body as { userIdToDecline: string };
  const ownerFirebaseUid = req.user!.uid;

  try {
    const canvas = await Canvas.findById(canvasId).populate<{
      owner: { firebaseUid: string } | null;
    }>("owner", "firebaseUid");

    if (!canvas) {
      return res.status(404).json({ message: "Canvas not found." });
    }

    if (canvas.owner?.firebaseUid !== ownerFirebaseUid) {
      return res
        .status(403)
        .json({ message: "Forbidden: You are not the owner." });
    }

    const [declinedUser] = await Promise.all([
      User.findById(userIdToDecline).select("firebaseUid"),
      firestoreDb
        .collection("canvases")
        .doc(canvasId)
        .collection("pendingRequests")
        .doc(userIdToDecline)
        .delete(),
    ]);

    if (declinedUser?.firebaseUid) {
      await sendUserNotification(declinedUser.firebaseUid, {
        type: "request_declined",
        canvasId,
        canvasName: canvas.name,
        message: `Your request to join "${canvas.name}" was declined.`,
      }).catch((err) => {
        console.warn("Failed to send decline notification:", err);
      });
    }

    return res.status(200).json({ message: "Request declined successfully." });
  } catch (error) {
    console.error("Error declining request:", error);
    return res.status(500).json({ message: "Internal Server Error." });
  }
};

export const getCanvases = async (req: Request, res: Response) => {
  try {
    const firebaseUid = req.user!.uid;
    const user = await User.findOne({ firebaseUid });

    if (!user) {
      return res.status(404).json({ message: "User not found." });
    }

    const canvases = await Canvas.find({ collaborators: user._id })
      .sort({ updatedAt: -1 })
      .populate("owner", "firebaseUid");

    const collaboratorIds = canvases.flatMap((canvas) =>
      canvas.collaborators.map((id) => id.toString())
    );
    const users = await User.find({ _id: { $in: collaboratorIds } }).select(
      "firebaseUid"
    );
    const uidByMongoId = new Map(
      users.map((dbUser) => [dbUser._id.toString(), dbUser.firebaseUid])
    );

    await Promise.all(
      canvases.map((canvas) => {
        const owner = canvas.owner as unknown as
          | { _id?: { toString(): string }; firebaseUid?: string }
          | undefined;
        const ownerUid =
          owner?.firebaseUid ?? uidByMongoId.get(owner?._id?.toString() ?? "");

        if (!ownerUid) return Promise.resolve();

        const collaboratorUids = canvas.collaborators
          .map((id) => uidByMongoId.get(id.toString()))
          .filter((uid): uid is string => Boolean(uid));

        return syncCanvasAccessToFirestore(
          canvas._id.toString(),
          ownerUid,
          collaboratorUids
        );
      })
    ).catch((error) => {
      console.error("Failed to sync canvas access to Firestore:", error);
    });

    return res.status(200).json(canvases);
  } catch (error) {
    console.error("Error fetching canvases:", error);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};

export const deleteCanvas = async (req: Request, res: Response) => {
  const { _id } = req.params;
  const firebaseUid = req.user!.uid;

  try {
    const [canvas, user] = await Promise.all([
      Canvas.findById(_id).populate<{
        collaborators: { firebaseUid: string }[];
      }>("collaborators", "firebaseUid"),
      User.findOne({ firebaseUid }),
    ]);

    if (!canvas) {
      return res.status(404).json({ message: "Canvas not found." });
    }

    if (!user) {
      return res.status(403).json({ message: "User not found." });
    }

    if (canvas.owner.toString() !== user._id.toString()) {
      return res
        .status(403)
        .json({ message: "Forbidden: You are not the owner of this canvas." });
    }

    const collaboratorUidsToNotify = canvas.collaborators
      .map((c) => c.firebaseUid)
      .filter((uid): uid is string => Boolean(uid) && uid !== firebaseUid);

    await Promise.all([
      Canvas.findByIdAndDelete(_id),
      User.updateMany(
        { joinedCanvases: _id },
        { $pull: { joinedCanvases: _id } }
      ),
    ]);

    const canvasDocRef = firestoreDb.collection("canvases").doc(_id);
    await firestoreDb.recursiveDelete(canvasDocRef);

    await Promise.all(
      collaboratorUidsToNotify.map((uid) =>
        sendUserNotification(uid, {
          type: "canvas_deleted",
          canvasId: _id,
          canvasName: canvas.name,
          message: `The canvas "${canvas.name}" was deleted by its owner.`,
        }).catch((err) => {
          console.warn("Failed to send canvas deletion notification:", err);
        })
      )
    );

    const bucketName = process.env.FIREBASE_STORAGE_BUCKET;
    if (bucketName) {
      await admin
        .storage()
        .bucket(bucketName)
        .deleteFiles({ prefix: `canvas-images/${_id}/` })
        .catch((err) => {
          console.warn(`Failed to clean up Storage files for canvas ${_id}:`, err);
        });
    }

    return res.status(200).json({ message: "Canvas deleted successfully." });
  } catch (error) {
    console.error("Server error during canvas deletion:", error);
    return res
      .status(500)
      .json({ message: "Server error during canvas deletion." });
  }
};

export const removeContributor = async (req: Request, res: Response) => {
  try {
    const { _id, userId: userIdToRemove } = req.params;

    const [requester, userToRemove, canvas] = await Promise.all([
      User.findOne({ firebaseUid: req.user!.uid }),
      User.findOne({ firebaseUid: userIdToRemove }),
      Canvas.findById(_id),
    ]);

    if (!requester || !canvas || !userToRemove) {
      return res.status(404).json({ message: "Canvas or user not found." });
    }

    const requesterId = requester._id.toString();
    const ownerId = canvas.owner.toString();
    const targetId = userToRemove._id.toString();

    const isOwner = requesterId === ownerId;
    const isSelf = requesterId === targetId;

    if (!isOwner && !isSelf) {
      return res.status(403).json({
        message: "Forbidden: only the owner can remove other contributors.",
      });
    }

    if (targetId === ownerId) {
      return res
        .status(400)
        .json({ message: "The canvas owner cannot be removed." });
    }

    const isCollaborator = canvas.collaborators.some(
      (id) => id.toString() === targetId
    );
    if (!isCollaborator) {
      return res
        .status(404)
        .json({ message: "User is not a contributor to this canvas." });
    }

    await Promise.all([
      Canvas.updateOne(
        { _id },
        { $pull: { collaborators: userToRemove._id } }
      ),
      User.updateOne(
        { _id: userToRemove._id },
        { $pull: { joinedCanvases: _id } }
      ),
      firestoreDb
        .collection("canvases")
        .doc(_id)
        .collection("presence")
        .doc(userToRemove.firebaseUid)
        .delete()
        .catch(() => {}),
    ]);

    const updatedCanvas = await Canvas.findById(_id).populate<{
      collaborators: { firebaseUid: string }[];
    }>("collaborators", "firebaseUid");
    const owner = await User.findById(updatedCanvas?.owner);

    if (owner && updatedCanvas) {
      await syncCanvasAccessToFirestore(
        _id,
        owner.firebaseUid,
        updatedCanvas.collaborators.map((c) => c.firebaseUid)
      );
    }

    return res.status(200).json({ message: "Contributor removed successfully." });
  } catch (error) {
    console.error("Error removing contributor:", error);
    return res.status(500).json({ message: "Internal Server Error" });
  }
};
