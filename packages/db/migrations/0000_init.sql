CREATE TABLE `audit_log` (
	`id` text PRIMARY KEY NOT NULL,
	`entity` text NOT NULL,
	`entity_id` text NOT NULL,
	`action` text NOT NULL,
	`before_json` text,
	`after_json` text,
	`actor` text NOT NULL,
	`at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `audit_entity` ON `audit_log` (`entity`,`entity_id`);--> statement-breakpoint
CREATE TABLE `booking_events` (
	`id` text PRIMARY KEY NOT NULL,
	`booking_id` text NOT NULL,
	`type` text NOT NULL,
	`payload_json` text DEFAULT '{}' NOT NULL,
	`inbound_email_id` text,
	`actor` text NOT NULL,
	`at` text NOT NULL,
	FOREIGN KEY (`booking_id`) REFERENCES `bookings`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `events_booking` ON `booking_events` (`booking_id`,`at`);--> statement-breakpoint
CREATE INDEX `events_at` ON `booking_events` (`at`);--> statement-breakpoint
CREATE TABLE `bookings` (
	`id` text PRIMARY KEY NOT NULL,
	`property_id` text NOT NULL,
	`room_type_id` text NOT NULL,
	`channel_id` text NOT NULL,
	`source` text NOT NULL,
	`external_id` text NOT NULL,
	`status` text NOT NULL,
	`guest_id` text NOT NULL,
	`check_in` text NOT NULL,
	`check_out` text NOT NULL,
	`pax` integer NOT NULL,
	`total_amount` integer NOT NULL,
	`commission_amount` integer DEFAULT 0 NOT NULL,
	`commission_pct_bp` integer,
	`commission_rule_ids` text DEFAULT '[]' NOT NULL,
	`stock_source` text NOT NULL,
	`eazy_cost` integer DEFAULT 0 NOT NULL,
	`eazy_order_no` text,
	`eazy_room_no` text,
	`collection_model` text NOT NULL,
	`special_request` text DEFAULT '' NOT NULL,
	`payment_status` text DEFAULT 'unpaid' NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`received_at` text NOT NULL,
	`acknowledged_at` text,
	`acknowledged_by` text,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`property_id`) REFERENCES `properties`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`room_type_id`) REFERENCES `room_types`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`channel_id`) REFERENCES `channels`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`guest_id`) REFERENCES `guests`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `bookings_source_ext` ON `bookings` (`source`,`external_id`);--> statement-breakpoint
CREATE INDEX `bookings_type_dates` ON `bookings` (`room_type_id`,`check_in`,`check_out`);--> statement-breakpoint
CREATE INDEX `bookings_guest` ON `bookings` (`guest_id`);--> statement-breakpoint
CREATE TABLE `channel_email_rules` (
	`id` text PRIMARY KEY NOT NULL,
	`channel_id` text NOT NULL,
	`version` integer NOT NULL,
	`status` text NOT NULL,
	`rules_json` text NOT NULL,
	`test_status` text DEFAULT 'untested' NOT NULL,
	`tested_at` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`published_at` text,
	FOREIGN KEY (`channel_id`) REFERENCES `channels`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `email_rules_version` ON `channel_email_rules` (`channel_id`,`version`);--> statement-breakpoint
CREATE TABLE `channel_room_mappings` (
	`id` text PRIMARY KEY NOT NULL,
	`channel_id` text NOT NULL,
	`external_name` text NOT NULL,
	`room_type_id` text,
	FOREIGN KEY (`channel_id`) REFERENCES `channels`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`room_type_id`) REFERENCES `room_types`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `room_mappings_ext` ON `channel_room_mappings` (`channel_id`,`external_name`);--> statement-breakpoint
CREATE TABLE `channel_sample_emails` (
	`id` text PRIMARY KEY NOT NULL,
	`channel_id` text NOT NULL,
	`subject` text NOT NULL,
	`body` text NOT NULL,
	`expected_json` text DEFAULT '{}' NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`channel_id`) REFERENCES `channels`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `channels` (
	`id` text PRIMARY KEY NOT NULL,
	`property_id` text NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`type` text NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`collection_model` text NOT NULL,
	`eazy_mode` text NOT NULL,
	`color` text NOT NULL,
	`initials` text NOT NULL,
	`logo_key` text,
	`sender_domain` text,
	`require_dkim` integer DEFAULT false NOT NULL,
	`has_email` integer DEFAULT false NOT NULL,
	`sort` integer DEFAULT 0 NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`property_id`) REFERENCES `properties`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `channels_code` ON `channels` (`property_id`,`code`);--> statement-breakpoint
CREATE TABLE `commission_rules` (
	`id` text PRIMARY KEY NOT NULL,
	`channel_id` text NOT NULL,
	`room_type_id` text,
	`model` text NOT NULL,
	`value` integer NOT NULL,
	`base` text NOT NULL,
	`stack` integer DEFAULT false NOT NULL,
	`label` text DEFAULT '' NOT NULL,
	`valid_from` text NOT NULL,
	`valid_to` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`channel_id`) REFERENCES `channels`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`room_type_id`) REFERENCES `room_types`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `eazy_jobs` (
	`id` text PRIMARY KEY NOT NULL,
	`booking_id` text NOT NULL,
	`kind` text NOT NULL,
	`status` text NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`error` text,
	`order_no` text,
	`room_no` text,
	`next_run_at` text,
	`started_at` text,
	`finished_at` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`booking_id`) REFERENCES `bookings`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `eazy_jobs_booking` ON `eazy_jobs` (`booking_id`);--> statement-breakpoint
CREATE INDEX `eazy_jobs_status` ON `eazy_jobs` (`status`);--> statement-breakpoint
CREATE TABLE `guests` (
	`id` text PRIMARY KEY NOT NULL,
	`property_id` text NOT NULL,
	`name` text NOT NULL,
	`dedupe_key` text NOT NULL,
	`phone` text,
	`email_masked` text,
	`tag` text,
	`notes` text DEFAULT '' NOT NULL,
	`first_seen_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	FOREIGN KEY (`property_id`) REFERENCES `properties`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `guests_dedupe` ON `guests` (`property_id`,`dedupe_key`);--> statement-breakpoint
CREATE TABLE `inbound_emails` (
	`id` text PRIMARY KEY NOT NULL,
	`message_id` text NOT NULL,
	`from` text NOT NULL,
	`subject` text NOT NULL,
	`received_at` text NOT NULL,
	`body` text,
	`parse_status` text DEFAULT 'pending' NOT NULL,
	`parser_version` text,
	`error` text,
	`booking_id` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `inbound_emails_messageId_unique` ON `inbound_emails` (`message_id`);--> statement-breakpoint
CREATE TABLE `notifications` (
	`id` text PRIMARY KEY NOT NULL,
	`booking_id` text,
	`event_id` text,
	`channel` text NOT NULL,
	`recipient` text NOT NULL,
	`kind` text NOT NULL,
	`title` text NOT NULL,
	`body` text DEFAULT '' NOT NULL,
	`status` text NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`dedupe_key` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`sent_at` text,
	`acked_at` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `notifications_dedupeKey_unique` ON `notifications` (`dedupe_key`);--> statement-breakpoint
CREATE INDEX `notifications_created` ON `notifications` (`created_at`);--> statement-breakpoint
CREATE TABLE `payables` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`booking_id` text,
	`title` text NOT NULL,
	`note` text,
	`amount` integer NOT NULL,
	`paid_at` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `payables_bookingId_unique` ON `payables` (`booking_id`);--> statement-breakpoint
CREATE TABLE `payouts` (
	`id` text PRIMARY KEY NOT NULL,
	`channel_id` text NOT NULL,
	`period_from` text NOT NULL,
	`period_to` text NOT NULL,
	`due_date` text NOT NULL,
	`booking_count` integer DEFAULT 0 NOT NULL,
	`expected_amount` integer DEFAULT 0 NOT NULL,
	`received_amount` integer,
	`received_at` text,
	FOREIGN KEY (`channel_id`) REFERENCES `channels`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `properties` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`timezone` text DEFAULT 'Asia/Jakarta' NOT NULL,
	`commission_pct_bp` integer DEFAULT 1500 NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `quota_allocations` (
	`id` text PRIMARY KEY NOT NULL,
	`room_type_id` text NOT NULL,
	`n` integer NOT NULL,
	`valid_from` text NOT NULL,
	`valid_to` text NOT NULL,
	`created_by` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')) NOT NULL,
	`superseded_at` text,
	FOREIGN KEY (`room_type_id`) REFERENCES `room_types`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `quota_type_period` ON `quota_allocations` (`room_type_id`,`valid_from`);--> statement-breakpoint
CREATE TABLE `reconciliation_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`room_type_id` text NOT NULL,
	`night` text NOT NULL,
	`system` text NOT NULL,
	`value` integer NOT NULL,
	`entered_by` text NOT NULL,
	`entered_at` text NOT NULL,
	FOREIGN KEY (`room_type_id`) REFERENCES `room_types`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `recon_unique` ON `reconciliation_entries` (`room_type_id`,`night`,`system`);--> statement-breakpoint
CREATE TABLE `role_permissions` (
	`role_id` text NOT NULL,
	`permission` text NOT NULL,
	PRIMARY KEY(`role_id`, `permission`),
	FOREIGN KEY (`role_id`) REFERENCES `roles`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `roles` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`locked` integer DEFAULT false NOT NULL,
	`sort` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `room_types` (
	`id` text PRIMARY KEY NOT NULL,
	`property_id` text NOT NULL,
	`name` text NOT NULL,
	`short_name` text NOT NULL,
	`agoda_name` text NOT NULL,
	`eazy_name` text DEFAULT '' NOT NULL,
	`capacity` integer NOT NULL,
	`size_m_2` integer DEFAULT 0 NOT NULL,
	`base_price` integer NOT NULL,
	`eazy_price` integer NOT NULL,
	`sort` integer DEFAULT 0 NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	FOREIGN KEY (`property_id`) REFERENCES `properties`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `room_types_agoda_name` ON `room_types` (`property_id`,`agoda_name`);--> statement-breakpoint
CREATE TABLE `settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value_json` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`name` text NOT NULL,
	`role_id` text NOT NULL,
	`telegram_chat_id` text,
	FOREIGN KEY (`role_id`) REFERENCES `roles`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);--> statement-breakpoint
-- Built-in roles and their permissions. System data, not sample data.
INSERT OR IGNORE INTO `roles` (`id`, `name`, `locked`, `sort`) VALUES
  ('ro_owner', 'Pemilik', 1, 0),
  ('ro_admin', 'Admin', 0, 1),
  ('ro_ops', 'Operasional', 0, 2),
  ('ro_report', 'Laporan', 0, 3);
--> statement-breakpoint
INSERT OR IGNORE INTO `role_permissions` (`role_id`, `permission`) VALUES
  ('ro_owner', 'booking.view'),
  ('ro_owner', 'booking.manage'),
  ('ro_owner', 'eazy.order.send'),
  ('ro_owner', 'channel.manage'),
  ('ro_owner', 'commission.manage'),
  ('ro_owner', 'quota.manage'),
  ('ro_owner', 'report.finance.view'),
  ('ro_owner', 'role.manage'),
  ('ro_admin', 'booking.view'),
  ('ro_admin', 'booking.manage'),
  ('ro_admin', 'eazy.order.send'),
  ('ro_admin', 'channel.manage'),
  ('ro_admin', 'commission.manage'),
  ('ro_admin', 'quota.manage'),
  ('ro_admin', 'report.finance.view'),
  ('ro_ops', 'booking.view'),
  ('ro_ops', 'booking.manage'),
  ('ro_ops', 'eazy.order.send'),
  ('ro_report', 'booking.view'),
  ('ro_report', 'report.finance.view');
