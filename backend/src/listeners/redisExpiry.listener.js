import { redisSubscriber } from "../config/redis.js";
import VictimReport from "../models/victimReport.model.js";
import DangerZone from "../models/dangerZone.model.js";


export const startRedisExpiryListener = async () => {
  // __keyevent@0__:expired fires once per expired key, with the key name as the message.
  // The "0" is the default Redis DB index; adjust if a non-default DB is used.
  await redisSubscriber.subscribe("__keyevent@0__:expired");

  redisSubscriber.on("message", async (_channel, expiredKey) => {
    try {
      if (expiredKey.startsWith("REPORT_EXPIRY:")) {
        await handleReportExpiry(expiredKey);
      } else if (expiredKey.startsWith("DANGERZONE_NOTIFY:")) {
        await handleDangerZoneNotify(expiredKey);
      } else if (expiredKey.startsWith("DANGERZONE_REMINDER:")) {
        await handleDangerZoneAutoDelete(expiredKey);
      }
    } catch (err) {
      console.error(`Error handling expired key "${expiredKey}":`, err);
    }
  });

  console.log("Redis expiry listener started");
};

const handleReportExpiry = async (expiredKey) => {
  const reportId = expiredKey.split(":")[1];

  const report = await VictimReport.findById(reportId);
  if (!report) return; // inVlaid reportID

  if (report.status === "pending") {
    report.status = "discarded";
    await report.save();
  }
};

const handleDangerZoneNotify = async (expiredKey) => {
  const zoneId = expiredKey.split(":")[1];

  const zone = await DangerZone.findById(zoneId);
  if (!zone) return;

  //is placed as log for now
  // push notification is required
  console.log(
    `Danger zone ${zoneId} (branch ${zone.branchId}) has been unresolved for 7 days - notifying branch.`
  );
};

const handleDangerZoneAutoDelete = async (expiredKey) => {
  const zoneId = expiredKey.split(":")[1];

  await DangerZone.findByIdAndDelete(zoneId);
};