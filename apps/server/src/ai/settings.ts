/** What a person decided once: limits, favourite models, how hard the copilot thinks. Kept in settings.json. */
import { join } from 'node:path';
import { CLAUDE_MODELS, type Settings, type SettingsPatch } from '@cutroom/core';
import { z } from 'zod';
import { ServerError } from '../contracts';
import { findModel } from './catalog';
import { JsonFile } from './store';

type Choices = Pick<Settings, 'monthlyBudget' | 'askAbove' | 'defaults' | 'copilotEffort' | 'claudeModel'>;

const START: Choices = { monthlyBudget: 50, askAbove: 0.25, defaults: {}, copilotEffort: 'medium', claudeModel: CLAUDE_MODELS[0].id };

const dollars = z.number().min(0).max(100_000);
const Saved = z.object({
  monthlyBudget: dollars.nullable(),
  askAbove: dollars,
  defaults: z.record(z.string(), z.string()),
  copilotEffort: z.enum(['low', 'medium', 'high']),
  claudeModel: z.enum(CLAUDE_MODELS.map((m) => m.id)),
});
/** An empty favourite takes it back. */
export const Patch = z.strictObject({ ...Saved.shape, defaults: z.record(z.string(), z.string().nullable()) }).partial();

/** One value that no longer fits, for example a model that was retired, must not cost the others. */
function read(saved: unknown): Choices {
  const given = saved as Record<string, unknown>;
  const kept = Object.entries(Saved.shape).flatMap(([key, shape]) => {
    const result = shape.safeParse(given[key]);
    return result.success ? [[key, result.data]] : [];
  });
  const { defaults, ...rest } = { ...START, ...(Object.fromEntries(kept) as Partial<Choices>) };
  return { ...rest, defaults: Object.fromEntries(Object.entries(defaults).filter(([capability, id]) => findModel(id!)?.capability === capability)) };
}

export class SettingsStore {
  private constructor(private readonly file: JsonFile<Choices>) {}

  static async open(dataDir: string): Promise<SettingsStore> {
    return new SettingsStore(await JsonFile.open(join(dataDir, 'settings.json'), START, read));
  }

  get value(): Choices {
    return this.file.value;
  }

  async change({ defaults, ...patch }: z.infer<typeof Patch>): Promise<void> {
    for (const [capability, id] of Object.entries(defaults ?? {})) {
      if (id && findModel(id)?.capability !== capability) throw new ServerError('invalid', `“${id}” is not a model for ${capability}.`, 'Pick another one.', 422);
    }
    await this.file.update((now) => ({
      ...now,
      ...(patch as SettingsPatch),
      defaults: Object.fromEntries(Object.entries({ ...now.defaults, ...defaults }).filter(([, id]) => id)),
    }));
  }
}
