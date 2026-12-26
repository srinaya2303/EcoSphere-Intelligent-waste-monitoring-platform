import db from "../config/db.js";
import { notifyUser, broadcastDataUpdate } from "../utils/notify.js";

const ALLOWED_STATUS = ["open", "in_progress", "resolved", "rejected"];

export async function createComplaint(req, res, next) {
    try {
        const userId = req.user.user_id;
        const { complaint_text, address } = req.body;

        if (!complaint_text || !address) {
            return res.status(400).json({ message: "Complaint text and address are required." });
        }

        const [result] = await db.query(
            `INSERT INTO complaints (user_id, complaint_text, address)
             VALUES (?, ?, ?)`,
            [userId, complaint_text.trim(), address.trim()]
        );

        broadcastDataUpdate("data_updated", { type: "complaint" });

        await notifyUser({
            userId,
            title: "Complaint Submitted",
            message: `Your complaint #${result.insertId} has been logged and will be reviewed shortly.`,
            type: "info"
        });

        res.status(201).json({
            message: "Complaint submitted successfully",
            complaint_id: result.insertId
        });
    } catch (error) {
        next(error);
    }
}

export async function getComplaints(req, res, next) {
    try {
        let query = `
            SELECT c.*, u.name AS user_name
            FROM complaints c
            LEFT JOIN users u ON c.user_id = u.user_id
        `;
        const params = [];

        if (req.user.role === "citizen") {
            query += " WHERE c.user_id = ?";
            params.push(req.user.user_id);
        }

        query += " ORDER BY c.complaint_id DESC";
        const [complaints] = await db.query(query, params);
        res.status(200).json(complaints);
    } catch (error) {
        next(error);
    }
}

export async function updateComplaintStatus(req, res, next) {
    try {
        const { id } = req.params;
        const { status } = req.body;

        if (!ALLOWED_STATUS.includes(status)) {
            return res.status(400).json({ message: "Invalid complaint status." });
        }

        const [existing] = await db.query("SELECT user_id FROM complaints WHERE complaint_id = ?", [id]);
        if (existing.length === 0) {
            return res.status(404).json({ message: "Complaint not found." });
        }

        await db.query("UPDATE complaints SET status = ? WHERE complaint_id = ?", [status, id]);

        broadcastDataUpdate("data_updated", { type: "complaint" });

        await notifyUser({
            userId: existing[0].user_id,
            title: "Complaint Status Updated",
            message: `Your complaint #${id} status changed to '${status}'.`,
            type: status === "resolved" ? "success" : "info"
        });

        res.status(200).json({ message: "Complaint status updated successfully" });
    } catch (error) {
        next(error);
    }
}

export async function deleteComplaint(req, res, next) {
    try {
        const { id } = req.params;

        const [existing] = await db.query("SELECT user_id FROM complaints WHERE complaint_id = ?", [id]);
        if (existing.length === 0) {
            return res.status(404).json({ message: "Complaint not found." });
        }

        if (req.user.role === "citizen" && existing[0].user_id !== req.user.user_id) {
            return res.status(403).json({ message: "You can only delete your own complaints." });
        }

        await db.query("DELETE FROM complaints WHERE complaint_id = ?", [id]);
        broadcastDataUpdate("data_updated", { type: "complaint" });

        res.status(200).json({ message: "Complaint deleted successfully" });
    } catch (error) {
        next(error);
    }
}
