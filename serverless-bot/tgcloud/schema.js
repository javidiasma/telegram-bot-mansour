import { table, integer, text, json, sql } from 'sdk/db';

// Saved songs. file_id only works with the bot that received the file.
export const songs = table('songs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  file_id: text('file_id').notNull(),
  file_unique_id: text('file_unique_id').unique(),
  kind: text('kind').notNull(),                       // 'audio' or 'document'
  title: text('title'),
  performer: text('performer'),
  sent_count: integer('sent_count').notNull().default(0),
  added_at: text('added_at').default(sql`(CURRENT_TIMESTAMP)`),
});

// job:dollar, job:flights, job:songs and join_text
export const settings = table('settings', {
  key: text('key').primaryKey(),
  value: json('value').notNull(),
});
