import {
  Asset,
  Employee,
  Allocation,
  Maintenance,
  collections,
} from "./models.js";
import { get, fail } from "./workflows.js";
import { today } from "../shared.js";
const overdue = () => ({
  status: "Active",
  expectedReturnDate: { $type: "date", $lt: new Date(today()) },
});
const assetFields = "name assetTag manufacturer model serialNumber",
  employeeFields = "fullName employeeId email department";
function populate(q, key) {
  if (["allocations", "maintenance"].includes(key))
    q.populate("asset", "name assetTag condition");
  if (key === "allocations")
    q.populate("employee", "fullName department employeeId");
  return q;
}
export async function list(
  key,
  {
    search,
    page = 1,
    limit = 10,
    sort = "createdAt",
    order = "desc",
    overdue: late,
    ...filter
  },
) {
  const Model = collections[key];
  if (late === "true") filter.$and = [overdue()];
  if (late === "false") filter.$nor = [overdue()];
  if (search) {
    const regex = new RegExp(
      search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
      "i",
    );
    const match = (fields) => ({
      $or: fields.split(" ").map((k) => ({ [k]: regex })),
    });
    if (Model === Asset || Model === Employee)
      Object.assign(
        filter,
        match(Model === Asset ? assetFields : employeeFields),
      );
    else {
      filter.$or = [
        { asset: { $in: await Asset.distinct("_id", match(assetFields)) } },
      ];
      if (Model === Allocation)
        filter.$or.push({
          employee: {
            $in: await Employee.distinct("_id", match(employeeFields)),
          },
        });
      else filter.$or.push({ issueDescription: regex });
    }
  }
  const total = await Model.countDocuments(filter);
  const pages = Math.max(1, Math.ceil(total / limit));
  page = Math.min(page, pages);
  const items = await populate(
    Model.find(filter)
      .sort({ [sort]: order === "asc" ? 1 : -1, _id: 1 })
      .skip((page - 1) * limit)
      .limit(limit),
    key,
  ).lean();
  if (items.length && (Model === Asset || Model === Employee)) {
    const field = Model === Asset ? "asset" : "employee";
    const active = await Allocation.find({
      status: "Active",
      [field]: { $in: items.map((x) => x._id) },
    })
      .select("asset employee")
      .populate("employee", "fullName")
      .lean();
    for (const row of items) {
      const matches = active.filter((a) => row._id.equals(a[field]?._id));
      if (Model === Employee) row.assigned = matches.length;
      else row.holder = matches[0]?.employee?.fullName;
    }
  }
  return { items, page, pages, total };
}
export async function detail(key, id) {
  if (key === "allocations" || key === "maintenance")
    return (
      (await populate(collections[key].findById(id), key)) ||
      fail("Record not found", 404, "NOT_FOUND")
    );
  const doc = (await get(collections[key], id)).toObject();
  if (key === "assets" || key === "employees") {
    doc.allocations = await populate(
      Allocation.find(key === "assets" ? { asset: id } : { employee: id }).sort(
        { allocatedAt: -1 },
      ),
      "allocations",
    );
    if (key === "assets")
      doc.maintenance = await Maintenance.find({ asset: id }).sort({
        startedAt: -1,
      });
  }
  return doc;
}
export async function dashboard() {
  const group = (k) => [
    { $group: { _id: "$" + k, count: { $sum: 1 } } },
    { $sort: { count: -1, _id: 1 } },
  ];
  const [summary] = await Asset.aggregate([
    {
      $facet: {
        status: group("status"),
        category: group("category"),
        value: [{ $group: { _id: null, total: { $sum: "$purchaseCost" } } }],
      },
    },
  ]);
  const counts = (rows) =>
    Object.fromEntries(rows.map((r) => [r._id || "Unknown", r.count]));
  const status = counts(summary.status);
  const total = summary.status.reduce((a, r) => a + r.count, 0);
  const live = total - (status.Retired || 0);
  const [employees, active, late, recent, open] = await Promise.all([
    Employee.countDocuments({ status: "Active" }),
    Allocation.countDocuments({ status: "Active" }),
    Allocation.countDocuments(overdue()),
    populate(Allocation.find().sort({ updatedAt: -1 }).limit(5), "allocations"),
    populate(
      Maintenance.find({ status: "Open" }).sort({ startedAt: -1 }).limit(5),
      "maintenance",
    ),
  ]);
  return {
    total,
    status,
    category: counts(summary.category),
    value: summary.value[0]?.total || 0,
    utilization: live ? Math.round(((status.Allocated || 0) * 100) / live) : 0,
    employees,
    active,
    late,
    recent,
    open,
  };
}
