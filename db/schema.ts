import { sqliteTable, text, integer, index, uniqueIndex } from 'drizzle-orm/sqlite-core';

export const weddingPlans = sqliteTable('wedding_plans', {
  id: text('id').primaryKey(),
  stateJson: text('state_json').notNull(),
  revision: integer('revision').notNull().default(0),
  updatedAt: text('updated_at').notNull(),
  lastMutationId: text('last_mutation_id'),
});

export const weddingMutations = sqliteTable('wedding_mutations', {
  id: text('id').primaryKey(),
  revision: integer('revision').notNull(),
  createdAt: text('created_at').notNull(),
});

export const supplierProposals = sqliteTable('supplier_proposals', {
  id: text('id').primaryKey(),
  supplierId: text('supplier_id').notNull(),
  name: text('name').notNull(),
  mime: text('mime').notNull(),
  size: integer('size').notNull(),
  objectKey: text('object_key').notNull(),
  sha256: text('sha256').notNull(),
  createdAt: text('created_at').notNull(),
  createdBy: text('created_by').notNull(),
}, table => [index('supplier_proposals_supplier_idx').on(table.supplierId)]);

export const weddingChatTurns = sqliteTable('wedding_chat_turns', {
 seq: integer('seq').primaryKey({autoIncrement:true}),
 id: text('id').notNull(),
 userId: text('user_id').notNull(),
 author: text('author').notNull(),
 message: text('message').notNull(),
 answer: text('answer'),
 status: text('status').notNull(),
 error: text('error'),
 createdAt: integer('created_at').notNull(),
 updatedAt: integer('updated_at').notNull(),
}, table => [uniqueIndex('wedding_chat_request_idx').on(table.id),index('wedding_chat_user_date_idx').on(table.userId,table.createdAt)]);

export const weddingChatMemory = sqliteTable('wedding_chat_memory', {
 id: text('id').primaryKey(),
 summary: text('summary').notNull(),
 throughSeq: integer('through_seq').notNull(),
 updatedAt: integer('updated_at').notNull(),
});

export const weddingChatLocks = sqliteTable('wedding_chat_locks', {
 id: text('id').primaryKey(),
 token: text('token').notNull(),
 expiresAt: integer('expires_at').notNull(),
});

export const weddingChatUsage = sqliteTable('wedding_chat_usage', {
 id: text('id').primaryKey(),
 count: integer('count').notNull(),
 expiresAt: integer('expires_at').notNull(),
});

export const weddingSchedule = sqliteTable('wedding_schedule', {
  id: text('id').primaryKey(),
  tasks: text('tasks').notNull(),
  revision: integer('revision').notNull(),
});

export const weddingScheduleFiles = sqliteTable('wedding_schedule_files', {
  id: text('id').primaryKey(),
  taskId: text('task_id').notNull(),
  name: text('name').notNull(),
  mime: text('mime').notNull(),
  size: integer('size').notNull(),
  objectKey: text('object_key').notNull(),
  createdAt: text('created_at').notNull(),
}, table => [index('schedule_files_task_idx').on(table.taskId)]);
