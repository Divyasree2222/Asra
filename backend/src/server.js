import { app } from "./app.js";
import connectDB from "./config/db.js";
import dotenv from "dotenv";

dotenv.config({
  path: "./.env"
})

const port = process.env.PORT || 3000

connectDB()
.then(() => {
  app.listen(port, () => {
    console.log(`App is listening on port: ${port}`)
  })
})
