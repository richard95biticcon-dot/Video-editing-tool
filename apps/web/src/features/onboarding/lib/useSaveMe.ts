import { useCallback, useState } from 'react';
import type { Me, UpdateMeInput } from '@guild/shared';
import { useAuth } from '@/lib/auth.tsx';

export type SaveOutcome = { ok: true; user: Me } | { ok: false; error: unknown };

/**
 * PATCH /api/me with a busy flag. `save` never throws: it resolves with the updated member, or with
 * the failure for the form to show (next to a field when the server names one, above the form otherwise).
 */
export function useSaveMe(): { save: (patch: UpdateMeInput) => Promise<SaveOutcome>; saving: boolean } {
  const { updateMe } = useAuth();
  const [saving, setSaving] = useState(false);

  const save = useCallback(
    async (patch: UpdateMeInput): Promise<SaveOutcome> => {
      setSaving(true);
      try {
        return { ok: true, user: await updateMe(patch) };
      } catch (error) {
        return { ok: false, error };
      } finally {
        setSaving(false);
      }
    },
    [updateMe],
  );

  return { save, saving };
}
