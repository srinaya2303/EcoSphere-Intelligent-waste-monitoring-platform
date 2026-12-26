export function notFoundHandler(req, res) {
    res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });
}

export function errorHandler(err, req, res, next) {
    console.error("Server Error:", err.message);

    if (err.name === "MulterError") {
        return res.status(400).json({ message: err.message });
    }

    if (err.message && err.message.includes("images are allowed")) {
        return res.status(400).json({ message: err.message });
    }

    res.status(err.statusCode || 500).json({
        message: err.message || "Internal server error"
    });
}
