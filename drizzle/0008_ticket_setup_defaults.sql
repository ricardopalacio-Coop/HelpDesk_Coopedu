ALTER TABLE `ticket_service_types`
  ADD COLUMN `acronym` varchar(20) NOT NULL DEFAULT '';

ALTER TABLE `ticket_types`
  ADD COLUMN `isDefault` boolean NOT NULL DEFAULT false;

ALTER TABLE `ticket_criticities`
  ADD COLUMN `isDefault` boolean NOT NULL DEFAULT false;



