import { Router } from "express";
import {
  requestOtp,
  verifyOtp,
  refreshAccessToken,
  logout,
  getCurrentUser,
} from "../controllers/user.controller.js";
import { verifyUserJWT } from "../middlewares/auth.middleware.js";

const router = Router();

// Public routes
router.route("/request-otp").post(requestOtp);
router.route("/verify-otp").post(verifyOtp);
router.route("/refresh-token").post(refreshAccessToken);

// Protected routes — user should be loggedIn(valid refresh token)
router.route("/logout").post(verifyUserJWT, logout);
router.route("/me").get(verifyUserJWT, getCurrentUser);

export default router;