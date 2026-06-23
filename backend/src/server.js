import { app } from "./app.js";
import connectDB from "./config/db.js";
import { configureKeyspaceNotifications } from "./config/redis.js";
import { startRedisExpiryListener } from "./listeners/redisExpiry.listener.js";
import dotenv from "dotenv";

dotenv.config({
  path: "./.env"
})

const port = process.env.PORT || 8000

connectDB()
.then(async () => {
  await configureKeyspaceNotifications()
  await startRedisExpiryListener()

  app.listen(port, () => {
    console.log(`App is listening on port: ${port}`)
  })
})
.catch((err) => {
  console.log("Server failed to start: ", err)
  process.exit(1)
})