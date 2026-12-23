import type { PostKind, Reaction } from '@guild/shared/community';
import { extractMentions } from '@guild/shared/community';
import { type Ctx, newId } from '../../core/index.ts';
import { excerptOf, placeholders } from './text.ts';

/**
 * Demo content for `npm run seed`: conversations between the demo members, so a fresh development install
 * shows what a living community looks like. Every author is a demo account (their bios say so) and the pinned
 * welcome post says the same. Nothing here runs in production, and running it twice adds nothing.
 */

const DEMO_EMAIL_DOMAIN = '@demo.example.com';
const HOUR_MS = 60 * 60 * 1000;

interface SeedReply {
  by: string;
  body: string;
}

interface SeedComment extends SeedReply {
  replies?: SeedReply[];
}

interface SeedPost {
  space: string;
  by: string;
  kind: PostKind;
  title: string;
  body: string;
  hoursAgo: number;
  pinned?: boolean;
  /** attach the post to the first lesson of the library, when there is one */
  aboutFirstLesson?: boolean;
  comments?: SeedComment[];
  reactions?: [handle: string, reaction: Reaction][];
}

const POSTS: SeedPost[] = [
  {
    space: 'introductions',
    by: 'demo_admin',
    kind: 'discussion',
    title: 'Welcome to the demo community: start here',
    hoursAgo: 240,
    pinned: true,
    body: [
      'Everything you see in these spaces was created by the seed command so you can explore how the community works. The authors are demo accounts, and the businesses and numbers they mention are made up.',
      '',
      'A good first post covers three things:',
      '',
      '1. **Who you are** and what you sell',
      '2. **Who you sell it to**',
      '3. **The one thing** you want to get better at this quarter',
      '',
      'Reply to someone else while you are here. That is how this place gets useful.',
    ].join('\n'),
    reactions: [
      ['maya_okafor', 'like'],
      ['leo_brandt', 'like'],
      ['priya_raman', 'celebrate'],
    ],
  },
  {
    space: 'introductions',
    by: 'sam_whitfield',
    kind: 'discussion',
    title: 'Hi from a climbing gym that does not exist yet',
    hoursAgo: 190,
    body: [
      'I am opening a neighborhood climbing gym in the spring. No marketing background at all.',
      '',
      '- **What I sell:** a four-week intro course that rolls into a membership',
      '- **Who to:** beginners who live a short drive away',
      '- **What I want to get better at:** filling the founding member list before the doors open',
      '',
      'Working through the offers track first. Happy to trade notes with anyone running a local business.',
    ].join('\n'),
    comments: [
      {
        by: 'maya_okafor',
        body: 'Welcome, Sam. A founding member list is a great constraint: a fixed number of spots and a real deadline. Post the offer in Feedback and Teardowns when you have a draft.',
        replies: [{ by: 'sam_whitfield', body: 'Will do. Draft is half a page of notes right now.' }],
      },
      { by: 'leo_brandt', body: 'Local and beginner-friendly is a strong combination. Welcome.' },
    ],
    reactions: [
      ['maya_okafor', 'love'],
      ['leo_brandt', 'like'],
      ['priya_raman', 'like'],
      ['demo_admin', 'celebrate'],
    ],
  },
  {
    space: 'wins',
    by: 'leo_brandt',
    kind: 'win',
    title: 'Month-three churn is down after one change to the welcome sequence',
    hoursAgo: 150,
    body: [
      'Small win from the coffee subscription. I moved the "how to dial in your grind" email from day 9 to day 1, right after the first bag ships.',
      '',
      'The theory: people were cancelling because the first cup was disappointing, and that is a brewing problem, not a bean problem.',
      '',
      'Early cohorts look clearly better at the three-month mark. I will share real numbers once I have two more months of data and can trust them.',
    ].join('\n'),
    comments: [
      {
        by: 'priya_raman',
        body: 'This is the best kind of fix: you changed when they hear it, not what you say. Did you touch the subject line?',
        replies: [
          { by: 'leo_brandt', body: 'Yes. It went from "Brewing tips" to "Before you brew bag one". @priya_raman I would love your eyes on the rest of the sequence.' },
          { by: 'priya_raman', body: 'Send it over.' },
        ],
      },
      { by: 'maya_okafor', body: 'Good instinct to wait for more data before quoting a number.' },
    ],
    reactions: [
      ['priya_raman', 'celebrate'],
      ['maya_okafor', 'celebrate'],
      ['sam_whitfield', 'insightful'],
      ['demo_admin', 'like'],
    ],
  },
  {
    space: 'questions',
    by: 'sam_whitfield',
    kind: 'question',
    title: 'How specific should an offer statement be for a local business?',
    hoursAgo: 120,
    aboutFirstLesson: true,
    body: [
      'I wrote two versions of my offer statement and cannot decide which is better.',
      '',
      '> **A:** Learn to climb in four weeks.',
      '>',
      '> **B:** Go from never having climbed to finishing your first full route in four weeks, with a coach on every session.',
      '',
      'B is more specific but it is long. Does length matter on a sign-up page?',
    ].join('\n'),
    comments: [
      {
        by: 'priya_raman',
        body: 'B, without question. Length is rarely the problem; vagueness is. A tells me the category, B tells me what my fourth week looks like.',
      },
      {
        by: 'maya_okafor',
        body: 'Agree with Priya. One test: could a competitor paste it onto their page unchanged? They could with A.',
        replies: [{ by: 'sam_whitfield', body: 'That test is going on a sticky note. Thank you both.' }],
      },
    ],
    reactions: [
      ['priya_raman', 'like'],
      ['leo_brandt', 'insightful'],
    ],
  },
  {
    space: 'feedback-teardowns',
    by: 'priya_raman',
    kind: 'teardown',
    title: 'Teardown request: the first screen of a supplement sales page',
    hoursAgo: 96,
    body: [
      'Rewriting a sales page for a sleep supplement. Here is the opening as the client has it:',
      '',
      '```',
      'Headline: The Natural Sleep Solution',
      'Subhead: Premium ingredients for better rest',
      'Button: Shop now',
      '```',
      '',
      'My rewrite direction: lead with the moment the reader recognizes (awake at 3am, doing the math on how many hours are left) and hold the product back until the second screen.',
      '',
      'What would you cut or change first?',
    ].join('\n'),
    comments: [
      {
        by: 'maya_okafor',
        body: 'The original could describe any of fifty products. Your direction is right. I would keep one concrete product cue on screen one, so nobody wonders what is being sold.',
        replies: [{ by: 'priya_raman', body: 'Fair. A small product shot next to the button would do that without stealing the headline.' }],
      },
      { by: 'leo_brandt', body: '"Shop now" for a single product always reads odd to me. "Try it for 30 nights" says what happens next.' },
    ],
    reactions: [
      ['maya_okafor', 'insightful'],
      ['leo_brandt', 'like'],
      ['sam_whitfield', 'like'],
    ],
  },
  {
    space: 'offers-pricing',
    by: 'maya_okafor',
    kind: 'discussion',
    title: 'Productizing a service: fixed scope or fixed outcome?',
    hoursAgo: 80,
    body: [
      'I am turning my 90-day positioning sprint into something that does not depend on my calendar. Two ways to package it:',
      '',
      '| | Fixed scope | Fixed outcome |',
      '| --- | --- | --- |',
      '| Promise | 12 sessions, 4 deliverables | A positioning the sales team actually uses |',
      '| Risk sits with | The client | Me |',
      '| Price | Lower | Higher |',
      '',
      'Leaning toward the outcome version with a clear definition of "done". Curious how others have handled this.',
    ].join('\n'),
    comments: [
      {
        by: 'priya_raman',
        body: 'Outcome, with the scope written down as what you will do to get there. Buyers pay for the first and check the second.',
      },
      { by: 'leo_brandt', body: 'From the buying side: I would pay more for the version where the risk is yours, as long as "done" is something I can verify.' },
    ],
    reactions: [
      ['priya_raman', 'insightful'],
      ['leo_brandt', 'insightful'],
      ['demo_admin', 'like'],
    ],
  },
  {
    space: 'lead-generation',
    by: 'sam_whitfield',
    kind: 'question',
    title: 'Is a waitlist a lead magnet, or do I need something more?',
    hoursAgo: 60,
    body: 'I have a plain "join the waitlist" form for the gym. A few people sign up every week. Should I be offering something in exchange, or is early access enough?',
    comments: [
      {
        by: 'maya_okafor',
        body: 'Early access is enough if it is real: a number of spots, a date, and a price that goes away. "Join the waitlist" with none of those is just a newsletter form.',
      },
      { by: 'leo_brandt', body: 'I would add one question to the form: "What has stopped you from trying climbing so far?" The answers will write your page for you.' },
    ],
    reactions: [['maya_okafor', 'like']],
  },
  {
    space: 'copy-creative',
    by: 'priya_raman',
    kind: 'discussion',
    title: 'A headline exercise that takes ten minutes',
    hoursAgo: 44,
    body: [
      'Before I write a single line of body copy, I write the headline twenty times. Not twenty good ones. Twenty.',
      '',
      'The first five are what everyone in the category would write. Somewhere around twelve the obvious ideas run out and the interesting ones begin.',
      '',
      'Try it on something you are working on this week and post your number fourteen below.',
    ].join('\n'),
    comments: [
      { by: 'sam_whitfield', body: 'Number fourteen for the gym: "The first wall is four meters. The second one is in your head."' },
      { by: 'leo_brandt', body: 'Mine: "Coffee roasted this week, not this quarter."', replies: [{ by: 'priya_raman', body: 'That one earns a test.' }] },
    ],
    reactions: [
      ['sam_whitfield', 'love'],
      ['leo_brandt', 'like'],
      ['maya_okafor', 'like'],
    ],
  },
  {
    space: 'paid-ads',
    by: 'leo_brandt',
    kind: 'question',
    title: 'When do you stop testing creative and start scaling?',
    hoursAgo: 30,
    body: 'I have three ad concepts running on a small daily budget. One is clearly ahead after a week. Is a week enough, or am I about to scale a fluke?',
    comments: [
      {
        by: 'maya_okafor',
        body: 'Judge by the number of purchases behind each concept, not the number of days. If the leader has only a handful of conversions, it is still a coin flip.',
      },
    ],
    reactions: [['sam_whitfield', 'insightful']],
  },
  {
    space: 'content-social',
    by: 'maya_okafor',
    kind: 'discussion',
    title: 'One customer interview, five pieces of content',
    hoursAgo: 20,
    body: [
      'A routine that has worked well for me:',
      '',
      '- [x] Record a 30-minute customer interview (with permission)',
      '- [x] Pull the three sentences where they describe the problem in their own words',
      '- [ ] Turn each sentence into a post',
      '- [ ] Turn the whole story into a newsletter issue',
      '- [ ] Use the best line as an ad hook',
      '',
      'The customer does the hard part: finding the words.',
    ].join('\n'),
    reactions: [
      ['priya_raman', 'insightful'],
      ['leo_brandt', 'like'],
    ],
  },
  {
    space: 'pro-lounge',
    by: 'leo_brandt',
    kind: 'discussion',
    title: 'Working session: retention emails, live next week',
    hoursAgo: 12,
    body: 'I am going to rebuild my month-two retention emails in the open and post each draft here. If you run a subscription, bring yours and we will compare notes.',
    comments: [{ by: 'priya_raman', body: 'In. I will bring a win-back sequence that needs help.' }],
    reactions: [
      ['priya_raman', 'celebrate'],
      ['maya_okafor', 'like'],
    ],
  },
  {
    space: 'elite-roundtable',
    by: 'maya_okafor',
    kind: 'discussion',
    title: 'Roundtable topic: what did you stop doing this quarter?',
    hoursAgo: 6,
    body: 'Everyone shares what they added. I am more interested in what you cut, and what happened to revenue after you cut it.',
    reactions: [['demo_admin', 'like']],
  },
];

const FOLLOWS: [follower: string, followee: string][] = [
  ['sam_whitfield', 'maya_okafor'],
  ['sam_whitfield', 'priya_raman'],
  ['leo_brandt', 'priya_raman'],
  ['leo_brandt', 'maya_okafor'],
  ['priya_raman', 'maya_okafor'],
  ['priya_raman', 'leo_brandt'],
  ['maya_okafor', 'priya_raman'],
  ['maya_okafor', 'sam_whitfield'],
  ['demo_admin', 'maya_okafor'],
];

export function seedCommunity(ctx: Ctx): void {
  const { db } = ctx;
  const members = new Map(
    db
      .all<{ id: string; handle: string }>("SELECT id, handle FROM users WHERE email LIKE ? AND status = 'active'", `%${DEMO_EMAIL_DOMAIN}`)
      .map((row) => [row.handle, row.id]),
  );
  if (members.size === 0) return;

  const memberIds = [...members.values()];
  const already = db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM community_posts WHERE user_id IN (${placeholders(memberIds.length)})`, ...memberIds)?.n ?? 0;
  if (already > 0) return;

  const spaces = new Map(db.all<{ id: string; slug: string }>('SELECT id, slug FROM community_spaces').map((row) => [row.slug, row.id]));
  const firstLesson = ctx.content.lessons[0];
  const now = Date.now();
  const mentionsOf = (body: string): string => JSON.stringify(extractMentions(body).filter((handle) => members.has(handle)));

  db.transaction(() => {
    for (const post of POSTS) {
      const authorId = members.get(post.by);
      const spaceId = spaces.get(post.space);
      if (!authorId || !spaceId) continue;

      const postedAt = now - post.hoursAgo * HOUR_MS;
      const postId = newId(postedAt);
      const comments = post.comments ?? [];
      // Comments arrive at an even pace between the post and now, at most three hours apart.
      const step = Math.min(3 * HOUR_MS, (post.hoursAgo * HOUR_MS) / (comments.reduce((n, comment) => n + 1 + (comment.replies?.length ?? 0), 0) + 1));
      let clock = postedAt;
      let commentCount = 0;
      const inserts: (() => void)[] = [];

      const addComment = (comment: SeedReply, parentId: string | null): string | null => {
        const commenterId = members.get(comment.by);
        if (!commenterId) return null;
        clock += step;
        const at = clock;
        const id = newId(at);
        commentCount += 1;
        inserts.push(() =>
          db.run(
            'INSERT INTO community_comments (id, post_id, user_id, parent_id, body, mentions, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
            id,
            postId,
            commenterId,
            parentId,
            comment.body,
            mentionsOf(comment.body),
            new Date(at).toISOString(),
          ),
        );
        return id;
      };
      for (const comment of comments) {
        const id = addComment(comment, null);
        if (id) for (const reply of comment.replies ?? []) addComment(reply, id);
      }

      const reactions = (post.reactions ?? []).filter(([handle]) => members.has(handle));
      db.run(
        `INSERT INTO community_posts (id, space_id, user_id, title, body, excerpt, kind, lesson_id, pinned, comment_count, reaction_count, score,
                                      mentions, last_activity_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        postId,
        spaceId,
        authorId,
        post.title,
        post.body,
        excerptOf(post.body),
        post.kind,
        post.aboutFirstLesson && firstLesson ? firstLesson.id : null,
        post.pinned === true,
        commentCount,
        reactions.length,
        reactions.length + 2 * commentCount,
        mentionsOf(post.body),
        new Date(clock).toISOString(),
        new Date(postedAt).toISOString(),
      );
      db.run('INSERT INTO community_posts_fts (post_id, title, body) VALUES (?, ?, ?)', postId, post.title, post.body);
      db.run('UPDATE community_spaces SET post_count = post_count + 1 WHERE id = ?', spaceId);
      for (const insert of inserts) insert();
      reactions.forEach(([handle, reaction], index) => {
        db.run(
          `INSERT OR IGNORE INTO community_reactions (target_type, target_id, user_id, reaction, post_id, created_at) VALUES ('post', ?, ?, ?, ?, ?)`,
          postId,
          members.get(handle),
          reaction,
          postId,
          new Date(Math.min(now, postedAt + (index + 1) * HOUR_MS)).toISOString(),
        );
      });
    }

    FOLLOWS.forEach(([follower, followee], index) => {
      const followerId = members.get(follower);
      const followeeId = members.get(followee);
      if (!followerId || !followeeId) return;
      const at = now - (FOLLOWS.length - index) * 6 * HOUR_MS;
      db.run(
        'INSERT OR IGNORE INTO community_follows (id, follower_id, followee_id, created_at) VALUES (?, ?, ?, ?)',
        newId(at),
        followerId,
        followeeId,
        new Date(at).toISOString(),
      );
    });
  });
}
