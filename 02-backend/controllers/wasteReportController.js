import db from "../config/db.js";
import { saveUploadedImage } from "../utils/cloudinary.js";
import { notifyUser, broadcastDataUpdate } from "../utils/notify.js";

const ALLOWED_STATUS = ["pending", "assigned", "collected", "rejected"];

export async function createReport(req, res, next) {
    try {
        const userId = req.user.user_id;
        const { category_id, description, address, area, latitude, longitude } = req.body;

        if (!category_id || !description || !address) {
            return res.status(400).json({
                message: "Category, description, and address are required."
            });
        }

        const lat = latitude !== undefined && latitude !== "" ? Number(latitude) : null;
        const lng = longitude !== undefined && longitude !== "" ? Number(longitude) : null;

        if (lat !== null && (Number.isNaN(lat) || lat < -90 || lat > 90)) {
            return res.status(400).json({ message: "Invalid latitude value." });
        }
        if (lng !== null && (Number.isNaN(lng) || lng < -180 || lng > 180)) {
            return res.status(400).json({ message: "Invalid longitude value." });
        }

        const imageUrl = req.file ? await saveUploadedImage(req.file, "ecotrack/reports") : null;

        const [result] = await db.query(
            `INSERT INTO waste_reports
            (user_id, category_id, description, address, area, latitude, longitude, image_url)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [userId, category_id, description.trim(), address.trim(), area ? area.trim() : null, lat, lng, imageUrl]
        );

        broadcastDataUpdate("data_updated", { type: "report" });

        await notifyUser({
            userId,
            title: "Waste Report Submitted",
            message: `Your waste report #${result.insertId} at ${address.trim()} has been submitted.`,
            type: "success"
        });

        res.status(201).json({
            message: "Waste report submitted successfully",
            report_id: result.insertId,
            image_url: imageUrl
        });
    } catch (error) {
        next(error);
    }
}

export async function getReports(req, res, next) {
    try {
        let query = `
            SELECT
                r.report_id,
                r.user_id,
                u.name AS reporter_name,
                r.category_id,
                c.category_name,
                r.description,
                r.address,
                r.area,
                r.latitude,
                r.longitude,
                r.image_url,
                r.status,
                r.reported_at
            FROM waste_reports r
            JOIN waste_categories c ON r.category_id = c.category_id
            LEFT JOIN users u ON r.user_id = u.user_id
        `;
        const params = [];

        if (req.user.role === "citizen" && req.query.scope !== "map") {
            query += " WHERE r.user_id = ?";
            params.push(req.user.user_id);
        }

        query += " ORDER BY r.reported_at DESC";

        const [reports] = await db.query(query, params);
        res.status(200).json(reports);
    } catch (error) {
        next(error);
    }
}

export async function updateReportStatus(req, res, next) {
    try {
        const { id } = req.params;
        const { status } = req.body;

        if (!ALLOWED_STATUS.includes(status)) {
            return res.status(400).json({ message: "Invalid report status." });
        }

        const [existing] = await db.query(
            "SELECT user_id, address FROM waste_reports WHERE report_id = ?",
            [id]
        );
        if (existing.length === 0) {
            return res.status(404).json({ message: "Waste report not found." });
        }

        await db.query("UPDATE waste_reports SET status = ? WHERE report_id = ?", [status, id]);

        broadcastDataUpdate("data_updated", { type: "report" });

        await notifyUser({
            userId: existing[0].user_id,
            title: "Report Status Updated",
            message: `Your waste report #${id} (${existing[0].address}) is now marked as '${status}'.`,
            type: status === "rejected" ? "warning" : "info"
        });

        res.status(200).json({ message: "Waste report status updated successfully" });
    } catch (error) {
        next(error);
    }
}

export async function editReport(req, res, next) {
    try {
        const { id } = req.params;
        const { category_id, description, address, area, latitude, longitude } = req.body;

        if (!category_id || !description || !address) {
            return res.status(400).json({ message: "Category, description, and address are required." });
        }

        const [existing] = await db.query("SELECT user_id FROM waste_reports WHERE report_id = ?", [id]);
        if (existing.length === 0) {
            return res.status(404).json({ message: "Waste report not found." });
        }

        if (req.user.role === "citizen" && existing[0].user_id !== req.user.user_id) {
            return res.status(403).json({ message: "You can only edit your own waste reports." });
        }

        const lat = latitude !== undefined && latitude !== "" ? Number(latitude) : null;
        const lng = longitude !== undefined && longitude !== "" ? Number(longitude) : null;

        await db.query(
            `UPDATE waste_reports
             SET category_id = ?, description = ?, address = ?, area = ?, latitude = ?, longitude = ?
             WHERE report_id = ?`,
            [category_id, description.trim(), address.trim(), area ? area.trim() : null, lat, lng, id]
        );

        broadcastDataUpdate("data_updated", { type: "report" });
        res.status(200).json({ message: "Waste report updated successfully" });
    } catch (error) {
        next(error);
    }
}

export async function deleteReport(req, res, next) {
    try {
        const { id } = req.params;

        const [existing] = await db.query("SELECT user_id FROM waste_reports WHERE report_id = ?", [id]);
        if (existing.length === 0) {
            return res.status(404).json({ message: "Waste report not found." });
        }

        if (req.user.role === "citizen" && existing[0].user_id !== req.user.user_id) {
            return res.status(403).json({ message: "You can only delete your own waste reports." });
        }

        await db.query("DELETE FROM waste_reports WHERE report_id = ?", [id]);

        broadcastDataUpdate("data_updated", { type: "report" });
        res.status(200).json({ message: "Waste report deleted successfully" });
    } catch (error) {
        next(error);
    }
}
