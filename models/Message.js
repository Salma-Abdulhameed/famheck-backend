import mongoose from "mongoose";
import { createHybridModel } from "../config/db.js";

const messageSchema = new mongoose.Schema(
  {
    bookingId: { type: mongoose.Schema.Types.ObjectId, ref: "Booking", required: true, index: true },
    senderId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    senderRole: { type: String, required: true },
    senderName: { type: String, required: true },
    recipientId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    body: { type: String, required: true, trim: true, maxlength: 1500 },
    isRead: { type: Boolean, default: false },
  },
  { timestamps: true }
);

const Message = createHybridModel(
  "Message",
  messageSchema,
  { isRead: false },
  { bookingId: "Booking", senderId: "User", recipientId: "User" }
);

export default Message;
