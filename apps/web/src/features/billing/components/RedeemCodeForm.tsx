import { useState, type FormEvent } from 'react';
import { Ticket } from 'lucide-react';
import { BRAND } from '@guild/shared';
import { errorMessage, fieldErrors } from '@/lib/api.ts';
import { Alert, Button, Field, Input, formatDate, useToast } from '@/ui';
import { useRedeemCode } from '../api.ts';
import { planName } from '../copy.ts';

const CODE_EXAMPLE = `${BRAND.shortName.toUpperCase().replace(/[^A-Z0-9]/g, '')}-XXXX-XXXX`;

/** Enter an upgrade code from the team. Works whether or not card payments are set up. */
export function RedeemCodeForm() {
  const redeem = useRedeemCode();
  const toast = useToast();
  const [code, setCode] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    // Codes are stored in upper case; send what the field shows.
    const value = code.trim().toUpperCase();
    setFormError(null);
    if (value === '') {
      setFieldError('Enter your code');
      return;
    }
    setFieldError(null);
    redeem.mutate(value, {
      onSuccess: ({ granted }) => {
        setCode('');
        toast.success(`${planName(granted.tier)} unlocked`, granted.endsAt ? `Yours until ${formatDate(granted.endsAt, 'long')}.` : 'It has no end date.');
      },
      onError: (error) => {
        // Problems with the code itself arrive as a field error; anything else (rate limit, offline) is about the form.
        const reported = fieldErrors(error).code;
        if (reported) setFieldError(reported);
        else setFormError(errorMessage(error));
      },
    });
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      {formError ? <Alert tone="danger">{formError}</Alert> : null}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
        <Field label="Code" error={fieldError} hint="Codes are not case sensitive." className="flex-1">
          <Input
            value={code}
            onChange={(event) => setCode(event.target.value)}
            placeholder={CODE_EXAMPLE}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={64}
            leading={<Ticket aria-hidden="true" />}
            className="font-mono uppercase"
          />
        </Field>
        <Button type="submit" variant="secondary" loading={redeem.isPending} className="sm:mt-[1.625rem]">
          Redeem code
        </Button>
      </div>
    </form>
  );
}
