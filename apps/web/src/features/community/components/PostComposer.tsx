import { useState, type FormEvent } from 'react';
import { planFor } from '@guild/shared';
import { COMMUNITY_LIMITS, CreatePostSchema, POST_KINDS, POST_KIND_LABELS, type Post, type PostKind, type Space, UpdatePostSchema } from '@guild/shared/community';
import { errorMessage, fieldErrors } from '@/lib/api.ts';
import { useStoredState } from '@/lib/storage.ts';
import { Alert, Button, Dialog, Field, Input, Select, useToast } from '@/ui';
import { useCreatePost, useUpdatePost } from '../api.ts';
import { MarkdownEditor } from './MarkdownEditor.tsx';

interface Draft {
  space: string;
  kind: PostKind | '';
  title: string;
  body: string;
}

const EMPTY_DRAFT: Draft = { space: '', kind: '', title: '', body: '' };
const DRAFT_KEY = 'community.postDraft';

/** The kind a new post most likely has in the well-known spaces; the member can always change it. */
const KIND_BY_SPACE: Record<string, PostKind> = { wins: 'win', questions: 'question', 'feedback-teardowns': 'teardown' };

type Errors = Partial<Record<'space' | 'title' | 'body' | 'kind', string>>;

function issuesOf(result: { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } }): Errors {
  const errors: Errors = {};
  for (const issue of result.error?.issues ?? []) {
    const field = issue.path[0];
    if ((field === 'space' || field === 'title' || field === 'body' || field === 'kind') && !errors[field]) errors[field] = issue.message;
  }
  return errors;
}

const KIND_OPTIONS = POST_KINDS.map((kind) => ({ value: kind, label: POST_KIND_LABELS[kind] }));

export interface PostComposerProps {
  open: boolean;
  onClose: () => void;
  /** Every space, for the picker. Spaces the member's plan does not include are shown but cannot be chosen. */
  spaces: readonly Space[];
  /** Slug of the space to start in (the space page passes its own). */
  defaultSpace?: string;
  onPublished?: (post: Post) => void;
}

/** The "new post" dialog. What the member typed survives closing the dialog, a reload and a failed request. */
export function PostComposer({ open, onClose, spaces, defaultSpace, onPublished }: PostComposerProps) {
  const [draft, setDraft] = useStoredState<Draft>(DRAFT_KEY, EMPTY_DRAFT);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const create = useCreatePost();
  const toast = useToast();

  // What the member picks in this dialog wins; otherwise the page's own space, then the space of a saved draft.
  const [picked, setPicked] = useState<string | null>(null);
  const wanted = picked ?? defaultSpace ?? draft.space;
  const space = spaces.find((item) => item.slug === wanted && !item.locked)?.slug ?? '';
  const kind: PostKind = draft.kind || KIND_BY_SPACE[space] || 'discussion';

  const change = (patch: Partial<Draft>) => {
    setDraft((current) => ({ ...current, ...patch }));
    setErrors((current) => {
      const next = { ...current };
      for (const key of Object.keys(patch)) delete next[key as keyof Errors];
      return next;
    });
  };

  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    if (create.isPending) return;
    setFormError(null);
    const parsed = CreatePostSchema.safeParse({ space: space || undefined, kind, title: draft.title, body: draft.body });
    const found = issuesOf(parsed);
    if (!space) found.space = 'Choose a space for your post';
    if (!parsed.success || !space) {
      setErrors(found);
      return;
    }
    create.mutate(parsed.data, {
      onSuccess: (post) => {
        setDraft(EMPTY_DRAFT);
        setPicked(null);
        setErrors({});
        onClose();
        toast.success('Your post is live', `Published in ${post.space.name}.`);
        onPublished?.(post);
      },
      onError: (error) => {
        const reported = fieldErrors(error) as Errors;
        if (reported.space || reported.title || reported.body || reported.kind) setErrors(reported);
        else setFormError(errorMessage(error));
      },
    });
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="New post"
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => submit()} loading={create.isPending}>
            Publish
          </Button>
        </>
      }
    >
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        {formError ? <Alert tone="danger">{formError}</Alert> : null}
        <div className="grid gap-4 sm:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <Field label="Space" error={errors.space}>
            <Select value={space} onChange={(event) => {
                setPicked(event.target.value);
                change({ space: event.target.value, kind: '' });
              }} placeholder="Choose a space">
              {spaces.map((item) => (
                <option key={item.id} value={item.slug} disabled={item.locked}>
                  {item.locked ? `${item.name} (${planFor(item.minTier).name} members)` : item.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Kind" error={errors.kind}>
            <Select value={kind} onChange={(event) => change({ kind: event.target.value as PostKind })} options={KIND_OPTIONS} />
          </Field>
        </div>
        <Field label="Title" error={errors.title}>
          <Input
            value={draft.title}
            onChange={(event) => change({ title: event.target.value })}
            maxLength={COMMUNITY_LIMITS.postTitleMax}
            placeholder={kind === 'question' ? 'Ask your question in one line' : 'Say it in one line'}
            data-autofocus=""
          />
        </Field>
        <MarkdownEditor
          label="Post"
          value={draft.body}
          onChange={(body) => change({ body })}
          maxLength={COMMUNITY_LIMITS.postBodyMax}
          error={errors.body}
          rows={8}
          placeholder="Give enough detail that someone can help: what you tried, what happened, what you expected."
          onSubmit={() => submit()}
        />
        {/* Lets Enter in the title field submit the form. */}
        <button type="submit" hidden tabIndex={-1} aria-hidden="true" />
      </form>
    </Dialog>
  );
}

export interface PostEditorProps {
  open: boolean;
  onClose: () => void;
  post: Post;
}

/** Edit an existing post: its title, text and kind. The space cannot change. */
export function PostEditor({ open, onClose, post }: PostEditorProps) {
  const [title, setTitle] = useState(post.title);
  const [body, setBody] = useState(post.body);
  const [kind, setKind] = useState<PostKind>(post.kind);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const update = useUpdatePost(post.id);
  const toast = useToast();

  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    if (update.isPending) return;
    setFormError(null);
    const parsed = UpdatePostSchema.safeParse({ title, body, kind });
    if (!parsed.success) {
      setErrors(issuesOf(parsed));
      return;
    }
    update.mutate(parsed.data, {
      onSuccess: () => {
        onClose();
        toast.success('Post updated');
      },
      onError: (error) => {
        const reported = fieldErrors(error) as Errors;
        if (reported.title || reported.body || reported.kind) setErrors(reported);
        else setFormError(errorMessage(error));
      },
    });
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Edit post"
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => submit()} loading={update.isPending}>
            Save changes
          </Button>
        </>
      }
    >
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        {formError ? <Alert tone="danger">{formError}</Alert> : null}
        <Field label="Kind" error={errors.kind}>
          <Select value={kind} onChange={(event) => setKind(event.target.value as PostKind)} options={KIND_OPTIONS} />
        </Field>
        <Field label="Title" error={errors.title}>
          <Input
            value={title}
            onChange={(event) => {
              setTitle(event.target.value);
              setErrors((current) => ({ ...current, title: undefined }));
            }}
            maxLength={COMMUNITY_LIMITS.postTitleMax}
            data-autofocus=""
          />
        </Field>
        <MarkdownEditor
          label="Post"
          value={body}
          onChange={(next) => {
            setBody(next);
            setErrors((current) => ({ ...current, body: undefined }));
          }}
          maxLength={COMMUNITY_LIMITS.postBodyMax}
          error={errors.body}
          rows={10}
          onSubmit={() => submit()}
        />
        <button type="submit" hidden tabIndex={-1} aria-hidden="true" />
      </form>
    </Dialog>
  );
}
