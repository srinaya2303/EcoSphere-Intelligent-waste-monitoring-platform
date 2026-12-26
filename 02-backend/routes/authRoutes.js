import express from "express";
import { register, login, getMe, getCollectors } from "../controllers/authController.js";
import { authenticate, authorizeRoles } from "../middleware/authMiddleware.js";

const router = express.Router();

router.post("/register", register);
router.post("/login", login);
router.get("/me", authenticate, getMe);
router.get("/collectors", authenticate, authorizeRoles("admin"), getCollectors);

export default router;
