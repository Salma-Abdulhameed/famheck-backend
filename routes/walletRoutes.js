import { Router } from "express";
import {
  getWallet,
  topUpWallet,
  payBookingWithWallet,
} from "../controllers/walletController.js";
import { authMiddleware } from "../middlewares/authMiddleware.js";
import { requireRole } from "../middlewares/rbacMiddleware.js";
import { verifyBookingAccess } from "../middlewares/ownershipMiddleware.js";

const router = Router();

router.get("/", authMiddleware, getWallet);
router.post("/topup", authMiddleware, requireRole("customer"), topUpWallet);
router.post(
  "/pay/:bookingId",
  authMiddleware,
  requireRole("customer"),
  verifyBookingAccess,
  payBookingWithWallet
);

export default router;
