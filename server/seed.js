import { command } from "./config.js";
import { seed } from "./demo.js";
await command(async (options) => {
  console.log(
    "Demo requires development mode and empty inventory collections.",
  );
  await seed(options.NODE_ENV);
  console.log(
    "Created 24 demo assets, 10 employees, 12 allocations and 4 service records.",
  );
});
