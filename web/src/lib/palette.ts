/**
 * Fixed muted set, not a free picker. Order is load-bearing: the first eight are spread
 * widest, the second lap fills the gaps, and `nextColor` walks the list.
 */
export const PALETTE = [
  { hex: '#6ee7b7', name: 'Mint' },
  { hex: '#7dd3fc', name: 'Sky' },
  { hex: '#c4b5fd', name: 'Lavender' },
  { hex: '#f0abfc', name: 'Orchid' },
  { hex: '#fda4af', name: 'Rose' },
  { hex: '#fdba74', name: 'Peach' },
  { hex: '#fcd34d', name: 'Sand' },
  { hex: '#bef264', name: 'Sage' },
  { hex: '#86efac', name: 'Fern' },
  { hex: '#5eead4', name: 'Teal' },
  { hex: '#93c5fd', name: 'Cornflower' },
  { hex: '#a5b4fc', name: 'Periwinkle' },
  { hex: '#d8b4fe', name: 'Violet' },
  { hex: '#f9a8d4', name: 'Pink' },
] as const

export const ICONS = [
  '💪',
  '🏃',
  '🧘',
  '📚',
  '✍️',
  '💧',
  '🥗',
  '😴',
  '🎸',
  '🧹',
  '💰',
  '🚭',
  '💻',
  '🎧',
  '🍳',
  '🚗',
] as const

export function nextColor(usedCount: number): string {
  return PALETTE[usedCount % PALETTE.length].hex
}
