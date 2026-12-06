import fs from "fs";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";
import multer from "multer";
import { v2 as cloudinary } from "cloudinary";
import { CloudinaryStorage } from "multer-storage-cloudinary";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOCAL_UPLOAD_DIR = path.resolve(__dirname, "../uploads/providers");

const hasCloudinary = Boolean(
  process.env.CLOUDINARY_CLOUD_NAME &&
    process.env.CLOUDINARY_API_KEY &&
    process.env.CLOUDINARY_API_SECRET
);

if (hasCloudinary) {
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
  });
}

const ALLOWED_MIMES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "application/pdf",
]);

const storage = hasCloudinary
  ? new CloudinaryStorage({
      cloudinary,
      params: async (req, file) => ({
        folder: "sahulat/articles",
        allowed_formats: ["jpg", "jpeg", "png", "webp", "pdf"],
        resource_type: file.mimetype === "application/pdf" ? "raw" : "image",
      }),
    })
  : multer.diskStorage({
      destination: (req, file, cb) => {
        fs.mkdirSync(LOCAL_UPLOAD_DIR, { recursive: true });
        cb(null, LOCAL_UPLOAD_DIR);
      },
      filename: (req, file, cb) => {
        const ext = path.extname(file.originalname || "").toLowerCase();
        const safeExt = [".jpg", ".jpeg", ".png", ".webp", ".pdf"].includes(ext)
          ? ext
          : ".bin";
        cb(null, `doc_${Date.now()}_${crypto.randomBytes(6).toString("hex")}${safeExt}`);
      },
    });

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (ALLOWED_MIMES.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error("Unsupported file type. Allowed formats: JPG, PNG, WEBP, PDF."));
    }
  },
});

export default upload;
