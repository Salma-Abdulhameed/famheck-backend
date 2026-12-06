import mongoose from "mongoose";
import { createHybridModel } from "../config/db.js";

const serviceSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    titleUr: { type: String, default: "" },
    category: {
      type: String,
      enum: ["Home Services", "Health Appointments", "Bills & Errands", "Tutoring"],
      required: true,
    },
    area: { type: String, required: true },
    basePrice: { type: Number, required: true, min: 0 },
    platformFee: { type: Number, default: 150, min: 0 },
    durationMinutes: { type: Number, default: 60 },
    estimatedEtaMinutes: { type: Number, default: 35 },
    description: { type: String, required: true },
    descriptionUr: { type: String, default: "" },
    imageUrl: { type: String, default: "" },
    providerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const Service = createHybridModel(
  "Service",
  serviceSchema,
  {
    titleUr: "",
    platformFee: 150,
    durationMinutes: 60,
    estimatedEtaMinutes: 35,
    descriptionUr: "",
    imageUrl: "",
    isActive: true,
  },
  { providerId: "User" }
);

export default Service;
