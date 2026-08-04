import React from 'react'
import { EMPLOYMENT_TYPE_LABELS } from '@/lib/constants'
import { formatCurrency, formatMultiplier } from '@/lib/format'
import { DataTable } from '@/components/ui/DataTable'
import type { EmploymentType } from '@/types/database'

interface RatePreviewConfig {
  employment_type: EmploymentType
  base_multiplier: number
  leader_bonus_multiplier: number
}

interface RatePreviewProps {
  rateConfigs: RatePreviewConfig[]
}

const SAMPLE_HOURS = 8
const SAMPLE_TIP_POOL = 1000
const SAMPLE_AREA_SHARE = 0.5

function computePreviewAmount(multiplier: number, allMultipliers: number[]): number {
  const totalWeightedScore = allMultipliers.reduce(
    (sum, m) => sum + SAMPLE_AREA_SHARE * SAMPLE_HOURS * m,
    0,
  )
  const weightedScore = SAMPLE_AREA_SHARE * SAMPLE_HOURS * multiplier
  return (weightedScore / totalWeightedScore) * SAMPLE_TIP_POOL
}

export default function RatePreview({ rateConfigs }: RatePreviewProps) {
  if (rateConfigs.length === 0) {
    return null
  }

  const allMultipliers = rateConfigs.flatMap((c) => [
    c.base_multiplier,
    c.base_multiplier + c.leader_bonus_multiplier,
  ])

  return (
    <div className="card-surface p-5">
      <h3 className="font-display text-sm font-semibold text-foreground">Rate Preview</h3>
      <p className="mb-4 mt-1 text-xs text-muted-foreground">
        Sample scenario: {SAMPLE_HOURS}h worked · {formatCurrency(SAMPLE_TIP_POOL)} tip pool ·{' '}
        {(SAMPLE_AREA_SHARE * 100).toFixed(0)}% area share · one employee per variant
      </p>

      <DataTable aria-label="Rate preview">
        <thead>
          <tr>
            <th className="normal-case">Employment Type</th>
            <th className="normal-case">Variant</th>
            <th className="normal-case text-right">Effective Multiplier</th>
            <th className="normal-case text-right">Sample Payout</th>
          </tr>
        </thead>
        <tbody>
          {rateConfigs.map((config) => {
            const nonLeaderMultiplier = config.base_multiplier
            const leaderMultiplier = config.base_multiplier + config.leader_bonus_multiplier
            const nonLeaderAmount = computePreviewAmount(nonLeaderMultiplier, allMultipliers)
            const leaderAmount = computePreviewAmount(leaderMultiplier, allMultipliers)

            return (
              <React.Fragment key={config.employment_type}>
                <tr>
                  <td className="font-medium text-foreground">
                    {EMPLOYMENT_TYPE_LABELS[config.employment_type]}
                  </td>
                  <td className="text-muted-foreground">Non-leader</td>
                  <td className="text-right font-mono text-foreground">
                    {formatMultiplier(nonLeaderMultiplier)}
                  </td>
                  <td className="text-right font-mono text-foreground">
                    {formatCurrency(nonLeaderAmount)}
                  </td>
                </tr>
                <tr className="bg-[var(--surface-inset)]/50">
                  <td />
                  <td className="text-muted-foreground">
                    Leader{' '}
                    <span className="text-xs text-muted-foreground/80">
                      (+{config.leader_bonus_multiplier.toFixed(2)})
                    </span>
                  </td>
                  <td className="text-right font-mono text-foreground">
                    {formatMultiplier(leaderMultiplier)}
                  </td>
                  <td className="text-right font-mono text-foreground">
                    {formatCurrency(leaderAmount)}
                  </td>
                </tr>
              </React.Fragment>
            )
          })}
        </tbody>
      </DataTable>
    </div>
  )
}
