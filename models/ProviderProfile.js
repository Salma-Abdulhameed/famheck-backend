import mongoose from "mongoose";
import { createHybridModel } from "../config/db.js";

const documentSchema = new mongoose.Schema(
  {
    filename: { type: String, required: true },
    url: { type: String, required: true },
    mimetype: { type: String, required: true },
    label: { type: String, default: "Verification Document" },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const providerProfileSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    businessName: { type: String, required: true, trim: true },
    cnicLast4: { type: String, default: "0000" },
    categories: [{ type: String }],
    areas: [{ type: String }],
    bio: { type: String, default: "" },
    verificationStatus: {
      type: String,
      enum: ["Pending", "Approved", "Rejected"],
      default: "Pending",
    },
    verifiedBadge: { type: Boolean, default: false },
    rejectionReason: { type: String, default: "" },
    verifiedAt: { type: Date, default: null },
    documents: [documentSchema],
    ratingAvg: { type: Number, default: 0 },
    reviewCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

const ProviderProfile = createHybridModel(
  "ProviderProfile",
  providerProfileSchema,
  {
    cnicLast4: "0000",
    categories: [],
    areas: [],
    bio: "",
    verificationStatus: "Pending",
    verifiedBadge: false,
    rejectionReason: "",
    verifiedAt: null,
    documents: [],
    ratingAvg: 0,
    reviewCount: 0,
  },
  { userId: "User" }
);

export default ProviderProfile;
