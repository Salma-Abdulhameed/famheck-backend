import mongoose from "mongoose";
import { createHybridModel } from "../config/db.js";

const availabilitySlotSchema = new mongoose.Schema(
  {
    providerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    date: { type: String, required: true }, // YYYY-MM-DD
    startTime: { type: String, required: true }, // HH:MM
    endTime: { type: String, required: true }, // HH:MM
    isBooked: { type: Boolean, default: false },
    bookingId: { type: mongoose.Schema.Types.ObjectId, ref: "Booking", default: null },
  },
  { timestamps: true }
);

const AvailabilitySlot = createHybridModel(
  "AvailabilitySlot",
  availabilitySlotSchema,
  {
    isBooked: false,
    bookingId: null,
  },
  { providerId: "User", bookingId: "Booking" }
);

export default AvailabilitySlot;
