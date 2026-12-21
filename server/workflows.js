import mongoose from "mongoose";
import { Asset, Employee, Allocation, Maintenance } from "./models.js";

export function fail(message, status = 409, code = "CONFLICT") {
  throw Object.assign(new Error(message), { status, code, public: true });
}
export async function get(Model, id) {
  return (
    (await Model.findById(id)) || fail("Record not found", 404, "NOT_FOUND")
  );
}
const tx = (fn) => mongoose.connection.transaction(fn);
function requireStatus(record, status) {
  if (record.status !== status)
    fail(
      "Requires " +
        status +
        " status. Current status is " +
        record.status +
        ". Refresh and check history.",
    );
}
async function available(id) {
  const a = await get(Asset, id);
  requireStatus(a, "Available");
  if (
    (await Allocation.exists({ asset: id, status: "Active" })) ||
    (await Maintenance.exists({ asset: id, status: "Open" }))
  )
    fail("Close existing activity first");
  return a;
}
export const allocate = (data) =>
  tx(async () => {
    const asset = await available(data.asset);
    const employee = await get(Employee, data.employee);
    requireStatus(employee, "Active");
    // Write the employee too so simultaneous deactivation or deletion conflicts.
    await Employee.updateOne({ _id: employee.id }, { $inc: { version: 1 } });
    asset.status = "Allocated";
    await asset.save();
    return Allocation.create({ ...data, allocationCondition: asset.condition });
  });
export const start = (data) =>
  tx(async () => {
    const asset = await available(data.asset);
    asset.status = "Maintenance";
    await asset.save();
    return Maintenance.create(data);
  });
export const retire = (id) =>
  tx(async () => {
    const asset = await available(id);
    asset.status = "Retired";
    return asset.save();
  });
export const receive = (id, data) =>
  tx(async () => {
    const record = await get(Allocation, id);
    requireStatus(record, "Active");
    const asset = await get(Asset, record.asset);
    requireStatus(asset, "Allocated");
    const { issueDescription, ...fields } = data;
    if (new Date(data.returnedAt) < record.allocatedAt)
      fail("Return precedes allocation", 400, "INVALID_DATE");
    Object.assign(record, fields, { status: "Returned" });
    await record.save();
    asset.condition = data.returnCondition;
    asset.status = issueDescription ? "Maintenance" : "Available";
    await asset.save();
    if (issueDescription)
      await Maintenance.create({
        asset: asset.id,
        issueDescription,
        startedAt: data.returnedAt,
      });
    return record;
  });
export const complete = (id, { condition, ...fields }) =>
  tx(async () => {
    const record = await get(Maintenance, id);
    requireStatus(record, "Open");
    const asset = await get(Asset, record.asset);
    requireStatus(asset, "Maintenance");
    if (new Date(fields.completedAt) < record.startedAt)
      fail("Completion precedes maintenance", 400, "INVALID_DATE");
    Object.assign(record, fields, { status: "Completed" });
    if (condition) asset.condition = condition;
    asset.status = "Available";
    await asset.save();
    return record.save();
  });
export const edit = (Model, id, { version, ...fields }) =>
  tx(async () => {
    const doc = await get(Model, id);
    if (version !== doc.version)
      fail("Record changed. Close and refresh before editing again.");
    if (
      Model === Employee &&
      fields.status === "Inactive" &&
      (await Allocation.exists({ employee: id, status: "Active" }))
    )
      fail("Return all assigned equipment before deactivation.");
    for (const [key, val] of Object.entries(fields))
      doc.set(key, val ?? undefined);
    return doc.save();
  });
export const remove = (Model, id) =>
  tx(async () => {
    const doc = await get(Model, id);
    if (Model === Asset) {
      if (
        (await Maintenance.exists({ asset: id })) ||
        (await Allocation.exists({ asset: id }))
      )
        fail(
          "History must be preserved. Close activity and retire this asset.",
        );
      requireStatus(doc, "Available");
    } else if (await Allocation.exists({ employee: id }))
      fail(
        "Allocation history must be preserved. Return equipment and deactivate instead.",
      );
    await doc.deleteOne();
    return { deleted: true };
  });
