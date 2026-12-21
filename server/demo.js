import mongoose from "mongoose";
import {
  collections,
  Asset,
  Employee,
  Allocation,
  Maintenance,
} from "./models.js";
import { today } from "../shared.js";
const devices = [
  ["ThinkPad T14", "Lenovo", "Laptop"],
  ["UltraSharp U2723QE", "Dell", "Monitor"],
  ["MacBook Air M3", "Apple", "Laptop"],
  ["MX Master 3S", "Logitech", "Peripheral"],
  ["OptiPlex 7010", "Dell", "Desktop"],
  ["EliteBook 840", "HP", "Laptop"],
  ["LaserJet Pro", "HP", "Printer"],
  ["UniFi U6 Pro", "Ubiquiti", "Networking"],
  ["Studio Display", "Apple", "Monitor"],
  ["Latitude 5440", "Dell", "Laptop"],
  ["Mac mini", "Apple", "Desktop"],
  ["Brio 4K", "Logitech", "Peripheral"],
];
const people = [
  "Nila Shah",
  "Owen Park",
  "Tara Bell",
  "Ravi Sen",
  "Mina Ross",
  "Ari Rao",
  "Lena Das",
  "Dev Malik",
  "Anya Roy",
  "Kai Kim",
];
const date = (n) => new Date(new Date(today()).getTime() - n * 86400000);
export async function seed(mode) {
  if (mode !== "development") throw Error("Development only");
  await mongoose.connection.transaction(async () => {
    for (const Model of Object.values(collections))
      if (await Model.exists({})) throw Error("Demo requires empty inventory");
    const employees = await Employee.insertMany(
      people.map((fullName, i) => ({
        fullName,
        email: "demo" + i + "@example.com",
        department: ["Engineering", "Design", "Operations", "Finance"][i % 4],
        designation: ["Developer", "Designer", "Coordinator", "Analyst"][i % 4],
        employeeId: "DEMO-E0" + i,
      })),
    );
    for (let i = 0; i < 24; i++) {
      const [name, manufacturer, category] = devices[i % 12];
      const status =
        i < 11
          ? "Allocated"
          : i < 14
            ? "Maintenance"
            : i < 16
              ? "Retired"
              : "Available";
      const asset = await Asset.create({
        assetTag: "DEMO-" + (1001 + i),
        name,
        manufacturer,
        category,
        status,
        condition: ["Good", "Excellent", "Fair"][i % 3],
        purchaseDate: date(300 + i),
        purchaseCost: [
          98000, 42000, 112000, 7500, 62000, 85000, 21000, 15000, 135000, 74000,
          65000, 14000,
        ][i % 12],
        location: ["Bengaluru", "Pune", "Delhi"][i % 3],
        notes: "Fictional demo inventory",
      });
      if (i < 11 || i === 18)
        await Allocation.create({
          asset: asset.id,
          employee: employees[i % 10].id,
          allocationCondition: asset.condition,
          allocatedAt: date(25 - i),
          expectedReturnDate: date(2 - i),
          ...(i === 18
            ? {
                status: "Returned",
                returnedAt: date(1),
                returnCondition: "Good",
              }
            : {}),
        });
      if (status === "Maintenance" || i === 19)
        await Maintenance.create({
          asset: asset.id,
          startedAt: date(22 - i),
          issueDescription:
            {
              11: "Intermittent USB connection",
              12: "Battery drains quickly",
              13: "Display flickers on wake",
            }[i] || "Dropped connections",
          ...(i === 19
            ? {
                status: "Completed",
                completedAt: date(1),
                resolutionNotes: "Replaced cable",
              }
            : {}),
        });
    }
  });
}
