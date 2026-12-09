export function isWorkersRuntime(): boolean {
  return process.env.CHECKER_RUNTIME === "workers";
}
