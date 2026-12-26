import db from "../config/db.js";
import { sendEmail } from "./mailer.js";

let ioInstance = null;

export function setSocketIO(io) {
    ioInstance = io;
}

/**
 * Stores an in-app notification, pushes it in real time via Socket.IO,
 * and sends an email notification (if SMTP is configured).
 */
export async function notifyUser({ userId, title, message, type = "info", email = null }) {
    if (!userId) return null;

    try {
        const [result] = await db.query(
            `INSERT INTO notifications (user_id, title, message, type)
             VALUES (?, ?, ?, ?)`,
            [userId, title, message, type]
        );

        const notification = {
            notification_id: result.insertId,
            user_id: Number(userId),
            title,
            message,
            type,
            is_read: 0,
            created_at: new Date().toISOString()
        };

        if (ioInstance) {
            ioInstance.to(`user_${userId}`).emit("notification", notification);
            ioInstance.emit("data_updated", { type: "notification" });
        }

        let targetEmail = email;
        if (!targetEmail) {
            const [rows] = await db.query("SELECT email FROM users WHERE user_id = ?", [userId]);
            targetEmail = rows[0]?.email || null;
        }

        if (targetEmail) {
            await sendEmail({
                to: targetEmail,
                subject: `[EcoTrack] ${title}`,
                text: message
            });
        }

        return notification;
    } catch (error) {
        console.warn("Notification error:", error.message);
        return null;
    }
}

export function broadcastDataUpdate(event, payload = {}) {
    if (ioInstance) {
        ioInstance.emit(event, payload);
    }
}
