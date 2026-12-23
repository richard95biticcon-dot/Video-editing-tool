import type { DomainEvents } from '@guild/shared';
import { describe, expect, it } from 'vitest';
import { createEventBus } from '../src/core/bus.ts';
import { createLogger } from '../src/core/logger.ts';
import { createTestApp } from '../src/testing.ts';

const setup = () => {
  const errors: string[] = [];
  const bus = createEventBus(createLogger('error', (_level, line) => errors.push(line)));
  return { bus, errors };
};

const completed: DomainEvents['lesson.completed'] = { userId: 'u1', lessonId: 'offers/a', trackId: 'offers', firstTime: true };

describe('event bus', () => {
  it('delivers typed payloads to every subscriber, in subscription order, before emit returns', () => {
    const { bus } = setup();
    const seen: string[] = [];
    bus.on('lesson.completed', (event) => void seen.push(`first:${event.lessonId}`));
    bus.on('lesson.completed', (event) => void seen.push(`second:${event.trackId}`));
    bus.on('track.completed', () => void seen.push('other event'));

    bus.emit('lesson.completed', completed);

    expect(seen).toEqual(['first:offers/a', 'second:offers']);
  });

  it('isolates a handler that throws: the emitter and the other handlers are unaffected', () => {
    const { bus, errors } = setup();
    const seen: string[] = [];
    bus.on('lesson.completed', () => {
      throw new Error('gamification is down');
    });
    bus.on('lesson.completed', () => void seen.push('still delivered'));

    expect(() => bus.emit('lesson.completed', completed)).not.toThrow();
    expect(seen).toEqual(['still delivered']);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('Handler for "lesson.completed" failed');
    expect(errors[0]).toContain('gamification is down');
  });

  it('isolates rejected async handlers and lets tests wait for them', async () => {
    const { bus, errors } = setup();
    const seen: string[] = [];
    bus.on('user.registered', async () => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      throw new Error('mail server unreachable');
    });
    bus.on('user.registered', async ({ userId }) => {
      await new Promise((resolve) => setTimeout(resolve, 10));
      seen.push(userId);
    });

    bus.emit('user.registered', { userId: 'u1' });
    expect(seen).toEqual([]);
    await bus.settled();

    expect(seen).toEqual(['u1']);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('mail server unreachable');
  });

  it('stops delivering after unsubscribe, and tolerates emits with no subscribers', () => {
    const { bus } = setup();
    let count = 0;
    const off = bus.on('streak.updated', () => void count++);
    bus.emit('streak.updated', { userId: 'u1', streak: 2 });
    off();
    bus.emit('streak.updated', { userId: 'u1', streak: 3 });
    bus.emit('badge.earned', { userId: 'u1', badgeId: 'b', badgeName: 'B' });
    expect(count).toBe(1);
  });

  it('supports handlers that emit further events (chains)', () => {
    const { bus } = setup();
    const order: string[] = [];
    bus.on('lesson.completed', ({ userId }) => {
      order.push('lesson.completed');
      bus.emit('xp.awarded', { userId, amount: 10, reason: 'lesson', newXp: 10, newLevel: 1, leveledUp: false });
      order.push('after emit');
    });
    bus.on('xp.awarded', () => void order.push('xp.awarded'));
    bus.emit('lesson.completed', completed);
    expect(order).toEqual(['lesson.completed', 'xp.awarded', 'after emit']);
  });

  it('lets modules talk to each other through ctx.bus without importing one another', async () => {
    const t = createTestApp({
      modules: [
        {
          name: 'awards',
          migrations: [{ id: 'awards-001-init', sql: 'CREATE TABLE awards_log (user_id TEXT NOT NULL, reason TEXT NOT NULL)' }],
          register(_app, ctx) {
            ctx.bus.on('user.registered', ({ userId }) => {
              ctx.db.run('INSERT INTO awards_log (user_id, reason) VALUES (?, ?)', userId, 'welcome');
            });
          },
        },
      ],
    });
    try {
      const member = await t.signUp();
      expect(t.ctx.db.all('SELECT user_id, reason FROM awards_log')).toEqual([{ user_id: member.id, reason: 'welcome' }]);
    } finally {
      await t.close();
    }
  });
});
