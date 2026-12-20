CREATE TABLE `wedding_schedule` (
	`id` text PRIMARY KEY NOT NULL,
	`tasks` text NOT NULL,
	`revision` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `wedding_schedule_files` (
	`id` text PRIMARY KEY NOT NULL,
	`task_id` text NOT NULL,
	`name` text NOT NULL,
	`mime` text NOT NULL,
	`size` integer NOT NULL,
	`object_key` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `schedule_files_task_idx` ON `wedding_schedule_files` (`task_id`);