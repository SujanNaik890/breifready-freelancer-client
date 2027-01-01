import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
export const workspaces = sqliteTable("workspaces", {
  owner: text("owner").primaryKey(),
  version: integer("version").notNull(),
  content: text("content").notNull(),
});
export const rooms = sqliteTable("rooms", {
  id: text("id").primaryKey(),
  stamp: integer("stamp").notNull(),
  data: text("data").notNull(),
});
export const members = sqliteTable("members", {
  user: text("user").primaryKey(),
  handle: text("handle").notNull().unique(),
  name: text("name").notNull(),
  skills: text("skills").notNull(),
  available: integer("available").notNull(),
  prefs: text("prefs").notNull(),
});
export const shared = sqliteTable("shared", {
  id: text("id").primaryKey(),
  client: text("client").notNull(),
  freelancer: text("freelancer"),
  invited: text("invited"),
  listing: text("listing"),
  title: text("title").notNull(),
  version: integer("version").notNull(),
  updated: integer("updated").notNull(),
  content: text("content").notNull(),
});
