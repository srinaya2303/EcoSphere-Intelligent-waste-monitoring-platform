import bcrypt from "bcryptjs";
import db from "../config/db.js";
import { signToken } from "../middleware/authMiddleware.js";
import { sendEmail } from "../utils/mailer.js";

const VALID_ROLES = ["citizen", "collector", "admin"];

export async function register(req, res, next) {
    try {
        const { name, email, password, role } = req.body;

        if (!name || !email || !password) {
            return res.status(400).json({ message: "Name, email, and password are required." });
        }

        if (password.length < 6) {
            return res.status(400).json({ message: "Password must be at least 6 characters." });
        }

        const normalizedEmail = email.trim().toLowerCase();
        const assignedRole = VALID_ROLES.includes(role) ? role : "citizen";

        const [existing] = await db.query("SELECT user_id FROM users WHERE email = ?", [normalizedEmail]);
        if (existing.length > 0) {
            return res.status(409).json({ message: "An account with this email already exists." });
        }

        const passwordHash = await bcrypt.hash(password, 10);

        const [result] = await db.query(
            `INSERT INTO users (name, email, password, password_hash, role, eco_points)
             VALUES (?, ?, ?, ?, ?, 0)`,
            [name.trim(), normalizedEmail, passwordHash, passwordHash, assignedRole]
        );

        const user = {
            user_id: result.insertId,
            name: name.trim(),
            email: normalizedEmail,
            role: assignedRole,
            eco_points: 0
        };

        const token = signToken(user);

        await sendEmail({
            to: normalizedEmail,
            subject: "Welcome to EcoTrack!",
            text: `Hi ${user.name}, your EcoTrack ${user.role} account has been created successfully.`
        });

        res.status(201).json({
            message: "Registration successful",
            token,
            user
        });
    } catch (error) {
        next(error);
    }
}

export async function login(req, res, next) {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({ message: "Email and password are required." });
        }

        const normalizedEmail = email.trim().toLowerCase();
        const [rows] = await db.query(
            "SELECT user_id, name, email, password, password_hash, role, eco_points FROM users WHERE email = ?",
            [normalizedEmail]
        );

        if (rows.length === 0) {
            return res.status(401).json({ message: "Invalid email or password." });
        }

        const userRow = rows[0];
        const storedHash = userRow.password_hash || userRow.password || "";
        let isMatch = false;

        if (storedHash.startsWith("$2a$") || storedHash.startsWith("$2b$") || storedHash.startsWith("$2y$")) {
            isMatch = await bcrypt.compare(password, storedHash);
        } else if (storedHash && password === storedHash) {
            // Legacy plaintext row: verify once and upgrade to bcrypt hash
            isMatch = true;
            const upgradedHash = await bcrypt.hash(password, 10);
            await db.query(
                "UPDATE users SET password = ?, password_hash = ? WHERE user_id = ?",
                [upgradedHash, upgradedHash, userRow.user_id]
            );
        }

        if (!isMatch) {
            return res.status(401).json({ message: "Invalid email or password." });
        }

        const user = {
            user_id: userRow.user_id,
            name: userRow.name,
            email: userRow.email,
            role: userRow.role,
            eco_points: userRow.eco_points || 0
        };

        const token = signToken(user);

        res.status(200).json({
            message: "Login successful",
            token,
            user
        });
    } catch (error) {
        next(error);
    }
}

export async function getMe(req, res) {
    res.status(200).json({ user: req.user });
}

export async function getCollectors(req, res, next) {
    try {
        const [collectors] = await db.query(
            "SELECT user_id, name, email FROM users WHERE role = 'collector' ORDER BY name ASC"
        );
        res.status(200).json(collectors);
    } catch (error) {
        next(error);
    }
}
