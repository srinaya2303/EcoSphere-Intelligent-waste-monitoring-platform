import mysql from "mysql2/promise";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load .env reliably from 02-backend/.env regardless of cwd
dotenv.config({ path: path.resolve(__dirname, "../.env") });

// MySQL connection pool create panrom
// Multiple database requests-ah manage panna help pannum
const db = mysql.createPool({

    // MySQL server address
    host: process.env.DB_HOST,

    // MySQL username
    user: process.env.DB_USER,

    // MySQL password
    password: process.env.DB_PASSWORD,

    // Connect panna vendiya database name
    database: process.env.DB_NAME
});

// Database connection test panna function create panrom
export const testConnection = async () => {

    try {
        // MySQL database connection request panrom
        const connection = await db.getConnection();

        // Connection successful na message display aagum
        console.log("MySQL Database Connected Successfully!");

        // Use pannina connection-ah release panrom
        connection.release();

    } catch (error) {

        // Connection fail aana error message display aagum
        console.log("Database Connection Failed:", error.message);
    }
};

// Indha database connection-ah other files-la use panna export panrom
export default db;