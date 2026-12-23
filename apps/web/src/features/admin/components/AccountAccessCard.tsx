import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { KeyRound, Mail } from 'lucide-react';
import { ChangeEmailSchema, type PasswordResetLink, type PublicUser } from '@guild/shared';
import type { AdminMemberDetail } from '@guild/shared/admin';
import { api, errorMessage, fieldErrors } from '@/lib/api.ts';
import { shareUrl } from '@/lib/links.ts';
import { Alert, Button, Card, CardHeader, CopyButton, Dialog, Field, Input, formatDateTime, useToast } from '@/ui';
import { invalidateMember } from '../api.ts';

/** What closing an account does, in the words the admin can pass on to the member who asks. */
export function ClosingExplained() {
  return (
    <ul className="mt-2 grid list-disc gap-1.5 pl-5 text-sm text-muted">
      <li>Only the member can close their account: in their account settings, confirmed with their password. Staff cannot do it for them.</li>
      <li>
        Their name, handle, email address, bio, headline, picture, business profile and settings are erased. They are signed out everywhere and nobody
        can sign in to the account again.
      </li>
      <li>What they posted is no longer shown under their name.</li>
      <li>A card subscription is cancelled at once, so nothing more is charged. Past payments stay on record with the payment provider.</li>
      <li>It cannot be undone, by them or by you. To come back they would create a new account.</li>
    </ul>
  );
}

/**
 * Help for a member who is locked out or wants to leave: a one-time password reset link the admin passes on
 * (the product sends no email), a corrected sign-in address, and what closing the account means. The link and
 * the address are core endpoints; each use is written to the audit log by the server.
 */
export function AccountAccessCard({ member }: { member: AdminMemberDetail }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const path = `/users/${encodeURIComponent(member.id)}`;

  const [creating, setCreating] = useState(false);
  const [link, setLink] = useState<PasswordResetLink | null>(null);

  const [editingEmail, setEditingEmail] = useState(false);
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const createLink = (): void => {
    setCreating(true);
    api
      .post<PasswordResetLink>(`${path}/password-reset`)
      .then((created) => {
        setLink(created);
        invalidateMember(queryClient);
      })
      .catch((error: unknown) => toast.error('The reset link was not created', errorMessage(error)))
      .finally(() => setCreating(false));
  };

  const openEmail = (): void => {
    setEmail(member.email);
    setEmailError(null);
    setEditingEmail(true);
  };

  const saveEmail = (): void => {
    // The same schema the server uses, so a typo shows before anything is sent.
    const parsed = ChangeEmailSchema.safeParse({ email });
    if (!parsed.success) {
      setEmailError(parsed.error.issues[0]?.message ?? 'Enter a valid email address');
      return;
    }
    if (parsed.data.email === member.email) {
      setEditingEmail(false);
      return;
    }
    setEmailError(null);
    setSaving(true);
    api
      .patch<PublicUser>(`${path}/email`, { email: parsed.data.email })
      .then(() => {
        toast.success(`${member.name} now signs in with ${parsed.data.email}`);
        invalidateMember(queryClient);
        setEditingEmail(false);
      })
      .catch((error: unknown) => setEmailError(fieldErrors(error).email ?? errorMessage(error)))
      .finally(() => setSaving(false));
  };

  // The server answers with a full address; a bare path (an install that does not know its address) is completed here.
  const resetUrl = link ? (link.url.startsWith('/') ? shareUrl(link.url) : link.url) : '';

  return (
    <Card padding="lg">
      <CardHeader title="Sign-in and account" description="For a member who is locked out, signed up with a mistyped address, or asks to leave." />

      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line pb-3">
        <div className="min-w-0">
          <p className="text-sm text-muted">Signs in with</p>
          <p className="text-sm font-medium break-all text-fg">{member.email}</p>
        </div>
        <Button variant="secondary" size="sm" icon={Mail} onClick={openEmail}>
          Change email
        </Button>
      </div>

      <div className="border-b border-line py-4">
        <Button variant="secondary" size="sm" icon={KeyRound} loading={creating} onClick={createLink}>
          Create password reset link
        </Button>
        <p className="mt-2 text-caption text-muted">
          The product does not send email, so you pass the link on yourself. It works once, for 24 hours, and replaces any earlier link for this member.
        </p>
      </div>

      <h4 className="mt-4 text-eyebrow text-faint">If they ask to close their account</h4>
      <ClosingExplained />

      <Dialog
        open={link !== null}
        onClose={() => setLink(null)}
        title={`Password reset link for ${member.name}`}
        description="Send it to them privately: anyone who has this link can choose a new password for the account."
        footer={<Button onClick={() => setLink(null)}>Done</Button>}
      >
        <div className="grid gap-4">
          <Field
            label="One-time link"
            hint={link ? `Works once, until ${formatDateTime(link.expiresAt)}.` : undefined}
            labelAction={<CopyButton text={resetUrl} label="Copy link" />}
          >
            <Input readOnly value={resetUrl} onFocus={(event) => event.target.select()} className="font-mono text-[0.8125rem]" />
          </Field>
          <ul className="grid list-disc gap-1.5 pl-5 text-sm text-muted">
            <li>The link is shown only now. If it gets lost, create a new one; that cancels this one.</li>
            <li>When they choose a new password, every device signed in to the account is signed out.</li>
            <li>Creating this link is recorded in the audit log.</li>
          </ul>
          {member.status === 'suspended' ? (
            <Alert tone="warning">This member is suspended. A new password does not let them sign in until an admin reinstates them.</Alert>
          ) : null}
        </div>
      </Dialog>

      <Dialog
        open={editingEmail}
        onClose={saving ? () => undefined : () => setEditingEmail(false)}
        title={`Change the email address of ${member.name}`}
        description="They sign in with the new address from now on. Their password, plan and everything they made stay as they are. No message is sent to either address, so tell them yourself."
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditingEmail(false)} disabled={saving}>
              Cancel
            </Button>
            <Button loading={saving} onClick={saveEmail}>
              Change email
            </Button>
          </>
        }
      >
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            saveEmail();
          }}
        >
          <Field label="New email address" error={emailError}>
            <Input type="email" autoComplete="off" autoCapitalize="none" value={email} onChange={(event) => setEmail(event.target.value)} data-autofocus="" />
          </Field>
        </form>
      </Dialog>
    </Card>
  );
}
