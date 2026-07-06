import { Router } from "express";
import { getNearbyFoodCenters } from "../controllers/branch.controller.js";

const router = Router();

router.route("/nearby").get(getNearbyFoodCenters);

export default router;