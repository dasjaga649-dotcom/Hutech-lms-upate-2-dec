import "dotenv/config";
import express from "express";
import cors from "cors";
import "express-async-errors";
import { createServer as createHttpServer } from "http";
import { Server as SocketIOServer } from "socket.io";
import { authMiddleware, requireRole } from "./middleware/auth";
import { multiTenantMiddleware } from "./middleware/multiTenant";

// Import routes
import authRoutes from "./routes/auth";
import tenantRoutes from "./routes/tenants";
import userRoutes from "./routes/users";
import academicRoutes from "./routes/academic";
import { handleDemo } from "./routes/demo";
import { AuthenticatedRequest } from "./types";

const PORT = process.env.PORT || 3000;
const CORS_ORIGIN = process.env.CORS_ORIGIN || "http://localhost:8080";

export function createServer() {
  const app = express();

  // Middleware
  app.use(
    cors({
      origin: CORS_ORIGIN,
      credentials: true,
      optionsSuccessStatus: 200,
    })
  );
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ extended: true, limit: "50mb" }));

  // Health check
  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", timestamp: new Date() });
  });

  // Example API routes
  app.get("/api/ping", (_req, res) => {
    const ping = process.env.PING_MESSAGE ?? "ping";
    res.json({ message: ping });
  });

  app.get("/api/demo", handleDemo);

  // Public routes (no auth required)
  app.use("/api/auth", authRoutes);

  // Protected routes (auth required)
  app.use("/api/tenants", authMiddleware, multiTenantMiddleware, tenantRoutes);
  app.use("/api", authMiddleware, multiTenantMiddleware, userRoutes);
  app.use("/api", authMiddleware, multiTenantMiddleware, academicRoutes);

  // Error handling middleware
  app.use(
    (
      err: any,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      console.error("Error:", err);
      res.status(500).json({
        success: false,
        message: err.message || "Internal server error",
      });
    }
  );

  return app;
}

// Socket.io Real-time Setup
export function createServerWithSocket() {
  const app = createServer();
  const httpServer = createHttpServer(app);
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: CORS_ORIGIN,
      credentials: true,
    },
  });

  // Socket.io middleware for authentication
  io.use((socket, next) => {
    const token = socket.handshake.auth.token;
    if (!token) {
      return next(new Error("Authentication error"));
    }
    // Token verification would happen here
    next();
  });

  // Socket.io event handlers
  io.on("connection", (socket) => {
    console.log(`User connected: ${socket.id}`);

    // Join tenant-specific room
    socket.on("join-tenant", (tenantId: string) => {
      socket.join(`tenant-${tenantId}`);
      console.log(`User ${socket.id} joined tenant ${tenantId}`);
    });

    // Join personal room for notifications
    socket.on("join-user", (userId: string) => {
      socket.join(`user-${userId}`);
      console.log(`User ${socket.id} joined personal room ${userId}`);
    });

    // Chat events
    socket.on("send-message", (data: any) => {
      const { tenantId, senderId, receiverId, message } = data;
      // Broadcast to both sender and receiver
      io.to(`user-${receiverId}`).emit("receive-message", {
        senderId,
        message,
        timestamp: new Date(),
      });
    });

    // Notification events
    socket.on("send-notification", (data: any) => {
      const { tenantId, userId, message, type } = data;
      io.to(`user-${userId}`).emit("receive-notification", {
        message,
        type,
        timestamp: new Date(),
      });
    });

    // Typing indicator
    socket.on("typing", (data: any) => {
      const { tenantId, senderId, receiverId } = data;
      io.to(`user-${receiverId}`).emit("user-typing", { senderId });
    });

    socket.on("stop-typing", (data: any) => {
      const { tenantId, senderId, receiverId } = data;
      io.to(`user-${receiverId}`).emit("user-stopped-typing", { senderId });
    });

    // Online status
    socket.on("user-online", (data: any) => {
      const { tenantId, userId } = data;
      io.to(`tenant-${tenantId}`).emit("user-status-changed", {
        userId,
        status: "online",
      });
    });

    socket.on("user-offline", (data: any) => {
      const { tenantId, userId } = data;
      io.to(`tenant-${tenantId}`).emit("user-status-changed", {
        userId,
        status: "offline",
      });
    });

    socket.on("disconnect", () => {
      console.log(`User disconnected: ${socket.id}`);
    });
  });

  return { app, httpServer, io };
}

// Start server if this is the main module
if (import.meta.url === `file://${process.argv[1]}`) {
  const { httpServer } = createServerWithSocket();
  httpServer.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
  });
}
