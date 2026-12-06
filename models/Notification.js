import mongoose from "mongoose";
import { createHybridModel } from "../config/db.js";

const notificationSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    type: {
      type: String,
      enum: ["booking", "status", "chat", "wallet", "verification", "dispute"],
      default: "booking",
    },
    title: { type: String, required: true },
    titleUr: { type: String, default: "" },
    message: { type: String, required: true },
    messageUr: { type: String, default: "" },
    bookingId: { type: mongoose.Schema.Types.ObjectId, ref: "Booking", default: null },
    trackingNumber: { type: String, default: "" },
    isRead: { type: Boolean, default: false },
  },
  { timestamps: true }
);

const Notification = createHybridModel(
  "Notification",
  notificationSchema,
  {
    type: "booking",
    titleUr: "",
    messageUr: "",
    bookingId: null,
    trackingNumber: "",
    isRead: false,
  },
  { userId: "User", bookingId: "Booking" }
);

export default Notification;
