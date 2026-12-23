import { AudioLines, Play, Scissors, Sparkles, Upload } from 'lucide-react';
import { PLACES } from '../../../ai/ambience';
import { useMaking } from '../../../ai/sound';
import { endDrag, startDrag } from '../../../lib/drag';
import { FreeSounds } from '../../../sounds/FreeSounds';
import { place } from '../../../sounds/place';
import { useProject } from '../../../state/project';
import { pickAndImport, reportImport } from '../../../state/uploads';
import { openGenerate } from '../../../state/view';
import { Button, IconButton, Spinner } from '../../../ui';
import { askBackground, placeNames, putPlace, withShots } from '../../inspector/Background';
import { PanelBody, Section } from '../parts';
import css from './audio.module.css';
import { sorted } from './kinds';
import { SoundRow } from './SoundRow';
import { hear, put, putBuiltInOnCuts, putOnCuts, soundsOf, useBuiltIn } from './sounds';

export function Sounds() {
  const { model, choices } = useBuiltIn('sound-effect', 'sound');
  const making = useMaking();
  // The built-in ones have their own buttons above.
  const own = soundsOf(useProject((p) => p.assets), 'sfx').filter((a) => !a.tags.some((tag) => tag.startsWith('built-in ')));
  return (
    <PanelBody>
      {model && (
        <Section title="Built in" about="Free. Click one to put it at the playhead, or drag it to where it belongs.">
          {sorted(choices.filter(({ value }) => !(value in PLACES))).map(({ title, cuts, sounds }) => (
            <div key={title} className={css.kind}>
              <h4>{title}</h4>
              <ul className={css.builtIn}>
                {sounds.map(({ value, label }) => {
                  const sound = { value, label };
                  return (
                    <li key={value}>
                      <button type="button" disabled={making[value]} title={`Put ${label.toLowerCase()} at the playhead`} draggable onClick={() => put(sound)} onDragStart={(e) => startDrag(e, { type: 'build', kind: 'audio', seconds: 1, build: (place) => put(sound, place) }, label)} onDragEnd={endDrag}>
                        {making[value] ? <Spinner size={13} /> : <AudioLines size={13} />}<span>{label}</span>
                      </button>
                      <IconButton size="sm" label={`Listen to ${label.toLowerCase()}`} icon={<Play size={12} fill="currentColor" />} disabled={!!making[value]} onClick={() => hear(sound)} />
                      {cuts && <IconButton size="sm" label={`${label} on every cut`} icon={<Scissors size={12} />} disabled={!!making[value]} onClick={() => putBuiltInOnCuts(sound)} />}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </Section>
      )}
      <Section title="In your library" count={own.length} action={<Button size="sm" icon={<Upload size={12} />} onClick={() => void pickAndImport({ accept: 'audio/*', role: 'sfx' }).catch(reportImport)}>Add a file</Button>}>
        {own.length ? <ul className={css.sounds}>{own.map((asset) => <SoundRow key={asset.id} asset={asset}><IconButton size="sm" label="On every cut" icon={<Scissors size={12} />} disabled={!asset.duration} onClick={() => putOnCuts(asset)} /></SoundRow>)}</ul> : <p className={css.none}>No sounds of your own yet.</p>}
      </Section>
      <Section title="Free sounds from the web" about="Recordings their makers let everybody use, also in ads. No key, no account.">
        <FreeSounds use="sfx" label="Add at the playhead" onTake={(sound) => void place(sound, 'sfx')} onDrop={(sound, spot) => void place(sound, 'sfx', spot)} />
      </Section>
      <Section title="Any other sound" about="Describe it, for example a can that opens or rain on a window. The price is shown first.">
        <Button variant="aiSoft" icon={<Sparkles size={13} />} onClick={() => openGenerate({ capability: 'sound-effect' })}>Make a sound with AI</Button>
      </Section>
      <Section title="Background of a shot" about="Free. Goes round quietly under the selected shots, for as long as they are.">
        <ul className={css.builtIn}>
          {placeNames.map(([place, label]) => (
            <li key={place}>
              <button type="button" disabled={making[place]} title={`Put ${label.toLowerCase()} under the selected shots`} onClick={() => withShots((shots) => putPlace(shots, place))}>
                {making[place] ? <Spinner size={13} /> : <AudioLines size={13} />}<span>{label}</span>
              </button>
              <IconButton size="sm" label={`Listen to ${label.toLowerCase()}`} icon={<Play size={12} fill="currentColor" />} disabled={!!making[place]} onClick={() => hear({ value: place, label })} />
            </li>
          ))}
        </ul>
        <Button variant="aiSoft" icon={<Sparkles size={13} />} onClick={() => askBackground()}>Another one for this shot</Button>
      </Section>
    </PanelBody>
  );
}
