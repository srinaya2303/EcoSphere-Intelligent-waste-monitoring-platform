import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { Server as SocketIOServer } from "socket.io";
import jwt from "jsonwebtoken";

import { testConnection } from "./config/db.js";
import { ensureSchema } from "./config/initDb.js";
import { setSocketIO } from "./utils/notify.js";
import { notFoundHandler, errorHandler } from "./middleware/errorMiddleware.js";

// API Routes
import authRoutes from "./routes/authRoutes.js";
import categoryRoutes from "./routes/categoryRoutes.js";
import wasteReportRoutes from "./routes/wasteReportRoutes.js";
import complaintRoutes from "./routes/complaintRoutes.js";
import pickupRoutes from "./routes/pickupRoutes.js";
import collectionRoutes from "./routes/collectionRoutes.js";
import dashboardRoutes from "./routes/dashboardRoutes.js";
import notificationRoutes from "./routes/notificationRoutes.js";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = http.createServer(app);
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || "*";

const io = new SocketIOServer(server, {
    cors: {
        origin: CLIENT_ORIGIN,
        methods: ["GET", "POST", "PUT", "DELETE"]
    }
});
setSocketIO(io);

const JWT_SECRET = process.env.JWT_SECRET || "ecotrack-dev-secret-change-in-production";

io.on("connection", (socket) => {
    socket.on("authenticate", (token) => {
        try {
            const decoded = jwt.verify(token, JWT_SECRET);
            socket.join(`user_${decoded.user_id}`);
            socket.join(`role_${decoded.role}`);
        } catch {
            // Ignore invalid socket tokens
        }
    });
});

// Middleware
app.use(cors({ origin: CLIENT_ORIGIN }));
app.use(express.json());
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

// Serve frontend directly if accessed via backend URL
app.use("/app", express.static(path.resolve(__dirname, "../01-frontend")));

// Connect API routes
app.use("/api/auth", authRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/collections", collectionRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/reports", wasteReportRoutes);
app.use("/api/complaints", complaintRoutes);
app.use("/api/pickups", pickupRoutes);
app.use("/api/notifications", notificationRoutes);

// Health / root route
app.get("/", (req, res) => {
    res.json({
        name: "EcoTrack Smart Waste Management API",
        status: "running",
        features: [
            "JWT RBAC (citizen, collector, admin)",
            "MySQL transactional report-to-collection workflow",
            "Leaflet geolocation hotspot mapping",
            "Cloudinary / local fallback image uploads",
            "Chart.js analytics & CSV export",
            "Eco-points leaderboard",
            "Socket.IO real-time & Nodemailer email notifications"
        ]
    });
});

// Error handling
app.use(notFoundHandler);
app.use(errorHandler);

const PORT = process.env.PORT || 5000;

async function startServer() {
    await testConnection();
    await ensureSchema();
    server.listen(PORT, () => {
        console.log(`EcoTrack server running on http://localhost:${PORT}`);
    });
}

startServer();
