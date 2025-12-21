-- --------------------------------------------------------
-- Servidor:                     127.0.0.1
-- Versão do servidor:           8.0.44 - MySQL Community Server - GPL
-- OS do Servidor:               Win64
-- HeidiSQL Versão:              12.13.0.7147
-- --------------------------------------------------------

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET NAMES utf8 */;
/*!50503 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

-- Copiando estrutura para tabela helpdesk_local.__drizzle_migrations
DROP TABLE IF EXISTS `__drizzle_migrations`;
CREATE TABLE IF NOT EXISTS `__drizzle_migrations` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `hash` text NOT NULL,
  `created_at` bigint DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `id` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Exportação de dados foi desmarcado.

-- Copiando estrutura para tabela helpdesk_local.attendance_reasons
DROP TABLE IF EXISTS `attendance_reasons`;
CREATE TABLE IF NOT EXISTS `attendance_reasons` (
  `id` int NOT NULL AUTO_INCREMENT,
  `parentId` int DEFAULT NULL,
  `name` varchar(255) NOT NULL,
  `description` text,
  `slaHours` int NOT NULL DEFAULT '48',
  `isActive` tinyint(1) NOT NULL DEFAULT '1',
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Exportação de dados foi desmarcado.

-- Copiando estrutura para tabela helpdesk_local.contracts
DROP TABLE IF EXISTS `contracts`;
CREATE TABLE IF NOT EXISTS `contracts` (
  `id` int NOT NULL AUTO_INCREMENT,
  `cooperadoId` int DEFAULT NULL,
  `name` varchar(255) NOT NULL,
  `city` varchar(100) NOT NULL,
  `state` varchar(2) NOT NULL,
  `status` enum('ativo','inativo') NOT NULL DEFAULT 'ativo',
  `validityDate` date DEFAULT NULL,
  `isSpecial` tinyint(1) NOT NULL DEFAULT '0',
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  `updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=20002 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Exportação de dados foi desmarcado.

-- Copiando estrutura para tabela helpdesk_local.cooperado_bank_data
DROP TABLE IF EXISTS `cooperado_bank_data`;
CREATE TABLE IF NOT EXISTS `cooperado_bank_data` (
  `id` int NOT NULL AUTO_INCREMENT,
  `cooperadoId` int NOT NULL,
  `bankCode` varchar(10) NOT NULL,
  `bankName` varchar(255) NOT NULL,
  `accountType` enum('salario','corrente','poupanca') NOT NULL,
  `agency` varchar(10) NOT NULL,
  `accountNumber` varchar(20) NOT NULL,
  `accountDigit` varchar(2) DEFAULT NULL,
  `pixKey` varchar(255) DEFAULT NULL,
  `isActive` tinyint(1) NOT NULL DEFAULT '1',
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  `updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Exportação de dados foi desmarcado.

-- Copiando estrutura para tabela helpdesk_local.cooperado_phones
DROP TABLE IF EXISTS `cooperado_phones`;
CREATE TABLE IF NOT EXISTS `cooperado_phones` (
  `id` int NOT NULL AUTO_INCREMENT,
  `cooperadoId` int NOT NULL,
  `phone` varchar(20) NOT NULL,
  `phoneType` enum('principal','secundario','whatsapp') NOT NULL DEFAULT 'principal',
  `isActive` tinyint(1) NOT NULL DEFAULT '1',
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  `updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Exportação de dados foi desmarcado.

-- Copiando estrutura para tabela helpdesk_local.cooperados
DROP TABLE IF EXISTS `cooperados`;
CREATE TABLE IF NOT EXISTS `cooperados` (
  `id` int NOT NULL AUTO_INCREMENT,
  `registrationNumber` bigint NOT NULL,
  `name` varchar(255) NOT NULL,
  `document` varchar(20) NOT NULL,
  `birthDate` date DEFAULT NULL,
  `admissionDate` date DEFAULT NULL,
  `associationDate` date DEFAULT NULL,
  `terminationDate` date DEFAULT NULL,
  `position` varchar(255) DEFAULT NULL,
  `status` enum('ativo','inativo','desligado') NOT NULL DEFAULT 'ativo',
  `contractId` int DEFAULT NULL,
  `email` varchar(255) DEFAULT NULL,
  `whatsappNumber` varchar(20) DEFAULT NULL,
  `secondaryPhone` varchar(20) DEFAULT NULL,
  `street` varchar(255) DEFAULT NULL,
  `addressNumber` varchar(20) DEFAULT NULL,
  `neighborhood` varchar(255) DEFAULT NULL,
  `complement` varchar(255) DEFAULT NULL,
  `city` varchar(255) DEFAULT NULL,
  `state` varchar(2) DEFAULT NULL,
  `zipCode` varchar(10) DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  `updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `cooperados_registrationNumber_unique` (`registrationNumber`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Exportação de dados foi desmarcado.

-- Copiando estrutura para tabela helpdesk_local.cooperativa_business_hours
DROP TABLE IF EXISTS `cooperativa_business_hours`;
CREATE TABLE IF NOT EXISTS `cooperativa_business_hours` (
  `id` int NOT NULL AUTO_INCREMENT,
  `cooperativaId` int DEFAULT NULL,
  `weekday` int NOT NULL,
  `openTime` varchar(5) DEFAULT NULL,
  `closeTime` varchar(5) DEFAULT NULL,
  `isClosed` tinyint(1) NOT NULL DEFAULT '0',
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `cooperativa_hours_unique_day` (`cooperativaId`,`weekday`),
  CONSTRAINT `cooperativa_hours_coop_fk` FOREIGN KEY (`cooperativaId`) REFERENCES `cooperativas` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=15 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Exportação de dados foi desmarcado.

-- Copiando estrutura para tabela helpdesk_local.cooperativa_holidays
DROP TABLE IF EXISTS `cooperativa_holidays`;
CREATE TABLE IF NOT EXISTS `cooperativa_holidays` (
  `id` int NOT NULL AUTO_INCREMENT,
  `cooperativaId` int DEFAULT NULL,
  `date` date NOT NULL,
  `name` varchar(255) NOT NULL,
  `isNational` tinyint(1) NOT NULL DEFAULT '0',
  `isRecurring` tinyint(1) NOT NULL DEFAULT '0',
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `cooperativa_holidays_unique_date` (`cooperativaId`,`date`,`name`),
  CONSTRAINT `cooperativa_holidays_coop_fk` FOREIGN KEY (`cooperativaId`) REFERENCES `cooperativas` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=12 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Exportação de dados foi desmarcado.

-- Copiando estrutura para tabela helpdesk_local.cooperativas
DROP TABLE IF EXISTS `cooperativas`;
CREATE TABLE IF NOT EXISTS `cooperativas` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `cnpj` varchar(20) NOT NULL,
  `email` varchar(255) DEFAULT NULL,
  `phone` varchar(32) DEFAULT NULL,
  `whatsapp` varchar(32) DEFAULT NULL,
  `street` varchar(255) DEFAULT NULL,
  `addressNumber` varchar(20) DEFAULT NULL,
  `neighborhood` varchar(255) DEFAULT NULL,
  `complement` varchar(255) DEFAULT NULL,
  `city` varchar(255) DEFAULT NULL,
  `state` varchar(2) DEFAULT NULL,
  `zipCode` varchar(10) DEFAULT NULL,
  `logoUrl` text,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `cooperativas_cnpj_unique` (`cnpj`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Exportação de dados foi desmarcado.

-- Copiando estrutura para tabela helpdesk_local.csat_surveys
DROP TABLE IF EXISTS `csat_surveys`;
CREATE TABLE IF NOT EXISTS `csat_surveys` (
  `id` int NOT NULL AUTO_INCREMENT,
  `ticketId` int NOT NULL,
  `cooperadoId` int NOT NULL,
  `rating` int DEFAULT NULL,
  `comment` text,
  `sentAt` timestamp NOT NULL DEFAULT (now()),
  `expiresAt` timestamp NOT NULL,
  `answeredAt` timestamp NULL DEFAULT NULL,
  `status` enum('pending','answered','expired') NOT NULL DEFAULT 'pending',
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Exportação de dados foi desmarcado.

-- Copiando estrutura para tabela helpdesk_local.departments
DROP TABLE IF EXISTS `departments`;
CREATE TABLE IF NOT EXISTS `departments` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `description` text,
  `responsibleUserId` int DEFAULT NULL,
  `isActive` tinyint(1) NOT NULL DEFAULT '1',
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=11 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Exportação de dados foi desmarcado.

-- Copiando estrutura para tabela helpdesk_local.email_accounts
DROP TABLE IF EXISTS `email_accounts`;
CREATE TABLE IF NOT EXISTS `email_accounts` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `email` varchar(320) NOT NULL,
  `fromAddress` varchar(320) DEFAULT NULL,
  `replyTo` varchar(320) DEFAULT NULL,
  `signature` text,
  `isDefault` tinyint(1) NOT NULL DEFAULT '0',
  `status` enum('inactive','testing','active','error') NOT NULL DEFAULT 'inactive',
  `departmentId` int DEFAULT NULL,
  `reasonId` int DEFAULT NULL,
  `ticketTypeId` int DEFAULT NULL,
  `criticityId` int DEFAULT NULL,
  `defaultContractId` int DEFAULT NULL,
  `maxAttachmentMb` int NOT NULL DEFAULT '10',
  `reopenClosedPolicy` enum('reopen','bounce') NOT NULL DEFAULT 'reopen',
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `email_accounts_email_unique` (`email`),
  KEY `email_accounts_department_fk` (`departmentId`),
  KEY `email_accounts_reason_fk` (`reasonId`),
  KEY `email_accounts_ticketType_fk` (`ticketTypeId`),
  KEY `email_accounts_criticity_fk` (`criticityId`),
  CONSTRAINT `email_accounts_criticity_fk` FOREIGN KEY (`criticityId`) REFERENCES `ticket_criticities` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `email_accounts_department_fk` FOREIGN KEY (`departmentId`) REFERENCES `departments` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `email_accounts_reason_fk` FOREIGN KEY (`reasonId`) REFERENCES `attendance_reasons` (`id`) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT `email_accounts_ticketType_fk` FOREIGN KEY (`ticketTypeId`) REFERENCES `ticket_types` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Exportação de dados foi desmarcado.

-- Copiando estrutura para tabela helpdesk_local.email_attachments
DROP TABLE IF EXISTS `email_attachments`;
CREATE TABLE IF NOT EXISTS `email_attachments` (
  `id` int NOT NULL AUTO_INCREMENT,
  `eventId` int NOT NULL,
  `fileName` varchar(255) NOT NULL,
  `mimeType` varchar(255) NOT NULL,
  `sizeBytes` int NOT NULL DEFAULT '0',
  `storageUrl` text,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `email_attachments_event_fk` (`eventId`),
  CONSTRAINT `email_attachments_event_fk` FOREIGN KEY (`eventId`) REFERENCES `email_events` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Exportação de dados foi desmarcado.

-- Copiando estrutura para tabela helpdesk_local.email_credentials
DROP TABLE IF EXISTS `email_credentials`;
CREATE TABLE IF NOT EXISTS `email_credentials` (
  `id` int NOT NULL AUTO_INCREMENT,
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
  `lastValidatedAt` timestamp NULL DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `email_credentials_account_protocol_unique` (`accountId`,`protocol`),
  CONSTRAINT `email_credentials_account_fk` FOREIGN KEY (`accountId`) REFERENCES `email_accounts` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Exportação de dados foi desmarcado.

-- Copiando estrutura para tabela helpdesk_local.email_events
DROP TABLE IF EXISTS `email_events`;
CREATE TABLE IF NOT EXISTS `email_events` (
  `id` int NOT NULL AUTO_INCREMENT,
  `accountId` int NOT NULL,
  `direction` enum('inbound','outbound') NOT NULL,
  `status` enum('received','sent','failed','skipped') NOT NULL,
  `messageId` varchar(255) DEFAULT NULL,
  `inReplyTo` varchar(255) DEFAULT NULL,
  `subject` varchar(500) DEFAULT NULL,
  `ticketId` int DEFAULT NULL,
  `error` text,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `email_events_account_fk` (`accountId`),
  KEY `email_events_ticket_fk` (`ticketId`),
  CONSTRAINT `email_events_account_fk` FOREIGN KEY (`accountId`) REFERENCES `email_accounts` (`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT `email_events_ticket_fk` FOREIGN KEY (`ticketId`) REFERENCES `tickets` (`id`) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Exportação de dados foi desmarcado.

-- Copiando estrutura para tabela helpdesk_local.email_test_logs
DROP TABLE IF EXISTS `email_test_logs`;
CREATE TABLE IF NOT EXISTS `email_test_logs` (
  `id` int NOT NULL AUTO_INCREMENT,
  `accountId` int NOT NULL,
  `type` enum('smtp','imap','pop3') NOT NULL,
  `success` tinyint(1) NOT NULL DEFAULT '0',
  `message` text,
  `details` json DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `email_test_logs_account_fk` (`accountId`),
  CONSTRAINT `email_test_logs_account_fk` FOREIGN KEY (`accountId`) REFERENCES `email_accounts` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Exportação de dados foi desmarcado.

-- Copiando estrutura para tabela helpdesk_local.profiles
DROP TABLE IF EXISTS `profiles`;
CREATE TABLE IF NOT EXISTS `profiles` (
  `id` int NOT NULL AUTO_INCREMENT,
  `userId` int NOT NULL,
  `fullName` varchar(255) NOT NULL,
  `nickname` varchar(120) DEFAULT NULL,
  `phone` varchar(32) DEFAULT NULL,
  `avatarUrl` text,
  `profileTypeId` int DEFAULT NULL,
  `departmentId` int DEFAULT NULL,
  `isActive` tinyint(1) NOT NULL DEFAULT '1',
  `isOnLeave` tinyint(1) NOT NULL DEFAULT '0',
  `leaveStartDate` date DEFAULT NULL,
  `leaveEndDate` date DEFAULT NULL,
  `passwordExpiresAt` timestamp NULL DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  `updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=24 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Exportação de dados foi desmarcado.

-- Copiando estrutura para tabela helpdesk_local.quick_messages
DROP TABLE IF EXISTS `quick_messages`;
CREATE TABLE IF NOT EXISTS `quick_messages` (
  `id` int NOT NULL AUTO_INCREMENT,
  `title` varchar(100) NOT NULL,
  `content` text NOT NULL,
  `category` varchar(50) DEFAULT NULL,
  `active` tinyint(1) NOT NULL DEFAULT '1',
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  `updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Exportação de dados foi desmarcado.

-- Copiando estrutura para tabela helpdesk_local.ticket_criticities
DROP TABLE IF EXISTS `ticket_criticities`;
CREATE TABLE IF NOT EXISTS `ticket_criticities` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `slaMinutes` int DEFAULT NULL,
  `color` varchar(32) DEFAULT NULL,
  `isActive` tinyint(1) NOT NULL DEFAULT '1',
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `isDefault` tinyint(1) NOT NULL DEFAULT '0',
  PRIMARY KEY (`id`),
  UNIQUE KEY `ticket_criticities_name_unique` (`name`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Exportação de dados foi desmarcado.

-- Copiando estrutura para tabela helpdesk_local.ticket_history
DROP TABLE IF EXISTS `ticket_history`;
CREATE TABLE IF NOT EXISTS `ticket_history` (
  `id` int NOT NULL AUTO_INCREMENT,
  `ticketId` int NOT NULL,
  `userId` int NOT NULL,
  `action` varchar(100) NOT NULL,
  `oldValue` text,
  `newValue` text,
  `comment` text,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=81 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Exportação de dados foi desmarcado.

-- Copiando estrutura para tabela helpdesk_local.ticket_messages
DROP TABLE IF EXISTS `ticket_messages`;
CREATE TABLE IF NOT EXISTS `ticket_messages` (
  `id` int NOT NULL AUTO_INCREMENT,
  `ticketId` int NOT NULL,
  `senderType` enum('cooperado','atendente','sistema') NOT NULL,
  `senderId` int DEFAULT NULL,
  `message` text NOT NULL,
  `mediaUrl` text,
  `whatsappMessageId` varchar(255) DEFAULT NULL,
  `isFromWhatsapp` tinyint(1) NOT NULL DEFAULT '0',
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=64 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Exportação de dados foi desmarcado.

-- Copiando estrutura para tabela helpdesk_local.ticket_service_types
DROP TABLE IF EXISTS `ticket_service_types`;
CREATE TABLE IF NOT EXISTS `ticket_service_types` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `department` varchar(255) NOT NULL DEFAULT 'Atendimento',
  `slaMinutes` int DEFAULT NULL,
  `color` varchar(32) DEFAULT NULL,
  `isActive` tinyint(1) NOT NULL DEFAULT '1',
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `acronym` varchar(20) NOT NULL DEFAULT '',
  PRIMARY KEY (`id`),
  UNIQUE KEY `ticket_service_types_name_unique` (`name`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Exportação de dados foi desmarcado.

-- Copiando estrutura para tabela helpdesk_local.ticket_statuses
DROP TABLE IF EXISTS `ticket_statuses`;
CREATE TABLE IF NOT EXISTS `ticket_statuses` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `slaMinutes` int DEFAULT NULL,
  `color` varchar(32) DEFAULT NULL,
  `isActive` tinyint(1) NOT NULL DEFAULT '1',
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `ticket_statuses_name_unique` (`name`)
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Exportação de dados foi desmarcado.

-- Copiando estrutura para tabela helpdesk_local.ticket_time_tracking
DROP TABLE IF EXISTS `ticket_time_tracking`;
CREATE TABLE IF NOT EXISTS `ticket_time_tracking` (
  `id` int NOT NULL AUTO_INCREMENT,
  `ticketId` int NOT NULL,
  `departmentId` int NOT NULL,
  `userId` int NOT NULL,
  `startedAt` timestamp NOT NULL DEFAULT (now()),
  `pausedAt` timestamp NULL DEFAULT NULL,
  `resumedAt` timestamp NULL DEFAULT NULL,
  `finishedAt` timestamp NULL DEFAULT NULL,
  `totalSeconds` int NOT NULL DEFAULT '0',
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Exportação de dados foi desmarcado.

-- Copiando estrutura para tabela helpdesk_local.ticket_types
DROP TABLE IF EXISTS `ticket_types`;
CREATE TABLE IF NOT EXISTS `ticket_types` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `color` varchar(32) DEFAULT NULL,
  `isActive` tinyint(1) NOT NULL DEFAULT '1',
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `isDefault` tinyint(1) NOT NULL DEFAULT '0',
  PRIMARY KEY (`id`),
  UNIQUE KEY `ticket_types_name_unique` (`name`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Exportação de dados foi desmarcado.

-- Copiando estrutura para tabela helpdesk_local.tickets
DROP TABLE IF EXISTS `tickets`;
CREATE TABLE IF NOT EXISTS `tickets` (
  `id` int NOT NULL AUTO_INCREMENT,
  `protocol` varchar(20) NOT NULL,
  `cooperadoId` int DEFAULT NULL,
  `contractId` int NOT NULL,
  `reasonId` int NOT NULL,
  `status` enum('aberto','em_andamento','aguardando_cooperado','aguardando_departamento','resolvido','fechado','fechado_sem_interacao') NOT NULL DEFAULT 'aberto',
  `priority` enum('baixa','media','alta','urgente') NOT NULL DEFAULT 'media',
  `description` text NOT NULL,
  `assignedTo` int DEFAULT NULL,
  `currentDepartmentId` int NOT NULL,
  `slaDeadline` timestamp NULL DEFAULT NULL,
  `lastInteractionAt` timestamp NULL DEFAULT (now()),
  `openedAt` timestamp NOT NULL DEFAULT (now()),
  `closedAt` timestamp NULL DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  `updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `tickets_protocol_unique` (`protocol`),
  KEY `tickets_currentDepartmentId_departments_id_fk` (`currentDepartmentId`),
  CONSTRAINT `tickets_currentDepartmentId_departments_id_fk` FOREIGN KEY (`currentDepartmentId`) REFERENCES `departments` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=45 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Exportação de dados foi desmarcado.

-- Copiando estrutura para tabela helpdesk_local.user_profile_types
DROP TABLE IF EXISTS `user_profile_types`;
CREATE TABLE IF NOT EXISTS `user_profile_types` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `description` text,
  `role` enum('user','admin','SuperAdmin','gerente','atendente') NOT NULL DEFAULT 'user',
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  `updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Exportação de dados foi desmarcado.

-- Copiando estrutura para tabela helpdesk_local.users
DROP TABLE IF EXISTS `users`;
CREATE TABLE IF NOT EXISTS `users` (
  `id` int NOT NULL AUTO_INCREMENT,
  `openId` varchar(64) NOT NULL,
  `name` text,
  `email` varchar(320) DEFAULT NULL,
  `loginMethod` varchar(64) DEFAULT NULL,
  `role` enum('user','admin','SuperAdmin','gerente','atendente') NOT NULL DEFAULT 'user',
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  `updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  `lastSignedIn` timestamp NOT NULL DEFAULT (now()),
  `isEmailVerified` tinyint(1) NOT NULL DEFAULT '0',
  PRIMARY KEY (`id`),
  UNIQUE KEY `users_openId_unique` (`openId`),
  UNIQUE KEY `users_email_unique` (`email`)
) ENGINE=InnoDB AUTO_INCREMENT=10260 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Exportação de dados foi desmarcado.

-- Copiando estrutura para tabela helpdesk_local.whatsapp_sessions
DROP TABLE IF EXISTS `whatsapp_sessions`;
CREATE TABLE IF NOT EXISTS `whatsapp_sessions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `sessionName` varchar(100) NOT NULL,
  `phoneNumber` varchar(20) DEFAULT NULL,
  `qrCode` text,
  `status` enum('disconnected','qr_ready','connected') NOT NULL DEFAULT 'disconnected',
  `connectedAt` timestamp NULL DEFAULT NULL,
  `disconnectedAt` timestamp NULL DEFAULT NULL,
  `sessionData` json DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  `updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=238 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

-- Exportação de dados foi desmarcado.

/*!40103 SET TIME_ZONE=IFNULL(@OLD_TIME_ZONE, 'system') */;
/*!40101 SET SQL_MODE=IFNULL(@OLD_SQL_MODE, '') */;
/*!40014 SET FOREIGN_KEY_CHECKS=IFNULL(@OLD_FOREIGN_KEY_CHECKS, 1) */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40111 SET SQL_NOTES=IFNULL(@OLD_SQL_NOTES, 1) */;
