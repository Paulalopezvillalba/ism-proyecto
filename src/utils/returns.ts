import type { Return } from "../types/return";

/** Reads legacy `confirmed` values while using `status` as the sole current field. */
export function isReturnConfirmed(record: Return): boolean {
  if (record.status) return record.status === "CONFIRMED";
  return (record as Return & { confirmed?: boolean }).confirmed === true;
}
