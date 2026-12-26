import db from "../config/db.js";

export async function getMyNotifications(req, res, next) {
    try {
        const [notifications] = await db.query(
            `SELECT notification_id, title, message, type, is_read, created_at
             FROM notifications
             WHERE user_id = ?
             ORDER BY created_at DESC
             LIMIT 30`,
            [req.user.user_id]
        );
        res.status(200).json(notifications);
    } catch (error) {
        next(error);
    }
}

export async function markAsRead(req, res, next) {
    try {
        const { id } = req.params;
        await db.query(
            "UPDATE notifications SET is_read = TRUE WHERE notification_id = ? AND user_id = ?",
            [id, req.user.user_id]
        );
        res.status(200).json({ message: "Notification marked as read" });
    } catch (error) {
        next(error);
    }
}

export async function markAllAsRead(req, res, next) {
    try {
        await db.query(
            "UPDATE notifications SET is_read = TRUE WHERE user_id = ?",
            [req.user.user_id]
        );
        res.status(200).json({ message: "All notifications marked as read" });
    } catch (error) {
        next(error);
    }
}
