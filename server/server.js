const dns = require("dns");
dns.setServers(["8.8.8.8", "8.8.4.4"]);

const path = require("path");

require("dotenv").config({
    path: path.join(__dirname, ".env")
});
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

// 5. Start server after database connection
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