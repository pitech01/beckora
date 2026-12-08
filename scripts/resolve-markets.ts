/**
 * Runs one resolution pass now (the worker does the same every tick).
 * Usage: npm run market:resolve
 */
import { resolveMarkets } from "../worker/resolveMarkets";

resolveMarkets()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
