export const categories = [
    "Laptop",
    "Desktop",
    "Monitor",
    "Printer",
    "Networking",
    "Peripheral",
    "Other",
  ],
  conditions = ["Excellent", "Good", "Fair", "Poor"],
  statuses = {
    assets: ["Available", "Allocated", "Maintenance", "Retired"],
    employees: ["Active", "Inactive"],
    allocations: ["Active", "Returned"],
    maintenance: ["Open", "Completed"],
  };
export const today = () => new Date().toISOString().slice(0, 10);
