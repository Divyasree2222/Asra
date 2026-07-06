import jwt from "jsonwebtoken";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import User from "../models/user.model.js";
import NGO from "../models/ngo.model.js";
import BranchStaff from "../models/branchStaff.model.js";
import Admin from "../models/admin.model.js";

const getAccessToken = (req) => {
  const headerToken = req.header("Authorization")?.replace("Bearer ", "");
  return req.cookies?.accessToken || headerToken || null;
};


  // Verifies a Victim access token.
  // Attaches the User document to req.user.
 
export const verifyUserJWT = asyncHandler(async (req, _res, next) => {
  const token = getAccessToken(req);
  if (!token) throw new ApiError(401, "Unauthorized request");

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.VICTIM_JWT_ACCESS_SECRET);
  } catch (err) {
    throw new ApiError(401, "Invalid or expired token");
  }

  const user = await User.findById(decoded._id).select("-refreshToken");
  if (!user) throw new ApiError(401, "Invalid access token");

  req.user = user;
  next();
});


  // Verifies an NGO access token.
  // Attaches the NGO document to req.ngo.

export const verifyNgoJWT = asyncHandler(async (req, _res, next) => {
  const token = getAccessToken(req);
  if (!token) throw new ApiError(401, "Unauthorized request");

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.NGO_JWT_ACCESS_SECRET);
  } catch (err) {
    throw new ApiError(401, "Invalid or expired token");
  }

  const ngo = await NGO.findById(decoded._id).select("-refreshToken -password");
  if (!ngo) throw new ApiError(401, "Invalid access token");

  req.ngo = ngo;
  next();
});


export const requireApprovedNgo = asyncHandler(async (req, _res, next) => {
  if (!req.ngo) throw new ApiError(401, "Unauthorized request");
  if (req.ngo.verificationStatus !== "approved") {
    throw new ApiError(403, "NGO is not approved yet. Branch creation is restricted until approval.");
  }
  next();
});


  // Verifies a Branch Staff access token.
  // Payload: { _id, branchId, role }
  // Attaches req.staff (the BranchStaff doc) and req.branchId for convenience.
 
export const verifyBranchStaffJWT = asyncHandler(async (req, _res, next) => {
  const token = getAccessToken(req);
  if (!token) throw new ApiError(401, "Unauthorized request");

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.BRANCH_STAFF_JWT_ACCESS_SECRET);
  } catch (err) {
    throw new ApiError(401, "Invalid or expired token");
  }

  const staff = await BranchStaff.findById(decoded._id).select("-refreshToken -password");
  if (!staff || !staff.isActive) throw new ApiError(401, "Invalid access token");

  //check staffs branch id, what if the staff is on other branch
  if (String(staff.branchId) !== String(decoded.branchId)) {
    throw new ApiError(401, "Invalid access token");
  }

  const branch = await Branch.findById(staff.branchId);
  if (!branch || !branch.isActive) {
    throw new ApiError(401, "Branch is not active");
  }

  req.staff = staff;
  next();
});


export const verifyRole = (...allowedRoles) =>
  asyncHandler(async (req, _res, next) => {
    if (!req.staff) throw new ApiError(401, "Unauthorized request");
    if (!allowedRoles.includes(req.staff.role)) {
      throw new ApiError(403, "You do not have permission to perform this action");
    }
    next();
  });


  // Verifies an Admin access token.
  // Attaches the Admin document to req.admin.

export const verifyAdminJWT = asyncHandler(async (req, _res, next) => {
  const token = getAccessToken(req);
  if (!token) throw new ApiError(401, "Unauthorized request");

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.ADMIN_JWT_ACCESS_SECRET);
  } catch (err) {
    throw new ApiError(401, "Invalid or expired token");
  }

  const admin = await Admin.findById(decoded._id).select("-refreshToken -password");
  if (!admin) throw new ApiError(401, "Invalid access token");

  req.admin = admin;
  next();
});