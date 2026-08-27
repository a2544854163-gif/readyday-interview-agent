CREATE INDEX `idx_interviews_user_status` ON `interviews` (`user_id`,`status`);--> statement-breakpoint
CREATE INDEX `idx_reminders_interview` ON `reminders` (`interview_id`);--> statement-breakpoint
CREATE INDEX `idx_tasks_interview_order` ON `tasks` (`interview_id`,`order_index`);