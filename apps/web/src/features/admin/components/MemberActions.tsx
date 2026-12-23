import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { planFor, type Role, type Tier } from '@guild/shared';
import type { AdminMember } from '@guild/shared/admin';
import { api, errorMessage, fieldErrors } from '@/lib/api.ts';
import { Button, ConfirmDialog, Dialog, Field, Input, Textarea, useToast } from '@/ui';
import { invalidateMember } from '../api.ts';
import { ROLE_LABELS } from '../labels.ts';

type Target = Pick<AdminMember, 'id' | 'name' | 'handle' | 'aiCredits'>;

/** Something an admin is about to do to a member; every one of them is confirmed in a dialog first. */
export type MemberAction =
  | { kind: 'tier'; member: Target; tier: Tier }
  | { kind: 'role'; member: Target; role: Role }
  | { kind: 'suspend'; member: Target }
  | { kind: 'reinstate'; member: Target }
  | { kind: 'revoke'; member: Target }
  | { kind: 'credits'; member: Target };

const ROLE_EFFECTS: Record<Role, string> = {
  member: 'They lose access to the moderation queue and the admin console.',
  moderator: 'They can work the moderation queue and remove posts and comments.',
  admin: 'They get full control: members, plans, settings and everything else in this console.',
};

/**
 * The confirmation dialogs behind every member action, shared by the members table and the member page.
 * Render it once and set `action`; it performs the request, reports the outcome and refreshes what changed.
 */
export function MemberActionDialogs({ action, onClose }: { action: MemberAction | null; onClose: () => void }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [reason, setReason] = useState('');
  const [credits, setCredits] = useState('');
  const [creditsError, setCreditsError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const member = action?.member ?? null;
  const memberCredits = member?.aiCredits ?? 0;
  const kind = action?.kind ?? null;
  useEffect(() => {
    // A fresh dialog starts from a clean form.
    setReason('');
    setCredits(String(memberCredits));
    setCreditsError(null);
  }, [kind, member?.id, memberCredits]);

  /** Runs a request, then toasts and refreshes; failures are reported and leave the data as it was. */
  const run = async (request: () => Promise<unknown>, done: string): Promise<boolean> => {
    try {
      await request();
      toast.success(done);
      invalidateMember(queryClient);
      return true;
    } catch (error) {
      toast.error('That did not work', errorMessage(error));
      return false;
    }
  };
  const path = member ? `/admin/members/${encodeURIComponent(member.id)}` : '';

  const submitForm = async (request: () => Promise<unknown>, done: string): Promise<void> => {
    setBusy(true);
    const succeeded = await run(request, done);
    setBusy(false);
    if (succeeded) onClose();
  };

  const saveCredits = (): void => {
    const amount = Number(credits);
    if (credits.trim() === '' || !Number.isInteger(amount) || amount < 0) {
      setCreditsError('Enter a whole number that is not negative');
      return;
    }
    setCreditsError(null);
    setBusy(true);
    api
      .patch(`${path}/credits`, { aiCredits: amount })
      .then(() => {
        toast.success(`${member?.name ?? 'The member'} now has ${amount} AI credits`);
        invalidateMember(queryClient);
        onClose();
      })
      .catch((error: unknown) => setCreditsError(fieldErrors(error).aiCredits ?? errorMessage(error)))
      .finally(() => setBusy(false));
  };

  return (
    <>
      <ConfirmDialog
        open={action?.kind === 'tier'}
        onClose={onClose}
        title={action?.kind === 'tier' ? `Move ${action.member.name} to ${planFor(action.tier).name}?` : ''}
        description={
          action?.kind === 'tier'
            ? action.tier === 'free'
              ? 'They keep their account and progress, and lose access to paid lessons and features right away. This does not cancel a card subscription: do that in the payment provider.'
              : `They get everything in ${planFor(action.tier).name} right away, with no end date and without being charged. To set an end date, grant the plan from their member page instead.`
            : null
        }
        confirmLabel="Change plan"
        onConfirm={async () => {
          if (action?.kind === 'tier') await run(() => api.patch(`${path}/tier`, { tier: action.tier }), `${action.member.name} is now on ${planFor(action.tier).name}`);
        }}
      />
      <ConfirmDialog
        open={action?.kind === 'role'}
        onClose={onClose}
        title={action?.kind === 'role' ? `Make ${action.member.name} ${action.role === 'admin' ? 'an' : 'a'} ${ROLE_LABELS[action.role].toLowerCase()}?` : ''}
        description={action?.kind === 'role' ? ROLE_EFFECTS[action.role] : null}
        confirmLabel="Change role"
        tone={action?.kind === 'role' && action.role === 'admin' ? 'danger' : 'default'}
        onConfirm={async () => {
          if (action?.kind === 'role') await run(() => api.patch(`${path}/role`, { role: action.role }), `${action.member.name} is now ${action.role === 'admin' ? 'an' : 'a'} ${ROLE_LABELS[action.role].toLowerCase()}`);
        }}
      />
      <ConfirmDialog
        open={action?.kind === 'reinstate'}
        onClose={onClose}
        title={member ? `Reinstate ${member.name}?` : ''}
        description="They can sign in again and get back everything their plan includes. A card subscription that was stopped from renewing while they were suspended is not switched back on."
        confirmLabel="Reinstate"
        onConfirm={async () => {
          if (member) await run(() => api.post(`${path}/reinstate`), `${member.name} can sign in again`);
        }}
      />
      <ConfirmDialog
        open={action?.kind === 'revoke'}
        onClose={onClose}
        title={member ? `Sign ${member.name} out everywhere?` : ''}
        description="Every device and browser they are signed in on is signed out. They can sign in again with their password."
        confirmLabel="Sign out everywhere"
        tone="danger"
        onConfirm={async () => {
          if (member) await run(() => api.post(`${path}/revoke-sessions`), `${member.name} was signed out everywhere`);
        }}
      />

      <Dialog
        open={action?.kind === 'suspend'}
        onClose={busy ? () => undefined : onClose}
        title={member ? `Suspend ${member.name}?` : ''}
        description="They are signed out at once and cannot sign in until an admin reinstates them. Nothing they made is deleted. If they pay by card, their subscription is told within a minute or so to stop renewing: it ends with the period they already paid for, and the audit log says so. A refund, if one is due, is made in Stripe."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={busy}
              onClick={() => void submitForm(() => api.post(`${path}/suspend`, { reason: reason.trim() }), `${member?.name ?? 'The member'} is suspended`)}
            >
              Suspend member
            </Button>
          </>
        }
      >
        <Field label="Reason" optional hint="Kept in the audit log for the team. The member does not see it.">
          <Textarea value={reason} onChange={(event) => setReason(event.target.value)} rows={3} maxLength={500} data-autofocus="" />
        </Field>
      </Dialog>

      <Dialog
        open={action?.kind === 'credits'}
        onClose={busy ? () => undefined : onClose}
        title={member ? `AI credits for ${member.name}` : ''}
        description="Sets the exact balance. Plans top it up again at the start of each billing month."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button loading={busy} onClick={saveCredits}>
              Save balance
            </Button>
          </>
        }
      >
        <Field label="AI credits" error={creditsError}>
          <Input type="number" inputMode="numeric" min={0} step={1} value={credits} onChange={(event) => setCredits(event.target.value)} data-autofocus="" />
        </Field>
      </Dialog>
    </>
  );
}
