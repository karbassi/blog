// Whole years from `date` to `now` (UTC). Mirrors public/old-post.js; tests/age.test.mjs keeps them in sync.
export function yearsSince(date: Date, now: Date = new Date()): number {
  let y = now.getUTCFullYear() - date.getUTCFullYear();
  if (now.getUTCMonth() * 32 + now.getUTCDate() < date.getUTCMonth() * 32 + date.getUTCDate()) y--;
  return y;
}

// Posts this many years old get the static "may be out of date" line at build time.
export const OLD_POST_YEARS = 5;
