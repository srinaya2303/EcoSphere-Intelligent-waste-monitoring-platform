import db from "../config/db.js";
import { notifyUser, broadcastDataUpdate } from "../utils/notify.js";

const ALLOWED_STATUS = ["scheduled", "in_progress", "completed", "cancelled"];

/**
 * Schedules a pickup AND atomically marks the linked waste report as 'assigned'
 * inside a MySQL transaction.
 */
export async function createPickup(req, res, next) {
    const connection = await db.getConnection();
    try {
        const { report_id, collector_id, pickup_date } = req.body;

        if (!report_id || !collector_id || !pickup_date) {
            return res.status(400).json({ message: "Report, collector, and pickup date are required." });
        }

        await connection.beginTransaction();

        const [reports] = await connection.query(
            "SELECT report_id, user_id, address, status FROM waste_reports WHERE report_id = ? FOR UPDATE",
            [report_id]
        );
        if (reports.length === 0) {
            await connection.rollback();
            return res.status(404).json({ message: "Waste report not found." });
        }
        if (reports[0].status === "collected") {
            await connection.rollback();
            return res.status(400).json({ message: "This waste report has already been collected." });
        }

        const [collectors] = await connection.query(
            "SELECT user_id, name FROM users WHERE user_id = ?",
            [collector_id]
        );
        if (collectors.length === 0) {
            await connection.rollback();
            return res.status(404).json({ message: "Collector not found." });
        }

        const [result] = await connection.query(
            `INSERT INTO pickup_schedules (report_id, collector_id, pickup_date, status)
             VALUES (?, ?, ?, 'scheduled')`,
            [report_id, collector_id, pickup_date]
        );

        await connection.query(
            "UPDATE waste_reports SET status = 'assigned' WHERE report_id = ?",
            [report_id]
        );

        await connection.commit();

        broadcastDataUpdate("data_updated", { type: "pickup" });

        await notifyUser({
            userId: reports[0].user_id,
            title: "Pickup Scheduled",
            message: `Pickup #${result.insertId} for report #${report_id} (${reports[0].address}) is scheduled on ${pickup_date}.`,
            type: "info"
        });

        await notifyUser({
            userId: collector_id,
            title: "New Pickup Assigned",
            message: `You have been assigned pickup #${result.insertId} at ${reports[0].address} on ${pickup_date}.`,
            type: "info"
        });

        res.status(201).json({
            message: "Pickup scheduled successfully",
            pickup_id: result.insertId
        });
    } catch (error) {
        await connection.rollback();
        next(error);
    } finally {
        connection.release();
    }
}

export async function getPickups(req, res, next) {
    try {
        let query = `
            SELECT
                p.pickup_id,
                p.report_id,
                r.address,
                r.area,
                r.image_url AS report_image_url,
                p.collector_id,
                u.name AS collector_name,
                p.pickup_date,
                p.status,
                p.created_at
            FROM pickup_schedules p
            JOIN users u ON p.collector_id = u.user_id
            LEFT JOIN waste_reports r ON p.report_id = r.report_id
        `;
        const params = [];

        if (req.user.role === "collector") {
            query += " WHERE p.collector_id = ?";
            params.push(req.user.user_id);
        } else if (req.user.role === "citizen") {
            query += " WHERE r.user_id = ?";
            params.push(req.user.user_id);
        }

        query += " ORDER BY p.pickup_id DESC";

        const [pickups] = await db.query(query, params);
        res.status(200).json(pickups);
    } catch (error) {
        next(error);
    }
}

export async function updatePickupStatus(req, res, next) {
    const connection = await db.getConnection();
    try {
        const { id } = req.params;
        const { status } = req.body;

        if (!ALLOWED_STATUS.includes(status)) {
            return res.status(400).json({ message: "Invalid pickup status." });
        }

        await connection.beginTransaction();

        const [rows] = await connection.query(
            `SELECT p.pickup_id, p.report_id, p.collector_id, r.user_id
             FROM pickup_schedules p
             LEFT JOIN waste_reports r ON p.report_id = r.report_id
             WHERE p.pickup_id = ? FOR UPDATE`,
            [id]
        );

        if (rows.length === 0) {
            await connection.rollback();
            return res.status(404).json({ message: "Pickup schedule not found." });
        }

        if (req.user.role === "collector" && rows[0].collector_id !== req.user.user_id) {
            await connection.rollback();
            return res.status(403).json({ message: "You can only update your assigned pickups." });
        }

        await connection.query(
            "UPDATE pickup_schedules SET status = ? WHERE pickup_id = ?",
            [status, id]
        );

        // Keep waste_report status synchronized
        if (status === "completed") {
            await connection.query(
                "UPDATE waste_reports SET status = 'collected' WHERE report_id = ?",
                [rows[0].report_id]
            );
        } else if (status === "cancelled") {
            await connection.query(
                "UPDATE waste_reports SET status = 'pending' WHERE report_id = ? AND status = 'assigned'",
                [rows[0].report_id]
            );
        }

        await connection.commit();
        broadcastDataUpdate("data_updated", { type: "pickup" });

        if (rows[0].user_id) {
            await notifyUser({
                userId: rows[0].user_id,
                title: "Pickup Status Updated",
                message: `Pickup #${id} for your report #${rows[0].report_id} is now '${status}'.`,
                type: status === "completed" ? "success" : "info"
            });
        }

        res.status(200).json({ message: "Pickup status updated successfully" });
    } catch (error) {
        await connection.rollback();
        next(error);
    } finally {
        connection.release();
    }
}

export async function deletePickup(req, res, next) {
    try {
        const { id } = req.params;
        const [result] = await db.query(
            "DELETE FROM pickup_schedules WHERE pickup_id = ?",
            [id]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({ message: "Pickup schedule not found." });
        }

        broadcastDataUpdate("data_updated", { type: "pickup" });
        res.status(200).json({ message: "Pickup schedule deleted successfully" });
    } catch (error) {
        next(error);
    }
}
