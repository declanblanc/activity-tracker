export default function Meter({
  fraction,
  color = 'var(--color-accent)',
  className = '',
}: {
  fraction: number
  color?: string
  className?: string
}) {
  return (
    <div aria-hidden className={`mt-2 h-2 overflow-hidden rounded-full bg-recess ${className}`}>
      <div
        className="h-full rounded-full"
        style={{
          width: `${Math.min(1, Math.max(0, fraction)) * 100}%`,
          backgroundColor: color,
        }}
      />
    </div>
  )
}
