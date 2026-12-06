import { Router } from "express";
import { getBookingMessages, sendBookingMessage } from "../controllers/chatController.js";
import { authMiddleware } from "../middlewares/authMiddleware.js";
import { verifyBookingAccess } from "../middlewares/ownershipMiddleware.js";

const router = Router();

router.get("/:bookingId", authMiddleware, verifyBookingAccess, getBookingMessages);
router.post("/:bookingId", authMiddleware, verifyBookingAccess, sendBookingMessage);

export default router;
