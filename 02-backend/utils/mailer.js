import nodemailer from "nodemailer";

let transporter = null;

function getTransporter() {
    if (transporter) return transporter;

    if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
        transporter = nodemailer.createTransport({
            host: process.env.SMTP_HOST,
            port: Number(process.env.SMTP_PORT || 587),
            secure: process.env.SMTP_SECURE === "true",
            auth: {
                user: process.env.SMTP_USER,
                pass: process.env.SMTP_PASS
            }
        });
    }
    return transporter;
}

/**
 * Sends an email notification via SMTP when configured;
 * otherwise logs to console so workflows never fail in development.
 */
export async function sendEmail({ to, subject, text, html }) {
    if (!to) return;

    const smtp = getTransporter();
    if (!smtp) {
        console.log(`[Email Log - SMTP not configured] To: ${to} | Subject: ${subject} | ${text}`);
        return;
    }

    try {
        await smtp.sendMail({
            from: process.env.SMTP_FROM || "EcoTrack <noreply@ecotrack.local>",
            to,
            subject,
            text,
            html
        });
    } catch (error) {
        console.warn("Email delivery failed:", error.message);
    }
}
