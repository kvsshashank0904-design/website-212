// Order lifecycle rules (pure; unit-tested).
// New → Confirmed → Preparing → Ready → Served/Dispatched → Completed, or Cancelled.
// Steps may be skipped forward (a counter order can go straight to Completed);
// Completed and Cancelled are final.

export const FLOW = ["PENDING", "CONFIRMED", "PREPARING", "READY", "SERVED", "COMPLETED"] as const;
export type FlowStatus = (typeof FLOW)[number];
export type AnyStatus = FlowStatus | "CANCELLED";
export type DeductStage = "CONFIRMED" | "PREPARING" | "COMPLETED";

export function canTransition(from: AnyStatus, to: AnyStatus) {
  if (from === "COMPLETED" || from === "CANCELLED") return false;
  if (to === "CANCELLED") return true;
  if (to === "PENDING") return false;
  return FLOW.indexOf(to as FlowStatus) > FLOW.indexOf(from as FlowStatus);
}

export function nextStatuses(from: AnyStatus): AnyStatus[] {
  if (from === "COMPLETED" || from === "CANCELLED") return [];
  return FLOW.filter((s) => canTransition(from, s));
}

/** Has an order at `status` reached (or passed) the configured stock-deduction stage? */
export function reachesStage(status: AnyStatus, stage: DeductStage) {
  if (status === "CANCELLED") return false;
  return FLOW.indexOf(status as FlowStatus) >= FLOW.indexOf(stage);
}

/** Should ingredients go back to stock by default when cancelling from this status? */
export function defaultRestockOnCancel(from: AnyStatus) {
  // Before the kitchen starts cooking, ingredients are untouched.
  return from === "PENDING" || from === "CONFIRMED";
}
