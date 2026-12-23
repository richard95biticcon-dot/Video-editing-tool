import type { UnreadCounts } from '@guild/shared/messaging';
import { authUser, defineModule, nowIso, ok, requireAuth } from '../../core/index.ts';
import { registerConversations, unreadConversationCount } from './conversations.ts';
import { registerEvents, sendEventReminders } from './events.ts';
import { countOf } from './members.ts';
import { migrations } from './migrations.ts';
import { createNotifier, registerNotifications } from './notifications.ts';
import { seedMessaging } from './seed.ts';

/** How often due event reminders are sent. */
const SWEEP_MS = 60_000;
/** How often old notifications are cleared: retention is counted in months, so once an hour is plenty. */
const PRUNE_MS = 60 * 60_000;

/**
 * Messaging: direct messages, notifications and community events.
 *
 * Other modules never call it. They emit domain events (a comment, a reaction, a badge...) and this module turns
 * them into notifications; it emits `message.sent` and `event.rsvp` in return.
 */
export default defineModule({
  name: 'messaging',
  migrations,

  register(app, ctx) {
    const { db } = ctx;
    const log = ctx.log.child('messaging');
    const notifier = createNotifier(ctx);

    registerConversations(app, ctx);
    registerNotifications(app, ctx, notifier);
    registerEvents(app, ctx, notifier);

    // One request feeds both badges (messages and the bell).
    app.get('/api/messaging/unread', requireAuth, (c) => {
      const me = authUser(c);
      const body: UnreadCounts = { conversations: unreadConversationCount(ctx, me.id), notifications: notifier.unreadCount(me.id) };
      return ok(c, body);
    });

    // The first sweep also prunes, so a server that never runs for a whole hour (the desktop app) still cleans up.
    let pruneDueAt = 0;
    const sweep = setInterval(() => {
      try {
        const reminders = sendEventReminders(ctx, notifier);
        let pruned = 0;
        if (Date.now() >= pruneDueAt) {
          pruneDueAt = Date.now() + PRUNE_MS;
          pruned = notifier.prune();
        }
        if (reminders > 0 || pruned > 0) log.debug('sweep', { reminders, pruned });
      } catch (err) {
        log.error('The reminder sweep failed', { error: err });
      }
    }, SWEEP_MS);
    sweep.unref();
    ctx.onClose(() => clearInterval(sweep));

    ctx.stats.register('messaging', () => ({
      conversations: countOf(db, 'SELECT COUNT(*) AS n FROM messaging_conversations'),
      messages: countOf(db, 'SELECT COUNT(*) AS n FROM messaging_messages WHERE deleted_at IS NULL'),
      unreadNotifications: countOf(db, 'SELECT COUNT(*) AS n FROM messaging_notifications WHERE read_at IS NULL'),
      upcomingEvents: countOf(db, "SELECT COUNT(*) AS n FROM messaging_events WHERE status = 'scheduled' AND ends_at > ?", nowIso()),
      rsvps: countOf(db, 'SELECT COUNT(*) AS n FROM messaging_event_rsvps'),
    }));
  },

  seed: seedMessaging,
});
