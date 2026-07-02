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

import userRouter from "./routes/user.routes.js";
import ngoRouter from "./routes/ngo.routes.js";
import BranchStaffRouter from "./routes/branchStaff.routes.js";


app.use("/api/v1/user", userRouter);
app.use("/api/v1/ngo", ngoRouter);
app.use("/api/v1/branchStaff", BranchStaffRouter);



export { app }