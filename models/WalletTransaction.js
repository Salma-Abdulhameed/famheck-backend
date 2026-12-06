import mongoose from "mongoose";
import { createHybridModel } from "../config/db.js";

const walletTransactionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    type: {
      type: String,
      enum: ["TopUp", "BookingPayment", "Refund"],
      required: true,
    },
    amount: { type: Number, required: true },
    balanceAfter: { type: Number, required: true },
    idempotencyKey: { type: String, required: true, unique: true, index: true },
    bookingId: { type: mongoose.Schema.Types.ObjectId, ref: "Booking", default: null },
    trackingNumber: { type: String, default: "" },
    description: { type: String, required: true },
  },
  { timestamps: true }
);

const WalletTransaction = createHybridModel(
  "WalletTransaction",
  walletTransactionSchema,
  {
    bookingId: null,
    trackingNumber: "",
  },
  { userId: "User", bookingId: "Booking" }
);

export default WalletTransaction;
