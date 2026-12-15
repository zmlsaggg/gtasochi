// Lightweight tyre-budget approximations; SI units, no rigid-body engine or per-wheel solver.
export function surfaceGrip(surface, onRoad = true) {
  if (!onRoad) return 4.5
  if (['gravel','fine_gravel','pebblestone'].includes(surface)) return 5.2
  if (['dirt','ground','earth','sand','mud','grass','unpaved'].includes(surface)) return 3.8
  if (['cobblestone','sett','paving_stones'].includes(surface)) return 6.8
  return 9.2
}
export function lateralBudget(grip, longitudinalAcceleration, handbrake) {
  const fraction=Math.min(.96,Math.abs(longitudinalAcceleration)/grip)
  return Math.sqrt(1-fraction*fraction)*grip*(handbrake ? .36 : 1)
}
export function engineAcceleration(speed) {
  return 7 / (1 + (Math.max(0,speed)/22)**2)
}
