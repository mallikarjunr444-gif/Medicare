// Binary-classification metrics with Wilson 95% intervals. Positive class = emergency.
export function wilson(k, n, z = 1.96) {
  if (!n) return [0, 0];
  const p = k / n, d = 1 + z * z / n, c = p + z * z / (2 * n), m = z * Math.sqrt((p * (1 - p) + z * z / (4 * n)) / n);
  return [(c - m) / d, (c + m) / d];
}
export function metrics(pairs) { // pairs: [{y: bool, p: bool}]
  let tp = 0, fp = 0, tn = 0, fn = 0;
  for (const { y, p } of pairs) y ? (p ? tp++ : fn++) : (p ? fp++ : tn++);
  const r = (a, b) => (b ? a / b : null), prec = r(tp, tp + fp), rec = r(tp, tp + fn);
  return {
    n: pairs.length, confusion: { tp, fp, tn, fn },
    accuracy: r(tp + tn, pairs.length), precision: prec, recall: rec, specificity: r(tn, tn + fp), fpr: r(fp, fp + tn),
    f1: prec && rec ? (2 * prec * rec) / (prec + rec) : 0,
    recall_ci95: wilson(tp, tp + fn), fpr_ci95: wilson(fp, fp + tn),
  };
}
