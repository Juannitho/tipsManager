import {
  sumAreaPercentages,
  validateAreaPercentages,
} from '@/lib/validators'

interface AreaSegment {
  name: string
  percentage: number
}

interface PercentageBarProps {
  areas: AreaSegment[]
}

const SEGMENT_COLORS = [
  'bg-chart-1',
  'bg-chart-2',
  'bg-chart-3',
  'bg-chart-4',
  'bg-chart-5',
  'bg-primary',
  'bg-accent',
  'bg-secondary',
]

export function PercentageBar({ areas }: PercentageBarProps) {
  const percentages = areas.map((a) => a.percentage)
  const total = sumAreaPercentages(percentages)
  const validation = validateAreaPercentages(percentages)
  const isComplete = validation.valid
  const isOver = total > 100 + 0.01
  const isUnder = !isComplete && !isOver && areas.length > 0
  const remaining = Math.max(0, 100 - total)

  return (
    <div className="space-y-2">
      <div
        className={`flex h-10 w-full overflow-hidden rounded-xl border-2 ${
          isOver
            ? 'border-destructive'
            : isUnder
              ? 'border-amber-300'
              : isComplete
                ? 'border-emerald-300'
                : 'border-transparent'
        }`}
      >
        {areas.length === 0 ? (
          <div className="flex h-full w-full items-center justify-center bg-muted text-sm text-muted-foreground">
            No areas configured
          </div>
        ) : (
          <>
            {areas.map((area, i) => (
              <div
                key={area.name}
                className={`${SEGMENT_COLORS[i % SEGMENT_COLORS.length]} flex items-center justify-center overflow-hidden text-xs font-medium text-primary-foreground`}
                style={{
                  width: `${area.percentage}%`,
                  minWidth: area.percentage > 0 ? '1px' : '0',
                }}
                title={`${area.name}: ${area.percentage}%`}
              >
                {area.percentage >= 8 && (
                  <span className="truncate px-1">
                    {area.name} {area.percentage}%
                  </span>
                )}
              </div>
            ))}
            {remaining > 0.01 && (
              <div
                className="flex flex-1 items-center justify-center bg-muted text-xs text-muted-foreground"
                title={`${remaining.toFixed(2)}% unallocated`}
              >
                {remaining >= 8 && `${remaining.toFixed(0)}% open`}
              </div>
            )}
          </>
        )}
      </div>

      {isOver && (
        <p className="text-sm font-medium text-destructive">
          Percentages total {total.toFixed(2)}% — cannot exceed 100%
        </p>
      )}

      {isUnder && (
        <p className="text-sm font-medium text-amber-700">
          {remaining.toFixed(2)}% remaining — add more areas until the total reaches 100%
        </p>
      )}

      {isComplete && areas.length > 0 && (
        <p className="text-sm font-medium text-emerald-700">
          All 100% allocated across {areas.length} {areas.length === 1 ? 'area' : 'areas'}
        </p>
      )}

      {areas.length > 0 && (
        <div className="flex flex-wrap gap-3">
          {areas.map((area, i) => (
            <div key={area.name} className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <span
                className={`inline-block h-3 w-3 rounded-sm ${SEGMENT_COLORS[i % SEGMENT_COLORS.length]}`}
              />
              {area.name}: {area.percentage}%
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
