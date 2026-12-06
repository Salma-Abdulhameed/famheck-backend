import { Router } from "express";
import {
  register,
  login,
  getMe,
  updatePreferences,
  getAdminStatus,
} from "../controllers/authController.js";
import { authMiddleware } from "../middlewares/authMiddleware.js";

const router = Router();

router.get("/admin-status", getAdminStatus);
router.post("/register", register);
router.post("/login", login);
router.get("/me", authMiddleware, getMe);
router.patch("/preferences", authMiddleware, updatePreferences);

export default router;
