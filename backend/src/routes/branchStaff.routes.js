import { Router } from "express";
import {
  loginStaff,
  refreshAccessToken,
  logoutStaff,
  getCurrentStaff,
  addMember,
  requestPasswordResetOtp,
  verifyPasswordResetOtp,
  toggleMemberStatus,
  ngoToggleStaffStatus,
  transferBranchStaff,
  assignBranchLead
} from "../controllers/branchStaff.controller.js";
import {
  verifyBranchStaffJWT,
  verifyNgoJWT,
  verifyRole,
  requireApprovedNgo
} from "../middlewares/auth.middleware.js";

const router = Router();

// Public routes
router.route("/login").post(loginStaff);
router.route("/refresh-token").post(refreshAccessToken);
router.route("/request-password-reset-otp").post(requestPasswordResetOtp);
router.route("/verify-password-reset-otp").post(verifyPasswordResetOtp);

// Staff-authenticated routes
router.route("/logout").post(verifyBranchStaffJWT, logoutStaff);
router.route("/me").get(verifyBranchStaffJWT, getCurrentStaff);
router
  .route("/members")
  .post(verifyBranchStaffJWT, verifyRole("lead"), addMember);
router
  .route("/members/:staffId/status")
  .put(verifyBranchStaffJWT, verifyRole("lead"), toggleMemberStatus);

// NGO-authenticated routes 
router.route("/:staffId/status").put(verifyNgoJWT, requireApprovedNgo, ngoToggleStaffStatus);
router.route("/:staffId/transfer").put(verifyNgoJWT, requireApprovedNgo, transferBranchStaff);
router.route("/branches/:branchId/lead").post(verifyNgoJWT, requireApprovedNgo, assignBranchLead);

export default router;