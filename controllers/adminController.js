import bcrypt from "bcryptjs";
import Booking from "../models/Booking.js";
import User from "../models/User.js";
import ProviderProfile from "../models/ProviderProfile.js";
import Notification from "../models/Notification.js";
import { sendSahulatEmail } from "../utils/mailer.js";

function toIdStr(val) {
  if (!val) return "";
  if (typeof val === "object" && val._id) return String(val._id);
  return String(val);
}

export async function getAdminAnalytics(req, res, next) {
  try {
    const bookings = await Booking.find({}).lean();
    const users = await User.find({}).select("-passwordHash").lean();
    const providers = await ProviderProfile.find({}).lean();

    const byStatus = {};
    const byCategory = {};
    const byArea = {};
    let paidRevenue = 0;
    let platformFees = 0;
    let flaggedDisputes = 0;

    for (const b of bookings) {
      byStatus[b.status] = (byStatus[b.status] || 0) + 1;
      byCategory[b.category] = (byCategory[b.category] || 0) + 1;
      byArea[b.area] = (byArea[b.area] || 0) + 1;
      if (b.paymentStatus === "Paid") {
        paidRevenue += Number(b.totalAmount || 0);
        platformFees += Number(b.platformFee || 0);
      }
      if (b.disputeFlag?.isFlagged && b.disputeFlag?.status !== "Resolved") {
        flaggedDisputes++;
      }
    }

    const pendingProviders = providers.filter((p) => p.verificationStatus === "Pending").length;
    const approvedProviders = providers.filter((p) => p.verificationStatus === "Approved").length;

    return res.json({
      kpis: {
        totalBookings: bookings.length,
        totalUsers: users.length,
        approvedProviders,
        pendingProviders,
        paidRevenue,
        platformFees,
        flaggedDisputes,
      },
      byStatus,
      byCategory,
      byArea,
    });
  } catch (err) {
    next(err);
  }
}

export async function listAdminBookings(req, res, next) {
  try {
    const { status, category, area, paymentStatus, search, flaggedOnly } = req.query;
    const bookings = await Booking.find({})
      .populate("serviceId", "title titleUr category")
      .populate("providerId", "name phone area")
      .populate("customerId", "name phone area")
      .sort({ createdAt: -1 })
      .lean();

    const filtered = bookings.filter((b) => {
      if (status && status !== "All" && b.status !== status) return false;
      if (category && category !== "All" && b.category !== category) return false;
      if (area && area !== "All" && !b.area.toLowerCase().includes(String(area).toLowerCase())) return false;
      if (paymentStatus && paymentStatus !== "All" && b.paymentStatus !== paymentStatus) return false;
      if (flaggedOnly === "true" && !b.disputeFlag?.isFlagged) return false;
      if (search && String(search).trim()) {
        const q = String(search).trim().toLowerCase();
        const hay = [
          b.trackingNumber,
          b.area,
          b.category,
          b.customerId?.name,
          b.providerId?.name,
          b.serviceId?.title,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return res.json({ bookings: filtered });
  } catch (err) {
    next(err);
  }
}

export async function listAdminProviders(req, res, next) {
  try {
    const { status } = req.query;
    const filter = {};
    if (status && status !== "All") {
      filter.verificationStatus = String(status);
    }
    const providers = await ProviderProfile.find(filter)
      .populate("userId", "name email phone area isActive blockedReason")
      .sort({ createdAt: -1 })
      .lean();
    return res.json({ providers });
  } catch (err) {
    next(err);
  }
}

export async function reviewProviderVerification(req, res, next) {
  try {
    const { decision, rejectionReason } = req.body || {};
    if (!["Approved", "Rejected"].includes(decision)) {
      return res.status(400).json({ message: "Decision must be 'Approved' or 'Rejected'." });
    }

    const profile = await ProviderProfile.findById(req.params.providerProfileId);
    if (!profile) {
      return res.status(404).json({ message: "Provider profile not found." });
    }

    profile.verificationStatus = decision;
    profile.verifiedBadge = decision === "Approved";
    profile.verifiedAt = decision === "Approved" ? new Date().toISOString() : null;
    profile.rejectionReason =
      decision === "Rejected" ? String(rejectionReason || "Incomplete documentation").trim() : "";

    await profile.save();

    await Notification.create({
      userId: toIdStr(profile.userId),
      type: "verification",
      title: `Provider Application ${decision}`,
      titleUr: decision === "Approved" ? "تصدیق منظور ہو گئی" : "تصدیق مسترد ہو گئی",
      message:
        decision === "Approved"
          ? "Your Sahulat Verified Badge is now active for customers."
          : `Application rejected: ${profile.rejectionReason}`,
      messageUr:
        decision === "Approved"
          ? "آپ کا سہولت تصدیق شدہ بیج اب فعال ہے۔"
          : `درخواست مسترد: ${profile.rejectionReason}`,
    });

    const providerUser = await User.findById(toIdStr(profile.userId)).lean();
    if (providerUser?.email) {
      sendSahulatEmail({
        to: providerUser.email,
        subject: `Sahulat Provider Verification ${decision}`,
        text:
          decision === "Approved"
            ? `Assalam-o-Alaikum ${providerUser.name},\n\nYour provider profile (${profile.businessName}) is now Approved and carries the Sahulat Verified Badge.`
            : `Assalam-o-Alaikum ${providerUser.name},\n\nYour provider verification needs attention: ${profile.rejectionReason}. Please re-submit updated documents in your Provider Hub.`,
      });
    }

    return res.json({ profile });
  } catch (err) {
    next(err);
  }
}

export async function resolveBookingDispute(req, res, next) {
  try {
    const { resolutionNote } = req.body || {};
    const booking = await Booking.findById(req.params.bookingId);
    if (!booking) {
      return res.status(404).json({ message: "Booking not found." });
    }

    booking.disputeFlag = {
      ...(booking.disputeFlag || {}),
      isFlagged: true,
      status: "Resolved",
      resolutionNote: String(resolutionNote || "Reviewed and resolved by Sahulat Operations.").trim(),
      resolvedAt: new Date().toISOString(),
    };

    booking.statusHistory = [
      ...(booking.statusHistory || []),
      {
        status: booking.status,
        timestamp: new Date().toISOString(),
        actorId: req.user._id,
        actorRole: "admin",
        actorName: req.user.name,
        note: `Dispute resolved: ${booking.disputeFlag.resolutionNote}`,
      },
    ];

    await booking.save();

    for (const targetId of [toIdStr(booking.customerId), toIdStr(booking.providerId)]) {
      await Notification.create({
        userId: targetId,
        type: "dispute",
        title: `Issue Resolved (${booking.trackingNumber})`,
        titleUr: `مسئلہ حل ہو گیا (${booking.trackingNumber})`,
        message: booking.disputeFlag.resolutionNote,
        messageUr: booking.disputeFlag.resolutionNote,
        bookingId: booking._id,
        trackingNumber: booking.trackingNumber,
      });
    }

    return res.json({ booking });
  } catch (err) {
    next(err);
  }
}

export async function listAdminUsers(req, res, next) {
  try {
    const { role, search } = req.query;
    const users = await User.find({}).select("-passwordHash").sort({ createdAt: -1 }).lean();
    const filtered = users.filter((u) => {
      if (role && role !== "All" && u.role !== role) return false;
      if (search && String(search).trim()) {
        const q = String(search).trim().toLowerCase();
        if (
          !u.name.toLowerCase().includes(q) &&
          !u.email.toLowerCase().includes(q) &&
          !(u.area || "").toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
    return res.json({ users: filtered });
  } catch (err) {
    next(err);
  }
}

export async function createAdminManagedUser(req, res, next) {
  try {
    const {
      name,
      email,
      password,
      phone,
      role,
      area,
      businessName,
      categories,
      preVerifyProvider,
      walletBalance,
    } = req.body || {};

    if (!name || typeof name !== "string" || name.trim().length < 2) {
      return res.status(400).json({ message: "Full name is required (min 2 characters)." });
    }
    if (!email || typeof email !== "string" || !email.includes("@")) {
      return res.status(400).json({ message: "Valid email address is required." });
    }
    if (!password || typeof password !== "string" || password.length < 6) {
      return res.status(400).json({ message: "Password must be at least 6 characters." });
    }

    const chosenRole = ["customer", "provider", "admin"].includes(role) ? role : "customer";
    const normalizedEmail = email.trim().toLowerCase();
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(409).json({ message: "An account with this email already exists." });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const parsedWallet =
      walletBalance !== undefined && !Number.isNaN(Number(walletBalance))
        ? Math.max(0, Number(walletBalance))
        : chosenRole === "customer"
        ? 5000
        : 0;

    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      phone: typeof phone === "string" ? phone.trim() : "",
      passwordHash,
      role: chosenRole,
      area: typeof area === "string" && area.trim() ? area.trim() : "Gulberg III, Lahore",
      walletBalance: parsedWallet,
      language: "en",
      isActive: true,
    });

    let providerProfile = null;
    if (chosenRole === "provider") {
      const approved = Boolean(preVerifyProvider);
      const categoryList =
        Array.isArray(categories) && categories.length > 0
          ? categories
          : ["Home Services"];
      providerProfile = await ProviderProfile.create({
        userId: user._id,
        businessName:
          typeof businessName === "string" && businessName.trim()
            ? businessName.trim()
            : `${user.name} Services`,
        categories: categoryList,
        areas: [user.area],
        verificationStatus: approved ? "Approved" : "Pending",
        verifiedBadge: approved,
        verifiedAt: approved ? new Date().toISOString() : null,
      });
    }

    sendSahulatEmail({
      to: user.email,
      subject: `Welcome to Sahulat Platform (${chosenRole.toUpperCase()})`,
      text: `Assalam-o-Alaikum ${user.name},\n\nAn administrator has created your Sahulat ${chosenRole} account for ${user.area}. You can now sign in with ${user.email}.`,
    });

    return res.status(201).json({
      user: {
        _id: String(user._id),
        name: user.name,
        email: user.email,
        phone: user.phone || "",
        role: user.role,
        area: user.area,
        walletBalance: Number(user.walletBalance || 0),
        language: user.language || "en",
      },
      providerProfile,
    });
  } catch (err) {
    next(err);
  }
}

export async function toggleUserAccessStatus(req, res, next) {
  try {
    const { userId } = req.params;
    const { isActive, reason } = req.body || {};
    if (typeof isActive !== "boolean") {
      return res.status(400).json({ message: "isActive boolean is required." });
    }
    if (String(userId) === String(req.user._id)) {
      return res.status(400).json({ message: "You cannot block your own active Admin account." });
    }

    const target = await User.findById(userId);
    if (!target) {
      return res.status(404).json({ message: "User account not found." });
    }

    target.isActive = isActive;
    target.blockedReason = isActive
      ? ""
      : String(reason || "Access suspended by Sahulat Operations Admin.").trim();
    target.blockedAt = isActive ? null : new Date();
    await target.save();

    await Notification.create({
      userId: String(target._id),
      type: "system",
      title: isActive ? "Account Access Restored" : "Account Suspended",
      titleUr: isActive ? "اکاؤنٹ بحال کر دیا گیا" : "اکاؤنٹ معطل کر دیا گیا",
      message: isActive
        ? "An administrator has restored your Sahulat platform access."
        : `Your Sahulat account has been blocked: ${target.blockedReason}`,
      messageUr: isActive
        ? "ایڈمنسٹریٹر نے آپ کے اکاؤنٹ کی رسائی بحال کر دی ہے۔"
        : `آپ کا اکاؤنٹ بلاک کر دیا گیا ہے: ${target.blockedReason}`,
    });

    if (target.email) {
      sendSahulatEmail({
        to: target.email,
        subject: isActive ? "Sahulat Account Unblocked" : "Sahulat Account Suspended",
        text: isActive
          ? `Assalam-o-Alaikum ${target.name},\n\nYour Sahulat ${target.role} account access has been restored. You can sign in again.`
          : `Assalam-o-Alaikum ${target.name},\n\nYour Sahulat ${target.role} account has been blocked by Operations Admin.\nReason: ${target.blockedReason}`,
      });
    }

    return res.json({
      user: {
        _id: String(target._id),
        name: target.name,
        email: target.email,
        phone: target.phone || "",
        role: target.role,
        area: target.area,
        walletBalance: Number(target.walletBalance || 0),
        isActive: target.isActive !== false,
        blockedReason: target.blockedReason || "",
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getEnvironmentStatus(req, res, next) {
  try {
    const smtpConfigured = Boolean(
      process.env.SMTP_HOST?.trim() &&
        process.env.SMTP_USER?.trim() &&
        process.env.SMTP_PASS?.trim()
    );
    const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
    const cloudinaryConfigured = Boolean(
      process.env.CLOUDINARY_CLOUD_NAME?.trim() &&
        process.env.CLOUDINARY_API_KEY?.trim() &&
        process.env.CLOUDINARY_API_SECRET?.trim()
    );
    const mongoConfigured = Boolean(process.env.MONGODB_URI?.trim());

    return res.json({
      smtpConfigured,
      geminiConfigured,
      cloudinaryConfigured,
      mongoConfigured,
    });
  } catch (err) {
    next(err);
  }
}
