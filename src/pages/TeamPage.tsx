import { useState } from 'react'
import { UserPlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Badge } from '@/components/ui/Badge'
import { LoadingSkeleton } from '@/components/ui/LoadingSkeleton'
import { PageLayout } from '@/components/ui/PageLayout'
import { PageHeader } from '@/components/ui/PageHeader'
import { DataTable } from '@/components/ui/DataTable'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { useProfiles, useInviteTeammate, useSetUserRole } from '@/services/team'
import { useAuthStore } from '@/stores/authStore'
import { useToast } from '@/hooks/useToast'
import { formatDate } from '@/lib/format'
import type { Profile, UserRole } from '@/types/database'

export default function TeamPage() {
  const toast = useToast()
  const { data: profiles = [], isLoading } = useProfiles()
  const inviteTeammate = useInviteTeammate()
  const setUserRole = useSetUserRole()
  const currentUserId = useAuthStore((s) => s.session?.user?.id)

  const [email, setEmail] = useState('')
  const [fullName, setFullName] = useState('')
  const [role, setRole] = useState<UserRole>('manager')
  const [pendingDemote, setPendingDemote] = useState<Profile | null>(null)

  const adminCount = profiles.filter((p) => p.role === 'admin').length

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault()
    const trimmedEmail = email.trim()
    if (!trimmedEmail) return
    try {
      await inviteTeammate.mutateAsync({
        email: trimmedEmail,
        fullName: fullName.trim() || undefined,
        role,
      })
      toast.success(`Invite sent to ${trimmedEmail}`)
      setEmail('')
      setFullName('')
      setRole('manager')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to invite teammate')
    }
  }

  function handleRoleChange(profile: Profile, newRole: UserRole) {
    if (newRole === profile.role) return
    // Demoting the sole admin fails server-side anyway, but confirm any
    // demotion up front since it removes access to admin-only pages.
    if (profile.role === 'admin' && newRole === 'manager') {
      setPendingDemote(profile)
      return
    }
    applyRoleChange(profile.id, newRole)
  }

  async function applyRoleChange(userId: string, newRole: UserRole) {
    try {
      await setUserRole.mutateAsync({ userId, role: newRole })
      toast.success('Role updated')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update role')
    }
  }

  return (
    <PageLayout>
      <PageHeader
        title="Team"
        description="Invite teammates and manage who has admin access. Admins can manage employees, areas, rates, restaurants, and view the audit log."
      />

      <form
        onSubmit={handleInvite}
        className="card-surface flex flex-wrap items-end gap-3 p-4"
      >
        <div className="flex min-w-[14rem] flex-1 flex-col gap-1.5">
          <label htmlFor="invite-email" className="field-label">
            Email
          </label>
          <Input
            id="invite-email"
            type="email"
            placeholder="teammate@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>
        <div className="flex min-w-[12rem] flex-1 flex-col gap-1.5">
          <label htmlFor="invite-name" className="field-label">
            Full name (optional)
          </label>
          <Input
            id="invite-name"
            placeholder="Jane Doe"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="invite-role" className="field-label">
            Role
          </label>
          <Select
            id="invite-role"
            value={role}
            onChange={(e) => setRole(e.target.value as UserRole)}
            className="w-36"
          >
            <option value="manager">Manager</option>
            <option value="admin">Admin</option>
          </Select>
        </div>
        <Button type="submit" disabled={inviteTeammate.isPending || !email.trim()}>
          <UserPlus className="size-4" />
          {inviteTeammate.isPending ? 'Inviting…' : 'Invite'}
        </Button>
      </form>

      {isLoading ? (
        <LoadingSkeleton rows={3} />
      ) : (
        <DataTable aria-label="Team members">
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Role</th>
              <th>Joined</th>
            </tr>
          </thead>
          <tbody>
            {profiles.map((profile) => {
              const isSelf = profile.id === currentUserId
              const isOnlyAdmin = profile.role === 'admin' && adminCount <= 1
              return (
                <tr key={profile.id}>
                  <td className="font-medium">
                    <span className="flex items-center gap-2">
                      {profile.full_name ?? '—'}
                      {isSelf && <Badge variant="muted">You</Badge>}
                    </span>
                  </td>
                  <td className="text-muted-foreground">{profile.email ?? '—'}</td>
                  <td>
                    <Select
                      value={profile.role}
                      onChange={(e) =>
                        handleRoleChange(profile, e.target.value as UserRole)
                      }
                      disabled={setUserRole.isPending || (isOnlyAdmin && profile.role === 'admin')}
                      aria-label={`Role for ${profile.full_name ?? profile.email ?? profile.id}`}
                      className="w-32 py-1.5"
                      title={isOnlyAdmin ? 'The last admin cannot be demoted' : undefined}
                    >
                      <option value="manager">Manager</option>
                      <option value="admin">Admin</option>
                    </Select>
                  </td>
                  <td className="text-muted-foreground">{formatDate(profile.created_at)}</td>
                </tr>
              )
            })}
          </tbody>
        </DataTable>
      )}

      <ConfirmDialog
        open={pendingDemote !== null}
        title="Demote to manager?"
        description={
          pendingDemote
            ? `${pendingDemote.full_name ?? pendingDemote.email ?? 'This user'} will lose access to Employees, Areas, Rates, Restaurants, and the Audit Log.`
            : undefined
        }
        confirmLabel="Demote"
        onCancel={() => setPendingDemote(null)}
        onConfirm={() => {
          if (pendingDemote) applyRoleChange(pendingDemote.id, 'manager')
          setPendingDemote(null)
        }}
      />
    </PageLayout>
  )
}
