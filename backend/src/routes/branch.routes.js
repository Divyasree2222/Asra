import { Router } from "express";
import {
  createBranch,
  getNgoBranches,
  getCurrentBranch,
  updateBranchDetails,
  updateFoodStatus,
  toggleBranchOpen,
  deactivateBranch,
} from "../controllers/branch.controller.js";
import {
  verifyNgoJWT,
  requireApprovedNgo,
  verifyBranchStaffJWT,
  verifyRole,
} from "../middlewares/auth.middleware.js";

const router = Router();

// NGO-authenticated routes
router.route("/").post(verifyNgoJWT, requireApprovedNgo, createBranch);
router.route("/").get(verifyNgoJWT, requireApprovedNgo, getNgoBranches);

// Staff-authenticated routes 
router.route("/me").get(verifyBranchStaffJWT, getCurrentBranch);
router
  .route("/me")
  .put(verifyBranchStaffJWT, verifyRole("lead"), updateBranchDetails);
router.route("/status").put(verifyBranchStaffJWT, updateFoodStatus);
router.route("/open").put(verifyBranchStaffJWT, toggleBranchOpen);

// NGO-authenticated
router.route("/:branchId").put(verifyNgoJWT, updateBranchDetails);
router
  .route("/:branchId/deactivate")
  .put(verifyNgoJWT, deactivateBranch);

export default router;