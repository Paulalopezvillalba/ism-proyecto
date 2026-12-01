import type { Return } from "../types/return";

/** Reads the current boolean and falls back to legacy status values during migration. */
export function isReturnConfirmed(record: Return): boolean {
  const legacyStatus = (record as Return & { status?: string }).status;
  if (legacyStatus) return legacyStatus === "CONFIRMED";
  return record.confirmed === true;
}
