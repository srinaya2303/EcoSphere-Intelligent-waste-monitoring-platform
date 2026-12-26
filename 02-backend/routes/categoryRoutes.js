// Express package-ah import panrom (API routes create panna)
import express from "express";

// db.js-la irukkura MySQL connection-ah import panrom
import db from "../config/db.js";

// API routes create panna router object create panrom
const router = express.Router();

// GET request use panni waste categories fetch panrom
// "/" means this router-oda base route
// async means database operation asynchronous-ah execute aagum
// req = frontend request, res = backend response
router.get("/", async (req, res) => {

    // Error varama code execute aagudha nu try panrom
    try {

        // MySQL database-la SELECT query execute panrom
        // await = database result varra vara wait pannum
        // categories = fetch panna data store aagum
        const [categories] = await db.query(
            "SELECT * FROM waste_categories"
        );

        // 200 = request successful
        // JSON format-la categories data frontend-ku send panrom
        res.status(200).json(categories);

    } catch (error) {

        // Database query fail aana error-ah handle panrom

        // 500 = server error
        // Error message-ah JSON format-la frontend-ku send panrom
        res.status(500).json({
            message: "Failed to fetch categories",
            error: error.message
        });
    }
});

// Indha router-ah server.js file-la use panna export panrom
export default router;