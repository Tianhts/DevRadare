CREATE TABLE `events` (
	`id` text PRIMARY KEY NOT NULL,
	`run_id` text NOT NULL,
	`order_seq` integer NOT NULL,
	`desk_id` integer NOT NULL,
	`agent_id` text NOT NULL,
	`stage` text NOT NULL,
	`status` text NOT NULL,
	`bubble_text` text NOT NULL,
	`payload_json` text,
	FOREIGN KEY (`run_id`) REFERENCES `runs`(`run_id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `runs` (
	`run_id` text PRIMARY KEY NOT NULL,
	`repo` text NOT NULL,
	`schema_version` text DEFAULT '2.0',
	`created_at` integer NOT NULL,
	`p90_ccn` real NOT NULL,
	`total_nloc` integer NOT NULL,
	`has_ci` integer NOT NULL,
	`has_tests` integer NOT NULL,
	`actionable_mission` text
);
