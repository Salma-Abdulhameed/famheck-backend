import Booking from "../models/Booking.js";
import AvailabilitySlot from "../models/AvailabilitySlot.js";

function extractId(val) {
  if (!val) return "";
  if (typeof val === "object" && val._id) return String(val._id);
  return String(val);
}

export async function verifyBookingAccess(req, res, next) {
  try {
    const bookingId = req.params.id || req.params.bookingId;
    const booking = await Booking.findById(bookingId);
    if (!booking) {
      return res.status(404).json({ message: "Booking not found." });
    }

    const userId = String(req.user._id);
    const role = req.user.role;

    const isCustomerOwner = extractId(booking.customerId) === userId;
    const isAssignedProvider = extractId(booking.providerId) === userId;

    if (role === "admin" || isCustomerOwner || isAssignedProvider) {
      req.booking = booking;
      return next();
    }

    return res.status(403).json({
      message: "Ownership check failed: you do not have access to this booking.",
    });
  } catch (err) {
    next(err);
  }
}

export async function verifySlotOwner(req, res, next) {
  try {
    const slot = await AvailabilitySlot.findById(req.params.slotId);
    if (!slot) {
      return res.status(404).json({ message: "Availability slot not found." });
    }

    if (
      req.user.role !== "admin" &&
      extractId(slot.providerId) !== String(req.user._id)
    ) {
      return res.status(403).json({
        message: "Ownership check failed: slot belongs to another provider.",
      });
    }

    req.slot = slot;
    next();
  } catch (err) {
    next(err);
  }
}
