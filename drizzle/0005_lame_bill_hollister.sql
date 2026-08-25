CREATE TABLE `job_description_versions` (
	`id` text PRIMARY KEY NOT NULL,
	`interview_id` text NOT NULL,
	`version` integer NOT NULL,
	`raw_text` text NOT NULL,
	`analysis` text NOT NULL,
	`engine` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_jd_versions_interview_version` ON `job_description_versions` (`interview_id`,`version`);--> statement-breakpoint
ALTER TABLE `source_documents` ADD `purpose` text DEFAULT 'interview_notice' NOT NULL;