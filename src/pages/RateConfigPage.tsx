import { useState, useEffect } from 'react'
import { useRateConfig, useUpdateRateConfig } from '@/services/rateConfig'
import { useAuthStore } from '@/stores/authStore'
import RatePreview from '@/components/RatePreview'
import { useToast } from '@/hooks/useToast'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/Input'
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton'
import { PageLayout } from '@/components/ui/PageLayout'
import { PageHeader } from '@/components/ui/PageHeader'
import { DataTable } from '@/components/ui/DataTable'
import { EMPLOYMENT_TYPE_LABELS } from '@/lib/constants'
import { formatMultiplier } from '@/lib/format'
import type { RateConfig } from '@/types/database'

interface RowState {
  base_multiplier: string
  leader_bonus_multiplier: string
}

export default function RateConfigPage() {
  const role = useAuthStore((s) => s.role)
  const isAdmin = role === 'admin'
  const toast = useToast()

  const { data: rateConfigs, isLoading, isError } = useRateConfig()
  const updateRateConfig = useUpdateRateConfig()
  const [rowStates, setRowStates] = useState<Record<string, RowState>>({})

  useEffect(() => {
    if (rateConfigs) {
      const initial: Record<string, RowState> = {}
      rateConfigs.forEach((rc) => {
        initial[rc.id] = {
          base_multiplier: rc.base_multiplier.toString(),
          leader_bonus_multiplier: rc.leader_bonus_multiplier.toString(),
        }
      })
      setRowStates(initial)
    }
  }, [rateConfigs])

  const previewConfigs = (rateConfigs ?? []).map((rc) => {
    const local = rowStates[rc.id]
    return {
      employment_type: rc.employment_type,
      base_multiplier: local ? parseFloat(local.base_multiplier) || 0 : rc.base_multiplier,
      leader_bonus_multiplier: local
        ? parseFloat(local.leader_bonus_multiplier) || 0
        : rc.leader_bonus_multiplier,
    }
  })

  function handleFieldChange(id: string, field: keyof RowState, value: string) {
    setRowStates((prev) => ({
      ...prev,
      [id]: { ...prev[id], [field]: value },
    }))
  }

  async function handleSave(rc: RateConfig) {
    const local = rowStates[rc.id]
    if (!local) return

    const base = parseFloat(local.base_multiplier)
    const bonus = parseFloat(local.leader_bonus_multiplier)

    if (isNaN(base) || base <= 0) {
      toast.error('Base multiplier must be a positive number.')
      return
    }
    if (isNaN(bonus) || bonus < 0) {
      toast.error('Leader bonus multiplier must be zero or a positive number.')
      return
    }

    try {
      await updateRateConfig.mutateAsync({
        id: rc.id,
        base_multiplier: base,
        leader_bonus_multiplier: bonus,
      })
      toast.success(`Rate config for ${EMPLOYMENT_TYPE_LABELS[rc.employment_type]} saved.`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save rate config.')
    }
  }

  if (isLoading) {
    return (
      <PageLayout>
        <LoadingSkeleton rows={4} />
      </PageLayout>
    )
  }

  if (isError || !rateConfigs) {
    return (
      <PageLayout>
        <PageHeader title="Rate Configuration" />
        <p className="text-sm text-destructive">Failed to load rate configuration.</p>
      </PageLayout>
    )
  }

  return (
    <PageLayout className="gap-8">
      <PageHeader
        title="Rate Configuration"
        description={
          isAdmin
            ? 'Configure base and leader bonus multipliers per employment type.'
            : 'View rate multipliers per employment type (read-only).'
        }
      />

      <DataTable aria-label="Rate configuration">
        <thead>
          <tr>
            <th className="normal-case">Employment Type</th>
            <th className="normal-case">Base Multiplier</th>
            <th className="normal-case">Leader Bonus Multiplier</th>
            {isAdmin && <th className="normal-case" />}
          </tr>
        </thead>
        <tbody>
          {rateConfigs.map((rc) => {
            const local = rowStates[rc.id]
            const isSaving =
              updateRateConfig.isPending && updateRateConfig.variables?.id === rc.id

            return (
              <tr key={rc.id}>
                <td className="font-medium text-foreground">
                  {EMPLOYMENT_TYPE_LABELS[rc.employment_type]}
                </td>

                <td>
                  {isAdmin ? (
                    <Input
                      type="number"
                      min="0.01"
                      step="0.01"
                      value={local?.base_multiplier ?? rc.base_multiplier}
                      onChange={(e) =>
                        handleFieldChange(rc.id, 'base_multiplier', e.target.value)
                      }
                      className="w-28 px-2.5 py-1.5"
                      disabled={isSaving}
                      aria-label={`Base multiplier for ${EMPLOYMENT_TYPE_LABELS[rc.employment_type]}`}
                    />
                  ) : (
                    <span className="font-mono text-foreground">
                      {formatMultiplier(rc.base_multiplier)}
                    </span>
                  )}
                </td>

                <td>
                  {isAdmin ? (
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={local?.leader_bonus_multiplier ?? rc.leader_bonus_multiplier}
                      onChange={(e) =>
                        handleFieldChange(rc.id, 'leader_bonus_multiplier', e.target.value)
                      }
                      className="w-28 px-2.5 py-1.5"
                      disabled={isSaving}
                      aria-label={`Leader bonus for ${EMPLOYMENT_TYPE_LABELS[rc.employment_type]}`}
                    />
                  ) : (
                    <span className="font-mono text-foreground">
                      {formatMultiplier(rc.leader_bonus_multiplier)}
                    </span>
                  )}
                </td>

                {isAdmin && (
                  <td className="text-right">
                    <Button size="sm" onClick={() => handleSave(rc)} disabled={isSaving}>
                      {isSaving ? 'Saving…' : 'Save'}
                    </Button>
                  </td>
                )}
              </tr>
            )
          })}
        </tbody>
      </DataTable>

      <RatePreview rateConfigs={previewConfigs} />
    </PageLayout>
  )
}
