import type { Tier } from '@guild/shared';
import { type Ctx, type User, newId } from '../../core/index.ts';
import { type NotifyInput, createNotifier } from './notifications.ts';

/**
 * Demo data for a development database (`npm run seed`): a few conversations between the demo members, events
 * before and after today, and notifications so the bell is not empty. Everything is labelled as a demo and is
 * keyed, so running the seed again adds nothing.
 */

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const DEMO_NOTE = '_This is a demo event created by the seed command. The link does not lead to a real session._';

interface DemoEvent {
  key: string;
  title: string;
  description: string;
  /** start, relative to now */
  startsInMs: number;
  durationMs: number;
  host: string;
  minTier: Tier;
  capacity: number | null;
  attendees: string[];
}

const DEMO_EVENTS: DemoEvent[] = [
  {
    key: 'demo-offer-teardown',
    title: 'Demo event: Live offer teardown',
    description: [
      'Bring an offer you are working on and we will take three of them apart together.',
      '',
      '**What we will cover**',
      '',
      '- Who the offer is for, in one sentence',
      '- The weakest lever: price, proof, promise or risk',
      '- One change to test this week',
      '',
      DEMO_NOTE,
    ].join('\n'),
    // Inside the reminder window, so the members with a spot get a real "coming up" reminder from the server.
    startsInMs: 20 * HOUR,
    durationMs: 60 * MINUTE,
    host: 'maya_okafor',
    minTier: 'free',
    capacity: null,
    attendees: ['leo_brandt', 'priya_raman', 'sam_whitfield'],
  },
  {
    key: 'demo-welcome-sequence-clinic',
    title: 'Demo event: Welcome sequence clinic',
    description: [
      'A working session on the first five emails a new subscriber receives.',
      '',
      'Bring your current sequence, or an outline if you have not written one yet. We will rewrite subject lines live and map each email to one job.',
      '',
      DEMO_NOTE,
    ].join('\n'),
    startsInMs: 9 * DAY + 4 * HOUR,
    durationMs: 75 * MINUTE,
    host: 'maya_okafor',
    minTier: 'pro',
    capacity: 25,
    attendees: ['leo_brandt', 'priya_raman'],
  },
  {
    key: 'demo-pricing-roundtable',
    title: 'Demo event: Pricing roundtable',
    description: [
      'A small-group conversation about raising prices without losing the customers you want to keep.',
      '',
      'Seats are limited so everyone gets time on their own numbers.',
      '',
      DEMO_NOTE,
    ].join('\n'),
    startsInMs: 16 * DAY + 3 * HOUR,
    durationMs: 90 * MINUTE,
    host: 'demo_admin',
    minTier: 'elite',
    capacity: 12,
    attendees: ['maya_okafor'],
  },
  {
    key: 'demo-positioning-workshop',
    title: 'Demo event: Positioning workshop',
    description: ['We worked through a positioning statement for three member businesses.', '', DEMO_NOTE].join('\n'),
    startsInMs: -12 * DAY,
    durationMs: 90 * MINUTE,
    host: 'maya_okafor',
    minTier: 'free',
    capacity: null,
    attendees: ['leo_brandt', 'priya_raman', 'sam_whitfield', 'jo_castellano'],
  },
  {
    key: 'demo-community-kickoff',
    title: 'Demo event: Community kickoff call',
    description: ['An introduction to the library, the community spaces and the coach.', '', DEMO_NOTE].join('\n'),
    startsInMs: -30 * DAY,
    durationMs: 45 * MINUTE,
    host: 'demo_admin',
    minTier: 'free',
    capacity: null,
    attendees: ['maya_okafor', 'leo_brandt', 'priya_raman'],
  },
];

interface DemoConversation {
  /** group conversations only */
  key?: string;
  title?: string;
  members: string[];
  /** [who, how long ago, text]; the last message stays unread for everyone but its author */
  messages: [handle: string, agoMs: number, body: string][];
}

const DEMO_CONVERSATIONS: DemoConversation[] = [
  {
    members: ['maya_okafor', 'leo_brandt'],
    messages: [
      ['maya_okafor', 2 * DAY + 3 * HOUR, 'Hi Leo, I saw your post about subscribers leaving in month two. Do you know what they say when they cancel?'],
      ['leo_brandt', 2 * DAY + 2 * HOUR, 'Mostly "too much coffee piling up". A few say the price, but I think that is the polite version of the same thing.'],
      ['maya_okafor', 2 * DAY + HOUR, 'That is useful. It sounds like a pacing problem more than a pricing problem. Have you tried offering a skip-a-month button before the cancel page?'],
      ['leo_brandt', 5 * HOUR, 'Shipped it on Monday. Eleven people have skipped instead of cancelling so far. Thank you for the push.'],
      ['maya_okafor', 40 * MINUTE, 'That is a great start. Bring the numbers to the teardown session and we can look at the next lever.'],
    ],
  },
  {
    members: ['priya_raman', 'sam_whitfield'],
    messages: [
      ['priya_raman', 26 * HOUR, 'Hey Sam, happy to look at the founding member page before you open sign-ups. Send it over whenever it is ready.'],
      ['sam_whitfield', 3 * HOUR, 'That would be amazing. First draft is nearly done. I am stuck on the headline, so expect three versions.'],
    ],
  },
  {
    key: 'demo-study-group',
    title: 'Demo study group: offers',
    members: ['maya_okafor', 'leo_brandt', 'priya_raman', 'sam_whitfield'],
    messages: [
      ['maya_okafor', 4 * DAY, 'Welcome to the study group. The plan: one lesson from the offers track each week, then we each apply it to our own offer.'],
      ['priya_raman', 4 * DAY - HOUR, 'In. I will share before and after versions of a client sales page as we go.'],
      ['sam_whitfield', 3 * DAY, 'New to all of this, so I will mostly be asking questions. First one: how specific should the promise be for a gym that is not open yet?'],
      ['leo_brandt', 3 * DAY - 2 * HOUR, 'Specific enough that someone could tell you if you failed to deliver it. "Climb your first route in four weeks" beats "get fit".'],
      ['priya_raman', 90 * MINUTE, 'Reminder that we said we would each post one rewritten offer statement by Friday.'],
    ],
  },
];

export function seedMessaging(ctx: Ctx): void {
  const { db, users } = ctx;
  const member = (handle: string): User | null => users.getByHandle(handle);
  const now = Date.now();
  const iso = (ms: number): string => new Date(ms).toISOString();

  // --- events ------------------------------------------------------------------------------------------------
  for (const event of DEMO_EVENTS) {
    if (db.get('SELECT 1 AS hit FROM messaging_events WHERE seed_key = ?', event.key)) continue;
    const host = member(event.host);
    if (!host) continue;
    const id = newId();
    const createdAt = iso(Math.min(now, now + event.startsInMs) - 5 * DAY);
    db.transaction(() => {
      db.run(
        `INSERT INTO messaging_events (id, title, description, starts_at, ends_at, join_url, host_id, min_tier, capacity, status, created_by, created_at, updated_at, seed_key)
         VALUES (:id, :title, :description, :starts_at, :ends_at, :join_url, :host_id, :min_tier, :capacity, 'scheduled', :host_id, :created_at, :created_at, :seed_key)`,
        {
          id,
          title: event.title,
          description: event.description,
          starts_at: iso(now + event.startsInMs),
          ends_at: iso(now + event.startsInMs + event.durationMs),
          join_url: `https://example.com/demo/${event.key}`,
          host_id: host.id,
          min_tier: event.minTier,
          capacity: event.capacity,
          created_at: createdAt,
          seed_key: event.key,
        },
      );
      event.attendees.forEach((handle, index) => {
        const attendee = member(handle);
        if (!attendee) return;
        db.run(
          'INSERT OR IGNORE INTO messaging_event_rsvps (event_id, user_id, created_at) VALUES (?, ?, ?)',
          id,
          attendee.id,
          iso(Date.parse(createdAt) + (index + 1) * HOUR),
        );
      });
    });
  }

  // --- conversations -----------------------------------------------------------------------------------------
  for (const conversation of DEMO_CONVERSATIONS) {
    const people = conversation.members.map(member).filter((user): user is User => user !== null);
    if (people.length !== conversation.members.length) continue;
    const byHandle = new Map(people.map((user) => [user.handle, user]));
    const isGroup = conversation.key !== undefined;
    const directKey = isGroup ? null : people.map((user) => user.id).sort().join(':');
    const exists = isGroup
      ? db.get('SELECT 1 AS hit FROM messaging_conversations WHERE seed_key = ?', conversation.key)
      : db.get('SELECT 1 AS hit FROM messaging_conversations WHERE direct_key = ?', directKey);
    if (exists) continue;

    const first = conversation.messages[0];
    const starter = first ? byHandle.get(first[0]) : undefined;
    if (!first || !starter) continue;

    db.transaction(() => {
      const conversationId = newId();
      const createdAt = iso(now - first[1]);
      db.run(
        `INSERT INTO messaging_conversations (id, kind, title, direct_key, created_by, created_at, last_message_at, seed_key)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        conversationId,
        isGroup ? 'group' : 'direct',
        conversation.title ?? '',
        directKey,
        starter.id,
        createdAt,
        createdAt,
        conversation.key ?? null,
      );
      for (const user of people) {
        db.run('INSERT INTO messaging_participants (conversation_id, user_id, joined_at) VALUES (?, ?, ?)', conversationId, user.id, createdAt);
      }

      let previousId: string | null = null;
      let last: { id: string; at: string; senderId: string } | null = null;
      for (const [handle, agoMs, body] of conversation.messages) {
        const sender = byHandle.get(handle);
        if (!sender) continue;
        // Backdated ids keep the thread in order and make "newest first" pagination work on seeded history.
        const id = newId(now - agoMs);
        const at = iso(now - agoMs);
        db.run('INSERT INTO messaging_messages (id, conversation_id, sender_id, body, created_at) VALUES (?, ?, ?, ?, ?)', id, conversationId, sender.id, body, at);
        previousId = last?.id ?? null;
        last = { id, at, senderId: sender.id };
      }
      if (!last) return;
      db.run('UPDATE messaging_conversations SET last_message_id = ?, last_message_at = ? WHERE id = ?', last.id, last.at, conversationId);
      // Everyone has read up to the message before the last one; its author has read it all.
      db.run('UPDATE messaging_participants SET last_read_message_id = ? WHERE conversation_id = ?', previousId, conversationId);
      db.run('UPDATE messaging_participants SET last_read_message_id = ? WHERE conversation_id = ? AND user_id = ?', last.id, conversationId, last.senderId);
    });
  }

  // --- notifications -----------------------------------------------------------------------------------------
  const notifier = createNotifier(ctx);
  const once = (handle: string, key: string, input: Omit<NotifyInput, 'userId' | 'dedupeKey' | 'collapse'>, actorHandle?: string): void => {
    const recipient = member(handle);
    const actor = actorHandle ? member(actorHandle) : null;
    if (!recipient || (actorHandle && !actor)) return;
    notifier.notify({ ...input, userId: recipient.id, actorId: actor?.id ?? null, dedupeKey: `seed:${key}`, collapse: { mode: 'once', withinMs: null } });
  };

  for (const handle of ['demo_admin', 'maya_okafor', 'leo_brandt', 'priya_raman', 'sam_whitfield', 'jo_castellano']) {
    once(handle, 'welcome', {
      kind: 'announcement',
      data: {
        title: 'Welcome to the demo community',
        body: 'Everything you see here was created by the seed command so you can explore: demo members, demo conversations and demo events.',
      },
      link: '/events',
    });
  }
  once('leo_brandt', 'follow-priya', { kind: 'follow' }, 'priya_raman');
  once('leo_brandt', 'comment-maya', { kind: 'post_comment', link: '/community' }, 'maya_okafor');
  once('priya_raman', 'reaction-leo', { kind: 'post_reaction', link: '/community' }, 'leo_brandt');
  once('sam_whitfield', 'follow-maya', { kind: 'follow' }, 'maya_okafor');
  once('maya_okafor', 'mention-sam', { kind: 'comment_mention', link: '/community' }, 'sam_whitfield');
}
