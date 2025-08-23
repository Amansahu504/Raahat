const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const cron = require("node-cron");

// Load environment variables
dotenv.config();

// Import routes
const authRoutes = require("./routes/auth");
const userRoutes = require("./routes/users");
const postRoutes = require("./routes/posts");

// Import middleware
const { errorHandler } = require("./middleware/errorHandler");
const { rateLimiter } = require("./middleware/rateLimiter");

// Import cron jobs
const { scheduledTasks } = require("./jobs/cronJobs");

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));

// CORS configuration
app.use(
  cors({
    origin: process.env.FRONTEND_URL || "http://localhost:3000",
    credentials: true,
    optionsSuccessStatus: 200,
  })
);

// Rate limiting (disabled in Lambda environment)
if (!process.env.IS_LAMBDA) {
  app.use(rateLimiter);
}

// Health check endpoint
app.get("/api/health", (req, res) => {
  res.status(200).json({
    status: "OK",
    message: "Server is running",
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV || "development",
    serverless: !!process.env.IS_LAMBDA,
  });
});

// API Routes
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/posts", postRoutes);

// Default route
app.get("/", (req, res) => {
  res.json({
    message: "Welcome to Raahat API",
    version: "1.0.0",
    documentation: "/api/health",
    serverless: !!process.env.IS_LAMBDA,
  });
});

// 404 handler
app.use("*", (req, res) => {
  res.status(404).json({
    error: "Route not found",
    message: `The route ${req.originalUrl} does not exist on this server.`,
  });
});

// Global error handler
app.use(errorHandler);

// Start cron jobs only in non-serverless environment
if (process.env.NODE_ENV !== "production" && !process.env.IS_LAMBDA) {
  scheduledTasks();
}

// Start server only if not running in Lambda
if (!module.parent && !process.env.IS_LAMBDA) {
  app.listen(PORT, () => {
    console.log(`🚀 Server running on port ${PORT}`);
    console.log(`📊 Environment: ${process.env.NODE_ENV || "development"}`);
    console.log(
      `🌐 Frontend URL: ${process.env.FRONTEND_URL || "http://localhost:3000"}`
    );
    console.log(`⏰ Cron jobs initialized`);
  });
}

module.exports = app;
