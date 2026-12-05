import { sqliteTable, text, integer, real } from 'drizzle-orm/sqlite-core';
import { relations } from 'drizzle-orm';

// 1. Tabel Sesi Audit (Runs)
export const runs = sqliteTable('runs', {
  runId: text('run_id').primaryKey(), // misal: "run-20261205-001"
  repo: text('repo').notNull(),       // misal: "psf/requests"
  schemaVersion: text('schema_version').default('2.0'),
  createdAt: integer('created_at').notNull(),
  p90Ccn: real('p90_ccn').notNull(),
  totalNloc: integer('total_nloc').notNull(),
  hasCi: integer('has_ci', { mode: 'boolean' }).notNull(),
  hasTests: integer('has_tests', { mode: 'boolean' }).notNull(),
  actionableMission: text('actionable_mission'),
});

// 2. Tabel Event 3D (Diputar oleh Three.js)
export const events = sqliteTable('events', {
  id: text('id').primaryKey(), // misal: "evt-01"
  runId: text('run_id').notNull().references(() => runs.runId),
  orderSeq: integer('order_seq').notNull(),
  deskId: integer('desk_id').notNull(),
  agentId: text('agent_id').notNull(),
  stage: text('stage').notNull(),
  status: text('status').notNull(),
  bubbleText: text('bubble_text').notNull(),
  payloadJson: text('payload_json'), // Menyimpan payload lengkap dalam bentuk JSON string
});

// Relasi Antar Tabel (1 Run memiliki Banyak Event)
export const runsRelations = relations(runs, ({ many }) => ({
  events: many(events),
}));

export const eventsRelations = relations(events, ({ one }) => ({
  run: one(runs, {
    fields: [events.runId],
    references: [runs.runId],
  }),
}));