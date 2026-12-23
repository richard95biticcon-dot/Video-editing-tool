import { SlotBoundary } from '@/app/shell/SlotBoundary.tsx';
import { useTheme, type ThemePreference } from '@/lib/theme.tsx';
import InstallPrompt from '@/platform/InstallPrompt.tsx';
import { RadioGroup, type RadioOption } from '@/ui';
import { SettingsCard } from '../components/SettingsCard.tsx';

const THEMES: ReadonlyArray<RadioOption<ThemePreference>> = [
  { value: 'system', label: 'Match my device', description: 'Light during the day and dark at night, if your device switches.' },
  { value: 'light', label: 'Light', description: 'Warm paper and deep ink.' },
  { value: 'dark', label: 'Dark', description: 'Easier on the eyes in a dim room.' },
];

/** /settings/appearance — the theme, and (where the platform offers it) installing the app on this device. */
export default function AppearanceSettingsPage() {
  const { preference, resolved, setPreference } = useTheme();
  return (
    <div className="flex flex-col gap-6">
      <SettingsCard
        title="Theme"
        description="Applies straight away, is saved to your account and follows you to your other devices."
      >
        <RadioGroup<ThemePreference> label="Theme" hideLabel variant="cards" columns={3} value={preference} onValueChange={setPreference} options={THEMES} />
        <p className="mt-4 text-caption text-muted" role="status">
          {preference === 'system' ? `Your device is set to ${resolved}, so you are seeing the ${resolved} theme.` : `You are seeing the ${resolved} theme.`}
        </p>
      </SettingsCard>

      <SlotBoundary>
        <InstallPrompt />
      </SlotBoundary>
    </div>
  );
}
