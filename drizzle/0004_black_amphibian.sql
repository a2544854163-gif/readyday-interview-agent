CREATE TABLE `job_descriptions` (
	`interview_id` text PRIMARY KEY NOT NULL,
	`raw_text` text NOT NULL,
	`analysis` text NOT NULL,
	`engine` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
