// pass^k as defined in τ-bench (Yao et al. 2024, arXiv 2406.12045): the chance that k
// independent trials of the same task all succeed, estimated from c successes in n trials.
function choose(n, k) {
  if (k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return r;
}

export const passHatK = (n, c, k) => (n >= k ? choose(c, k) / choose(n, k) : null);
export const passAt1 = (n, c) => (n ? c / n : null);

// 95 % Wilson interval for a rate, so 20 runs are not read as more precise than they are.
export function wilson(n, c, z = 1.96) {
  if (!n) return [null, null];
  const p = c / n;
  const d = 1 + (z * z) / n;
  const mid = (p + (z * z) / (2 * n)) / d;
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [Math.max(0, mid - half), Math.min(1, mid + half)];
}
