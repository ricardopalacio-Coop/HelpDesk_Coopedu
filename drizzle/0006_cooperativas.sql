CREATE TABLE `cooperativas` (
  `id` int AUTO_INCREMENT PRIMARY KEY,
  `name` varchar(255) NOT NULL,
  `cnpj` varchar(20) NOT NULL,
  `email` varchar(255),
  `phone` varchar(32),
  `whatsapp` varchar(32),
  `street` varchar(255),
  `addressNumber` varchar(20),
  `neighborhood` varchar(255),
  `complement` varchar(255),
  `city` varchar(255),
  `state` varchar(2),
  `zipCode` varchar(10),
  `logoUrl` text,
  `createdAt` timestamp DEFAULT CURRENT_TIMESTAMP NOT NULL,
  `updatedAt` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP NOT NULL,
  UNIQUE KEY `cooperativas_cnpj_unique` (`cnpj`)
);



