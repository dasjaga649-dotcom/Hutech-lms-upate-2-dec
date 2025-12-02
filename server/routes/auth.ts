import { Router } from "express";
import { authService } from "../services/authService";
import { UserRole } from "@prisma/client";
import { LoginRequest, RegisterRequest, AuthResponse } from "../types";

const router = Router();

router.post("/register", async (req, res) => {
  try {
    const { email, password, firstName, lastName, role, tenantId } = req.body as RegisterRequest;

    if (!email || !password || !firstName || !lastName || !role) {
      return res.status(400).json({
        success: false,
        message: "Missing required fields",
      });
    }

    const result = await authService.register(
      email,
      password,
      firstName,
      lastName,
      role as UserRole,
      tenantId
    );

    const response: AuthResponse = {
      success: true,
      message: "User registered successfully",
      user: result.user,
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
    };

    res.status(201).json(response);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Registration failed";
    res.status(400).json({
      success: false,
      message,
    });
  }
});

router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body as LoginRequest;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Email and password required",
      });
    }

    const result = await authService.login(email, password);

    const response: AuthResponse = {
      success: true,
      message: "Login successful",
      user: result.user,
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
    };

    res.json(response);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Login failed";
    res.status(401).json({
      success: false,
      message,
    });
  }
});

router.post("/refresh-token", async (req, res) => {
  try {
    const { refreshToken } = req.body;

    if (!refreshToken) {
      return res.status(400).json({
        success: false,
        message: "Refresh token required",
      });
    }

    // Verify and refresh token logic would go here
    res.json({
      success: true,
      message: "Token refreshed",
    });
  } catch (error) {
    res.status(401).json({
      success: false,
      message: "Invalid refresh token",
    });
  }
});

export default router;
