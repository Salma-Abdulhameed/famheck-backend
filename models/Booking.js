import mongoose from "mongoose";
import { createHybridModel } from "../config/db.js";

export const BOOKING_STATUSES = [
  "Requested",
  "Accepted",
  "On the way",
  "In Progress",
  "Completed",
  "Cancelled",
];

export const VALID_STATUS_TRANSITIONS = {
  Requested: ["Accepted", "Cancelled"],
  Accepted: ["On the way", "In Progress", "Cancelled"],
  "On the way": ["In Progress", "Cancelled"],
  "In Progress": ["Completed", "Cancelled"],
  Completed: [],
  Cancelled: [],
};

const statusHistoryEntrySchema = new mongoose.Schema(
  {
    status: { type: String, enum: BOOKING_STATUSES, required: true },
    timestamp: { type: Date, default: Date.now, immutable: true },
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: "User", immutable: true },
    actorRole: { type: String, required: true, immutable: true },
    actorName: { type: String, required: true, immutable: true },
    note: { type: String, default: "", immutable: true },
  },
  { _id: false }
);

const disputeSchema = new mongoose.Schema(
  {
    isFlagged: { type: Boolean, default: false },
    reason: { type: String, default: "" },
    details: { type: String, default: "" },
    status: {
      type: String,
      enum: ["None", "Open", "Under Review", "Resolved"],
      default: "None",
    },
    raisedByRole: { type: String, default: "" },
    raisedAt: { type: Date, default: null },
    resolutionNote: { type: String, default: "" },
    resolvedAt: { type: Date, default: null },
  },
  { _id: false }
);

const bookingSchema = new mongoose.Schema(
  {
    trackingNumber: { type: String, required: true, unique: true, index: true },
    receiptNumber: { type: String, required: true },
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    providerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    serviceId: { type: mongoose.Schema.Types.ObjectId, ref: "Service", required: true },
    slotId: { type: mongoose.Schema.Types.ObjectId, ref: "AvailabilitySlot", default: null },
    category: { type: String, required: true },
    area: { type: String, required: true },
    address: { type: String, required: true },
    scheduledDate: { type: String, required: true },
    scheduledTime: { type: String, required: true },
    estimatedEtaMinutes: { type: Number, default: 35 },
    notes: { type: String, default: "" },
    basePrice: { type: Number, required: true },
    platformFee: { type: Number, required: true },
    totalAmount: { type: Number, required: true },
    paymentStatus: {
      type: String,
      enum: ["Unpaid", "Paid", "Refunded"],
      default: "Unpaid",
    },
    paymentMethod: { type: String, default: "SahulatWallet" },
    status: {
      type: String,
      enum: BOOKING_STATUSES,
      default: "Requested",
    },
    statusHistory: {
      type: [statusHistoryEntrySchema],
      default: [],
    },
    disputeFlag: {
      type: disputeSchema,
      default: () => ({
        isFlagged: false,
        reason: "",
        details: "",
        status: "None",
        raisedByRole: "",
        raisedAt: null,
        resolutionNote: "",
        resolvedAt: null,
      }),
    },
    hasReview: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// Guard immutable statusHistory entries: existing entries cannot be edited or removed
bookingSchema.pre("save", function (next) {
  if (!this.isNew && this.isModified("statusHistory")) {
    const prevCount = this._originalStatusHistoryLength ?? 0;
    if (this.statusHistory.length < prevCount) {
      return next(new Error("statusHistory is append-only and cannot be truncated."));
    }
  }
  next();
});

bookingSchema.post("init", function (doc) {
  doc._originalStatusHistoryLength = Array.isArray(doc.statusHistory)
    ? doc.statusHistory.length
    : 0;
});

const Booking = createHybridModel(
  "Booking",
  bookingSchema,
  {
    slotId: null,
    estimatedEtaMinutes: 35,
    notes: "",
    paymentStatus: "Unpaid",
    paymentMethod: "SahulatWallet",
    status: "Requested",
    statusHistory: [],
    disputeFlag: {
      isFlagged: false,
      reason: "",
      details: "",
      status: "None",
      raisedByRole: "",
      raisedAt: null,
      resolutionNote: "",
      resolvedAt: null,
    },
    hasReview: false,
  },
  {
    customerId: "User",
    providerId: "User",
    serviceId: "Service",
    slotId: "AvailabilitySlot",
  }
);

export default Booking;
