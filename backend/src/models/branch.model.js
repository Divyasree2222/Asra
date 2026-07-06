import mongoose from "mongoose";

const branchSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
  },
  ngoId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "NGO",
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
  street: {
    type: String,
  },
  city: {
    type: String,
    required: true,
  },
  district: {
    type: String,
  },
  operatingHours: {
    type: String,
  },
  contactNumber: {
    type: String,
    required: true,
  },
  foodStatus: {
    type: String,
    enum: ["Green", "Yellow", "Red"],
    default: "Green",
  },
  statusUpdatedAt: {
    type: Date,
  },
  isOpen: {
    type: Boolean,
    default: false,
  },
  isActive: {
    type: Boolean,
    default: false,
  },
});

branchSchema.index({ location: "2dsphere" });

const Branch = mongoose.model("Branch", branchSchema);
export default Branch;