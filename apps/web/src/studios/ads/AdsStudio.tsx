import { useAd } from './state';
import { Path } from './Path';
import { AnglesStep } from './steps/Angles';
import { HooksStep } from './steps/Hooks';
import { ProductStep } from './steps/Product';
import { ScriptStep } from './steps/Script';
import { ReadDialog } from './steps/ReadDialog';
import css from './studio.module.css';

export function AdsStudio() {
  const { step } = useAd();
  return (
    <div className={css.studio}>
      <Path />
      {step === 'product' && <ProductStep />}
      {step === 'angles' && <AnglesStep />}
      {step === 'hooks' && <HooksStep />}
      {step === 'script' && <ScriptStep />}
      <ReadDialog />
    </div>
  );
}
