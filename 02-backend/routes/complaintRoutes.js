import express from "express";
import {
    createComplaint,
    getComplaints,
    updateComplaintStatus,
    deleteComplaint
} from "../controllers/complaintController.js";
import { authenticate, authorizeRoles } from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(authenticate);
router.post("/", createComplaint);
router.get("/", getComplaints);
router.put("/:id/status", authorizeRoles("admin"), updateComplaintStatus);
router.delete("/:id", deleteComplaint);

export default router;
