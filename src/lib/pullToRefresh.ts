export const THRESHOLD = 72
export const MAX_PULL = 110
export const RESISTANCE = 0.5

export function pullDistance(fingerDelta: number): number {
  if (fingerDelta <= 0) return 0
  return Math.min(MAX_PULL, fingerDelta * RESISTANCE)
}
