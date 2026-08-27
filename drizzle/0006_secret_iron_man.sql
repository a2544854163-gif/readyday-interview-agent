CREATE TABLE `feedback` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`rating` integer NOT NULL,
	`stage` text NOT NULL,
	`message` text NOT NULL,
	`contact` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_feedback_user_created` ON `feedback` (`user_id`,`created_at`);