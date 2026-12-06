import jwt from "jsonwebtoken";
import crypto from "crypto";
import User from "../models/User.js";

// Ephemeral fallback secret per process when JWT_SECRET env var is unset
const EPHEMERAL_JWT_SECRET = crypto.randomBytes(64).toString("hex");

export function getJwtSecret() {
  return process.env.JWT_SECRET?.trim() || EPHEMERAL_JWT_SECRET;
}

export async function authMiddleware(req, res, next) {
  try {
    const authHeader = req.headers.authorization || "";
    if (!authHeader.startsWith("Bearer ")) {
      return res.status(401).json({ message: "Authentication required. Missing Bearer token." });
    }
    const token = authHeader.slice(7).trim();
    if (!token) {
      return res.status(401).json({ message: "Invalid authentication token." });
    }

    const decoded = jwt.verify(token, getJwtSecret());
    const user = await User.findById(decoded.userId).select("-passwordHash");
    if (!user) {
      return res.status(401).json({ message: "Account not found." });
    }
    if (user.isActive === false) {
      return res.status(403).json({
        message: user.blockedReason
          ? `Account blocked: ${user.blockedReason}`
          : "Your account has been blocked by Sahulat Operations Admin.",
      });
    }

    req.user = {
      _id: String(user._id),
      name: user.name,
      email: user.email,
      role: user.role,
      area: user.area,
      language: user.language,
      walletBalance: user.walletBalance,
    };
    next();
  } catch (err) {
    return res.status(401).json({ message: "Session expired or invalid token." });
  }
}
