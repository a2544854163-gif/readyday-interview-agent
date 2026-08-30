ALTER TABLE `interviews` ADD `meeting_platform` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `interviews` ADD `meeting_code` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `interviews` ADD `process_id` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `interviews` ADD `round_index` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `interviews` ADD `round_name` text DEFAULT '第一轮' NOT NULL;--> statement-breakpoint
UPDATE `interviews` SET `process_id`=`id` WHERE `process_id`='';--> statement-breakpoint
CREATE INDEX `idx_interviews_process_round` ON `interviews` (`process_id`,`round_index`);
