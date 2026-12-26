import express from "express";
import {
    createPickup,
    getPickups,
    updatePickupStatus,
    deletePickup
} from "../controllers/pickupController.js";
import { authenticate, authorizeRoles } from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(authenticate);
router.post("/", authorizeRoles("admin"), createPickup);
router.get("/", getPickups);
router.put("/:id/status", authorizeRoles("admin", "collector"), updatePickupStatus);
router.delete("/:id", authorizeRoles("admin"), deletePickup);

export default router;
