import jwt from "jsonwebtoken";
import db from "../config/db.js";

const JWT_SECRET = process.env.JWT_SECRET || "ecotrack-dev-secret-change-in-production";

export function signToken(user) {
    return jwt.sign(
        {
            user_id: user.user_id,
            role: user.role,
            email: user.email,
            name: user.name
        },
        JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
    );
}

/**
 * Verifies Bearer JWT token and attaches fresh user info to req.user.
 */
export async function authenticate(req, res, next) {
    try {
        const authHeader = req.headers.authorization || "";
        if (!authHeader.startsWith("Bearer ")) {
            return res.status(401).json({ message: "Authentication required. Please log in." });
        }

        const token = authHeader.slice(7).trim();
        const decoded = jwt.verify(token, JWT_SECRET);

        const [rows] = await db.query(
            "SELECT user_id, name, email, role, eco_points FROM users WHERE user_id = ?",
            [decoded.user_id]
        );

        if (rows.length === 0) {
            return res.status(401).json({ message: "Account no longer exists." });
        }

        req.user = rows[0];
        next();
    } catch (error) {
        return res.status(401).json({ message: "Invalid or expired token. Please log in again." });
    }
}

/**
 * Restricts route access to specified roles.
 */
export function authorizeRoles(...allowedRoles) {
    return (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({ message: "Authentication required." });
        }
        if (!allowedRoles.includes(req.user.role)) {
            return res.status(403).json({
                message: `Access denied. Required role: ${allowedRoles.join(" or ")}.`
            });
        }
        next();
    };
}
