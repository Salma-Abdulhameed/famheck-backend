import { Router } from "express";
import {
  pollUpdates,
  getNotifications,
  markNotificationRead,
  markAllNotificationsRead,
} from "../controllers/pollingController.js";
import { authMiddleware } from "../middlewares/authMiddleware.js";

const router = Router();

router.get("/", authMiddleware, pollUpdates);
router.get("/notifications", authMiddleware, getNotifications);
router.patch("/notifications/read-all", authMiddleware, markAllNotificationsRead);
router.patch("/notifications/:id/read", authMiddleware, markNotificationRead);

export default router;
