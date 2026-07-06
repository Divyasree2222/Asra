import mongoose from "mongoose";

const dangerZoneSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
  },
  description: {
    type: String,
    required: true,
  },
  location: {
    type: {
      type: String,
      enum: ["Point"],
      required: true,
    },
    coordinates: {
      type: [Number],
      required: true,
    },
  },
  radiusInMeters: {
    type: Number,
    default: 200,
  },
  branchId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Branch",
    required: true,
  },
  createdByStaff: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "BranchStaff",
    required: true,
  },
  isActive: {
    type: Boolean,
    default: true,
  },
  resolvedByStaff: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "BranchStaff",
    default: null,
  },
  resolvedAt: {
    type: Date,
    default: null,
  },
}, { timestamps: true });

dangerZoneSchema.index({ location: "2dsphere" });

const DangerZone = mongoose.model("DangerZone", dangerZoneSchema);
export default DangerZone;