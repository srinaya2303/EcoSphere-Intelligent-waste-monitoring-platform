import db from "../config/db.js";
import { saveUploadedImage } from "../utils/cloudinary.js";
import { notifyUser, broadcastDataUpdate } from "../utils/notify.js";

/**
 * Adds a collection record with optional verification proof photo,
 * and atomically inside a MySQL transaction:
 *   1. Inserts collection record
 *   2. Marks pickup_schedules.status = 'completed'
 *   3. Marks waste_reports.status = 'collected'
 *   4. Awards eco_points to the reporting citizen
 */
export async function createCollection(req, res, next) {
    const connection = await db.getConnection();
    try {
        const { pickup_id, quantity_kg, remarks } = req.body;
        const qty = Number(quantity_kg);

        if (!pickup_id || !quantity_kg || Number.isNaN(qty) || qty <= 0) {
            return res.status(400).json({ message: "Valid pickup ID and positive quantity (kg) are required." });
        }

        const proofImageUrl = req.file
            ? await saveUploadedImage(req.file, "ecotrack/proofs")
            : null;

        await connection.beginTransaction();

        const [pickupRows] = await connection.query(
            `SELECT p.pickup_id, p.report_id, p.collector_id,
                    r.user_id AS reporter_id, r.address,
                    COALESCE(c.points_reward, 10) AS category_points
             FROM pickup_schedules p
             JOIN waste_reports r ON p.report_id = r.report_id
             LEFT JOIN waste_categories c ON r.category_id = c.category_id
             WHERE p.pickup_id = ? FOR UPDATE`,
            [pickup_id]
        );

        if (pickupRows.length === 0) {
            await connection.rollback();
            return res.status(404).json({ message: "Pickup schedule not found." });
        }

        const pickup = pickupRows[0];

        if (req.user.role === "collector" && pickup.collector_id !== req.user.user_id) {
            await connection.rollback();
            return res.status(403).json({ message: "You can only record collections for your assigned pickups." });
        }

        const [result] = await connection.query(
            `INSERT INTO collection_records (pickup_id, quantity_kg, remarks, proof_image_url)
             VALUES (?, ?, ?, ?)`,
            [pickup_id, qty, remarks ? remarks.trim() : null, proofImageUrl]
        );

        await connection.query(
            "UPDATE pickup_schedules SET status = 'completed' WHERE pickup_id = ?",
            [pickup_id]
        );

        await connection.query(
            "UPDATE waste_reports SET status = 'collected' WHERE report_id = ?",
            [pickup.report_id]
        );

        // Award eco-points: category base reward + 2 points per kg (rounded)
        const pointsAwarded = Math.max(5, Math.round(Number(pickup.category_points) + qty * 2));
        await connection.query(
            "UPDATE users SET eco_points = eco_points + ? WHERE user_id = ?",
            [pointsAwarded, pickup.reporter_id]
        );

        await connection.commit();

        broadcastDataUpdate("data_updated", { type: "collection" });

        await notifyUser({
            userId: pickup.reporter_id,
            title: "Waste Collected — Eco-Points Awarded!",
            message: `Your report #${pickup.report_id} (${pickup.address}) has been collected (${qty} kg). You earned +${pointsAwarded} eco-points!`,
            type: "success"
        });

        res.status(201).json({
            message: `Collection recorded! +${pointsAwarded} eco-points awarded to citizen.`,
            collection_id: result.insertId,
            proof_image_url: proofImageUrl,
            points_awarded: pointsAwarded
        });
    } catch (error) {
        await connection.rollback();
        next(error);
    } finally {
        connection.release();
    }
}

export async function getCollections(req, res, next) {
    try {
        let query = `
            SELECT
                col.collection_id,
                col.pickup_id,
                p.report_id,
                u.name AS collector_name,
                col.quantity_kg,
                col.remarks,
                col.proof_image_url,
                col.collected_at
            FROM collection_records col
            LEFT JOIN pickup_schedules p ON col.pickup_id = p.pickup_id
            LEFT JOIN users u ON p.collector_id = u.user_id
        `;
        const params = [];

        if (req.user.role === "collector") {
            query += " WHERE p.collector_id = ?";
            params.push(req.user.user_id);
        }

        query += " ORDER BY col.collected_at DESC";
        const [collections] = await db.query(query, params);
        res.status(200).json(collections);
    } catch (error) {
        next(error);
    }
}

export async function deleteCollection(req, res, next) {
    try {
        const { id } = req.params;
        const [result] = await db.query(
            "DELETE FROM collection_records WHERE collection_id = ?",
            [id]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({ message: "Collection record not found." });
        }

        broadcastDataUpdate("data_updated", { type: "collection" });
        res.status(200).json({ message: "Collection record deleted successfully" });
    } catch (error) {
        next(error);
    }
}
