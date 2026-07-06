import express from "express";
import cookieParser from "cookie-parser"
import cors from "cors"

const app = express();

app.use(cors(
  {
    origin: process.env.CORS_ORIGIN,
    credentials: true
  }
))
app.use(express.json({ limit: '16kb'}))
app.use(express.urlencoded(
  {
    extended: true,
    limit: '16kb'
  }
))
app.use(cookieParser())
// app.use(express.static("public"))


//routes declaration

import UserRouter from "./routes/user.routes.js";
import NgoRouter from "./routes/ngo.routes.js";
import BranchStaffRouter from "./routes/branchStaff.routes.js";
import BranchRouter from "./routes/branch.routes.js"
import FoodCentersRouter from "./routes/public.routes.js";


app.use("/api/v1/user", UserRouter);
app.use("/api/v1/ngo", NgoRouter);
app.use("/api/v1/staff", BranchStaffRouter);
app.use("/api/v1/branch", BranchRouter);
app.use("/api/v1/food-centers", FoodCentersRouter);




export { app }