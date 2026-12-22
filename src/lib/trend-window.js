/**
 * C2: the caregiver picks 7, 30 or 90 days instead of a fixed eight weeks.
 * A single day's window still gets one bucket, not zero — `Math.ceil` of a
 * value under a week would otherwise divide to nothing.
 *
 * No `@/` imports on purpose: `trends.js` needs this logic, and so does the
 * plain-node test suite, which cannot resolve that alias outside the app's
 * own bundler.
 */
export function windowBuckets(days) {
  const bucketDays = days <= 7 ? days : 7;
  const bucketCount = Math.ceil(days / bucketDays);
  return { bucketDays, bucketCount, totalDays: bucketCount * bucketDays };
}
