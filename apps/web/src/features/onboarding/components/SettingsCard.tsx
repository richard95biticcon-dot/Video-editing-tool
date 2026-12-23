import { useId, type FormEvent, type ReactNode } from 'react';
import { Alert, Button, Card, CardDescription, CardFooter, CardTitle } from '@/ui';

export interface SettingsCardProps {
  title: string;
  description?: ReactNode;
  children: ReactNode;
  /** When given, the card is a form with a save button in its footer. */
  onSubmit?: () => void;
  saving?: boolean;
  /** False keeps the save button disabled: there is nothing to save. */
  dirty?: boolean;
  /** A failure that does not belong to one field. */
  formError?: string | null;
  submitLabel?: string;
  /** Extra content in the footer, next to the save button. */
  footer?: ReactNode;
}

/** One titled section of a settings page. Each section saves on its own, so a mistake in one never blocks another. */
export function SettingsCard({ title, description, children, onSubmit, saving = false, dirty = true, formError, submitLabel = 'Save changes', footer }: SettingsCardProps) {
  const headingId = useId();
  const header = (
    <div className="mb-5">
      <CardTitle as="h2" id={headingId}>
        {title}
      </CardTitle>
      {description ? <CardDescription>{description}</CardDescription> : null}
    </div>
  );

  if (!onSubmit) {
    return (
      <Card as="section" aria-labelledby={headingId}>
        {header}
        {children}
      </Card>
    );
  }

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!saving) onSubmit();
  };

  return (
    <Card as="section" aria-labelledby={headingId}>
      {header}
      <form onSubmit={submit} noValidate className="flex flex-col gap-5">
        {formError ? <Alert tone="danger">{formError}</Alert> : null}
        {children}
        <CardFooter className="mt-1">
          <Button type="submit" loading={saving} disabled={!dirty}>
            {submitLabel}
          </Button>
          {dirty && !saving ? <span className="text-caption text-muted">You have unsaved changes.</span> : null}
          {footer}
        </CardFooter>
      </form>
    </Card>
  );
}
