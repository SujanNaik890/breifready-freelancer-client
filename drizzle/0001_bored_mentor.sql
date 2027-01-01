CREATE TABLE `members` (
	`user` text PRIMARY KEY NOT NULL,
	`handle` text NOT NULL,
	`name` text NOT NULL,
	`skills` text NOT NULL,
	`available` integer NOT NULL,
	`prefs` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `members_handle_unique` ON `members` (`handle`);--> statement-breakpoint
CREATE TABLE `shared` (
	`id` text PRIMARY KEY NOT NULL,
	`client` text NOT NULL,
	`freelancer` text,
	`invited` text,
	`listing` text,
	`title` text NOT NULL,
	`version` integer NOT NULL,
	`updated` integer NOT NULL,
	`content` text NOT NULL
);
