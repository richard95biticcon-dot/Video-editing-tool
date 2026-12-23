import type { AnglePerson, Who } from '@cutroom/core';
import { describe, expect, it } from 'vitest';
import { nameAt, nextAsked, portraitOf, sureness } from './faces';

const face = (name: string | null, by: AnglePerson['by'], x = 0.5, h = 0.2): AnglePerson => ({ x, y: 0.5, w: h / 2, h, name, by });
const film = (...angles: AnglePerson[][]): Who => ({ angles: angles.map((people, i) => ({ shots: [{ start: i * 10, end: i * 10 + 10 }], at: i * 10 + 5, people })), names: () => [], faceAt: () => null });

describe('a picture of somebody', () => {
  it('comes from where it is sure and close', () => {
    const who = film([face('Maya', 'guess', 0.3, 0.5), face('Tom', 'guess', 0.7, 0.5)], [face('Maya', 'heard', 0.4, 0.1)], [face('Maya', 'told', 0.6, 0.3)]);
    expect(portraitOf(who, 'Maya', 2)?.at).toBe(25);
    expect(portraitOf(who, 'Tom', 2)?.at).toBe(5);
    expect(portraitOf(who, 'Ana', 2)).toBeNull();
  });

  it('is a square that stays inside the picture', () => {
    const { part } = portraitOf(film([face('Maya', 'told', 0.02, 0.25)]), 'Maya', 2)!;
    expect(part).toEqual({ x: 0, y: 0.275, width: 0.225, height: 0.45 });
    // A face that nearly fills a tall video.
    expect(portraitOf(film([face('Maya', 'told', 0.5, 0.6)]), 'Maya', 0.5)!.part).toEqual({ x: 0, y: 0.25, width: 1, height: 0.5 });
  });
});

describe('what is said about faces', () => {
  it('tells what somebody said from what is only likely', () => {
    expect([face('Maya', 'told'), face('Maya', 'heard'), face('Maya', 'guess'), face(null, 'told'), face(null, null)].map(nameAt)).toEqual(['Maya', 'Maya', 'Maya?', 'Does not speak', 'Who is this?']);
  });

  it('asks about whoever is left while a face is not known', () => {
    const voices = ['Maya', 'Tom'];
    expect(nextAsked(film([face(null, null), face(null, null)]), voices)).toBe('Maya');
    expect(nextAsked(film([face('Maya', 'heard')], [face(null, null)]), voices)).toBe('Tom');
    expect(nextAsked(film([face('Maya', 'told'), face(null, null)], [face('Tom', 'heard')]), voices)).toBeNull();
    expect(nextAsked(film([face('Maya', 'told'), face(null, 'told')]), voices)).toBeNull();
  });

  it('counts the angles in which something is open', () => {
    const known = [face('Maya', 'heard')];
    const likely = [face('Maya', 'guess'), face('Tom', 'guess')];
    const unknown = [face('Maya', 'heard'), face(null, null)];
    expect(sureness(film())).toBeNull();
    expect(sureness(film(known, known, likely))).toEqual({ text: 'Only likely in 1 of 3 camera angles.', open: true });
    expect(sureness(film(known, unknown, likely))).toEqual({ text: 'Somebody in 1 of 3 camera angles is not known yet.', open: true });
    expect(sureness(film(known, known))).toEqual({ text: 'Everybody is known in both camera angles.', open: false });
    expect(sureness(film(unknown))).toEqual({ text: 'Somebody in the picture is not known yet.', open: true });
  });
});
