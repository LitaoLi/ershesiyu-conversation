import { pgTable, serial, timestamp, varchar, text, index } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const healthCheck = pgTable("health_check", {
  id: serial().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow(),
});

export const reports = pgTable(
  "reports",
  {
    id: varchar("id", { length: 36 }).primaryKey().default(sql`gen_random_uuid()`),
    name: varchar("name", { length: 255 }).notNull(),
    excel_name: varchar("excel_name", { length: 255 }).notNull(),
    prompt: text("prompt").notNull(),
    report_key: varchar("report_key", { length: 500 }).notNull(),
    status: varchar("status", { length: 20 }).notNull().default("pending"),
    created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("reports_created_at_idx").on(table.created_at),
    index("reports_status_idx").on(table.status),
  ]
);
