CREATE TABLE `wedding_chat_locks` (
	`id` text PRIMARY KEY NOT NULL,
	`token` text NOT NULL,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `wedding_chat_memory` (
	`id` text PRIMARY KEY NOT NULL,
	`summary` text NOT NULL,
	`through_seq` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `wedding_chat_turns` (
	`seq` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`id` text NOT NULL,
	`user_id` text NOT NULL,
	`author` text NOT NULL,
	`message` text NOT NULL,
	`answer` text,
	`status` text NOT NULL,
	`error` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `wedding_chat_request_idx` ON `wedding_chat_turns` (`id`);--> statement-breakpoint
CREATE INDEX `wedding_chat_user_date_idx` ON `wedding_chat_turns` (`user_id`,`created_at`);