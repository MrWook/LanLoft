import {
  mysqlTable,
  serial,
  tinyint,
  varchar,
  unique,
} from "drizzle-orm/mysql-core";
import { createInsertSchema, createSelectSchema } from "drizzle-typebox";
import { Type } from "@fastify/type-provider-typebox";
import { relations } from "drizzle-orm";
import permissionGroupsTable from "./permissionGroups";

const permissionsTable = mysqlTable(
  "permissions",
  {
    id: serial("id").autoincrement(),
    routeName: varchar("name", { length: 191 }).notNull(),
    permissionGroupId: tinyint("permissionGroupId")
      .notNull()
      .references(() => permissionGroupsTable.id, {
        onDelete: "cascade",
        onUpdate: "restrict",
      }),
  },
  (table) => {
    return {
      routeName: unique("routeName").on(table.routeName),
    };
  },
);

export const permissionGroupsRelations = relations(
  permissionsTable,
  ({ one }) => ({
    permissionGroups: one(permissionGroupsTable, {
      fields: [permissionsTable.permissionGroupId],
      references: [permissionGroupsTable.id],
    }),
  }),
);
export default permissionsTable;

export type PermissionsTable = typeof permissionsTable.$inferSelect; // return type when queried
export type PermissionsTableNew = typeof permissionsTable.$inferInsert; // insert type

// Schema for inserting a user - can be used to validate API requests
export const insertPermissionsSchema = createInsertSchema(permissionsTable);
// Schema for selecting a user - can be used to validate API responses
export const SelectPermissionsSchema = Type.Array(
  createSelectSchema(permissionsTable),
);
