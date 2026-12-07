const dotenv = require('dotenv');
dotenv.config();

if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET must be configured in the backend environment.');
}


const express = require('express');
const helmet = require('helmet');
const mongoose = require('mongoose');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const authRoutes = require('./Routes/authRoutes');

const app = express();

const dns = require('dns');
dns.setServers(['8.8.8.8', '8.8.4.4']);

// Trust proxy for reverse proxy compatibility (Nginx, Cloudflare)
app.set('trust proxy', 1);
const PORT = process.env.PORT || 8080;

const allowedOrigins = [
  "http://localhost:5173",
  "http://localhost:5174",
  "http://localhost:4173",
  "http://localhost:3000",
  "https://www.interviewai.tech",
  "https://interviewai.tech",
  "https://api.interviewai.tech",
  process.env.FRONTEND_URL,
  "https://interviewai2-0.onrender.com"
].filter(Boolean).map(origin => origin.replace(/\/$/, "")); // Remove trailing slashes

app.use(cors({
  origin: (origin, callback) => {
    // Allow server-to-server & tools like Postman
    if (!origin) return callback(null, true);

    const normalizedOrigin = origin.replace(/\/$/, "");

    if (
      allowedOrigins.includes(normalizedOrigin) ||
      normalizedOrigin.endsWith(".azurestaticapps.net") ||
      normalizedOrigin.endsWith(".onrender.com") // Wildcard for all render subdomains
    ) {
      return callback(null, true);
    }

    console.log(`❌ CORS BLOCKED: Origin [${origin}] is not allowed.`);
    return callback(new Error(`Not allowed by CORS: ${origin}`));
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "user-email"],
  optionsSuccessStatus: 200 // For legacy browser support
}));

// 🔒 Helmet – sets secure HTTP response headers
app.use(helmet({
  contentSecurityPolicy: false, // Disabled to avoid breaking frontend scripts; enable & tune for production
  crossOriginEmbedderPolicy: false
}));


// Limit body size to 1mb (registration payloads are tiny; larger bodies = abuse)
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use('/uploads', express.static('uploads'));

app.get("/", (req, res) => {
  res.status(200).json({
    status: "OK",
    message: "Interviewer Club Backend is running 🚀"
  });
});

app.get("/api/health", (req, res) => {
  res.status(200).json({ success: true });
});


// API Routes
app.use('/api/auth', authRoutes);

app.use('/api/profile', require('./Routes/profileRoutes'));
app.use('/api/jobs', require('./Routes/jobRoutes'));

// LangChain-powered routes (new implementations with memory & structured outputs)
app.use('/api/interview', require('./Routes/interview-langchain'));
app.use('/api/chatbot', require('./Routes/chatbot-langchain'));
app.use('/api/mcq', require('./Routes/mcq'));

// Other routes
app.use('/api/compile', require('./Routes/compile'));
app.use('/api/support', require('./Routes/support_new'));
app.use('/api/notifications', require('./Routes/notifications'));
app.use('/api/settings', require('./Routes/settings'));
app.use('/api/admin', require('./Routes/adminRoutes'));
app.use('/api/notes', require('./Routes/notes'));
app.use('/api/resources', require('./Routes/resources'));
app.use('/api/ai', require('./Routes/aiRoutes'));
app.use('/api/public', require('./Routes/publicRoutes'));
app.use('/api/feedback', require('./Routes/feedbackRoutes'));
app.use('/api/mock-interview', require('./Routes/mockInterviewRoutes'));
app.use('/api/roadmaps', require('./Routes/roadmapRoutes'));
app.use('/api/assessment', require('./Routes/assessmentRoutes'));
// Mock Interview Route Registered

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('Error:', err.stack);
  res.status(err.status || 500).json({
    error: process.env.NODE_ENV === 'production' ? 'Internal server error' : err.message
  });
});

// Graceful shutdown handlers
const gracefulShutdown = async (signal) => {
  console.log(`${signal} received, closing server gracefully...`);
  try {
    await mongoose.connection.close(false);
    console.log('MongoDB connection closed');
    process.exit(0);
  } catch (err) {
    console.error('Error closing MongoDB connection:', err);
    process.exit(1);
  }
};

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

process.on('unhandledRejection', (reason, promise) => {
  console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

process.on('uncaughtException', (error) => {
  console.error('Uncaught Exception:', error);
  process.exit(1);
});

// MongoDB connection with optimized pool settings for high concurrent load
const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI, {
      // Connection pool optimization for 100-300 concurrent users
      maxPoolSize: 20,        // Maximum 20 concurrent connections
      minPoolSize: 5,         // Maintain 5 idle connections for quick response
      socketTimeoutMS: 45000, // 45 seconds socket timeout
      serverSelectionTimeoutMS: 5000, // 5 seconds server selection timeout
    });

    console.log('✅ MongoDB connected successfully');
    console.log(`✅ Database: ${mongoose.connection.name}`);
    console.log(`✅ Connection pool: min=${mongoose.connection.client.options.minPoolSize}, max=${mongoose.connection.client.options.maxPoolSize}`);
    console.log(`✅ Socket timeout: ${mongoose.connection.client.options.socketTimeoutMS}ms`);
  } catch (error) {
    console.error('❌ MongoDB connection error:', error.message);
    console.error('❌ Please check your MONGODB_URI in .env file');
    process.exit(1);
  }
};

// Start server
const startServer = async () => {
  await connectDB();

  const server = app.listen(PORT, () => {
    console.log('='.repeat(50));
    console.log(`🚀 Interviewer Club Backend Server with new version 2.0`);
    console.log(`📡 Running on port ${PORT}`);
    console.log(`🌍 Environment: ${process.env.NODE_ENV || 'development'}`);
    console.log(`🔗 Health check: http://localhost:${PORT}/api/health`);
    console.log('='.repeat(50));
  });

  const socketService = require('./services/SocketService');
  socketService.init(server);
};

startServer().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

module.exports = app;
