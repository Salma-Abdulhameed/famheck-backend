import { Router } from "express";
import {
  listServices,
  listProviders,
  getProviderAvailability,
  getMyProviderProfile,
  applyOrUpdateProfile,
  createProviderService,
  updateServiceImage,
  getSiteMedia,
  createAvailabilitySlot,
  deleteAvailabilitySlot,
  getProviderReviews,
} from "../controllers/providerController.js";
import { authMiddleware } from "../middlewares/authMiddleware.js";
import { requireRole } from "../middlewares/rbacMiddleware.js";
import { verifySlotOwner } from "../middlewares/ownershipMiddleware.js";
import upload from "../middlewares/uploadMiddleware.js";

const router = Router();

// Public marketplace discovery endpoints
router.get("/services", listServices);
router.get("/site-media", getSiteMedia);
router.get("/list", listProviders);
router.get("/:providerId/availability", getProviderAvailability);
router.get("/:providerId/reviews", getProviderReviews);

// Sample verification PDF preview endpoint for seeded providers
router.get("/sample-doc/:name", (req, res) => {
  const safeName = String(req.params.name || "document").replace(/[^a-zA-Z0-9_.-]/g, "");
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.send(
    `Sahulat Verified Credential Record\nDocument: ${safeName}\nStatus: Verified on Sahulat Trust Registry\nNote: Sample synthetic document for demonstration.`
  );
});

// Provider workspace endpoints
router.get("/me/dashboard", authMiddleware, requireRole("provider"), getMyProviderProfile);
router.post(
  "/me/profile",
  authMiddleware,
  requireRole("provider"),
  upload.array("documents", 5),
  applyOrUpdateProfile
);
router.post(
  "/me/services",
  authMiddleware,
  requireRole("provider"),
  upload.single("image"),
  createProviderService
);
router.patch(
  "/me/services/:serviceId/image",
  authMiddleware,
  requireRole("provider", "admin"),
  upload.single("image"),
  updateServiceImage
);
router.post("/me/availability", authMiddleware, requireRole("provider"), createAvailabilitySlot);
router.delete(
  "/me/availability/:slotId",
  authMiddleware,
  requireRole("provider", "admin"),
  verifySlotOwner,
  deleteAvailabilitySlot
);

export default router;
