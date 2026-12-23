import { useState } from 'react';
import { errorMessage, isApiError } from '@/lib/api.ts';
import { Alert, Button, Dialog, Field, RadioGroup, Textarea, useToast } from '@/ui';
import { type ReportTarget, useReport } from '../api.ts';

const REASONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'Spam or self-promotion', label: 'Spam or self-promotion' },
  { value: 'Harassment or disrespect', label: 'Harassment or disrespect' },
  { value: 'Misleading or harmful advice', label: 'Misleading or harmful advice' },
  { value: 'In the wrong space', label: 'In the wrong space' },
  { value: 'Something else', label: 'Something else' },
];

const DETAILS_MAX = 400;

const SUBJECTS: Record<ReportTarget, string> = { post: 'post', comment: 'comment', user: 'member' };

export interface ReportDialogProps {
  open: boolean;
  onClose: () => void;
  targetType: ReportTarget;
  targetId: string;
}

/** Sends a report to the moderators (POST /api/reports, owned by the admin module). */
export function ReportDialog({ open, onClose, targetType, targetId }: ReportDialogProps) {
  const [reason, setReason] = useState('Spam or self-promotion');
  const [details, setDetails] = useState('');
  const [failure, setFailure] = useState<string | null>(null);
  const report = useReport();
  const toast = useToast();
  const subject = SUBJECTS[targetType];

  const close = () => {
    setFailure(null);
    onClose();
  };

  const submit = () => {
    setFailure(null);
    const note = details.trim();
    if (reason === 'Something else' && note === '') {
      setFailure('Tell the moderators what is wrong, in a sentence or two.');
      return;
    }
    report.mutate(
      { targetType, targetId, reason: note ? `${reason}: ${note}` : reason },
      {
        onSuccess: () => {
          setDetails('');
          close();
          toast.success('Report sent', 'Thank you. A moderator will take a look.');
        },
        onError: (error) => {
          // The report could not be delivered: keep what was typed and say so plainly.
          if (isApiError(error, 'conflict')) setFailure(errorMessage(error, `You have already reported this ${subject}.`));
          else if (isApiError(error, 'rate_limited')) setFailure(errorMessage(error));
          else if (isApiError(error, 'not_found') || (isApiError(error) && error.transient)) {
            setFailure('Reports cannot be sent right now. Please try again in a little while.');
          } else setFailure(errorMessage(error, 'The report could not be sent. Please try again.'));
        },
      },
    );
  };

  return (
    <Dialog
      open={open}
      onClose={close}
      title={`Report this ${subject}`}
      description="Reports go to the moderators and are not shown to other members."
      footer={
        <>
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button variant="danger" onClick={submit} loading={report.isPending}>
            Send report
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {failure ? <Alert tone="danger">{failure}</Alert> : null}
        <RadioGroup label="What is wrong?" value={reason} onValueChange={setReason} options={REASONS} />
        <Field label="Details" optional={reason !== 'Something else'}>
          <Textarea value={details} onChange={(event) => setDetails(event.target.value)} maxLength={DETAILS_MAX} rows={3} placeholder="Anything that helps a moderator understand" />
        </Field>
      </div>
    </Dialog>
  );
}
