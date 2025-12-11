CREATE TABLE `cooperativa_business_hours` (
  `id` int AUTO_INCREMENT PRIMARY KEY,
  `cooperativaId` int,
  `weekday` int NOT NULL,
  `openTime` varchar(5),
  `closeTime` varchar(5),
  `isClosed` boolean NOT NULL DEFAULT false,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY `cooperativa_hours_unique_day` (`cooperativaId`, `weekday`),
  CONSTRAINT `cooperativa_hours_coop_fk` FOREIGN KEY (`cooperativaId`) REFERENCES `cooperativas`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE `cooperativa_holidays` (
  `id` int AUTO_INCREMENT PRIMARY KEY,
  `cooperativaId` int,
  `date` date NOT NULL,
  `name` varchar(255) NOT NULL,
  `isNational` boolean NOT NULL DEFAULT false,
  `isRecurring` boolean NOT NULL DEFAULT false,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY `cooperativa_holidays_unique_date` (`cooperativaId`, `date`, `name`),
  CONSTRAINT `cooperativa_holidays_coop_fk` FOREIGN KEY (`cooperativaId`) REFERENCES `cooperativas`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;



