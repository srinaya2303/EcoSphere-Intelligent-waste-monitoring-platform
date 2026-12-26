import express from "express";
import {
    createCollection,
    getCollections,
    deleteCollection
} from "../controllers/collectionController.js";
import { authenticate, authorizeRoles } from "../middleware/authMiddleware.js";
import { uploadImage } from "../middleware/uploadMiddleware.js";

const router = express.Router();

router.use(authenticate);
router.post("/", authorizeRoles("admin", "collector"), uploadImage.single("proof_image"), createCollection);
router.get("/", authorizeRoles("admin", "collector"), getCollections);
router.delete("/:id", authorizeRoles("admin"), deleteCollection);

export default router;
