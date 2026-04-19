require("dotenv").config();

const crypto = require("crypto");
const { initDatabase, getPool, closeDatabase } = require("./connection");
const { runMigrations } = require("./migrations");

const hashPassword = (value) =>
  crypto.createHash("sha256").update(value).digest("hex");

const users = [
  {
    username: "demo_owner",
    password: hashPassword("demo123"),
    email: "demo_owner@example.local",
    avatar: "https://ui-avatars.com/api/?name=demo_owner&background=111827&color=ffffff",
    displayName: "Demo Owner",
    status: "online",
    isGuest: false,
  },
  {
    username: "demo_alice",
    password: hashPassword("demo123"),
    email: "demo_alice@example.local",
    avatar: "https://ui-avatars.com/api/?name=demo_alice&background=1d4ed8&color=ffffff",
    displayName: "Demo Alice",
    status: "away",
    isGuest: false,
  },
  {
    username: "demo_bob",
    password: hashPassword("demo123"),
    email: "demo_bob@example.local",
    avatar: "https://ui-avatars.com/api/?name=demo_bob&background=047857&color=ffffff",
    displayName: "Demo Bob",
    status: "offline",
    isGuest: false,
  },
];

const rooms = [
  {
    name: "database-lab",
    slug: "database-lab",
    description: "Phong demo cho mon Co so du lieu",
    creator: "demo_owner",
    isPrivate: false,
    password: null,
  },
  {
    name: "replication-demo",
    slug: "replication-demo",
    description: "Phong demo replication/failover",
    creator: "demo_owner",
    isPrivate: false,
    password: null,
  },
];

const memberships = [
  { room: "database-lab", user: "demo_owner", role: "owner" },
  { room: "database-lab", user: "demo_alice", role: "member" },
  { room: "database-lab", user: "demo_bob", role: "member" },
  { room: "replication-demo", user: "demo_owner", role: "owner" },
  { room: "replication-demo", user: "demo_alice", role: "member" },
];

const messages = [
  {
    seedKey: "seed-msg-001",
    room: "database-lab",
    user: "demo_owner",
    text: "Chao mung den voi phong thuc hanh Co so du lieu.",
    minutesAgo: 20,
  },
  {
    seedKey: "seed-msg-002",
    room: "database-lab",
    user: "demo_alice",
    text: "Schema nay da tach users, rooms, room_members va messages thanh cac bang rieng.",
    minutesAgo: 16,
  },
  {
    seedKey: "seed-msg-003",
    room: "database-lab",
    user: "demo_bob",
    text: "Phan replication dang duoc demo bang CloudNativePG voi 1 primary va 2 standby.",
    minutesAgo: 12,
  },
  {
    seedKey: "seed-msg-004",
    room: "replication-demo",
    user: "demo_owner",
    text: "Neu xoa primary pod, standby se duoc promote va ung dung van ket noi lai duoc.",
    minutesAgo: 8,
  },
];

const reactions = [
  {
    messageSeedKey: "seed-msg-003",
    user: "demo_alice",
    emoji: "👍",
  },
  {
    messageSeedKey: "seed-msg-004",
    user: "demo_bob",
    emoji: "🔥",
  },
];

const upsertUsers = async (client) => {
  for (const user of users) {
    await client.query(
      `INSERT INTO users (
         username, password, email, avatar, display_name, status, is_guest, created_at, updated_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, NOW(), NOW())
       ON CONFLICT (username) DO UPDATE SET
         password = EXCLUDED.password,
         email = EXCLUDED.email,
         avatar = EXCLUDED.avatar,
         display_name = EXCLUDED.display_name,
         status = EXCLUDED.status,
         is_guest = EXCLUDED.is_guest,
         updated_at = NOW()`,
      [
        user.username,
        user.password,
        user.email,
        user.avatar,
        user.displayName,
        user.status,
        user.isGuest,
      ]
    );
  }
};

const upsertRooms = async (client) => {
  for (const room of rooms) {
    await client.query(
      `INSERT INTO rooms (
         name, slug, description, creator, is_private, password, member_count, created_at, updated_at
       ) VALUES ($1, $2, $3, $4, $5, $6, 0, NOW(), NOW())
       ON CONFLICT (name) DO UPDATE SET
         slug = EXCLUDED.slug,
         description = EXCLUDED.description,
         creator = EXCLUDED.creator,
         is_private = EXCLUDED.is_private,
         password = EXCLUDED.password,
         updated_at = NOW()`,
      [
        room.name,
        room.slug,
        room.description,
        room.creator,
        room.isPrivate,
        room.password,
      ]
    );
  }
};

const buildLookupMap = async (client, table, keyColumn) => {
  const result = await client.query(`SELECT id, ${keyColumn} FROM ${table}`);
  return new Map(result.rows.map((row) => [row[keyColumn], row.id]));
};

const upsertMemberships = async (client, userIds, roomIds) => {
  for (const membership of memberships) {
    await client.query(
      `INSERT INTO room_members (
         room_id, user_id, role, nickname, notifications, joined_at
       ) VALUES ($1, $2, $3, $4, 'all', NOW())
       ON CONFLICT (room_id, user_id) DO UPDATE SET
         role = EXCLUDED.role,
         nickname = EXCLUDED.nickname`,
      [
        roomIds.get(membership.room),
        userIds.get(membership.user),
        membership.role,
        membership.user,
      ]
    );
  }

  await client.query(`
    UPDATE rooms AS r
    SET member_count = COALESCE(m.member_count, 0),
        updated_at = NOW()
    FROM (
      SELECT room_id, COUNT(*) AS member_count
      FROM room_members
      GROUP BY room_id
    ) AS m
    WHERE r.id = m.room_id
  `);
};

const upsertMessages = async (client, userIds, roomIds) => {
  for (const message of messages) {
    const metadata = JSON.stringify({ seed_key: message.seedKey, seeded: true });
    await client.query(
      `INSERT INTO messages (
         room_id, user_id, room_name, username, text, type, metadata, timestamp, created_at
       )
       SELECT $1, $2, $3, $4, $5, 'text', $6::jsonb,
              NOW() - ($7 * INTERVAL '1 minute'),
              NOW() - ($7 * INTERVAL '1 minute')
       WHERE NOT EXISTS (
         SELECT 1
         FROM messages
         WHERE metadata ->> 'seed_key' = $8
       )`,
      [
        roomIds.get(message.room),
        userIds.get(message.user),
        message.room,
        message.user,
        message.text,
        metadata,
        message.minutesAgo,
        message.seedKey,
      ]
    );
  }
};

const upsertReactions = async (client, userIds) => {
  for (const reaction of reactions) {
    const messageResult = await client.query(
      `SELECT id
       FROM messages
       WHERE metadata ->> 'seed_key' = $1`,
      [reaction.messageSeedKey]
    );

    const messageId = messageResult.rows[0]?.id;
    if (!messageId) {
      continue;
    }

    await client.query(
      `INSERT INTO message_reactions (
         message_id, user_id, emoji, username, created_at
       ) VALUES ($1, $2, $3, $4, NOW())
       ON CONFLICT (message_id, user_id, emoji) DO NOTHING`,
      [messageId, userIds.get(reaction.user), reaction.emoji, reaction.user]
    );
  }
};

const seedDatabase = async () => {
  initDatabase();
  await runMigrations();

  const pool = getPool();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    await upsertUsers(client);
    await upsertRooms(client);

    const userIds = await buildLookupMap(client, "users", "username");
    const roomIds = await buildLookupMap(client, "rooms", "name");

    await upsertMemberships(client, userIds, roomIds);
    await upsertMessages(client, userIds, roomIds);
    await upsertReactions(client, userIds);

    await client.query("COMMIT");
    console.log("Seed script completed successfully");
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Seed script failed:", error);
    process.exitCode = 1;
  } finally {
    client.release();
    await closeDatabase();
  }
};

seedDatabase();
