CREATE TABLE `agents` (
	`id` text PRIMARY KEY NOT NULL,
	`task_id` text NOT NULL,
	`parent_agent_id` text,
	`kind` text NOT NULL,
	`name` text NOT NULL,
	`status` text NOT NULL,
	`provider` text,
	`model` text,
	`reasoning_level` text,
	`pi_session_id` text,
	`pi_session_file` text,
	`completion_result` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`task_id`) REFERENCES `tasks`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `approvals` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`task_id` text NOT NULL,
	`agent_id` text NOT NULL,
	`scope` text NOT NULL,
	`resource` text NOT NULL,
	`cwd` text NOT NULL,
	`risk` text NOT NULL,
	`status` text NOT NULL,
	`created_at` text NOT NULL,
	`resolved_at` text
);
--> statement-breakpoint
CREATE TABLE `command_executions` (
	`id` text PRIMARY KEY NOT NULL,
	`task_id` text NOT NULL,
	`command` text NOT NULL,
	`cwd` text NOT NULL,
	`status` text NOT NULL,
	`stdout` text,
	`stderr` text,
	`exit_code` integer,
	`started_at` text NOT NULL,
	`completed_at` text
);
--> statement-breakpoint
CREATE TABLE `events` (
	`sequence` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`id` text NOT NULL,
	`type` text NOT NULL,
	`timestamp` text NOT NULL,
	`project_id` text NOT NULL,
	`task_id` text,
	`agent_id` text,
	`subagent_id` text,
	`summary` text NOT NULL,
	`details_json` text NOT NULL,
	`raw_json` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `events_id_unique` ON `events` (`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `events_project_sequence` ON `events` (`project_id`,`sequence`);--> statement-breakpoint
CREATE TABLE `file_changes` (
	`id` text PRIMARY KEY NOT NULL,
	`task_id` text NOT NULL,
	`path` text NOT NULL,
	`kind` text NOT NULL,
	`additions` integer,
	`deletions` integer,
	`event_sequence` integer,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `messages` (
	`id` text PRIMARY KEY NOT NULL,
	`task_id` text NOT NULL,
	`agent_id` text,
	`role` text NOT NULL,
	`content` text NOT NULL,
	`event_sequence` integer,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `model_profiles` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`provider` text NOT NULL,
	`model` text NOT NULL,
	`reasoning_level` text NOT NULL,
	`permission_profile_id` text,
	`task_mode` text NOT NULL,
	`writable_default` integer NOT NULL,
	`tool_policy_json` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `model_profiles_name_unique` ON `model_profiles` (`name`);--> statement-breakpoint
CREATE TABLE `open_tabs` (
	`id` text PRIMARY KEY NOT NULL,
	`client_id` text NOT NULL,
	`kind` text NOT NULL,
	`entity_id` text NOT NULL,
	`position` integer NOT NULL,
	`unread` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `permission_profiles` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`rules_json` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `permission_profiles_name_unique` ON `permission_profiles` (`name`);--> statement-breakpoint
CREATE TABLE `processes` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`task_id` text,
	`name` text NOT NULL,
	`type` text NOT NULL,
	`command` text NOT NULL,
	`cwd` text NOT NULL,
	`env_json` text DEFAULT '{}' NOT NULL,
	`status` text NOT NULL,
	`tmux_session` text NOT NULL,
	`pane_id` text,
	`restart_policy` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `projects` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`path` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `projects_path_unique` ON `projects` (`path`);--> statement-breakpoint
CREATE TABLE `tasks` (
	`id` text PRIMARY KEY NOT NULL,
	`project_id` text NOT NULL,
	`parent_task_id` text,
	`title` text NOT NULL,
	`prompt` text NOT NULL,
	`status` text NOT NULL,
	`mode` text NOT NULL,
	`writable` integer NOT NULL,
	`base_branch` text NOT NULL,
	`branch` text,
	`worktree_path` text,
	`model_profile_id` text,
	`permission_profile_id` text,
	`completion_result` text,
	`validation_result` text,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `test_runs` (
	`id` text PRIMARY KEY NOT NULL,
	`task_id` text NOT NULL,
	`name` text NOT NULL,
	`status` text NOT NULL,
	`passed` integer,
	`failed` integer,
	`skipped` integer,
	`output` text,
	`started_at` text NOT NULL,
	`completed_at` text
);
--> statement-breakpoint
CREATE TABLE `tool_calls` (
	`id` text PRIMARY KEY NOT NULL,
	`task_id` text NOT NULL,
	`agent_id` text,
	`name` text NOT NULL,
	`status` text NOT NULL,
	`arguments_json` text NOT NULL,
	`output` text,
	`error` text,
	`started_at` text NOT NULL,
	`completed_at` text
);
--> statement-breakpoint
CREATE TABLE `usage_records` (
	`id` text PRIMARY KEY NOT NULL,
	`task_id` text NOT NULL,
	`agent_id` text NOT NULL,
	`input_tokens` integer NOT NULL,
	`output_tokens` integer NOT NULL,
	`cache_read_tokens` integer NOT NULL,
	`cache_write_tokens` integer NOT NULL,
	`cost` real,
	`context_tokens` integer,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `worktrees` (
	`id` text PRIMARY KEY NOT NULL,
	`task_id` text NOT NULL,
	`path` text NOT NULL,
	`branch` text NOT NULL,
	`base_branch` text NOT NULL,
	`head` text NOT NULL,
	`status` text NOT NULL,
	`created_at` text NOT NULL,
	FOREIGN KEY (`task_id`) REFERENCES `tasks`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `worktrees_path_unique` ON `worktrees` (`path`);