const statements = [
  "CREATE TABLE IF NOT EXISTS `rooms` ( `id` text PRIMARY KEY NOT NULL, `stamp` integer NOT NULL, `data` text NOT NULL )",
  "CREATE TABLE IF NOT EXISTS `workspaces` ( `owner` text PRIMARY KEY NOT NULL, `version` integer NOT NULL, `content` text NOT NULL )",
  "CREATE TABLE IF NOT EXISTS `members` ( `user` text PRIMARY KEY NOT NULL, `handle` text NOT NULL, `name` text NOT NULL, `skills` text NOT NULL, `available` integer NOT NULL, `prefs` text NOT NULL )",
  "CREATE UNIQUE INDEX IF NOT EXISTS `members_handle_unique` ON `members` (`handle`)",
  "CREATE TABLE IF NOT EXISTS `shared` ( `id` text PRIMARY KEY NOT NULL, `client` text NOT NULL, `freelancer` text, `invited` text, `listing` text, `title` text NOT NULL, `version` integer NOT NULL, `updated` integer NOT NULL, `content` text NOT NULL )",
  "CREATE TABLE IF NOT EXISTS br_chunks (path TEXT, part INTEGER, mime TEXT, body BLOB, PRIMARY KEY(path,part))",
];
let ready = false;
export async function initialize(db: D1Database) {
  if (ready) return;
  await db.batch(statements.map((sql) => db.prepare(sql)));
  ready = true;
}
