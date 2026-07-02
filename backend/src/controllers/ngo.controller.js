import jwt from "jsonwebtoken";
import NGO from "../models/ngo.model.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { uploadOnCloudinary } from "../utils/cloudinary.js";

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
};

const generateAccessToken = (ngo) =>
  jwt.sign(
    { _id: ngo._id, email: ngo.email },
    process.env.NGO_JWT_ACCESS_SECRET,
    { expiresIn: process.env.NGO_JWT_ACCESS_EXPIRY || "1h" }
  );

const generateRefreshToken = (ngo) =>
  jwt.sign(
    { _id: ngo._id },
    process.env.NGO_JWT_REFRESH_SECRET,
    { expiresIn: process.env.NGO_JWT_REFRESH_EXPIRY || "30d" }
  );

// POST /api/v1/ngo/register
const registerNgo = asyncHandler(async (req, res) => {
  const {
    name,
    registrationNumber,
    authorizedPersonName,
    contactNumber,
    email,
    password,
  } = req.body;

  if (
    !name ||
    !registrationNumber ||
    !authorizedPersonName ||
    !contactNumber ||
    !email ||
    !password
  ) {
    throw new ApiError(400, "All fields are required");
  }

  const existingNgo = await NGO.findOne({
    $or: [{ email }, { registrationNumber }],
  });
  if (existingNgo) {
    throw new ApiError(409, "NGO with this email or registration number already exists");
  }

  const localDocumentPath = req.file?.path;
  if (!localDocumentPath) {
    throw new ApiError(400, "Verification document is required");
  }

  const uploadedDocument = await uploadOnCloudinary(localDocumentPath);
  if (!uploadedDocument?.url) {
    throw new ApiError(500, "Failed to upload verification document");
  }

  const ngo = await NGO.create({
    name,
    registrationNumber,
    authorizedPersonName,
    contactNumber,
    email,
    password,
    ngoDocument: uploadedDocument.url,
  });

  const createdNgo = await NGO.findById(ngo._id).select("-password -refreshToken");

  return res
    .status(201)
    .json(new ApiResponse(201, createdNgo, "NGO registered successfully. Awaiting admin verification."));
});

// POST /api/v1/ngo/login
const loginNgo = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    throw new ApiError(400, "Email and password are required");
  }

  const ngo = await NGO.findOne({ email });
  if (!ngo) throw new ApiError(404, "NGO not found");

  const isPasswordValid = await ngo.isPasswordCorrect(password);
  if (!isPasswordValid) throw new ApiError(401, "Invalid credentials");

  const accessToken = generateAccessToken(ngo);
  const refreshToken = generateRefreshToken(ngo);

  ngo.refreshToken = refreshToken;
  await ngo.save();

  const loggedInNgo = await NGO.findById(ngo._id).select("-password -refreshToken");

  return res
    .status(200)
    .cookie("accessToken", accessToken, cookieOptions)
    .cookie("refreshToken", refreshToken, cookieOptions)
    .json(
      new ApiResponse(
        200,
        { ngo: loggedInNgo, accessToken },
        "Login successful"
      )
    );
});

// POST /api/v1/ngo/refresh-token
const refreshAccessToken = asyncHandler(async (req, res) => {
  const incomingRefreshToken = req.cookies?.refreshToken;
  if (!incomingRefreshToken) throw new ApiError(401, "Refresh token missing");

  let decoded;
  try {
    decoded = jwt.verify(incomingRefreshToken, process.env.NGO_JWT_REFRESH_SECRET);
  } catch (err) {
    throw new ApiError(401, "Invalid or expired refresh token");
  }

  const ngo = await NGO.findById(decoded._id);
  if (!ngo || ngo.refreshToken !== incomingRefreshToken) {
    throw new ApiError(401, "Refresh token is invalid or has been used");
  }

  const accessToken = generateAccessToken(ngo);
  const newRefreshToken = generateRefreshToken(ngo);

  ngo.refreshToken = newRefreshToken;
  await ngo.save();

  return res
    .status(200)
    .cookie("accessToken", accessToken, cookieOptions)
    .cookie("refreshToken", newRefreshToken, cookieOptions)
    .json(new ApiResponse(200, { accessToken }, "Access token refreshed"));
});

// POST /api/v1/ngo/logout — requires verifyNgoJWT
const logoutNgo = asyncHandler(async (req, res) => {
  await NGO.findByIdAndUpdate(req.ngo._id, { $unset: { refreshToken: 1 } });

  return res
    .status(200)
    .clearCookie("accessToken", cookieOptions)
    .clearCookie("refreshToken", cookieOptions)
    .json(new ApiResponse(200, {}, "Logged out successfully"));
});

// GET /api/v1/ngo/me — requires verifyNgoJWT
const getCurrentNgo = asyncHandler(async (req, res) => {
  return res
    .status(200)
    .json(new ApiResponse(200, req.ngo, "Current NGO fetched"));
});

export {
  registerNgo,
  loginNgo,
  refreshAccessToken,
  logoutNgo,
  getCurrentNgo,
};