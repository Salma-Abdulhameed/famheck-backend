import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "crypto";
import User from "../models/User.js";
import ProviderProfile from "../models/ProviderProfile.js";
import { getJwtSecret } from "../middlewares/authMiddleware.js";
import { sendSahulatEmail } from "../utils/mailer.js";

function safeCompare(a, b) {
  const bufA = Buffer.from(String(a || ""));
  const bufB = Buffer.from(String(b || ""));
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function issueToken(user) {
  return jwt.sign(
    { userId: String(user._id), role: user.role },
    getJwtSecret(),
    { expiresIn: "7d" }
  );
}

function sanitizeUser(user) {
  return {
    _id: String(user._id),
    name: user.name,
    email: user.email,
    phone: user.phone || "",
    role: user.role,
    area: user.area,
    walletBalance: Number(user.walletBalance || 0),
    language: user.language || "en",
    isActive: user.isActive !== false,
    blockedReason: user.blockedReason || "",
  };
}

async function getCustomAdminCount() {
  const admins = await User.find({ role: "admin" }).lean();
  return admins.filter((u) => !u.isSeedDemo && u.email !== "admin@sahulat.pk").length;
}

export async function getAdminStatus(req, res, next) {
  try {
    const inviteCodeConfigured = Boolean(process.env.ADMIN_INVITE_CODE?.trim());
    const customAdmins = await getCustomAdminCount();
    return res.json({
      inviteCodeConfigured,
      canClaimFirstAdmin: !inviteCodeConfigured && customAdmins === 0,
    });
  } catch (err) {
    next(err);
  }
}

export async function register(req, res, next) {
  try {
    const { name, email, password, phone, role, area, adminInviteCode, businessName } = req.body || {};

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

    if (chosenRole === "admin") {
      const configuredCode = process.env.ADMIN_INVITE_CODE?.trim();
      if (!configuredCode) {
        const customAdminCount = await getCustomAdminCount();
        if (customAdminCount > 0) {
          return res.status(403).json({
            message: "An admin account is already claimed. Set ADMIN_INVITE_CODE in .env to register more admins.",
          });
        }
      } else if (!safeCompare(adminInviteCode?.trim(), configuredCode)) {
        return res.status(403).json({
          message: "Invalid Admin Invite Code. Access denied.",
        });
      }
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(409).json({ message: "An account with this email already exists." });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      phone: typeof phone === "string" ? phone.trim() : "",
      passwordHash,
      role: chosenRole,
      area: typeof area === "string" && area.trim() ? area.trim() : "Gulberg III, Lahore",
      walletBalance: chosenRole === "customer" ? 5000 : 0,
      language: "en",
      isActive: true,
    });

    if (chosenRole === "provider") {
      await ProviderProfile.create({
        userId: user._id,
        businessName:
          typeof businessName === "string" && businessName.trim()
            ? businessName.trim()
            : `${user.name} Services`,
        categories: ["Home Services"],
        areas: [user.area],
        verificationStatus: "Pending",
        verifiedBadge: false,
      });
    }

    sendSahulatEmail({
      to: user.email,
      subject: `Welcome to Sahulat Platform (${chosenRole.toUpperCase()})`,
      text: `Assalam-o-Alaikum ${user.name},\n\nYour Sahulat ${chosenRole} account for ${user.area} is now active.`,
    });

    const token = issueToken(user);
    return res.status(201).json({
      token,
      user: sanitizeUser(user),
    });
  } catch (err) {
    next(err);
  }
}

export async function login(req, res, next) {
  try {
    const { email, password } = req.body || {};
    if (!email || !password || typeof email !== "string" || typeof password !== "string") {
      return res.status(400).json({ message: "Email and password are required." });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail });
    if (!user) {
      return res.status(401).json({ message: "Invalid email or password." });
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      return res.status(401).json({ message: "Invalid email or password." });
    }

    if (user.isActive === false) {
      return res.status(403).json({
        message: user.blockedReason
          ? `Your account is blocked: ${user.blockedReason}`
          : "Your account has been blocked by Sahulat Operations Admin.",
      });
    }

    const token = issueToken(user);
    return res.json({
      token,
      user: sanitizeUser(user),
    });
  } catch (err) {
    next(err);
  }
}

export async function getMe(req, res, next) {
  try {
    const user = await User.findById(req.user._id).select("-passwordHash");
    if (!user) {
      return res.status(404).json({ message: "User not found." });
    }
    return res.json({ user: sanitizeUser(user) });
  } catch (err) {
    next(err);
  }
}

export async function updatePreferences(req, res, next) {
  try {
    const { language, area, name, phone } = req.body || {};
    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ message: "User not found." });
    }

    if (language === "en" || language === "ur") user.language = language;
    if (typeof area === "string" && area.trim()) user.area = area.trim();
    if (typeof name === "string" && name.trim().length >= 2) user.name = name.trim();
    if (typeof phone === "string") user.phone = phone.trim();

    await user.save();
    return res.json({ user: sanitizeUser(user) });
  } catch (err) {
    next(err);
  }
}
