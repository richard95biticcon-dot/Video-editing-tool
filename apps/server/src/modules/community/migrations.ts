import type { Tier } from '@guild/shared';
import type { SpaceIcon } from '@guild/shared/community';
import { type Migration, newId, nowIso } from '../../core/index.ts';

interface DefaultSpace {
  slug: string;
  name: string;
  description: string;
  icon: SpaceIcon;
  minTier: Tier;
}

/**
 * The spaces every new community starts with. This is configuration, not demo data: it is created once by a
 * migration, and admins can rename, re-describe or add spaces afterwards.
 */
export const DEFAULT_SPACES: readonly DefaultSpace[] = [
  {
    slug: 'introductions',
    name: 'Introductions',
    description: 'Say hello: who you are, what you sell and what you want to get better at.',
    icon: 'hand',
    minTier: 'free',
  },
  { slug: 'wins', name: 'Wins', description: 'Share results, large or small, and what produced them.', icon: 'trophy', minTier: 'free' },
  {
    slug: 'questions',
    name: 'Questions',
    description: 'Ask anything about marketing, or about a lesson you are working through.',
    icon: 'help',
    minTier: 'free',
  },
  {
    slug: 'feedback-teardowns',
    name: 'Feedback and Teardowns',
    description: 'Post your page, ad, email or offer for an honest critique, and give one in return.',
    icon: 'search-check',
    minTier: 'free',
  },
  {
    slug: 'offers-pricing',
    name: 'Offers and Pricing',
    description: 'What you sell, what you charge and how you package it.',
    icon: 'tag',
    minTier: 'free',
  },
  {
    slug: 'lead-generation',
    name: 'Lead Generation',
    description: 'Lead magnets, outreach, funnels and everything else that fills the pipeline.',
    icon: 'magnet',
    minTier: 'free',
  },
  {
    slug: 'copy-creative',
    name: 'Copy and Creative',
    description: 'Headlines, hooks, pages, emails and the creative that carries them.',
    icon: 'pen',
    minTier: 'free',
  },
  { slug: 'paid-ads', name: 'Paid Ads', description: 'Campaigns, creative testing, tracking and budgets on every ad platform.', icon: 'megaphone', minTier: 'free' },
  {
    slug: 'content-social',
    name: 'Content and Social',
    description: 'Organic content, newsletters, video and building an audience.',
    icon: 'share',
    minTier: 'free',
  },
  { slug: 'sales', name: 'Sales', description: 'Calls, proposals, objections, follow-up and closing.', icon: 'handshake', minTier: 'free' },
  {
    slug: 'careers-freelancing',
    name: 'Careers and Freelancing',
    description: 'Finding clients and roles, pricing your work and growing as a marketer.',
    icon: 'briefcase',
    minTier: 'free',
  },
  {
    slug: 'pro-lounge',
    name: 'Pro Lounge',
    description: 'Deeper breakdowns and working sessions for Pro members.',
    icon: 'gem',
    minTier: 'pro',
  },
  {
    slug: 'elite-roundtable',
    name: 'Elite Roundtable',
    description: 'A small room for Elite members: real numbers on the table and candid feedback from each other.',
    icon: 'crown',
    minTier: 'elite',
  },
];

export const migrations: Migration[] = [
  {
    id: 'community-001-init',
    sql: `
      CREATE TABLE community_spaces (
        id          TEXT PRIMARY KEY,
        slug        TEXT NOT NULL UNIQUE,
        name        TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        icon        TEXT NOT NULL DEFAULT 'messages',
        min_tier    TEXT NOT NULL DEFAULT 'free' CHECK (min_tier IN ('free', 'pro', 'elite')),
        position    INTEGER NOT NULL DEFAULT 0,
        created_at  TEXT NOT NULL
      );

      CREATE TABLE community_posts (
        id               TEXT PRIMARY KEY,
        space_id         TEXT NOT NULL REFERENCES community_spaces (id) ON DELETE CASCADE,
        user_id          TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        title            TEXT NOT NULL,
        body             TEXT NOT NULL,
        excerpt          TEXT NOT NULL DEFAULT '',
        kind             TEXT NOT NULL DEFAULT 'discussion' CHECK (kind IN ('discussion', 'question', 'win', 'teardown')),
        lesson_id        TEXT,
        pinned           INTEGER NOT NULL DEFAULT 0,
        locked           INTEGER NOT NULL DEFAULT 0,
        edited_at        TEXT,
        comment_count    INTEGER NOT NULL DEFAULT 0,
        reaction_count   INTEGER NOT NULL DEFAULT 0,
        score            INTEGER NOT NULL DEFAULT 0,
        mentions         TEXT NOT NULL DEFAULT '[]',
        last_activity_at TEXT NOT NULL,
        created_at       TEXT NOT NULL
      );
      CREATE INDEX community_posts_by_space ON community_posts (space_id, pinned, id);
      CREATE INDEX community_posts_by_user ON community_posts (user_id, id);
      CREATE INDEX community_posts_by_lesson ON community_posts (lesson_id, id) WHERE lesson_id IS NOT NULL;
      CREATE INDEX community_posts_by_score ON community_posts (score, id);

      CREATE TABLE community_comments (
        id             TEXT PRIMARY KEY,
        post_id        TEXT NOT NULL REFERENCES community_posts (id) ON DELETE CASCADE,
        user_id        TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        parent_id      TEXT REFERENCES community_comments (id) ON DELETE CASCADE,
        body           TEXT NOT NULL,
        mentions       TEXT NOT NULL DEFAULT '[]',
        edited_at      TEXT,
        deleted_at     TEXT,
        created_at     TEXT NOT NULL
      );
      CREATE INDEX community_comments_by_post ON community_comments (post_id, parent_id, id);
      CREATE INDEX community_comments_by_parent ON community_comments (parent_id, id) WHERE parent_id IS NOT NULL;
      CREATE INDEX community_comments_by_user ON community_comments (user_id, id);

      CREATE TABLE community_reactions (
        target_type TEXT NOT NULL CHECK (target_type IN ('post', 'comment')),
        target_id   TEXT NOT NULL,
        user_id     TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        reaction    TEXT NOT NULL,
        post_id     TEXT NOT NULL REFERENCES community_posts (id) ON DELETE CASCADE,
        created_at  TEXT NOT NULL,
        PRIMARY KEY (target_type, target_id, user_id, reaction)
      ) WITHOUT ROWID;
      CREATE INDEX community_reactions_by_post ON community_reactions (post_id);
      CREATE INDEX community_reactions_by_user ON community_reactions (user_id);

      CREATE TABLE community_follows (
        id          TEXT NOT NULL UNIQUE,
        follower_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        followee_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        created_at  TEXT NOT NULL,
        PRIMARY KEY (follower_id, followee_id),
        CHECK (follower_id <> followee_id)
      );
      CREATE INDEX community_follows_by_followee ON community_follows (followee_id, id);

      -- "This already happened once": a member who removes and re-adds a reaction, or unfollows and follows
      -- again, must not notify the other member (or earn anything) a second time. Rows are kept on purpose.
      CREATE TABLE community_emitted (
        kind       TEXT NOT NULL,
        actor_id   TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
        target_id  TEXT NOT NULL,
        created_at TEXT NOT NULL,
        PRIMARY KEY (kind, actor_id, target_id)
      ) WITHOUT ROWID;

      CREATE VIRTUAL TABLE community_posts_fts USING fts5 (
        post_id UNINDEXED,
        title,
        body,
        tokenize = 'unicode61 remove_diacritics 2'
      );
    `,
  },
  {
    id: 'community-002-default-spaces',
    up(db) {
      const now = nowIso();
      DEFAULT_SPACES.forEach((space, index) => {
        db.run(
          `INSERT OR IGNORE INTO community_spaces (id, slug, name, description, icon, min_tier, position, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          newId(),
          space.slug,
          space.name,
          space.description,
          space.icon,
          space.minTier,
          (index + 1) * 10,
          now,
        );
      });
    },
  },
  {
    // Counters instead of counting on read, and the bookkeeping that keeps them honest when a member is suspended:
    // what a member who is not active wrote is hidden, so it is counted out of space post counts and post scores.
    id: 'community-003-stored-counts',
    sql: `
      ALTER TABLE community_spaces ADD COLUMN post_count INTEGER NOT NULL DEFAULT 0;
      UPDATE community_spaces SET post_count = (
        SELECT COUNT(*) FROM community_posts p JOIN users u ON u.id = p.user_id
         WHERE p.space_id = community_spaces.id AND u.status = 'active'
      );

      -- The members whose writing is currently counted out.
      CREATE TABLE community_hidden_members (
        user_id TEXT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE
      ) WITHOUT ROWID;
      INSERT INTO community_hidden_members (user_id) SELECT id FROM users WHERE status <> 'active';
      UPDATE community_posts SET score = (
          (SELECT COUNT(*) FROM community_reactions r JOIN users u ON u.id = r.user_id
            WHERE r.target_type = 'post' AND r.target_id = community_posts.id AND u.status = 'active')
          + 2 * (SELECT COUNT(*) FROM community_comments c JOIN users u ON u.id = c.user_id
                  WHERE c.post_id = community_posts.id AND c.deleted_at IS NULL AND u.status = 'active'))
       WHERE id IN (SELECT c.post_id FROM community_comments c JOIN community_hidden_members h ON h.user_id = c.user_id
                     UNION
                    SELECT r.target_id FROM community_reactions r JOIN community_hidden_members h ON h.user_id = r.user_id
                     WHERE r.target_type = 'post');

      -- Counts the comments of a post that are still there, by author, without reading the comments themselves.
      CREATE INDEX community_comments_live_by_post ON community_comments (post_id, user_id) WHERE deleted_at IS NULL;
    `,
  },
  {
    // The Elite space was seeded with a description that promised "priority feedback", a service the plans do
    // not include. Installations that still carry that wording get the corrected one; a description the
    // operator has rewritten is left alone.
    id: 'community-004-roundtable-description',
    up(db) {
      db.run(
        'UPDATE community_spaces SET description = ? WHERE slug = ? AND description = ?',
        'A small room for Elite members: real numbers on the table and candid feedback from each other.',
        'elite-roundtable',
        'A small room for Elite members: numbers on the table and priority feedback.',
      );
    },
  },
];
