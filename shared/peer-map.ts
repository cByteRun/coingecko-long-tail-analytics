/** Keep outliers at the edges so the main group remains readable on the screen and card. */
export function peerSpan(values: number[], margin: number) {
  const sorted = [...values].sort((a, b) => a - b);
  const at = (q: number) => sorted[Math.round(q * (sorted.length - 1))];
  return [at(0.02) - margin, at(0.98) + margin] as const;
}
