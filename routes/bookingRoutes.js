import { Router } from "express";
import {
  createBooking,
  listMyBookings,
  getBookingById,
  updateBookingStatus,
  flagBookingDispute,
  submitReview,
  getPublicTracking,
  getBookingReceipt,
} from "../controllers/bookingController.js";
import { authMiddleware } from "../middlewares/authMiddleware.js";
import { requireRole } from "../middlewares/rbacMiddleware.js";
import { verifyBookingAccess } from "../middlewares/ownershipMiddleware.js";

const router = Router();

// Public QR tracking endpoint (anonymized safe fields only)
router.get("/track/:trackingNumber", getPublicTracking);

// Protected booking endpoints
router.post("/", authMiddleware, requireRole("customer"), createBooking);
router.get("/", authMiddleware, listMyBookings);
router.get("/:id", authMiddleware, verifyBookingAccess, getBookingById);
router.patch("/:id/status", authMiddleware, verifyBookingAccess, updateBookingStatus);
router.post("/:id/dispute", authMiddleware, verifyBookingAccess, flagBookingDispute);
router.post("/:id/review", authMiddleware, requireRole("customer"), verifyBookingAccess, submitReview);
router.get("/:id/receipt", authMiddleware, verifyBookingAccess, getBookingReceipt);

export default router;
