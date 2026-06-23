import mongoose from "mongoose";

const victimReportSchema = new mongoose.Schema({
  reportedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  location: {
    type: {
      type: String,
      enum: ["Point"],
      required: true
    },
    coordinates: {
      type: [Number],
      required: true
    }
  },
  description: {
    type: String,
    required: true,
  },
  photo: {
    type: String,
  },
  status: {
    type: String,
    enum: ["pending", "converted", "discarded"],
    default: "pending",
  },
  assignedBranch: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Branch",
  },
  reviewedByStaff: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "BranchStaff",
  },
});

const VictimReport = mongoose.model("VictimReport", victimReportSchema);
export default VictimReport;