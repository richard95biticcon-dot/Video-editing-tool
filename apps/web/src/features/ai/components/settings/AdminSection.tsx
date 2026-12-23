import { useState, type FormEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CircleCheck, PlugZap, Server } from 'lucide-react';
import { BRAND } from '@guild/shared';
import { type AiAdminConnection, type AiKeyTestResult, type AiModelId, type GrantCreditsResult, AI_MODELS, GrantCreditsSchema, aiModel } from '@guild/shared/ai';
import { api, errorMessage, fieldErrors } from '@/lib/api.ts';
import { queryKeys } from '@/lib/query.ts';
import { Alert, Badge, Button, Card, ConfirmDialog, ErrorState, Field, Input, RadioGroup, Section, Skeleton, SkeletonGroup, formatDate, formatMoney, formatNumber, useToast } from '@/ui';
import { aiKeys, useAdminConnection } from '../../api.ts';
import { KeyForm, TestResult } from './OwnKeySection.tsx';

const SOURCE_LABELS = { saved: 'Key saved here', environment: 'Key from the server environment (ANTHROPIC_API_KEY)' } as const;

function GrantCredits() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [values, setValues] = useState({ member: '', amount: '', note: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [granted, setGranted] = useState<GrantCreditsResult | null>(null);

  const set = (name: keyof typeof values) => (event: { target: { value: string } }) => {
    setValues((current) => ({ ...current, [name]: event.target.value }));
    setErrors((current) => ({ ...current, [name]: '' }));
  };

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    const parsed = GrantCreditsSchema.safeParse(values);
    if (!parsed.success) {
      const found: Record<string, string> = {};
      for (const issue of parsed.error.issues) found[String(issue.path[0])] ??= issue.message;
      setErrors(found);
      return;
    }
    setSaving(true);
    setErrors({});
    try {
      const result = await api.post<GrantCreditsResult>('/ai/admin/credits', parsed.data);
      setGranted(result);
      setValues({ member: '', amount: '', note: '' });
      // The admin may have granted credits to themself.
      void queryClient.invalidateQueries({ queryKey: aiKeys.ledger });
    } catch (failure) {
      const fields = fieldErrors(failure);
      if (Object.keys(fields).length > 0) setErrors(fields);
      else toast.error('Could not grant credits', errorMessage(failure));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-4" noValidate>
      <div>
        <h3 className="text-subheading text-fg">Grant credits</h3>
        <p className="mt-1 text-[0.9375rem] text-muted">Adds credits to one member's balance, on top of their plan. The grant appears in their credit history.</p>
      </div>
      {granted ? (
        <Alert tone="success" onDismiss={() => setGranted(null)}>
          {formatNumber(granted.granted)} credits granted to {granted.name} (@{granted.handle}). Their balance is now {formatNumber(granted.balance)}.
        </Alert>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_9rem]">
        <Field label="Member" error={errors.member} hint="A handle or an email address.">
          <Input value={values.member} onChange={set('member')} autoComplete="off" />
        </Field>
        <Field label="Credits" error={errors.amount}>
          <Input value={values.amount} onChange={set('amount')} inputMode="numeric" />
        </Field>
      </div>
      <Field label="Note" optional error={errors.note} hint="Shown to the member next to the grant.">
        <Input value={values.note} onChange={set('note')} maxLength={200} />
      </Field>
      <div>
        <Button type="submit" variant="secondary" loading={saving}>
          Grant credits
        </Button>
      </div>
    </form>
  );
}

function ConnectionBody({ connection }: { connection: AiAdminConnection }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [testing, setTesting] = useState(false);
  const [test, setTest] = useState<AiKeyTestResult | null>(null);
  const [removing, setRemoving] = useState(false);
  const [changingModel, setChangingModel] = useState(false);

  const apply = (next: AiAdminConnection): void => {
    queryClient.setQueryData(aiKeys.adminConnection, next);
    // Members' status and the public "AI is on" flag follow the platform connection.
    void queryClient.invalidateQueries({ queryKey: aiKeys.status });
    void queryClient.invalidateQueries({ queryKey: queryKeys.config });
  };

  const save = async (apiKey: string): Promise<void> => {
    apply(await api.put<AiAdminConnection>('/ai/admin/connection', { apiKey }));
    setEditing(false);
    setTest(null);
    toast.success('The community connection is live');
  };

  const runTest = async (): Promise<void> => {
    setTesting(true);
    setTest(null);
    try {
      setTest(await api.post<AiKeyTestResult>('/ai/admin/connection/test'));
    } catch (failure) {
      setTest({ ok: false, message: errorMessage(failure), model: connection.model, latencyMs: 0 });
    } finally {
      setTesting(false);
    }
  };

  const remove = async (): Promise<void> => {
    try {
      apply(await api.delete<AiAdminConnection>('/ai/admin/connection'));
      setTest(null);
      toast.success('The saved key was removed');
    } catch (failure) {
      toast.error('Could not remove the key', errorMessage(failure));
    }
  };

  const setModel = async (model: AiModelId): Promise<void> => {
    setChangingModel(true);
    try {
      apply(await api.put<AiAdminConnection>('/ai/admin/model', { model }));
      toast.success(`The community now uses ${aiModel(model).name}`);
    } catch (failure) {
      toast.error('Could not change the model', errorMessage(failure));
    } finally {
      setChangingModel(false);
    }
  };

  return (
    <>
      <Card className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-soft text-brand-text" aria-hidden="true">
            <Server className="size-5" />
          </span>
          <div className="min-w-0 flex-1 basis-48">
            {connection.connected && connection.source ? (
              <>
                <p className="font-mono text-[0.9375rem] text-fg">{connection.maskedKey}</p>
                <p className="text-caption text-muted">
                  {SOURCE_LABELS[connection.source]}
                  {connection.source === 'saved' && connection.savedKey ? ` · saved ${formatDate(connection.savedKey.savedAt)}` : ''}
                </p>
              </>
            ) : (
              <>
                <p className="text-[0.9375rem] font-medium text-fg">No API key connected</p>
                <p className="text-caption text-muted">Members cannot use their credits until a key is connected.</p>
              </>
            )}
          </div>
          {connection.connected ? (
            <Badge tone="success" icon={CircleCheck}>
              Connected
            </Badge>
          ) : (
            <Badge tone="warning" icon={PlugZap}>
              Not connected
            </Badge>
          )}
        </div>

        <p className="text-[0.9375rem] text-muted">
          This key pays for every reply that members make with their AI credits. Anthropic bills its account at list price; one member credit covers one US cent of that. A key saved here is stored encrypted and takes priority over the server's
          ANTHROPIC_API_KEY. {formatNumber(connection.ownKeys)} {connection.ownKeys === 1 ? 'member uses' : 'members use'} their own key instead.
        </p>

        {test ? <TestResult result={test} onDismiss={() => setTest(null)} /> : null}

        {editing || !connection.connected ? (
          <KeyForm
            label={connection.savedKey ? 'New API key' : 'Anthropic API key'}
            hint="The key is checked with one small request before it is saved. It is never shown again."
            submitLabel={connection.savedKey ? 'Replace key' : 'Connect key'}
            onSave={save}
            onCancel={connection.connected ? () => setEditing(false) : undefined}
          />
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => void runTest()} loading={testing}>
              {testing ? 'Testing…' : 'Test the connection'}
            </Button>
            <Button variant="secondary" onClick={() => setEditing(true)}>
              {connection.savedKey ? 'Replace key' : 'Save a different key'}
            </Button>
            {connection.savedKey ? (
              <Button variant="ghost" onClick={() => setRemoving(true)}>
                Remove saved key
              </Button>
            ) : null}
          </div>
        )}
      </Card>

      <Card className="mt-4 flex flex-col gap-4">
        <RadioGroup<AiModelId>
          label="Model"
          variant="cards"
          columns={2}
          value={connection.model}
          disabled={changingModel}
          onValueChange={(model) => void setModel(model)}
          options={AI_MODELS.map((model) => ({
            value: model.id,
            label: model.name,
            description: (
              <>
                {model.description}
                <span className="mt-1 block tabular-nums text-fg">
                  {formatMoney(model.inputPerMTok, 'usd')} in · {formatMoney(model.outputPerMTok, 'usd')} out, per million tokens
                </span>
              </>
            ),
          }))}
        />
        <p className="text-caption text-muted">
          The model answers every request on the community connection, and sets how fast credits are spent. Members with their own key can choose a different one. List prices in US dollars; a request that a model declines may be answered by a fallback model at
          that model's price.
        </p>
      </Card>

      <Card className="mt-4">
        <GrantCredits />
      </Card>

      <ConfirmDialog
        open={removing}
        onClose={() => setRemoving(false)}
        title="Remove the saved key?"
        description={
          connection.environmentKey
            ? 'The saved key is deleted. The connection falls back to the key in the server environment.'
            : `The saved key is deleted and ${BRAND.name} has no AI connection: members can only use the coach with their own key.`
        }
        confirmLabel="Remove key"
        tone="danger"
        onConfirm={remove}
      />
    </>
  );
}

/** Admins only: the platform connection, its model, and credit grants. */
export function AdminSection() {
  const connection = useAdminConnection(true);
  return (
    <Section title="Community connection" description="Visible to admins only. This is the API key and model behind every member's AI credits.">
      {connection.isPending ? (
        <SkeletonGroup label="Loading the community connection">
          <Skeleton className="h-48 rounded-xl" />
        </SkeletonGroup>
      ) : connection.isError ? (
        <ErrorState size="sm" error={connection.error} onRetry={() => void connection.refetch()} />
      ) : (
        <ConnectionBody connection={connection.data} />
      )}
    </Section>
  );
}
