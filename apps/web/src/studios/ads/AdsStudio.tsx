import { useAd } from './state';
import { Path } from './Path';
import { ProductStep } from './steps/Product';
import { ReadDialog } from './steps/ReadDialog';
import css from './studio.module.css';

export function AdsStudio() {
  const { step } = useAd();
  return (
    <div className={css.studio}>
      <Path />
      {step === 'product' && <ProductStep />}
      <ReadDialog />
    </div>
  );
}
