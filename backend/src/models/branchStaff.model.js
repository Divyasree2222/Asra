import mongoose from "mongoose";
import bcrypt from "bcrypt";

const branchStaffSchema = new mongoose.Schema({
  name: {
    type: String,
    default: "Branch Lead",
  },
  phone: {
    type: String,
    required: true,
    unique: true,
  },
  password: {
    type: String,
    required: true,
  },
  branchId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Branch",
    required: true,
  },
  role: {
    type: String,
    enum: ["lead", "member"],
    default: "member",
  },
  isActive: {
    type: Boolean,
    default: true,
  },
  refreshToken: {
    type: String,
  },
});

branchStaffSchema.pre("save", async function (next) {
  if (!this.isModified("password")) return next();
  this.password = await bcrypt.hash(this.password, 10);
  next();
});

branchStaffSchema.methods.isPasswordCorrect = async function (password) {
  return await bcrypt.compare(password, this.password);
};

const BranchStaff = mongoose.model("BranchStaff", branchStaffSchema);
export default BranchStaff;