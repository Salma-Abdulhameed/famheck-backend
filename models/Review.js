import mongoose from "mongoose";
import { createHybridModel } from "../config/db.js";

const reviewSchema = new mongoose.Schema(
  {
    bookingId: { type: mongoose.Schema.Types.ObjectId, ref: "Booking", required: true, unique: true },
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    providerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    serviceId: { type: mongoose.Schema.Types.ObjectId, ref: "Service", required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, default: "", trim: true, maxlength: 800 },
  },
  { timestamps: true }
);

const Review = createHybridModel(
  "Review",
  reviewSchema,
  { comment: "" },
  {
    bookingId: "Booking",
    customerId: "User",
    providerId: "User",
    serviceId: "Service",
  }
);

export default Review;
