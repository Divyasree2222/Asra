import Branch from "../models/branch.model.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import redisClient from "../config/redis.js";

const MIN_RADIUS = 5000; // meters
const DEFAULT_RADIUS = 5000; // meters
const MAX_RADIUS = 20000; // meters
const CACHE_TTL = Number(process.env.CACHE_FOODCENTERS_TTL) || 120;
const DANGER_ZONE_OFFSET = Number(process.env.DANGER_ZONE_OFFSET) || 5000 //in meters

const roundCoord = (val) => Math.round(val * 100) / 100;

const buildCacheKey = (lat, lng, radius) =>
  `CACHE:${roundCoord(lat)}:${roundCoord(lng)}:${radius}`;

const createBranch = asyncHandler(async (req, res) => {
  const { name, location, street, city, district, contactNumber, operatingHours } = req.body;

  if (!name || !city || !contactNumber) {
    throw new ApiError(400, "Name, city, and contact number are required");
  }
  if (!location?.coordinates || location.coordinates.length !== 2) {
    throw new ApiError(400, "Valid location coordinates are required");
  }

  const branch = await Branch.create({
    name,
    ngoId: req.ngo._id,
    location,
    street,
    city,
    district,
    contactNumber,
    operatingHours,
    isActive: true,
  });

  return res
    .status(201)
    .json(new ApiResponse(201, branch, "Branch created. Assign a lead to activate staff operations."));
});


const getNgoBranches = asyncHandler(async (req, res) => {
  const branches = await Branch.find({ ngoId: req.ngo._id });

  return res
    .status(200)
    .json(new ApiResponse(200, branches, "Branches fetched successfully"));
});


const getCurrentBranch = asyncHandler(async (req, res) => {
  const branch = await Branch.findById(req.staff.branchId);
  if (!branch) throw new ApiError(404, "Branch not found");

  return res
    .status(200)
    .json(new ApiResponse(200, branch, "Branch fetched successfully"));
});


const updateBranchDetails = asyncHandler(async (req, res) => {
  const targetBranchId = req.ngo ? req.params.branchId : req.staff.branchId;

  const { name, street, city, district, contactNumber, operatingHours } = req.body;

  const branch = await Branch.findById(targetBranchId);
  if (!branch) throw new ApiError(404, "Branch not found");

  if (req.ngo && String(branch.ngoId) !== String(req.ngo._id)) {
    throw new ApiError(403, "Cannot modify a branch outside your own organization");
  }

  if (name !== undefined) branch.name = name;
  if (street !== undefined) branch.street = street;
  if (city !== undefined) branch.city = city;
  if (district !== undefined) branch.district = district;
  if (contactNumber !== undefined) branch.contactNumber = contactNumber;
  if (operatingHours !== undefined) branch.operatingHours = operatingHours;

  await branch.save();

  return res
    .status(200)
    .json(new ApiResponse(200, branch, "Branch details updated successfully"));
});


const updateFoodStatus = asyncHandler(async (req, res) => {
  const { foodStatus } = req.body;
  const validStatuses = ["Green", "Yellow", "Red"];
  if (!validStatuses.includes(foodStatus)) {
    throw new ApiError(400, "foodStatus must be one of Green, Yellow, Red");
  }

  const branch = await Branch.findById(req.staff.branchId);
  if (!branch) throw new ApiError(404, "Branch not found");

  if (!branch.isOpen) {
    throw new ApiError(409, "Branch must be open before updating food status");
  }

  branch.foodStatus = foodStatus;
  branch.statusUpdatedAt = new Date();
  await branch.save();

  return res
    .status(200)
    .json(new ApiResponse(200, branch, "Food status updated successfully"));
});


const toggleBranchOpen = asyncHandler(async (req, res) => {
  const { isOpen } = req.body;
  if (typeof isOpen !== "boolean") {
    throw new ApiError(400, "isOpen (boolean) is required");
  }

  const branch = await Branch.findByIdAndUpdate(
    req.staff.branchId,
    { isOpen },
    { new: true }
  );
  if (!branch) throw new ApiError(404, "Branch not found");

  return res
    .status(200)
    .json(new ApiResponse(200, branch, `Branch marked as ${isOpen ? "open" : "closed"}`));
});


const deactivateBranch = asyncHandler(async (req, res) => {
  const { branchId } = req.params;

  const branch = await Branch.findById(branchId);
  if (!branch) throw new ApiError(404, "Branch not found");
  if (String(branch.ngoId) !== String(req.ngo._id)) {
    throw new ApiError(403, "Cannot modify a branch outside your own organization");
  }

  branch.isActive = false;
  branch.isOpen = false;
  await branch.save();

  return res
    .status(200)
    .json(new ApiResponse(200, branch, "Branch deactivated successfully"));
});


const getNearbyFoodCenters = asyncHandler(async (req, res) => {
  const { lat, lng } = req.query;
  let { radius } = req.query;

  if (!lat || !lng) {
    throw new ApiError(400, "lat and lng are required");
  }

  const parsedLat = parseFloat(lat);
  const parsedLng = parseFloat(lng);

  if (isNaN(parsedLat) || isNaN(parsedLng)) {
    throw new ApiError(400, "lat and lng must be valid numbers");
  }

  radius = radius ? parseInt(radius) : DEFAULT_RADIUS;
  if (isNaN(radius)) radius = DEFAULT_RADIUS;
  radius = Math.min(Math.max(radius, MIN_RADIUS), MAX_RADIUS);

  const cacheKey = buildCacheKey(parsedLat, parsedLng, radius);

  const cached = await redisClient.get(cacheKey);
  if (cached) {
    return res
      .status(200)
      .json(new ApiResponse(200, JSON.parse(cached), "Nearby food centers fetched"));
  }

  const results = await Branch.aggregate([
    {
      $geoNear: {
        near: { type: "Point", coordinates: [parsedLng, parsedLat] },
        distanceField: "distance",
        maxDistance: radius,
        spherical: true,
        query: { isActive: true },
      },
    },
  ]);

  await redisClient.set(cacheKey, JSON.stringify(results), "EX", CACHE_TTL);

  return res
    .status(200)
    .json(new ApiResponse(200, results, "Nearby food centers fetched"));
});

export {
  createBranch,
  getNgoBranches,
  getCurrentBranch,
  updateBranchDetails,
  updateFoodStatus,
  toggleBranchOpen,
  deactivateBranch,
  getNearbyFoodCenters,
};