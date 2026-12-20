import { model, Schema } from "mongoose";

const userSchema = new Schema(
  {
    firebaseUid: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      sparse: true,
      unique: true,
    },
    displayName: {
      type: String,
      required: true,
      default: "New User",
      trim: true,
      maxlength: 100,
    },
    photoURL: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
    },
    joinedCanvases: [{ type: Schema.Types.ObjectId, ref: "Canvas" }],
  },
  { timestamps: true }
);

export const User = model("User", userSchema);
