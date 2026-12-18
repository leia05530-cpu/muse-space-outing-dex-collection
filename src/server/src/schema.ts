import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const settings = sqliteTable("settings", {
  id: integer("id").primaryKey(),
  bookName: text("book_name").notNull().default(""),
  ownerName: text("owner_name").notNull().default(""),
  onboarded: integer("onboarded").notNull().default(0),
  seeded: integer("seeded").notNull().default(0),
});

export const memorials = sqliteTable("memorials", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  date: text("date").notNull().default(""),
  place: text("place").notNull().default(""),
  mood: text("mood").notNull().default("开心"),
  companions: text("companions").notNull().default(""),
  note: text("note").notNull().default(""),
  photoKey: text("photo_key"),
  lat: real("lat"),
  lng: real("lng"),
  favorite: integer("favorite").notNull().default(0),
  isExample: integer("is_example").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const dexEntries = sqliteTable("dex_entries", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  category: text("category").notNull().default("植物"),
  rarity: text("rarity").notNull().default("常见"),
  status: text("status", { enum: ["collected", "wishlist"] }).notNull().default("collected"),
  place: text("place").notNull().default(""),
  date: text("date").notNull().default(""),
  features: text("features").notNull().default(""),
  note: text("note").notNull().default(""),
  photoKey: text("photo_key"),
  lat: real("lat"),
  lng: real("lng"),
  isExample: integer("is_example").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});

export const stamps = sqliteTable("stamps", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  kind: text("kind").notNull().default("景点"),
  place: text("place").notNull().default(""),
  collected: integer("collected").notNull().default(0),
  date: text("date").notNull().default(""),
  note: text("note").notNull().default(""),
  targetPhotoKey: text("target_photo_key"),
  actualPhotoKey: text("actual_photo_key"),
  lat: real("lat"),
  lng: real("lng"),
  isExample: integer("is_example").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(() => new Date()),
});
