import jwt from "jsonwebtoken";
import crypto from "crypto";
import Branch from "../models/branch.model.js";
import BranchStaff from "../models/branchStaff.model.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import redisClient from "../config/redis.js";

const OTP_TTL = Number(process.env.OTP_EXPIRY_SECONDS) || 300;
const OTP_MAX_ATTEMPTS = Number(process.env.OTP_MAX_ATTEMPTS) || 3;

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
};

const generateOtp = () =>
  crypto.randomInt(100000, 1000000).toString();

// Drawn from crypto.randomBytes (CSPRNG), not Math.random(), since this
// value is a real credential delivered to a real person.
const generateRandomPassword = () =>
  crypto.randomBytes(9).toString("base64url");

const generateAccessToken = (staff) =>
  jwt.sign(
    { _id: staff._id, branchId: staff.branchId, role: staff.role },
    process.env.BRANCH_STAFF_JWT_ACCESS_SECRET,
    { expiresIn: process.env.BRANCH_STAFF_JWT_ACCESS_EXPIRY || "1h" }
  );

const generateRefreshToken = (staff) =>
  jwt.sign(
    { _id: staff._id, branchId: staff.branchId, role: staff.role },
    process.env.BRANCH_STAFF_JWT_REFRESH_SECRET,
    { expiresIn: process.env.BRANCH_STAFF_JWT_REFRESH_EXPIRY || "30d" }
  );

const leadAssigner = async(phone, name, branchId) => {
    const existingStaff = await BranchStaff.findOne({ phone });
    if (existingStaff && String(existingStaff.branchId) !== String(branchId)) {
      throw new ApiError(409, "This phone number is already registered to a different branch");
    }

    const password = generateRandomPassword();

    let lead;
    if (existingStaff) {
      existingStaff.role = "lead";
      existingStaff.isActive = true;
      existingStaff.refreshToken = undefined;
      if (name) existingStaff.name = name;
      await existingStaff.save();
      lead = existingStaff;
    } else {
      // Brand new staff record, created directly as lead.
      lead = await BranchStaff.create({
        name: name || "Branch Lead",
        phone,
        password,
        branchId,
        role: "lead",
      });

      // TODO: replace with Twilio SMS. Stubbed for now.
      console.log(`[STAFF CREDENTIALS STUB] phone=${phone} password=${password}`);
    }
    return lead;
}


const loginStaff = asyncHandler(async (req, res) => {
  const { phone, password } = req.body;
  if (!phone || !password) {
    throw new ApiError(400, "Phone and password are required");
  }

  const staff = await BranchStaff.findOne({ phone });
  if (!staff || !staff.isActive) throw new ApiError(404, "Staff account not found");

  const isPasswordValid = await staff.isPasswordCorrect(password);
  if (!isPasswordValid) throw new ApiError(401, "Invalid credentials");

  const accessToken = generateAccessToken(staff);
  const refreshToken = generateRefreshToken(staff);

  staff.refreshToken = refreshToken;
  await staff.save();

  const loggedInStaff = await BranchStaff.findById(staff._id).select("-password -refreshToken");

  return res
    .status(200)
    .cookie("accessToken", accessToken, cookieOptions)
    .cookie("refreshToken", refreshToken, cookieOptions)
    .json(
      new ApiResponse(
        200,
        { staff: loggedInStaff, accessToken },
        "Login successful"
      )
    );
});


const refreshAccessToken = asyncHandler(async (req, res) => {
  const incomingRefreshToken = req.cookies?.refreshToken;
  if (!incomingRefreshToken) throw new ApiError(401, "Refresh token missing");

  let decoded;
  try {
    decoded = jwt.verify(incomingRefreshToken, process.env.BRANCH_STAFF_JWT_REFRESH_SECRET);
  } catch (err) {
    throw new ApiError(401, "Invalid or expired refresh token");
  }

  const staff = await BranchStaff.findById(decoded._id);
  if (!staff || !staff.isActive || staff.refreshToken !== incomingRefreshToken) {
    throw new ApiError(401, "Refresh token is invalid or has been used");
  }

  if (String(staff.branchId) !== String(decoded.branchId)) {
    throw new ApiError(401, "Refresh token is invalid");
  }

  const accessToken = generateAccessToken(staff);
  const newRefreshToken = generateRefreshToken(staff);

  staff.refreshToken = newRefreshToken;
  await staff.save();

  return res
    .status(200)
    .cookie("accessToken", accessToken, cookieOptions)
    .cookie("refreshToken", newRefreshToken, cookieOptions)
    .json(new ApiResponse(200, { accessToken }, "Access token refreshed"));
});


const logoutStaff = asyncHandler(async (req, res) => {
  await BranchStaff.findByIdAndUpdate(req.staff._id, { $unset: { refreshToken: 1 } });

  return res
    .status(200)
    .clearCookie("accessToken", cookieOptions)
    .clearCookie("refreshToken", cookieOptions)
    .json(new ApiResponse(200, {}, "Logged out successfully"));
});


const getCurrentStaff = asyncHandler(async (req, res) => {
  return res
    .status(200)
    .json(new ApiResponse(200, req.staff, "Current staff fetched"));
});


const addMember = asyncHandler(async (req, res) => {
  const { name, phone } = req.body;
  if (!phone) throw new ApiError(400, "Staff phone number is required");

  const existingStaff = await BranchStaff.findOne({ phone });
  if (existingStaff) {
    throw new ApiError(409, "A staff account with this phone number already exists");
  }

  const password = generateRandomPassword();

  const member = await BranchStaff.create({
    name: name || "Branch Staff",
    phone,
    password,
    branchId: req.staff.branchId,
    role: "member",
  });

  // TODO: replace with Twilio SMS. Stubbed for now.
  // The lead never sees or relays the plaintext password themselves.
  console.log(`[STAFF CREDENTIALS STUB] phone=${phone} password=${password}`);

  const safeMember = await BranchStaff.findById(member._id).select("-password -refreshToken");

  return res
    .status(201)
    .json(new ApiResponse(201, safeMember, "Member added successfully"));
});

// POST /api/v1/branch/request-password-reset-otp — public
const requestPasswordResetOtp = asyncHandler(async (req, res) => {
  const { phone } = req.body;
  if (!phone) throw new ApiError(400, "Phone number is required");

  const staff = await BranchStaff.findOne({ phone });
  if (!staff || !staff.isActive) {
    // Do not reveal whether the phone is registered.
    return res
      .status(200)
      .json(new ApiResponse(200, { phone }, "If this number is registered, an OTP has been sent"));
  }

  const otp = generateOtp();
  // Namespaced separately from the victim OTP:{phone} key so a phone number
  // shared between a victim account and a staff account can never collide.
  const otpKey = `STAFF_OTP:${phone}`;

  await redisClient.set(
    otpKey,
    JSON.stringify({ otp, attempts: 0 }),
    "EX",
    OTP_TTL
  );

  // TODO: replace with Twilio SMS. Stubbed for now.
  console.log(`[STAFF PASSWORD RESET OTP STUB] phone=${phone} otp=${otp}`);

  return res
    .status(200)
    .json(new ApiResponse(200, { phone }, "If this number is registered, an OTP has been sent"));
});

// POST /api/v1/branch/verify-password-reset-otp — public
const verifyPasswordResetOtp = asyncHandler(async (req, res) => {
  const { phone, otp, newPassword } = req.body;
  if (!phone || !otp || !newPassword) {
    throw new ApiError(400, "Phone, OTP, and new password are required");
  }

  const otpKey = `STAFF_OTP:${phone}`;
  const stored = await redisClient.get(otpKey);

  if (!stored) {
    throw new ApiError(400, "OTP expired or not requested. Please request a new one.");
  }

  const { otp: storedOtp, attempts } = JSON.parse(stored);

  if (attempts >= OTP_MAX_ATTEMPTS) {
    await redisClient.del(otpKey);
    throw new ApiError(400, "Maximum attempts exceeded. Please request a new OTP.");
  }

  if (storedOtp !== otp) {
    await redisClient.set(
      otpKey,
      JSON.stringify({ otp: storedOtp, attempts: attempts + 1 }),
      "EX",
      await redisClient.ttl(otpKey)
    );
    throw new ApiError(400, "Incorrect OTP");
  }

  await redisClient.del(otpKey);

  const staff = await BranchStaff.findOne({ phone });
  if (!staff || !staff.isActive) throw new ApiError(404, "Staff account not found");

  staff.password = newPassword; // re-hashed by the pre("save") hook
  // Kill any existing session — a password reset on a lost/compromised
  // device should not leave old tokens valid.
  staff.refreshToken = undefined;
  await staff.save();

  return res
    .status(200)
    .json(new ApiResponse(200, {}, "Password reset successful. Please log in again."));
});


const toggleMemberStatus = asyncHandler(async (req, res) => {
  const { staffId } = req.params;
  const { isActive } = req.body;

  if (typeof isActive !== "boolean") {
    throw new ApiError(400, "isActive (boolean) is required");
  }

  const target = await BranchStaff.findById(staffId);
  if (!target) throw new ApiError(404, "Staff account not found");

  if (String(target.branchId) !== String(req.staff.branchId)) {
    throw new ApiError(403, "Cannot modify staff outside your own branch");
  }

  if (target.role === "lead") {
    throw new ApiError(
      403,
      "A lead account cannot be deactivated by a lead. Contact the NGO."
    );
  }

  target.isActive = isActive;
  if (!isActive) {
    target.refreshToken = undefined;

    const remainingActiveStaff = await BranchStaff.countDocuments({
      branchId: target.branchId,
      isActive: true,
      _id: {$ne: target._id}
    });
    if(remainingActiveStaff === 0){
      await Branch.findByIdAndUpdate(target.branchId, {isOpen: false});
    }
  }
  await target.save();

  const safeTarget = await BranchStaff.findById(target._id).select("-password -refreshToken");

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        safeTarget,
        `Staff account ${isActive ? "reactivated" : "deactivated"} successfully`
      )
    );
});


const ngoToggleStaffStatus = asyncHandler(async (req, res) => {
  const { staffId } = req.params;
  const { isActive } = req.body;

  if (typeof isActive !== "boolean") {
    throw new ApiError(400, "isActive (boolean) is required");
  }

  const target = await BranchStaff.findById(staffId);
  if (!target) throw new ApiError(404, "Staff account not found");

  const branch = await Branch.findById(target.branchId);
  if (!branch || String(branch.ngoId) !== String(req.ngo._id)) {
    throw new ApiError(403, "Cannot modify staff outside your own organization");
  }

  target.isActive = isActive;
  if (!isActive) {
    target.refreshToken = undefined;

    const remainingActiveStaff = await BranchStaff.countDocuments({
      branchId: target.branchId,
      isActive: true,
      _id: { $ne: target._id }
    });
    
    if(remainingActiveStaff === 0){
      await Branch.findByIdAndUpdate(target.branchId, { isOpen: false });
    }
  }
  await target.save();

  const safeTarget = await BranchStaff.findById(target._id).select("-password -refreshToken");

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        safeTarget,
        `Staff account ${isActive ? "reactivated" : "deactivated"} successfully`
      )
    );
});


const assignBranchLead = asyncHandler(async (req, res) => {
  const { branchId } = req.params;
  const { name, phone } = req.body;

  if (!phone) throw new ApiError(400, "Phone number is required");

  const branch = await Branch.findById(branchId);
  if (!branch || String(branch.ngoId) !== String(req.ngo._id)) {
    throw new ApiError(403, "Cannot modify a branch outside your own organization");
  }

  const currentLead = await BranchStaff.findOne({
    branchId,
    role: "lead",
    isActive: true,
  });
  if (currentLead) {
    throw new ApiError(
      409,
      "An active lead already exists for this branch. Deactivate them first via /api/v1/ngo/staff/:staffId/status before assigning a new lead."
    );
  }

  const lead = await leadAssigner(phone, name, branchId);

  const safeLead = await BranchStaff.findById(lead._id).select("-password -refreshToken");

  return res
    .status(200)
    .json(new ApiResponse(200, safeLead, "Branch lead assigned successfully"));
});


const transferBranchStaff = asyncHandler(async (req, res) => {
  const { staffId } = req.params;
  const { targetBranchId } = req.body;

  if (!targetBranchId) throw new ApiError(400, "Target branch ID is required");

  const staff = await BranchStaff.findById(staffId);
  if (!staff) throw new ApiError(404, "Staff account not found");

  if (!staff.isActive) {
    throw new ApiError(404, "Staff account not found"); // treated as out-of-scope, not a distinct error state
  }

  if (String(staff.branchId) === String(targetBranchId)) {
    throw new ApiError(400, "Staff is already assigned to this branch");
  }

  const [currentBranch, targetBranch] = await Promise.all([
    Branch.findById(staff.branchId),
    Branch.findById(targetBranchId),
  ]);

  if (!targetBranch) throw new ApiError(404, "Target branch not found");

  if (
    !currentBranch ||
    String(currentBranch.ngoId) !== String(req.ngo._id) ||
    String(targetBranch.ngoId) !== String(req.ngo._id)
  ) {
    throw new ApiError(403, "Cannot transfer staff outside your own organization");
  }

  staff.branchId = targetBranchId;
  staff.role = "member";
  staff.refreshToken = undefined;
  await staff.save();

  const remainingActiveStaffAtOrigin = await BranchStaff.countDocuments({
    branchId: originalBranchId,
    isActive: true,
  });

  if (remainingActiveStaffAtOrigin === 0) {
    await Branch.findByIdAndUpdate(originalBranchId, { isOpen: false });
  }

  const safeStaff = await BranchStaff.findById(staff._id).select("-password -refreshToken");

  return res
    .status(200)
    .json(new ApiResponse(200, safeStaff, "Staff transferred successfully"));
});

export {
  loginStaff,
  refreshAccessToken,
  logoutStaff,
  getCurrentStaff,
  addMember,
  requestPasswordResetOtp,
  verifyPasswordResetOtp,
  toggleMemberStatus,
  ngoToggleStaffStatus,
  assignBranchLead,
  leadAssigner,
  transferBranchStaff
};