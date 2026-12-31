export default function Stat({
  label,
  value,
  unit,
}: {
  label: string
  value: string | number
  unit?: string
}) {
  return (
    <div className="rounded-xl bg-raised py-3 text-center">
      <dt className="text-xs text-ink-muted">{label}</dt>
      <dd className="mt-0.5 text-2xl font-bold tabular-nums text-ink">
        {value}
        {unit && <span className="ml-1 text-xs font-normal text-ink-muted">{unit}</span>}
      </dd>
    </div>
  )
}
