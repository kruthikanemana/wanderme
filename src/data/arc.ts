// A gently bowed great-circle arc between two stops ([lat, lng] in, [lng, lat] points out), so the
// trail curves across the globe like a flight path instead of cutting straight lines.
export function arc(from: [number, number], to: [number, number], steps = 48): [number, number][] {
  const rad = Math.PI / 180;
  const toVec = ([lat, lng]: [number, number]) => [Math.cos(lat * rad) * Math.cos(lng * rad), Math.cos(lat * rad) * Math.sin(lng * rad), Math.sin(lat * rad)] as const;
  const a = toVec(from); const b = toVec(to);
  const dot = Math.min(1, Math.max(-1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])); const omega = Math.acos(dot);
  if (omega < 1e-6) return [[from[1], from[0]], [to[1], to[0]]];
  // Bow sideways: push the midpoint off the great circle along its normal, by a share of the distance.
  const n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; const nl = Math.hypot(n[0]!, n[1]!, n[2]!) || 1;
  const bow = Math.min(0.18 * omega, 0.12);
  const points: [number, number][] = [];
  let lastLng: number | null = null;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps; const sa = Math.sin((1 - t) * omega) / Math.sin(omega); const sb = Math.sin(t * omega) / Math.sin(omega); const lift = bow * Math.sin(Math.PI * t);
    const v = [0, 1, 2].map(k => sa * a[k]! + sb * b[k]! + lift * n[k]! / nl); const len = Math.hypot(v[0]!, v[1]!, v[2]!);
    let lng = Math.atan2(v[1]!, v[0]!) / rad; const lat = Math.asin(v[2]! / len) / rad;
    // Keep longitudes continuous so an arc over the date line doesn't wrap around the world.
    if (lastLng !== null) { while (lng - lastLng > 180) lng -= 360; while (lng - lastLng < -180) lng += 360; }
    lastLng = lng; points.push([lng, lat]);
  }
  return points;
}
