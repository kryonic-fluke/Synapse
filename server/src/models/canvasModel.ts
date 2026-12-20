import { model, Schema } from "mongoose";

const canvasSchema = new Schema(
  {
    name: {
      type: String,
      required: true,
      default: "Untitled Canvas",
      trim: true,
      maxlength: 100,
    },
    owner: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    collaborators: [
      {
        type: Schema.Types.ObjectId,
        ref: "User",
      },
    ],
    inviteToken: {
      type: String,
      required: true,
      unique: true,
      select: false,
    },
    inviteTokenExpiresAt: {
      type: Date,
      required: true,
      select: false,
    },
  },
  { timestamps: true }
);

canvasSchema.index({ collaborators: 1, updatedAt: -1 });

export const Canvas = model("Canvas", canvasSchema);
