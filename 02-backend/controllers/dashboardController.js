import db from "../config/db.js";

function escapeCsvCell(value) {
    if (value === null || value === undefined) return "";
    const str = String(value);
    if (str.includes(",") || str.includes('"') || str.includes("\n") || str.includes("\r")) {
        return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
}

export async function getSummary(req, res, next) {
    try {
        const [[reports]] = await db.query("SELECT COUNT(*) AS total_reports FROM waste_reports");
        const [[complaints]] = await db.query("SELECT COUNT(*) AS total_complaints FROM complaints");
        const [[pickups]] = await db.query("SELECT COUNT(*) AS total_pickups FROM pickup_schedules");
        const [[collections]] = await db.query(
            "SELECT COALESCE(SUM(quantity_kg), 0) AS total_waste_kg FROM collection_records"
        );
        const [[collectedReports]] = await db.query(
            "SELECT COUNT(*) AS collected_reports FROM waste_reports WHERE status = 'collected'"
        );

        res.status(200).json({
            total_reports: reports.total_reports,
            total_complaints: complaints.total_complaints,
            total_pickups: pickups.total_pickups,
            total_waste_kg: Number(collections.total_waste_kg).toFixed(2),
            collected_reports: collectedReports.collected_reports
        });
    } catch (error) {
        next(error);
    }
}

export async function getAnalytics(req, res, next) {
    try {
        // 1. Waste collected by Area
        const [byArea] = await db.query(`
            SELECT
                COALESCE(NULLIF(TRIM(r.area), ''), 'Unspecified') AS area,
                COUNT(DISTINCT r.report_id) AS report_count,
                COALESCE(SUM(col.quantity_kg), 0) AS total_kg
            FROM waste_reports r
            LEFT JOIN pickup_schedules p ON r.report_id = p.report_id
            LEFT JOIN collection_records col ON p.pickup_id = col.pickup_id
            GROUP BY COALESCE(NULLIF(TRIM(r.area), ''), 'Unspecified')
            ORDER BY total_kg DESC, report_count DESC
            LIMIT 10
        `);

        // 2. Reports & weight by Category
        const [byCategory] = await db.query(`
            SELECT
                c.category_name,
                COUNT(DISTINCT r.report_id) AS report_count,
                COALESCE(SUM(col.quantity_kg), 0) AS total_kg
            FROM waste_categories c
            LEFT JOIN waste_reports r ON c.category_id = r.category_id
            LEFT JOIN pickup_schedules p ON r.report_id = p.report_id
            LEFT JOIN collection_records col ON p.pickup_id = col.pickup_id
            GROUP BY c.category_id, c.category_name
            ORDER BY report_count DESC
        `);

        // 3. Monthly trends (reports + kg collected)
        const [monthlyTrends] = await db.query(`
            SELECT
                DATE_FORMAT(r.reported_at, '%Y-%m') AS month,
                COUNT(DISTINCT r.report_id) AS report_count,
                COALESCE(SUM(col.quantity_kg), 0) AS total_kg
            FROM waste_reports r
            LEFT JOIN pickup_schedules p ON r.report_id = p.report_id
            LEFT JOIN collection_records col ON p.pickup_id = col.pickup_id
            GROUP BY DATE_FORMAT(r.reported_at, '%Y-%m')
            ORDER BY month ASC
            LIMIT 12
        `);

        // 4. Status breakdown
        const [byStatus] = await db.query(`
            SELECT status, COUNT(*) AS count
            FROM waste_reports
            GROUP BY status
        `);

        res.status(200).json({
            by_area: byArea,
            by_category: byCategory,
            monthly_trends: monthlyTrends,
            by_status: byStatus
        });
    } catch (error) {
        next(error);
    }
}

export async function getLeaderboard(req, res, next) {
    try {
        const [leaders] = await db.query(`
            SELECT
                u.user_id,
                u.name,
                u.role,
                u.eco_points,
                COUNT(DISTINCT r.report_id) AS reports_count,
                COUNT(DISTINCT CASE WHEN r.status = 'collected' THEN r.report_id END) AS collected_count
            FROM users u
            LEFT JOIN waste_reports r ON u.user_id = r.user_id
            WHERE u.role = 'citizen'
            GROUP BY u.user_id, u.name, u.role, u.eco_points
            ORDER BY u.eco_points DESC, collected_count DESC
            LIMIT 10
        `);

        res.status(200).json(leaders);
    } catch (error) {
        next(error);
    }
}

export async function exportReportsCsv(req, res, next) {
    try {
        const [rows] = await db.query(`
            SELECT
                r.report_id,
                u.name AS reporter_name,
                c.category_name,
                r.description,
                r.address,
                r.area,
                r.latitude,
                r.longitude,
                r.status,
                COALESCE(SUM(col.quantity_kg), 0) AS collected_kg,
                r.reported_at
            FROM waste_reports r
            LEFT JOIN users u ON r.user_id = u.user_id
            LEFT JOIN waste_categories c ON r.category_id = c.category_id
            LEFT JOIN pickup_schedules p ON r.report_id = p.report_id
            LEFT JOIN collection_records col ON p.pickup_id = col.pickup_id
            GROUP BY r.report_id, u.name, c.category_name, r.description, r.address,
                     r.area, r.latitude, r.longitude, r.status, r.reported_at
            ORDER BY r.reported_at DESC
        `);

        const headers = [
            "Report ID",
            "Reporter",
            "Category",
            "Description",
            "Address",
            "Area",
            "Latitude",
            "Longitude",
            "Status",
            "Collected (kg)",
            "Reported At"
        ];

        const lines = [headers.join(",")];
        for (const row of rows) {
            lines.push(
                [
                    row.report_id,
                    row.reporter_name,
                    row.category_name,
                    row.description,
                    row.address,
                    row.area,
                    row.latitude,
                    row.longitude,
                    row.status,
                    row.collected_kg,
                    row.reported_at instanceof Date ? row.reported_at.toISOString() : row.reported_at
                ]
                    .map(escapeCsvCell)
                    .join(",")
            );
        }

        res.setHeader("Content-Type", "text/csv; charset=utf-8");
        res.setHeader("Content-Disposition", 'attachment; filename="ecotrack-reports.csv"');
        res.status(200).send(lines.join("\r\n"));
    } catch (error) {
        next(error);
    }
}
