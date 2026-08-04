import { Link } from 'react-router-dom'
import { Check } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { payPeriodTabUrl } from '@/lib/constants'
import { formatCurrency } from '@/lib/format'
import type { OpenPeriodWorkflow } from '@/services/dashboard'

interface WorkflowStep {
  id: string
  label: string
  href: string
  done: boolean
}

interface WorkflowHeroProps {
  workflow: OpenPeriodWorkflow
  isAdmin: boolean
}

function ProgressRing({ progress }: { progress: number }) {
  const circumference = 2 * Math.PI * 30
  const dashOffset = circumference - (progress / 100) * circumference

  return (
    <div className="relative h-[72px] w-[72px] shrink-0" aria-label={`${progress}% complete`}>
      <svg width="72" height="72" viewBox="0 0 72 72" className="-rotate-90">
        <circle cx="36" cy="36" r="30" fill="none" stroke="var(--border)" strokeWidth="6" />
        <circle
          cx="36"
          cy="36"
          r="30"
          fill="none"
          stroke="var(--primary)"
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className="transition-[stroke-dashoffset] duration-500 ease-out"
        />
      </svg>
      <span className="absolute inset-0 grid place-items-center text-sm font-bold tabular-nums text-primary">
        {progress}%
      </span>
    </div>
  )
}

export function WorkflowHero({ workflow, isAdmin }: WorkflowHeroProps) {
  const { open, shiftCount, totalHours, poolTotal } = workflow

  const steps: WorkflowStep[] = [
    {
      id: 'period',
      label: 'Pay period',
      href: open ? `/pay-periods/${open.id}` : isAdmin ? '/pay-periods/new' : '/pay-periods',
      done: !!open,
    },
    {
      id: 'shifts',
      label: 'Log shifts',
      href: open ? payPeriodTabUrl(open.id, 'shifts') : '/pay-periods',
      done: shiftCount > 0,
    },
    {
      id: 'pool',
      label: 'Tip pool',
      href: open ? payPeriodTabUrl(open.id, 'tip-pool') : '/pay-periods',
      done: poolTotal > 0,
    },
    {
      id: 'distribute',
      label: 'Distribute',
      href: open ? payPeriodTabUrl(open.id, 'distribution') : '/pay-periods',
      done: false,
    },
  ]

  const doneCount = steps.filter((s) => s.done).length
  const progress = Math.round((doneCount / steps.length) * 100)

  const nextStep =
    steps.find((s, i) => !s.done && (i === 0 || steps[i - 1].done)) ?? steps[steps.length - 1]
  const nextHref = nextStep.href
  const nextLabel = nextStep.done ? 'Review distribution' : nextStep.label

  return (
    <section className="hero-card" aria-label="Period workflow">
      <div className="mb-6 flex items-start justify-between gap-5">
        <div>
          <h2 className="font-display text-xl font-bold tracking-tight text-foreground">
            {open ? open.label : 'No open pay period'}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {open
              ? `${shiftCount} shift${shiftCount === 1 ? '' : 's'} · ${totalHours}h logged · ${formatCurrency(poolTotal)} in pool`
              : 'Create a pay period to start logging shifts and tips.'}
          </p>
        </div>
        <ProgressRing progress={progress} />
      </div>

      <div className="workflow-track">
        {steps.map((step, i) => {
          const isDone = step.done
          const isCurrent = !isDone && (i === 0 || steps[i - 1].done)
          return (
            <Link
              key={step.id}
              to={step.href}
              className={`workflow-step ${isDone ? 'done' : ''} ${isCurrent ? 'current' : ''}`}
            >
              <div className="workflow-dot">
                {isDone ? <Check className="size-4" strokeWidth={2.5} /> : i + 1}
              </div>
              <span className="workflow-label">{step.label}</span>
            </Link>
          )
        })}
      </div>

      <div className="mt-5 flex items-center justify-between gap-4 border-t pt-5" style={{ borderColor: 'var(--border-soft)' }}>
        <p className="text-sm text-fg-2">
          {open ? (
            <>
              {poolTotal > 0 && shiftCount > 0 ? (
                <>
                  Ready to review splits — <strong className="text-foreground">weights applied by area</strong>.
                </>
              ) : (
                <>
                  Next up: <strong className="text-foreground">{nextLabel}</strong> to keep this period on track.
                </>
              )}
            </>
          ) : (
            <>
              <strong className="text-foreground">Start with a pay period</strong> — everything else flows from there.
            </>
          )}
        </p>
        <Link
          to={nextHref}
          className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }))}
        >
          Continue
        </Link>
      </div>
    </section>
  )
}
