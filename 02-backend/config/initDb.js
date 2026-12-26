import db from "./db.js";

async function columnExists(tableName, columnName) {
    const [rows] = await db.query(
        `SELECT 1 FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
        [tableName, columnName]
    );
    return rows.length > 0;
}

async function addColumnIfMissing(tableName, columnName, definition) {
    if (!(await columnExists(tableName, columnName))) {
        await db.query(`ALTER TABLE \`${tableName}\` ADD COLUMN ${definition}`);
        console.log(`Added column ${tableName}.${columnName}`);
    }
}

/**
 * Ensures all required tables and new columns exist without deleting existing data.
 */
export async function ensureSchema() {
    try {
        await db.query(`
            CREATE TABLE IF NOT EXISTS users (
                user_id INT AUTO_INCREMENT PRIMARY KEY,
                name VARCHAR(100) NOT NULL,
                email VARCHAR(150) NULL UNIQUE,
                password_hash VARCHAR(255) NULL,
                role ENUM('citizen', 'collector', 'admin') NOT NULL DEFAULT 'citizen',
                eco_points INT NOT NULL DEFAULT 0,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);

        await addColumnIfMissing("users", "email", "email VARCHAR(150) NULL UNIQUE");
        await addColumnIfMissing("users", "password_hash", "password_hash VARCHAR(255) NULL");
        await addColumnIfMissing(
            "users",
            "role",
            "role ENUM('citizen', 'collector', 'admin') NOT NULL DEFAULT 'citizen'"
        );
        await addColumnIfMissing("users", "eco_points", "eco_points INT NOT NULL DEFAULT 0");

        await db.query(`
            CREATE TABLE IF NOT EXISTS waste_categories (
                category_id INT AUTO_INCREMENT PRIMARY KEY,
                category_name VARCHAR(100) NOT NULL UNIQUE,
                description VARCHAR(255) NULL,
                points_reward INT NOT NULL DEFAULT 10
            )
        `);
        await addColumnIfMissing("waste_categories", "points_reward", "points_reward INT NOT NULL DEFAULT 10");

        await db.query(`
            CREATE TABLE IF NOT EXISTS waste_reports (
                report_id INT AUTO_INCREMENT PRIMARY KEY,
                user_id INT NOT NULL,
                category_id INT NOT NULL,
                description TEXT NOT NULL,
                address VARCHAR(255) NOT NULL,
                area VARCHAR(100) NULL,
                latitude DECIMAL(10, 7) NULL,
                longitude DECIMAL(10, 7) NULL,
                image_url VARCHAR(500) NULL,
                status ENUM('pending', 'assigned', 'collected', 'rejected') NOT NULL DEFAULT 'pending',
                reported_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);
        await addColumnIfMissing("waste_reports", "latitude", "latitude DECIMAL(10, 7) NULL");
        await addColumnIfMissing("waste_reports", "longitude", "longitude DECIMAL(10, 7) NULL");
        await addColumnIfMissing("waste_reports", "image_url", "image_url VARCHAR(500) NULL");

        await db.query(`
            CREATE TABLE IF NOT EXISTS complaints (
                complaint_id INT AUTO_INCREMENT PRIMARY KEY,
                user_id INT NOT NULL,
                complaint_text TEXT NOT NULL,
                address VARCHAR(255) NOT NULL,
                status ENUM('open', 'in_progress', 'resolved', 'rejected') NOT NULL DEFAULT 'open',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);

        await db.query(`
            CREATE TABLE IF NOT EXISTS pickup_schedules (
                pickup_id INT AUTO_INCREMENT PRIMARY KEY,
                report_id INT NOT NULL,
                collector_id INT NOT NULL,
                pickup_date DATE NOT NULL,
                status ENUM('scheduled', 'in_progress', 'completed', 'cancelled') NOT NULL DEFAULT 'scheduled',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);

        await db.query(`
            CREATE TABLE IF NOT EXISTS collection_records (
                collection_id INT AUTO_INCREMENT PRIMARY KEY,
                pickup_id INT NOT NULL,
                quantity_kg DECIMAL(10, 2) NOT NULL,
                remarks TEXT NULL,
                proof_image_url VARCHAR(500) NULL,
                collected_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);
        await addColumnIfMissing("collection_records", "proof_image_url", "proof_image_url VARCHAR(500) NULL");

        await db.query(`
            CREATE TABLE IF NOT EXISTS notifications (
                notification_id INT AUTO_INCREMENT PRIMARY KEY,
                user_id INT NOT NULL,
                title VARCHAR(150) NOT NULL,
                message TEXT NOT NULL,
                type ENUM('info', 'success', 'warning', 'error') NOT NULL DEFAULT 'info',
                is_read BOOLEAN NOT NULL DEFAULT FALSE,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `);

        console.log("Database schema verified successfully!");
    } catch (error) {
        console.warn("Schema auto-migration skipped or failed:", error.message);
    }
}
