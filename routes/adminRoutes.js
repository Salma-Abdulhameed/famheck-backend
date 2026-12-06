import { Router } from "express";
import {
  getAdminAnalytics,
  listAdminBookings,
  listAdminProviders,
  reviewProviderVerification,
  resolveBookingDispute,
  listAdminUsers,
  createAdminManagedUser,
  toggleUserAccessStatus,
  getEnvironmentStatus,
} from "../controllers/adminController.js";
import { updateSiteHeroMedia } from "../controllers/providerController.js";
import { exportBookingsCsv, exportBookingsPdf } from "../controllers/reportController.js";
import { authMiddleware } from "../middlewares/authMiddleware.js";
import { requireRole } from "../middlewares/rbacMiddleware.js";
import upload from "../middlewares/uploadMiddleware.js";

const router = Router();

router.use(authMiddleware, requireRole("admin"));

router.get("/analytics", getAdminAnalytics);
router.get("/bookings", listAdminBookings);
router.get("/providers", listAdminProviders);
router.patch("/providers/:providerProfileId/verify", reviewProviderVerification);
router.patch("/bookings/:bookingId/dispute", resolveBookingDispute);
router.get("/users", listAdminUsers);
router.post("/users", createAdminManagedUser);
router.patch("/users/:userId/access", toggleUserAccessStatus);
router.get("/env-status", getEnvironmentStatus);
router.post("/site-media", upload.single("image"), updateSiteHeroMedia);
router.get("/reports/csv", exportBookingsCsv);
router.get("/reports/pdf", exportBookingsPdf);

export default router;
