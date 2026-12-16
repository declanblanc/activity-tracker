/**
 * The pop when a tap fills a toggle: the face winds up as the outline closes in, then snaps past full size as a ring spreads off it.
 * Returns the fill, held at solid. Web Animations, not classes, so a second tap restarts it cleanly. They ignore the global reduced-motion rule, hence the check.
 */
export function popFill(face: HTMLElement, ring: HTMLElement, color: string): Animation | undefined {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined

  const radius = face.offsetWidth / 2

  // The wind-up, then the pop: the fill, the snap past full size and the ring all land on this beat.
  // It moves from the first frame and only slows on its way in, so the tap never seems to lag.
  const pop = 190

  // Ends on a frame that looks like the resting solid face, so handing back to it does not jump.
  // Held at that frame, since the tap's write may land after it; the caller lets go once the face is solid.
  const fill = face.animate(
    [
      { backgroundColor: 'transparent', boxShadow: `inset 0 0 0 ${radius * 0.3}px ${color}` },
      { backgroundColor: 'transparent', boxShadow: `inset 0 0 0 ${radius}px ${color}` },
    ],
    { duration: pop, easing: 'cubic-bezier(0.55, 0, 0.85, 0.3)', fill: 'forwards' },
  )
  const duration = 540
  face.animate(
    [
      // Starts squashed, where a press on the button leaves it, and eases into the hold.
      { transform: 'scale(0.92)', easing: 'ease-out' },
      { transform: 'scale(0.84)', offset: pop / duration, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1)' },
      { transform: 'scale(1.2)', offset: 0.52, easing: 'cubic-bezier(0.4, 0, 0.6, 1)' },
      { transform: 'scale(0.96)', offset: 0.76, easing: 'ease-out' },
      { transform: 'scale(1)' },
    ],
    { duration },
  )

  ring.animate(
    [
      { transform: 'scale(1)', opacity: 1, easing: 'cubic-bezier(0.2, 0.6, 0.35, 1)' },
      // Holds most of its strength out to here, so the ring registers before it fades.
      { transform: 'scale(1.4)', opacity: 0.75, offset: 0.45, easing: 'ease-out' },
      { transform: 'scale(1.6)', opacity: 0 },
    ],
    { duration: 520, delay: pop - 20 },
  )

  return fill
}
