import mongoose from "mongoose";
import { createHybridModel } from "../config/db.js";

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, default: "" },
    passwordHash: { type: String, required: true },
    role: {
      type: String,
      enum: ["customer", "provider", "admin"],
      default: "customer",
    },
    area: { type: String, default: "Gulberg, Lahore" },
    walletBalance: { type: Number, default: 5000, min: 0 },
    language: { type: String, enum: ["en", "ur"], default: "en" },
    isActive: { type: Boolean, default: true },
    blockedReason: { type: String, default: "" },
    blockedAt: { type: Date, default: null },
    isSeedDemo: { type: Boolean, default: false },
  },
  { timestamps: true }
);

const User = createHybridModel("User", userSchema, {
  phone: "",
  role: "customer",
  area: "Gulberg, Lahore",
  walletBalance: 5000,
  language: "en",
  isActive: true,
  blockedReason: "",
  blockedAt: null,
  isSeedDemo: false,
});

export default User;
