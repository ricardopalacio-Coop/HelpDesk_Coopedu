CREATE TABLE IF NOT EXISTS `email_accounts` (
  `id` int AUTO_INCREMENT PRIMARY KEY,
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
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY `email_accounts_email_unique` (`email`),
  KEY `email_accounts_department_fk` (`departmentId`),
  KEY `email_accounts_reason_fk` (`reasonId`),
  KEY `email_accounts_ticketType_fk` (`ticketTypeId`),
  KEY `email_accounts_criticity_fk` (`criticityId`),
  CONSTRAINT `email_accounts_department_fk` FOREIGN KEY (`departmentId`) REFERENCES `departments`(`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `email_accounts_reason_fk` FOREIGN KEY (`reasonId`) REFERENCES `attendance_reasons`(`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `email_accounts_ticketType_fk` FOREIGN KEY (`ticketTypeId`) REFERENCES `ticket_types`(`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `email_accounts_criticity_fk` FOREIGN KEY (`criticityId`) REFERENCES `ticket_criticities`(`id`) ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS `email_credentials` (
  `id` int AUTO_INCREMENT PRIMARY KEY,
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
  `lastValidatedAt` timestamp NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY `email_credentials_account_protocol_unique` (`accountId`,`protocol`),
  CONSTRAINT `email_credentials_account_fk` FOREIGN KEY (`accountId`) REFERENCES `email_accounts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS `email_test_logs` (
  `id` int AUTO_INCREMENT PRIMARY KEY,
  `accountId` int NOT NULL,
  `type` enum('smtp','imap','pop3') NOT NULL,
  `success` boolean NOT NULL DEFAULT false,
  `message` text,
  `details` json,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY `email_test_logs_account_fk` (`accountId`),
  CONSTRAINT `email_test_logs_account_fk` FOREIGN KEY (`accountId`) REFERENCES `email_accounts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS `email_events` (
  `id` int AUTO_INCREMENT PRIMARY KEY,
  `accountId` int NOT NULL,
  `direction` enum('inbound','outbound') NOT NULL,
  `status` enum('received','sent','failed','skipped') NOT NULL,
  `messageId` varchar(255),
  `inReplyTo` varchar(255),
  `subject` varchar(500),
  `ticketId` int,
  `error` text,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY `email_events_account_fk` (`accountId`),
  KEY `email_events_ticket_fk` (`ticketId`),
  CONSTRAINT `email_events_account_fk` FOREIGN KEY (`accountId`) REFERENCES `email_accounts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `email_events_ticket_fk` FOREIGN KEY (`ticketId`) REFERENCES `tickets`(`id`) ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS `email_attachments` (
  `id` int AUTO_INCREMENT PRIMARY KEY,
  `eventId` int NOT NULL,
  `fileName` varchar(255) NOT NULL,
  `mimeType` varchar(255) NOT NULL,
  `sizeBytes` int NOT NULL DEFAULT 0,
  `storageUrl` text,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY `email_attachments_event_fk` (`eventId`),
  CONSTRAINT `email_attachments_event_fk` FOREIGN KEY (`eventId`) REFERENCES `email_events`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
);


