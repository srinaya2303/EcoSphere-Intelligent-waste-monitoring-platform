import { v2 as cloudinary } from "cloudinary";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const LOCAL_UPLOADS_DIR = path.resolve(__dirname, "../uploads");

const isCloudinaryConfigured = () =>
    Boolean(
        process.env.CLOUDINARY_CLOUD_NAME &&
            process.env.CLOUDINARY_API_KEY &&
            process.env.CLOUDINARY_API_SECRET
    );

if (isCloudinaryConfigured()) {
    cloudinary.config({
        cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
        api_key: process.env.CLOUDINARY_API_KEY,
        api_secret: process.env.CLOUDINARY_API_SECRET
    });
}

/**
 * Uploads an image buffer to Cloudinary when configured;
 * otherwise saves to local /uploads directory and returns the public URL path.
 */
export async function saveUploadedImage(file, folder = "ecotrack") {
    if (!file) return null;

    if (isCloudinaryConfigured()) {
        return new Promise((resolve, reject) => {
            const stream = cloudinary.uploader.upload_stream(
                { folder, resource_type: "image" },
                (error, result) => {
                    if (error) return reject(error);
                    resolve(result.secure_url);
                }
            );
            stream.end(file.buffer);
        });
    }

    // Local fallback so the app works smoothly before Cloudinary credentials are added
    fs.mkdirSync(LOCAL_UPLOADS_DIR, { recursive: true });
    const ext = path.extname(file.originalname || "").toLowerCase() || ".jpg";
    const safeExt = [".jpg", ".jpeg", ".png", ".webp", ".gif"].includes(ext) ? ext : ".jpg";
    const filename = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}${safeExt}`;
    const fullPath = path.join(LOCAL_UPLOADS_DIR, filename);

    await fs.promises.writeFile(fullPath, file.buffer);
    return `/uploads/${filename}`;
}
