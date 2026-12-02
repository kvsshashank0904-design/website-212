// Human labels + badge tones for enums (shared by site & dashboard).
type Tone = "neutral" | "green" | "amber" | "red" | "blue" | "terracotta";

export const ORDER_STATUS: Record<string, { label: string; tone: Tone; customer: string }> = {
  PENDING: { label: "Pending", tone: "amber", customer: "Waiting for the restaurant to confirm" },
  CONFIRMED: { label: "Confirmed", tone: "blue", customer: "Confirmed — in the queue" },
  PREPARING: { label: "Preparing", tone: "terracotta", customer: "Being cooked now" },
  READY: { label: "Ready", tone: "green", customer: "Ready for pickup / out for delivery" },
  COMPLETED: { label: "Completed", tone: "neutral", customer: "Completed — enjoy your meal!" },
  CANCELLED: { label: "Cancelled", tone: "red", customer: "Cancelled" },
};
export const ORDER_FLOW = ["PENDING", "CONFIRMED", "PREPARING", "READY", "COMPLETED"] as const;

export const ORDER_TYPE: Record<string, string> = { TAKEAWAY: "Pickup", DELIVERY: "Delivery", DINE_IN: "Dine-in" };
export const PAYMENT_METHOD: Record<string, string> = { CASH: "Cash", UPI: "UPI", CARD: "Card", BANK_TRANSFER: "Bank transfer", OTHER: "Other" };
export const PAYMENT_STATUS: Record<string, { label: string; tone: Tone }> = {
  UNPAID: { label: "Unpaid", tone: "amber" },
  PAID: { label: "Paid", tone: "green" },
  REFUNDED: { label: "Refunded", tone: "neutral" },
};

export const BOOKING_STATUS: Record<string, { label: string; tone: Tone }> = {
  PENDING: { label: "Awaiting confirmation", tone: "amber" },
  CONFIRMED: { label: "Confirmed", tone: "green" },
  REJECTED: { label: "Declined", tone: "red" },
  CANCELLED: { label: "Cancelled", tone: "neutral" },
  COMPLETED: { label: "Completed", tone: "neutral" },
};

export const AVAILABILITY: Record<string, { label: string; tone: Tone }> = {
  AVAILABLE: { label: "Available", tone: "green" },
  OUT_OF_STOCK: { label: "Out of stock", tone: "red" },
  UNAVAILABLE: { label: "Temporarily unavailable", tone: "amber" },
};

export const ATTENDANCE: Record<string, { label: string; short: string; tone: Tone }> = {
  PRESENT: { label: "Present", short: "P", tone: "green" },
  HALF_DAY: { label: "Half day", short: "½", tone: "amber" },
  ABSENT: { label: "Absent", short: "A", tone: "red" },
  LEAVE: { label: "Leave", short: "L", tone: "blue" },
  HOLIDAY: { label: "Holiday", short: "H", tone: "neutral" },
  WEEK_OFF: { label: "Week off", short: "W", tone: "neutral" },
};

export const MOVEMENT: Record<string, { label: string; tone: Tone; sign: 1 | -1 | 0 }> = {
  OPENING: { label: "Opening stock", tone: "neutral", sign: 1 },
  PURCHASE: { label: "Purchase", tone: "green", sign: 1 },
  CONSUMPTION: { label: "Consumption", tone: "terracotta", sign: -1 },
  WASTAGE: { label: "Wastage", tone: "red", sign: -1 },
  ADJUSTMENT: { label: "Adjustment", tone: "blue", sign: 0 },
  RETURN: { label: "Return to supplier", tone: "amber", sign: -1 },
};

export const WORKER_LOG: Record<string, { label: string; tone: Tone }> = {
  ATTENDANCE_NOTE: { label: "Attendance note", tone: "neutral" },
  INCIDENT: { label: "Incident", tone: "amber" },
  PERFORMANCE: { label: "Performance", tone: "blue" },
  CUSTOMER_COMPLAINT: { label: "Customer complaint", tone: "red" },
  RECOGNITION: { label: "Recognition", tone: "green" },
  DISCIPLINARY: { label: "Disciplinary", tone: "red" },
  OTHER: { label: "Other", tone: "neutral" },
};

export const WAGE_TYPE: Record<string, string> = { MONTHLY: "Monthly salary", DAILY: "Daily wage", HOURLY: "Hourly wage" };
export const MEAL: Record<string, string> = { BREAKFAST: "Breakfast / Tiffin", LUNCH: "Lunch", DINNER: "Dinner" };
export const ROOM_FOR: Record<string, string> = { BOYS: "Boys", GIRLS: "Girls", ANY: "Boys & girls" };
export const UNIT: Record<string, string> = { RESTAURANT: "Restaurant", MESS: "Mess", PG: "PG", GENERAL: "General" };
export const GALLERY_CATEGORY: Record<string, string> = { FOOD: "Food", INTERIOR: "Interiors", EXTERIOR: "Outside", EVENTS: "Events", STAFF: "Team", ATMOSPHERE: "Atmosphere" };
