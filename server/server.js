const dns = require("dns");
dns.setServers(["8.8.8.8", "8.8.4.4"]);

const path = require("path");

require("dotenv").config({
    path: path.join(__dirname, ".env")
});

// Stop early with a clear message if a required setting is missing.
for (const name of ["MONGODB_URI", "JWT_SECRET"]) {
    if (!process.env[name]) {
        console.error(`Missing ${name} in server/.env`);
        process.exit(1);
    }
}

const cardRoutes = require("./routes/cardRoutes");

const express = require("express");
const cors = require("cors");

const connectDB = require("./config/db");
const authRoutes = require("./routes/authRoutes");

// 1. Create Express application
const app = express();

// 2. Register middleware
app.use(cors({
    origin: process.env.CLIENT_URL || "http://localhost:5173"
}));

app.use(express.json());

// 3. Register routes
app.use("/api/auth", authRoutes);

app.use("/api/cards", cardRoutes);

// 4. Health check
app.get("/api/health", (req, res) => {
    res.json({
        message: "RecallOS API is running!"
    });
});

// 5. Return errors as JSON (for example, when the request body is not valid JSON)
app.use((error, req, res, next) => {
    const status = error.status || 500;

    if (status === 500) {
        console.error("Unexpected error:", error);
    }

    res.status(status).json({
        message: status === 500 ? "Server error" : "Invalid request"
    });
});

// 6. Start server after database connection
const PORT = process.env.PORT || 5000;

const startServer = async () => {
    try {
        await connectDB();

        app.listen(PORT, () => {
            console.log(`Server running on port ${PORT}`);
        });
    } catch (error) {
        console.error("Server startup failed:", error.message);
        process.exit(1);
    }
};

startServer();