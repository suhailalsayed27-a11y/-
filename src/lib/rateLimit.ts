const actionTimestamps = new Map<string, number[]>();

export function canPerformAction(
  actionKey: string,
  maxAttempts: number,
  windowMs: number
): boolean {
  const now = Date.now();
  const timestamps = (actionTimestamps.get(actionKey) || []).filter(
    (time) => now - time < windowMs
  );

  if (timestamps.length >= maxAttempts) {
    actionTimestamps.set(actionKey, timestamps);
    return false;
  }

  timestamps.push(now);
  actionTimestamps.set(actionKey, timestamps);
  return true;
}