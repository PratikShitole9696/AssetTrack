import mongoose from "mongoose";
import { categories, conditions, statuses } from "../shared.js";
mongoose.set("transactionAsyncLocalStorage", true);
const required = (type, opts = {}) => ({ type, required: true, ...opts });
const choice = (values, def) =>
  required(String, { enum: values, default: def });
const identifier = required(String, {
  unique: true,
  uppercase: true,
  trim: true,
  maxlength: 50,
});
const ref = (ref) =>
  required(mongoose.Schema.Types.ObjectId, { ref, index: ref === "Employee" });
const money = { type: Number, min: 0 };
function model(name, fields, open) {
  const schema = new mongoose.Schema(fields, {
    timestamps: true,
    versionKey: "version",
    optimisticConcurrency: true,
  });
  if (open) schema.index({ asset: 1, createdAt: -1 });
  if (open)
    schema.index(
      { asset: 1 },
      { unique: true, partialFilterExpression: { status: open } },
    );
  if (fields.status) schema.index({ status: 1, createdAt: -1 });
  return mongoose.model(name, schema);
}
export const Asset = model("Asset", {
  assetTag: identifier,
  name: required(String),
  category: choice(categories),
  manufacturer: required(String),
  model: String,
  serialNumber: { type: String, unique: true, sparse: true, uppercase: true },
  purchaseDate: Date,
  purchaseCost: money,
  location: String,
  condition: choice(conditions),
  status: choice(statuses.assets, "Available"),
  notes: String,
});
export const Employee = model("Employee", {
  employeeId: identifier,
  fullName: required(String),
  email: required(String, { lowercase: true, unique: true }),
  department: required(String, { index: true }),
  designation: String,
  status: choice(statuses.employees, "Active"),
});
export const Allocation = model(
  "Allocation",
  {
    asset: ref("Asset"),
    employee: ref("Employee"),
    allocatedAt: required(Date),
    expectedReturnDate: { type: Date, index: true },
    returnedAt: { type: Date, default: null },
    allocationCondition: choice(conditions),
    returnCondition: { type: String, enum: conditions },
    allocationNotes: String,
    returnNotes: String,
    status: choice(statuses.allocations, "Active"),
  },
  "Active",
);
export const Maintenance = model(
  "Maintenance",
  {
    asset: ref("Asset"),
    issueDescription: required(String),
    startedAt: required(Date),
    completedAt: { type: Date, default: null },
    maintenanceCost: money,
    resolutionNotes: String,
    status: choice(statuses.maintenance, "Open"),
  },
  "Open",
);
export const collections = {
  assets: Asset,
  employees: Employee,
  allocations: Allocation,
  maintenance: Maintenance,
};
export const Admin = model("Admin", { _id: String, hash: required(String) });
export const Session = model("Session", {
  _id: String,
  expires: { type: Date, expires: 0 },
});
