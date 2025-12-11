CREATE TABLE `cooperativa_business_hours` (
	`id` int AUTO_INCREMENT NOT NULL,
	`cooperativaId` int,
	`weekday` int NOT NULL,
	`openTime` varchar(5),
	`closeTime` varchar(5),
	`isClosed` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `cooperativa_business_hours_id` PRIMARY KEY(`id`),
	CONSTRAINT `cooperativa_hours_unique_day` UNIQUE(`cooperativaId`,`weekday`)
);
--> statement-breakpoint
CREATE TABLE `cooperativa_holidays` (
	`id` int AUTO_INCREMENT NOT NULL,
	`cooperativaId` int,
	`date` date NOT NULL,
	`name` varchar(255) NOT NULL,
	`isNational` boolean NOT NULL DEFAULT false,
	`isRecurring` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `cooperativa_holidays_id` PRIMARY KEY(`id`),
	CONSTRAINT `cooperativa_holidays_unique_date` UNIQUE(`cooperativaId`,`date`,`name`)
);
--> statement-breakpoint
CREATE TABLE `email_accounts` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(255) NOT NULL,
	`email` varchar(320) NOT NULL,
	`fromAddress` varchar(320),
	`replyTo` varchar(320),
	`signature` text,
	`isDefault` boolean NOT NULL DEFAULT false,
	`status` enum('inactive','testing','active','error') NOT NULL DEFAULT 'inactive',
	`departmentId` int,
	`reasonId` int,
	`ticketTypeId` int,
	`criticityId` int,
	`defaultContractId` int,
	`maxAttachmentMb` int NOT NULL DEFAULT 10,
	`reopenClosedPolicy` enum('reopen','bounce') NOT NULL DEFAULT 'reopen',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `email_accounts_id` PRIMARY KEY(`id`),
	CONSTRAINT `email_accounts_email_unique` UNIQUE(`email`)
);
--> statement-breakpoint
CREATE TABLE `email_attachments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`eventId` int NOT NULL,
	`fileName` varchar(255) NOT NULL,
	`mimeType` varchar(255) NOT NULL,
	`sizeBytes` int NOT NULL DEFAULT 0,
	`storageUrl` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `email_attachments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `email_credentials` (
	`id` int AUTO_INCREMENT NOT NULL,
	`accountId` int NOT NULL,
	`protocol` enum('smtp','imap','pop3') NOT NULL,
	`host` varchar(255) NOT NULL,
	`port` int NOT NULL,
	`secure` enum('none','starttls','ssl') NOT NULL DEFAULT 'ssl',
	`authType` enum('password','oauth') NOT NULL DEFAULT 'password',
	`username` varchar(255) NOT NULL,
	`passwordEncrypted` text,
	`oauthRefreshTokenEncrypted` text,
	`oauthAccessTokenEncrypted` text,
	`lastValidatedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `email_credentials_id` PRIMARY KEY(`id`),
	CONSTRAINT `email_credentials_account_protocol_unique` UNIQUE(`accountId`,`protocol`)
);
--> statement-breakpoint
CREATE TABLE `email_events` (
	`id` int AUTO_INCREMENT NOT NULL,
	`accountId` int NOT NULL,
	`direction` enum('inbound','outbound') NOT NULL,
	`status` enum('received','sent','failed','skipped') NOT NULL,
	`messageId` varchar(255),
	`inReplyTo` varchar(255),
	`subject` varchar(500),
	`ticketId` int,
	`error` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `email_events_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `email_test_logs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`accountId` int NOT NULL,
	`type` enum('smtp','imap','pop3') NOT NULL,
	`success` boolean NOT NULL DEFAULT false,
	`message` text,
	`details` json,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `email_test_logs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `ticket_criticities` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(255) NOT NULL,
	`slaMinutes` int,
	`color` varchar(32),
	`isDefault` boolean NOT NULL DEFAULT false,
	`isActive` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `ticket_criticities_id` PRIMARY KEY(`id`),
	CONSTRAINT `ticket_criticities_name_unique` UNIQUE(`name`)
);
--> statement-breakpoint
CREATE TABLE `ticket_service_types` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(255) NOT NULL,
	`acronym` varchar(20) NOT NULL DEFAULT '',
	`department` varchar(255) NOT NULL DEFAULT 'Atendimento',
	`slaMinutes` int,
	`color` varchar(32),
	`isActive` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `ticket_service_types_id` PRIMARY KEY(`id`),
	CONSTRAINT `ticket_service_types_name_unique` UNIQUE(`name`)
);
--> statement-breakpoint
CREATE TABLE `ticket_statuses` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(255) NOT NULL,
	`slaMinutes` int,
	`color` varchar(32),
	`isActive` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `ticket_statuses_id` PRIMARY KEY(`id`),
	CONSTRAINT `ticket_statuses_name_unique` UNIQUE(`name`)
);
--> statement-breakpoint
CREATE TABLE `ticket_types` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(255) NOT NULL,
	`color` varchar(32),
	`isDefault` boolean NOT NULL DEFAULT false,
	`isActive` boolean NOT NULL DEFAULT true,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `ticket_types_id` PRIMARY KEY(`id`),
	CONSTRAINT `ticket_types_name_unique` UNIQUE(`name`)
);
--> statement-breakpoint
ALTER TABLE `cooperativa_business_hours` ADD CONSTRAINT `cooperativa_business_hours_cooperativaId_cooperativas_id_fk` FOREIGN KEY (`cooperativaId`) REFERENCES `cooperativas`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `cooperativa_holidays` ADD CONSTRAINT `cooperativa_holidays_cooperativaId_cooperativas_id_fk` FOREIGN KEY (`cooperativaId`) REFERENCES `cooperativas`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `email_accounts` ADD CONSTRAINT `email_accounts_departmentId_departments_id_fk` FOREIGN KEY (`departmentId`) REFERENCES `departments`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `email_accounts` ADD CONSTRAINT `email_accounts_reasonId_attendance_reasons_id_fk` FOREIGN KEY (`reasonId`) REFERENCES `attendance_reasons`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `email_accounts` ADD CONSTRAINT `email_accounts_ticketTypeId_ticket_types_id_fk` FOREIGN KEY (`ticketTypeId`) REFERENCES `ticket_types`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `email_accounts` ADD CONSTRAINT `email_accounts_criticityId_ticket_criticities_id_fk` FOREIGN KEY (`criticityId`) REFERENCES `ticket_criticities`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `email_accounts` ADD CONSTRAINT `email_accounts_defaultContractId_contracts_id_fk` FOREIGN KEY (`defaultContractId`) REFERENCES `contracts`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `email_attachments` ADD CONSTRAINT `email_attachments_eventId_email_events_id_fk` FOREIGN KEY (`eventId`) REFERENCES `email_events`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `email_credentials` ADD CONSTRAINT `email_credentials_accountId_email_accounts_id_fk` FOREIGN KEY (`accountId`) REFERENCES `email_accounts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `email_events` ADD CONSTRAINT `email_events_accountId_email_accounts_id_fk` FOREIGN KEY (`accountId`) REFERENCES `email_accounts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `email_events` ADD CONSTRAINT `email_events_ticketId_tickets_id_fk` FOREIGN KEY (`ticketId`) REFERENCES `tickets`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `email_test_logs` ADD CONSTRAINT `email_test_logs_accountId_email_accounts_id_fk` FOREIGN KEY (`accountId`) REFERENCES `email_accounts`(`id`) ON DELETE cascade ON UPDATE no action;