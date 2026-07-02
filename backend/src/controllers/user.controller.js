import jwt from "jsonwebtoken";
import User from "../models/user.model.js";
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
  Math.floor(100000 + Math.random() * 900000).toString();

const generateAccessToken = (user) =>
  jwt.sign(
    { _id: user._id, phone: user.phone },
    process.env.VICTIM_JWT_ACCESS_SECRET,
    { expiresIn: process.env.VICTIM_JWT_ACCESS_EXPIRY || "1h" }
  );

const generateRefreshToken = (user) =>
  jwt.sign(
    { _id: user._id },
    process.env.VICTIM_JWT_REFRESH_SECRET,
    { expiresIn: process.env.VICTIM_JWT_REFRESH_EXPIRY || "30d" }
  );


const requestOtp = asyncHandler(async (req, res) => {
  const { phone } = req.body;
  if (!phone) throw new ApiError(400, "Phone number is required");

  const otp = generateOtp();
  const otpKey = `OTP:${phone}`;

  await redisClient.set(
    otpKey,
    JSON.stringify({ otp, attempts: 0 }),
    "EX",
    OTP_TTL
  );

  // TODO: replace with MSG91 send. Stubbed for now.
  console.log(`[OTP STUB] phone=${phone} otp=${otp}`);

  return res
    .status(200)
    .json(new ApiResponse(200, { phone }, "OTP sent successfully"));
});


const verifyOtp = asyncHandler(async (req, res) => {
  const { phone, otp } = req.body;
  if (!phone || !otp) throw new ApiError(400, "Phone and OTP are required");

  const otpKey = `OTP:${phone}`;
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

  let user = await User.findOne({ phone });
  if (!user) {
    user = await User.create({ phone });
  }

  const accessToken = generateAccessToken(user);
  const refreshToken = generateRefreshToken(user);

  user.refreshToken = refreshToken;
  await user.save();

  return res
    .status(200)
    .cookie("refreshToken", refreshToken, cookieOptions)
    .cookie("accessToken", accessToken, cookieOptions)
    .json(
      new ApiResponse(
        200,
        { accessToken, phone: user.phone },
        "OTP verified, login successful"
      )
    );
});


const refreshAccessToken = asyncHandler(async (req, res) => {
  const incomingRefreshToken = req.cookies?.refreshToken;
  if (!incomingRefreshToken) throw new ApiError(401, "Refresh token missing");

  let decoded;
  try {
    decoded = jwt.verify(incomingRefreshToken, process.env.VICTIM_JWT_REFRESH_SECRET);
  } catch (err) {
    throw new ApiError(401, "Invalid or expired refresh token");
  }

  const user = await User.findById(decoded._id);
  if (!user || user.refreshToken !== incomingRefreshToken) {
    throw new ApiError(401, "Refresh token is invalid or has been used");
  }

  const accessToken = generateAccessToken(user);
  const newRefreshToken = generateRefreshToken(user);

  user.refreshToken = newRefreshToken;
  await user.save();

  return res
    .status(200)
    .cookie("refreshToken", newRefreshToken, cookieOptions)
    .cookie("accessToken", accessToken, cookieOptions)
    .json(new ApiResponse(200, { accessToken }, "Access token refreshed"));
});


const logout = asyncHandler(async (req, res) => {
  await User.findByIdAndUpdate(req.user._id, { $unset: { refreshToken: 1 } });

  return res
    .status(200)
    .clearCookie("refreshToken", cookieOptions)
    .clearCookie("accessToken", cookieOptions)
    .json(new ApiResponse(200, {}, "Logged out successfully"));
});


const getCurrentUser = asyncHandler(async (req, res) => {
  return res
    .status(200)
    .json(new ApiResponse(200, { phone: req.user.phone }, "Current user fetched"));
});

export {
  requestOtp,
  verifyOtp,
  refreshAccessToken,
  logout,
  getCurrentUser,
};