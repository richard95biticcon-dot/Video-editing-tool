import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CircleCheck, KeyRound, ShieldCheck } from 'lucide-react';
import { type AiKeyTestResult, type AiModelId, type AiStatus, AI_MODELS, SaveAiKeySchema, aiModel, isAiModelId } from '@guild/shared/ai';
import { api, errorMessage, fieldErrors } from '@/lib/api.ts';
import { Alert, Badge, Button, Card, ConfirmDialog, Field, PasswordInput, Section, Select, formatDate, formatMoney, useToast } from '@/ui';
import { aiKeys } from '../../api.ts';

const priceLine = (id: AiModelId): string => {
  const model = aiModel(id);
  return `${formatMoney(model.inputPerMTok, 'usd')} in / ${formatMoney(model.outputPerMTok, 'usd')} out per million tokens`;
};

/** The form that takes a key. The field is write-only: it is cleared as soon as the key has been saved. */
export function KeyForm({ label, hint, submitLabel, onSave, onCancel }: { label: string; hint: string; submitLabel: string; onSave: (apiKey: string) => Promise<void>; onCancel?: () => void }) {
  const [apiKey, setApiKey] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    const parsed = SaveAiKeySchema.safeParse({ apiKey });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Paste your API key');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave(parsed.data.apiKey);
      setApiKey('');
    } catch (failure) {
      setError(fieldErrors(failure).apiKey ?? errorMessage(failure));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-3" noValidate>
      <Field label={label} error={error} hint={hint}>
        <PasswordInput value={apiKey} onChange={(event) => setApiKey(event.target.value)} placeholder="sk-ant-…" autoComplete="off" spellCheck={false} disabled={saving} />
      </Field>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" loading={saving} icon={ShieldCheck}>
          {saving ? 'Checking the key…' : submitLabel}
        </Button>
        {onCancel ? (
          <Button variant="ghost" onClick={onCancel} disabled={saving}>
            Cancel
          </Button>
        ) : null}
      </div>
    </form>
  );
}

export function TestResult({ result, onDismiss }: { result: AiKeyTestResult; onDismiss: () => void }) {
  return (
    <Alert tone={result.ok ? 'success' : 'danger'} title={result.ok ? 'The connection works' : 'The test failed'} onDismiss={onDismiss}>
      {result.message}
    </Alert>
  );
}

/** Connect, test, replace or remove the member's own API key, and choose the model it runs. */
export function OwnKeySection({ status }: { status: AiStatus }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [replacing, setReplacing] = useState(false);
  const [testing, setTesting] = useState(false);
  const [test, setTest] = useState<AiKeyTestResult | null>(null);
  const [removing, setRemoving] = useState(false);
  const key = status.ownKey;

  const apply = (next: AiStatus): void => {
    queryClient.setQueryData(aiKeys.status, next);
  };

  const save = async (apiKey: string): Promise<void> => {
    apply(await api.put<AiStatus>('/ai/key', { apiKey }));
    setReplacing(false);
    setTest(null);
    toast.success('Your key is connected', 'The coach and the tools now run on your own Anthropic account.');
  };

  const runTest = async (): Promise<void> => {
    setTesting(true);
    setTest(null);
    try {
      setTest(await api.post<AiKeyTestResult>('/ai/key/test'));
    } catch (failure) {
      setTest({ ok: false, message: errorMessage(failure), model: status.model, latencyMs: 0 });
    } finally {
      setTesting(false);
      void queryClient.invalidateQueries({ queryKey: aiKeys.status });
    }
  };

  const remove = async (): Promise<void> => {
    try {
      apply(await api.delete<AiStatus>('/ai/key'));
      setTest(null);
      toast.success('Your key was removed', status.platformConnected ? 'You are back on your AI credits.' : undefined);
    } catch (failure) {
      toast.error('Could not remove the key', errorMessage(failure));
    }
  };

  const setModel = async (value: string): Promise<void> => {
    try {
      apply(await api.put<AiStatus>('/ai/key/model', { model: isAiModelId(value) ? value : null }));
    } catch (failure) {
      toast.error('Could not change the model', errorMessage(failure));
    }
  };

  return (
    <Section title="Your own API key" description="Bring your own Anthropic credits: no credit limit here, billed to your account.">
      <Card className="flex flex-col gap-5">
        {key ? (
          <>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-soft text-brand-text" aria-hidden="true">
                <KeyRound className="size-5" />
              </span>
              <div className="min-w-0 flex-1 basis-48">
                <p className="font-mono text-[0.9375rem] text-fg">{key.maskedKey}</p>
                <p className="text-caption text-muted">
                  Connected {formatDate(key.savedAt)}
                  {key.lastUsedAt ? ` · last used ${formatDate(key.lastUsedAt)}` : ' · not used yet'}
                </p>
              </div>
              {key.status === 'active' ? (
                <Badge tone="success" icon={CircleCheck}>
                  Active
                </Badge>
              ) : (
                <Badge tone="danger">Rejected</Badge>
              )}
            </div>

            {key.status === 'invalid' ? (
              <Alert tone="danger" title="Anthropic rejected this key">
                It may have been revoked or deleted. While it is rejected the coach and the tools do not run. Replace it with a working key, test it again, or remove it to go back to your AI credits.
              </Alert>
            ) : null}
            {test ? <TestResult result={test} onDismiss={() => setTest(null)} /> : null}

            {replacing ? (
              <KeyForm label="New API key" hint="The new key is checked with one small request before it replaces the old one." submitLabel="Replace key" onSave={save} onCancel={() => setReplacing(false)} />
            ) : (
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" onClick={() => void runTest()} loading={testing}>
                  {testing ? 'Testing…' : 'Test the key'}
                </Button>
                <Button variant="secondary" onClick={() => setReplacing(true)}>
                  Replace
                </Button>
                <Button variant="ghost" onClick={() => setRemoving(true)}>
                  Remove
                </Button>
              </div>
            )}

            <Field label="Model for your key" hint={`${priceLine(status.model)}, billed by Anthropic to your account.`}>
              <Select value={key.model ?? ''} onChange={(event) => void setModel(event.target.value)}>
                <option value="">Same as the community</option>
                {AI_MODELS.map((model) => (
                  <option key={model.id} value={model.id}>
                    {model.name}
                  </option>
                ))}
              </Select>
            </Field>
          </>
        ) : (
          <>
            <p className="text-[0.9375rem] text-muted">
              Paste an API key from your Anthropic account. It is checked with one small request, stored encrypted and never shown again. You can create a key in the{' '}
              <a href="https://platform.claude.com/" target="_blank" rel="noopener noreferrer" className="font-medium text-brand-text underline underline-offset-4">
                Claude Console
              </a>
              .
            </p>
            <KeyForm label="Anthropic API key" hint="Starts with sk-ant-. Anything you use here is billed by Anthropic to that account." submitLabel="Connect key" onSave={save} />
          </>
        )}
      </Card>

      <ConfirmDialog
        open={removing}
        onClose={() => setRemoving(false)}
        title="Remove your API key?"
        description={status.platformConnected ? 'The key is deleted from our server. The coach and the tools go back to using your AI credits.' : 'The key is deleted from our server. The coach will not work until a key is connected again.'}
        confirmLabel="Remove key"
        tone="danger"
        onConfirm={remove}
      />
    </Section>
  );
}
