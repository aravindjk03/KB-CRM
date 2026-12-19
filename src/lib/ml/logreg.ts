/** Tiny L2-regularised logistic regression (batch gradient descent). Trains on a few thousand rows in milliseconds. */
export type LRModel = {
  type: "lr";
  features: string[];
  mean: number[];
  std: number[];
  w: number[];
  b: number;
  n: number;
  positives: number;
  metrics?: { accuracy: number; auc?: number };
};

const sigmoid = (z: number) => 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))));

export function trainLR(rows: Record<string, number>[], y: number[], opts: { epochs?: number; lr?: number; l2?: number } = {}): LRModel {
  const features = Array.from(new Set(rows.flatMap((r) => Object.keys(r)))).sort();
  const X = rows.map((r) => features.map((f) => r[f] ?? 0));
  const mean = features.map((_, j) => X.reduce((a, x) => a + x[j], 0) / X.length);
  const std = features.map((_, j) => Math.sqrt(X.reduce((a, x) => a + (x[j] - mean[j]) ** 2, 0) / X.length) || 1);
  const Z = X.map((x) => x.map((v, j) => (v - mean[j]) / std[j]));
  const w = new Array(features.length).fill(0);
  let b = 0;
  const epochs = opts.epochs ?? 400;
  const lr = opts.lr ?? 0.3;
  const l2 = opts.l2 ?? 0.01;
  const n = Z.length;
  for (let e = 0; e < epochs; e++) {
    const gw = new Array(features.length).fill(0);
    let gb = 0;
    for (let i = 0; i < n; i++) {
      const p = sigmoid(Z[i].reduce((a, v, j) => a + v * w[j], b));
      const err = p - y[i];
      for (let j = 0; j < w.length; j++) gw[j] += err * Z[i][j];
      gb += err;
    }
    for (let j = 0; j < w.length; j++) w[j] -= lr * (gw[j] / n + l2 * w[j]);
    b -= lr * (gb / n);
  }
  const model: LRModel = { type: "lr", features, mean, std, w, b, n, positives: y.filter((v) => v === 1).length };
  const preds = rows.map((r) => predictLR(model, r));
  model.metrics = { accuracy: preds.filter((p, i) => (p >= 0.5 ? 1 : 0) === y[i]).length / n, auc: auc(preds, y) };
  return model;
}

export function predictLR(m: LRModel, row: Record<string, number>): number {
  let z = m.b;
  m.features.forEach((f, j) => (z += (((row[f] ?? 0) - m.mean[j]) / m.std[j]) * m.w[j]));
  return sigmoid(z);
}

/** Which features pushed this prediction up or down the most. */
export function explainLR(m: LRModel, row: Record<string, number>, top = 3) {
  return m.features
    .map((f, j) => ({ feature: f, effect: (((row[f] ?? 0) - m.mean[j]) / m.std[j]) * m.w[j] }))
    .filter((x) => Math.abs(x.effect) > 0.05)
    .sort((a, b) => Math.abs(b.effect) - Math.abs(a.effect))
    .slice(0, top);
}

function auc(scores: number[], y: number[]) {
  const pos = scores.filter((_, i) => y[i] === 1);
  const neg = scores.filter((_, i) => y[i] === 0);
  if (!pos.length || !neg.length) return undefined;
  let wins = 0;
  for (const p of pos) for (const q of neg) wins += p > q ? 1 : p === q ? 0.5 : 0;
  return wins / (pos.length * neg.length);
}
