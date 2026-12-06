import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import Service from "../models/Service.js";
import ProviderProfile from "../models/ProviderProfile.js";
import AvailabilitySlot from "../models/AvailabilitySlot.js";
import Review from "../models/Review.js";
import Notification from "../models/Notification.js";
import User from "../models/User.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SITE_MEDIA_FILE = path.resolve(__dirname, "../data/site-media.json");
const DEFAULT_HERO_IMAGE = "/src/assets/images/hero_editorial_concierge_1796544495078.jpg";

function resolveUploadedUrl(file) {
  if (!file) return "";
  return file.path && file.path.startsWith("http")
    ? file.path
    : `/uploads/providers/${file.filename}`;
}

function readSiteMedia() {
  try {
    if (fs.existsSync(SITE_MEDIA_FILE)) {
      const raw = JSON.parse(fs.readFileSync(SITE_MEDIA_FILE, "utf8"));
      return { heroImageUrl: raw?.heroImageUrl || DEFAULT_HERO_IMAGE };
    }
  } catch {
    // ignore read error and fall back
  }
  return { heroImageUrl: DEFAULT_HERO_IMAGE };
}

function toIdStr(val) {
  if (!val) return "";
  if (typeof val === "object" && val._id) return String(val._id);
  return String(val);
}

export async function listServices(req, res, next) {
  try {
    const { category, area, search } = req.query;
    const filter = { isActive: true };
    if (category && category !== "All") {
      filter.category = String(category);
    }
    if (area && area !== "All") {
      filter.area = { $regex: String(area), $options: "i" };
    }

    const services = await Service.find(filter).populate("providerId", "name area").lean();
    const profiles = await ProviderProfile.find({}).lean();
    const profileMap = new Map(profiles.map((p) => [toIdStr(p.userId), p]));

    let enriched = services.map((svc) => {
      const pid = toIdStr(svc.providerId);
      const profile = profileMap.get(pid);
      return {
        ...svc,
        providerName: svc.providerId?.name || "Verified Specialist",
        providerBusinessName: profile?.businessName || svc.providerId?.name || "Sahulat Partner",
        verifiedBadge: Boolean(profile?.verifiedBadge),
        verificationStatus: profile?.verificationStatus || "Pending",
        ratingAvg: Number(profile?.ratingAvg || 0),
        reviewCount: Number(profile?.reviewCount || 0),
      };
    });

    if (search && String(search).trim()) {
      const q = String(search).trim().toLowerCase();
      enriched = enriched.filter(
        (s) =>
          s.title.toLowerCase().includes(q) ||
          (s.titleUr && s.titleUr.includes(q)) ||
          s.category.toLowerCase().includes(q) ||
          s.area.toLowerCase().includes(q) ||
          s.providerBusinessName.toLowerCase().includes(q)
      );
    }

    return res.json({ services: enriched });
  } catch (err) {
    next(err);
  }
}

export async function listProviders(req, res, next) {
  try {
    const profiles = await ProviderProfile.find({ verificationStatus: "Approved" })
      .populate("userId", "name area")
      .lean();
    return res.json({ providers: profiles });
  } catch (err) {
    next(err);
  }
}

export async function getProviderAvailability(req, res, next) {
  try {
    const { providerId } = req.params;
    const { date } = req.query;
    const filter = { providerId };
    if (date) filter.date = String(date);

    const slots = await AvailabilitySlot.find(filter).sort({ date: 1, startTime: 1 }).lean();
    return res.json({ slots });
  } catch (err) {
    next(err);
  }
}

export async function getMyProviderProfile(req, res, next) {
  try {
    let profile = await ProviderProfile.findOne({ userId: req.user._id }).lean();
    if (!profile) {
      profile = await ProviderProfile.create({
        userId: req.user._id,
        businessName: `${req.user.name} Services`,
        categories: ["Home Services"],
        areas: [req.user.area || "Gulberg III, Lahore"],
        verificationStatus: "Pending",
        verifiedBadge: false,
      });
    }
    const myServices = await Service.find({ providerId: req.user._id }).lean();
    const mySlots = await AvailabilitySlot.find({ providerId: req.user._id })
      .sort({ date: 1, startTime: 1 })
      .lean();
    const myReviews = await Review.find({ providerId: req.user._id })
      .populate("customerId", "name")
      .sort({ createdAt: -1 })
      .lean();

    return res.json({
      profile,
      services: myServices,
      slots: mySlots,
      reviews: myReviews,
    });
  } catch (err) {
    next(err);
  }
}

export async function applyOrUpdateProfile(req, res, next) {
  try {
    const { businessName, cnicLast4, categories, areas, bio, docLabel } = req.body || {};
    let profile = await ProviderProfile.findOne({ userId: req.user._id });
    if (!profile) {
      profile = await ProviderProfile.create({
        userId: req.user._id,
        businessName: businessName?.trim() || `${req.user.name} Services`,
      });
    }

    if (typeof businessName === "string" && businessName.trim()) {
      profile.businessName = businessName.trim();
    }
    if (typeof cnicLast4 === "string" && /^\d{4}$/.test(cnicLast4.trim())) {
      profile.cnicLast4 = cnicLast4.trim();
    }
    if (categories) {
      profile.categories = Array.isArray(categories)
        ? categories
        : String(categories).split(",").map((s) => s.trim()).filter(Boolean);
    }
    if (areas) {
      profile.areas = Array.isArray(areas)
        ? areas
        : String(areas).split(",").map((s) => s.trim()).filter(Boolean);
    }
    if (typeof bio === "string") {
      profile.bio = bio.trim();
    }

    const uploadedFiles = Array.isArray(req.files) ? req.files : [];
    if (uploadedFiles.length > 0) {
      const existingDocs = Array.isArray(profile.documents) ? profile.documents : [];
      const newDocs = uploadedFiles.map((f) => ({
        filename: f.originalname || f.filename,
        url: f.path && f.path.startsWith("http")
          ? f.path
          : `/uploads/providers/${f.filename}`,
        mimetype: f.mimetype,
        label: docLabel || "Verification Document",
        uploadedAt: new Date().toISOString(),
      }));
      profile.documents = [...existingDocs, ...newDocs];
      if (profile.verificationStatus === "Rejected") {
        profile.verificationStatus = "Pending";
        profile.rejectionReason = "";
      }
    }

    await profile.save();

    // Notify admins when documents are submitted
    if (uploadedFiles.length > 0) {
      const admins = await User.find({ role: "admin" }).lean();
      for (const admin of admins) {
        await Notification.create({
          userId: admin._id,
          type: "verification",
          title: "Provider Verification Submitted",
          titleUr: "تصدیقی دستاویزات موصول",
          message: `${profile.businessName} uploaded ${uploadedFiles.length} verification file(s).`,
          messageUr: `${profile.businessName} نے تصدیق کے لیے دستاویزات اپ لوڈ کی ہیں۔`,
        });
      }
    }

    return res.json({ profile });
  } catch (err) {
    next(err);
  }
}

export async function createProviderService(req, res, next) {
  try {
    const { title, titleUr, category, area, basePrice, durationMinutes, estimatedEtaMinutes, description } = req.body || {};
    if (!title || !category || !area || !basePrice) {
      return res.status(400).json({ message: "Title, category, area, and basePrice are required." });
    }
    const numPrice = Number(basePrice);
    if (Number.isNaN(numPrice) || numPrice <= 0) {
      return res.status(400).json({ message: "Base price must be a positive number." });
    }

    const imageByCategory = {
      "Home Services": "/src/assets/images/service_ac_tuneup_1796544495708.jpg",
      "Health Appointments": "/src/assets/images/service_home_physician_1796544496795.jpg",
      Tutoring: "/src/assets/images/service_olevel_tutoring_1796544498549.jpg",
      "Bills & Errands": "/src/assets/images/service_utility_concierge_1796544497920.jpg",
    };

    const uploadedUrl =
      req.file && req.file.mimetype !== "application/pdf"
        ? resolveUploadedUrl(req.file)
        : "";

    const service = await Service.create({
      title: String(title).trim(),
      titleUr: typeof titleUr === "string" ? titleUr.trim() : "",
      category,
      area: String(area).trim(),
      basePrice: numPrice,
      platformFee: Math.max(80, Math.round(numPrice * 0.05)),
      durationMinutes: Number(durationMinutes) || 60,
      estimatedEtaMinutes: Number(estimatedEtaMinutes) || 35,
      description: String(description || "Verified Sahulat doorstep service.").trim(),
      imageUrl: uploadedUrl || (imageByCategory[category] ?? ""),
      providerId: req.user._id,
    });

    return res.status(201).json({ service });
  } catch (err) {
    next(err);
  }
}

export async function updateServiceImage(req, res, next) {
  try {
    if (!req.file || req.file.mimetype === "application/pdf") {
      return res.status(400).json({ message: "Please select an image file (JPG, PNG, or WEBP)." });
    }
    const service = await Service.findById(req.params.serviceId);
    if (!service) {
      return res.status(404).json({ message: "Service listing not found." });
    }
    if (req.user.role !== "admin" && toIdStr(service.providerId) !== String(req.user._id)) {
      return res.status(403).json({ message: "You do not have permission to update this service image." });
    }
    service.imageUrl = resolveUploadedUrl(req.file);
    await service.save();
    return res.json({ service });
  } catch (err) {
    next(err);
  }
}

export async function getSiteMedia(req, res) {
  return res.json(readSiteMedia());
}

export async function updateSiteHeroMedia(req, res, next) {
  try {
    if (!req.file || req.file.mimetype === "application/pdf") {
      return res.status(400).json({ message: "Please select an image file (JPG, PNG, or WEBP)." });
    }
    const heroImageUrl = resolveUploadedUrl(req.file);
    fs.mkdirSync(path.dirname(SITE_MEDIA_FILE), { recursive: true });
    fs.writeFileSync(SITE_MEDIA_FILE, JSON.stringify({ heroImageUrl }, null, 2), "utf8");
    return res.json({ heroImageUrl });
  } catch (err) {
    next(err);
  }
}

function timeToMinutes(hhmm) {
  const [h, m] = String(hhmm).split(":").map(Number);
  return h * 60 + m;
}

export async function createAvailabilitySlot(req, res, next) {
  try {
    const { date, startTime, endTime } = req.body || {};
    if (!date || !startTime || !endTime) {
      return res.status(400).json({ message: "Date, startTime, and endTime are required." });
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(startTime) || !/^\d{2}:\d{2}$/.test(endTime)) {
      return res.status(400).json({ message: "Invalid date (YYYY-MM-DD) or time (HH:MM) format." });
    }
    const startMin = timeToMinutes(startTime);
    const endMin = timeToMinutes(endTime);
    if (endMin <= startMin) {
      return res.status(400).json({ message: "End time must be after start time." });
    }

    // Conflict prevention against overlapping slots for the same provider & date
    const existingSlots = await AvailabilitySlot.find({
      providerId: req.user._id,
      date,
    }).lean();

    const hasConflict = existingSlots.some((s) => {
      const sStart = timeToMinutes(s.startTime);
      const sEnd = timeToMinutes(s.endTime);
      return startMin < sEnd && endMin > sStart;
    });

    if (hasConflict) {
      return res.status(409).json({
        message: "Slot conflict: overlaps with an existing availability window on this date.",
      });
    }

    const slot = await AvailabilitySlot.create({
      providerId: req.user._id,
      date,
      startTime,
      endTime,
      isBooked: false,
    });

    return res.status(201).json({ slot });
  } catch (err) {
    next(err);
  }
}

export async function deleteAvailabilitySlot(req, res, next) {
  try {
    if (req.slot.isBooked) {
      return res.status(409).json({
        message: "Cannot remove a slot that is already reserved by an active booking.",
      });
    }
    await AvailabilitySlot.deleteOne({ _id: req.slot._id });
    return res.json({ message: "Availability slot removed." });
  } catch (err) {
    next(err);
  }
}

export async function getProviderReviews(req, res, next) {
  try {
    const reviews = await Review.find({ providerId: req.params.providerId })
      .populate("customerId", "name")
      .populate("serviceId", "title")
      .sort({ createdAt: -1 })
      .lean();
    return res.json({ reviews });
  } catch (err) {
    next(err);
  }
}
