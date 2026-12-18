/** applyFrom / applyUntil are calendar dates (inclusive), judged in UTC+8. */
export function applicationWindow(award: { applyFrom: Date | null; applyUntil: Date | null }, now = new Date()) {
  const today = new Date(now.getTime() + 8 * 3_600_000).toISOString().slice(0, 10);
  const day = (d: Date) => d.toISOString().slice(0, 10);
  if (award.applyFrom && today < day(award.applyFrom)) return "not-yet" as const;
  if (award.applyUntil && today > day(award.applyUntil)) return "closed" as const;
  return "open" as const;
}
