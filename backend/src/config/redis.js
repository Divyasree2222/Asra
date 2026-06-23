import Redis from "ioredis";

const redisClient = new Redis({
  host: process.env.REDIS_HOST || "localhost",
  port: Number(process.env.REDIS_PORT) || 6379,
  password: process.env.REDIS_PASSWORD || undefined,
});

redisClient.on("connect", () => console.log("Redis client connected"));
redisClient.on("error", (err) => console.error("Redis client error:", err));


export const redisSubscriber = new Redis({
  host: process.env.REDIS_HOST || "localhost",
  port: Number(process.env.REDIS_PORT) || 6379,
  password: process.env.REDIS_PASSWORD || undefined,
});

redisSubscriber.on("connect", () => console.log("Redis subscriber connected"));
redisSubscriber.on("error", (err) => console.error("Redis subscriber error:", err));


export const configureKeyspaceNotifications = async () => {
  try {
    await redisClient.config("SET", "notify-keyspace-events", "Ex");
    console.log("Redis keyspace notifications enabled (Ex)");
  } catch (err) {
    console.error(
      "Failed to set notify-keyspace-events via CONFIG SET. " +
        "If using a managed Redis provider that disallows CONFIG SET, " +
        "enable 'notify-keyspace-events Ex' at the server level instead.",
      err
    );
  }
};

export default redisClient;
