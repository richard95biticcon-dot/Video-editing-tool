import { describe, expect, it } from 'vitest';
import { fromForm, matching, misfits, wanted, type Schema } from './schema';

const root = {
  components: {
    schemas: {
      Voice: { type: 'object', properties: { id: { type: 'string' }, speed: { type: 'number', minimum: 0.5, maximum: 2 } }, required: ['id'], additionalProperties: false },
      Body: {
        type: 'object',
        required: ['prompt'],
        properties: {
          prompt: { type: 'string', maxLength: 10 },
          resolution: { enum: ['720p', '1080p'] },
          seconds: { type: 'integer', exclusiveMinimum: 2, maximum: 15 },
          size: { anyOf: [{ type: 'string', enum: ['square', 'tall'] }, { type: 'object', properties: { width: { type: 'integer' }, height: { type: 'integer' } }, required: ['width', 'height'] }] },
          voice: { allOf: [{ $ref: '#/components/schemas/Voice' }], default: { id: 'a' } },
          seed: { anyOf: [{ type: 'integer' }, { type: 'null' }] },
          tail: { type: 'string', nullable: true },
          pictures: { type: 'array', items: { type: 'string' }, maxItems: 2 },
          point: { type: 'array', prefixItems: [{ type: 'number' }, { type: 'string' }] },
          loud: { type: 'boolean' },
          mode: { const: 'fast' },
          tags: { type: 'object', additionalProperties: { type: 'string' } },
        },
      },
    },
  },
};
const body: Schema = { $ref: '#/components/schemas/Body' };
const wrong = (value: Record<string, unknown>) => misfits({ prompt: 'a pan', ...value }, body, root).map(({ at, kind, wants }) => [at, kind, wants].filter((part) => part !== undefined).join(' '));

describe('what does not fit in a request', () => {
  it('finds nothing wrong with one that fits', () => {
    expect(wrong({ resolution: '720p', seconds: 3, size: 'tall', voice: { id: 'x', speed: 1 }, seed: null, tail: null, pictures: ['a', 'b'], point: [1, 'x'], loud: true, mode: 'fast', tags: { any: 'word' } })).toEqual([]);
    expect(wrong({ size: { width: 720, height: 1280 }, seed: 7 })).toEqual([]);
  });

  it('names what is missing, unknown, not allowed, of another type, or out of range', () => {
    expect(misfits({ resolution: '4k' }, body, root)).toEqual([{ at: 'prompt', kind: 'missing', wants: 'string' }, { at: 'resolution', kind: 'value', value: '4k', wants: '720p, 1080p' }]);
    expect(wrong({ seconds: 2 })).toEqual(['seconds low 2']);
    expect(wrong({ seconds: 16 })).toEqual(['seconds high 15']);
    expect(wrong({ seconds: '5' })).toEqual(['seconds type integer']);
    expect(wrong({ seconds: 4.5 })).toEqual(['seconds type integer']);
    expect(wrong({ mode: 'slow' })).toEqual(['mode value fast']);
    expect(wrong({ prompt: 'far too long for it' })).toEqual(['prompt long 10']);
    expect(wrong({ pictures: ['a', 'b', 'c'] })).toEqual(['pictures long 2']);
    expect(wrong({ pictures: ['a', 5], tags: { any: 5 } })).toEqual(['pictures.1 type string', 'tags.any type string']);
    expect(wrong({ point: ['x', 'x'] })).toEqual(['point.0 type number']);
  });

  it('tells a setting that is refused from one that is passed over', () => {
    expect(misfits({ prompt: 'x', cfg: 1 }, body, root)).toEqual([{ at: 'cfg', kind: 'unknown', value: 1, ignored: true }]);
    expect(misfits({ prompt: 'x', voice: { id: 'a', pitch: 2 } }, body, root)).toEqual([{ at: 'voice.pitch', kind: 'unknown', value: 2 }]);
  });

  it('says of several possibilities what is wrong with the closest one', () => {
    expect(wrong({ size: 'wide' })).toEqual(['size value square, tall']);
    expect(wrong({ size: { width: 720 } })).toEqual(['size.height missing integer']);
    expect(misfits('c', { anyOf: [{ enum: ['a'] }, { enum: ['b'] }] }, {})).toEqual([{ at: '', kind: 'value', value: 'c', wants: 'a, b' }]);
  });

  it('keeps quiet about what it does not know', () => {
    expect(misfits({ anything: 1 }, {}, {})).toEqual([]);
    expect(misfits({ anything: 1 }, { $ref: '#/not/there' }, {})).toEqual([]);
    expect(misfits({ anything: 1 }, { type: 'object' }, {})).toEqual([]);
  });

  it('says what a setting takes', () => {
    const { properties } = root.components.schemas.Body;
    expect(wanted(properties.size as Schema, root)).toBe('square, tall or object');
    expect(wanted(properties.seed as Schema, root)).toBe('integer');
    expect(wanted({ enum: Array.from({ length: 16 }, (_, i) => i) }, root)).toBe('0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13 and 2 more');
  });
});

describe('forms', () => {
  it('reads words as what is expected', () => {
    expect(fromForm({ prompt: '5', seconds: '5', loud: 'true', pictures: 'one', seed: '12', size: 'tall', other: '1' }, body, root)).toEqual({ prompt: '5', seconds: 5, loud: true, pictures: ['one'], seed: 12, size: 'tall', other: '1' });
    expect(fromForm({ seconds: 'five', loud: 'maybe' }, body, root)).toEqual({ seconds: 'five', loud: 'maybe' });
  });
});

describe('addresses', () => {
  it('fit a template with names in it', () => {
    expect(matching('/v1/text-to-speech/{voice_id}').test('/v1/text-to-speech/Sarah')).toBe(true);
    expect(matching('/v1/text-to-speech/{voice_id}').test('/v1/text-to-speech/Sarah/stream')).toBe(false);
    expect(matching('/v1/a.b').test('/v1/aXb')).toBe(false);
  });
});
