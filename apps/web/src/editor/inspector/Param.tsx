import type { Clip, ParamDef } from '@cutroom/core';
import type { Property } from '../properties';
import { ChoiceRow, ColorRow, SelectRow, SliderRow, ToggleRow, type Source, type Value } from './fields';
import { unitsOf } from './shared';

/** The line for one setting of an effect or a transition, as its definition describes it. */
export function ParamRow({ param, from }: { param: ParamDef; from: { clips: Clip[]; path: string } | { property: Property<Value> } }) {
  const { label, type, options = [], min = 0, max = 1 } = param;
  const source = <T extends Value>() => ({ ...from, neutral: param.default, label }) as unknown as Source<T> & { label: string };
  switch (type) {
    case 'number':
      return <SliderRow {...source<number>()} min={min} max={max} {...unitsOf(param)} />;
    case 'color':
      return <ColorRow {...source<string>()} alpha={false} />;
    case 'toggle':
      return <ToggleRow {...source<boolean>()} />;
    case 'select':
      return options.length < 4 ? <ChoiceRow {...source<string>()} options={options} /> : <SelectRow {...source<string>()} options={options} />;
  }
}
