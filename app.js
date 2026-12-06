import express from "express";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";
import authRoutes from "./routes/authRoutes.js";
import providerRoutes from "./routes/providerRoutes.js";
import bookingRoutes from "./routes/bookingRoutes.js";
import pollingRoutes from "./routes/pollingRoutes.js";
import chatRoutes from "./routes/chatRoutes.js";
import walletRoutes from "./routes/walletRoutes.js";
import adminRoutes from "./routes/adminRoutes.js";
import aiRoutes from "./routes/aiRoutes.js";
import { notFoundMiddleware, errorMiddleware } from "./middlewares/errorMiddleware.js";
import { connectDB } from "./config/db.js";
import { ensureSeedData } from "./utils/seedData.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export async function initBackendDatabase() {
  const conn = await connectDB();
  await ensureSeedData();
  return conn;
}

export function createBackendRouter() {
  const api = express.Router();

  api.use(express.json({ limit: "2mb" }));
  api.use(express.urlencoded({ extended: true }));

  api.get("/health", (req, res) => {
    res.json({ ok: true, service: "sahulat-api", timestamp: new Date().toISOString() });
  });

  api.use("/auth", authRoutes);
  api.use("/providers", providerRoutes);
  api.use("/bookings", bookingRoutes);
  api.use("/poll", pollingRoutes);
  api.use("/chat", chatRoutes);
  api.use("/wallet", walletRoutes);
  api.use("/admin", adminRoutes);
  api.use("/ai", aiRoutes);

  api.use(notFoundMiddleware);
  api.use(errorMiddleware);

  return api;
}

export function createStandaloneApp() {
  const app = express();
  const allowedOrigin = process.env.FRONTEND_URL || "http://localhost:3000";

  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin || origin === allowedOrigin || origin.startsWith("http://localhost:")) {
          return cb(null, true);
        }
        return cb(null, true);
      },
      credentials: true,
    })
  );

  // Serve locally uploaded provider verification documents when Cloudinary is unconfigured
  app.use("/uploads", express.static(path.resolve(__dirname, "uploads")));
  app.use("/api", createBackendRouter());

  return app;
}
