import { z } from "zod";
import { categories, conditions, statuses } from "../shared.js";
export const id = z.string().regex(/^[a-fA-F0-9]{24}$/, "Invalid record ID");
const str = (n = 100) => z.string().trim().min(1).max(n);
const tag = str(50)
  .regex(/^[a-zA-Z0-9_-]+$/, "Use letters, numbers, underscores or hyphens")
  .toUpperCase();
const opt = (s) => s.nullish();
const date = z.iso.date().refine((x) => x >= "0001-01-01", "Invalid year"),
  money = z.number().nonnegative().max(1e12),
  condition = z.enum(conditions);
export const create = {
  assets: z.strictObject({
    assetTag: tag,
    name: str(),
    manufacturer: str(),
    category: z.enum(categories),
    model: opt(str()),
    serialNumber: opt(str().toUpperCase()),
    purchaseDate: opt(date),
    purchaseCost: opt(money),
    location: opt(str(150)),
    condition,
    notes: opt(str(2000)),
  }),
  employees: z.strictObject({
    employeeId: tag,
    fullName: str(),
    email: z.string().trim().max(254).email().toLowerCase(),
    department: str(),
    designation: opt(str()),
    status: z.enum(statuses.employees).optional(),
  }),
  allocations: z
    .strictObject({
      asset: id,
      employee: id,
      allocatedAt: date,
      expectedReturnDate: opt(date),
      allocationNotes: opt(str(1000)),
    })
    .refine(
      (x) => !x.expectedReturnDate || x.expectedReturnDate >= x.allocatedAt,
      {
        path: ["expectedReturnDate"],
        message: "Must be on or after allocation",
      },
    ),
  maintenance: z.strictObject({
    asset: id,
    issueDescription: str(2000),
    startedAt: date,
  }),
};
export const actions = {
  return: z.strictObject({
    returnedAt: date,
    returnCondition: condition,
    returnNotes: opt(str(1000)),
    issueDescription: str(2000).optional(),
  }),
  complete: z.strictObject({
    completedAt: date,
    resolutionNotes: str(2000).min(3),
    maintenanceCost: opt(money),
    condition: condition.optional(),
  }),
  retire: z.strictObject({}),
};
export const patch = (key) =>
  create[key]
    .partial()
    .extend({ version: z.number().int().nonnegative() })
    .refine((x) => Object.keys(x).length > 1, "No changes provided");
const filters = {
  assets: { category: z.enum(categories), condition, location: str(150) },
  employees: { department: str() },
  allocations: { asset: id, employee: id, overdue: z.enum(["true", "false"]) },
  maintenance: { asset: id },
};
const page = (max) =>
  z
    .string()
    .regex(/^[1-9]\d*$/)
    .transform(Number)
    .pipe(z.number().max(max));
export const query = (key) =>
  z
    .strictObject({
      ...filters[key],
      status: z.enum(statuses[key]),
      search: str(),
      sort: z.enum([
        "createdAt",
        "updatedAt",
        "status",
        ...Object.keys(create[key].shape),
      ]),
      order: z.enum(["asc", "desc"]),
      page: page(100000),
      limit: page(100),
    })
    .partial();
export const login = z.strictObject({
  password: z
    .string()
    .min(1)
    .max(72)
    .refine((s) => Buffer.byteLength(s) <= 72),
});
