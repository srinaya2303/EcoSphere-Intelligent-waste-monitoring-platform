import express from "express";
import {
    createReport,
    getReports,
    updateReportStatus,
    editReport,
    deleteReport
} from "../controllers/wasteReportController.js";
import { authenticate, authorizeRoles } from "../middleware/authMiddleware.js";
import { uploadImage } from "../middleware/uploadMiddleware.js";

const router = express.Router();

router.use(authenticate);
router.post("/", uploadImage.single("image"), createReport);
router.get("/", getReports);
router.put("/:id/status", authorizeRoles("admin", "collector"), updateReportStatus);
router.put("/edit/:id", editReport);
router.delete("/:id", deleteReport);

export default router;
