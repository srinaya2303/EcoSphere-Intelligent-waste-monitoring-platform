import express from "express";
import {
    getSummary,
    getAnalytics,
    getLeaderboard,
    exportReportsCsv
} from "../controllers/dashboardController.js";
import { authenticate, authorizeRoles } from "../middleware/authMiddleware.js";

const router = express.Router();

router.get("/summary", getSummary);
router.get("/analytics", getAnalytics);
router.get("/leaderboard", getLeaderboard);
router.get("/export/csv", authenticate, authorizeRoles("admin", "collector"), exportReportsCsv);

export default router;
