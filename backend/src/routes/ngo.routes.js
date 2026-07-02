import { Router } from "express";
import {
  registerNgo,
  loginNgo,
  refreshAccessToken,
  logoutNgo,
  getCurrentNgo,
} from "../controllers/ngo.controller.js";
import { verifyNgoJWT } from "../middlewares/auth.middleware.js";
import { upload } from "../middlewares/multer.middleware.js";

const router = Router();

// Public routes
router.route("/register").post(upload.single("ngoDocument"), registerNgo);
router.route("/login").post(loginNgo);
router.route("/refresh-token").post(refreshAccessToken);

// Protected routes — require a valid NGO access token
router.route("/logout").post(verifyNgoJWT, logoutNgo);
router.route("/me").get(verifyNgoJWT, getCurrentNgo);

export default router;