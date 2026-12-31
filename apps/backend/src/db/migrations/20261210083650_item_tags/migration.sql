CREATE TABLE `itemTagAssociations` (
	`itemId` int NOT NULL,
	`itemTagId` int NOT NULL,
	CONSTRAINT PRIMARY KEY(`itemId`,`itemTagId`)
);
--> statement-breakpoint
CREATE TABLE `itemTags` (
	`id` int PRIMARY KEY,
	`key` varchar(32) NOT NULL,
	`kind` enum('diet','content','allergen') NOT NULL,
	CONSTRAINT `key_unique` UNIQUE INDEX(`key`)
);
--> statement-breakpoint
ALTER TABLE `itemTagAssociations` ADD CONSTRAINT `itemTagAssociations_itemId_items_id_fkey` FOREIGN KEY (`itemId`) REFERENCES `items`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE `itemTagAssociations` ADD CONSTRAINT `itemTagAssociations_itemTagId_itemTags_id_fkey` FOREIGN KEY (`itemTagId`) REFERENCES `itemTags`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
--> statement-breakpoint
-- A database seeded before the tags gets them here, as the seed runs only while the settings are empty. A fresh database
-- has no settings yet, as the migrations run before the seed, which inserts the tags there: this must not insert into it.
INSERT IGNORE INTO `itemTags` (`id`, `key`, `kind`)
SELECT `id`, `key`, `kind` FROM (
  SELECT 1 AS `id`, 'vegetarian' AS `key`, 'diet' AS `kind`
  UNION ALL SELECT 2, 'vegan', 'diet'
  UNION ALL SELECT 3, 'caffeine', 'content'
  UNION ALL SELECT 4, 'alcohol', 'content'
  UNION ALL SELECT 5, 'gluten', 'allergen'
  UNION ALL SELECT 6, 'crustaceans', 'allergen'
  UNION ALL SELECT 7, 'eggs', 'allergen'
  UNION ALL SELECT 8, 'fish', 'allergen'
  UNION ALL SELECT 9, 'peanuts', 'allergen'
  UNION ALL SELECT 10, 'soy', 'allergen'
  UNION ALL SELECT 11, 'milk', 'allergen'
  UNION ALL SELECT 12, 'nuts', 'allergen'
  UNION ALL SELECT 13, 'celery', 'allergen'
  UNION ALL SELECT 14, 'mustard', 'allergen'
  UNION ALL SELECT 15, 'sesame', 'allergen'
  UNION ALL SELECT 16, 'sulphites', 'allergen'
  UNION ALL SELECT 17, 'lupin', 'allergen'
  UNION ALL SELECT 18, 'molluscs', 'allergen'
) AS `tags` WHERE EXISTS (SELECT 1 FROM `settings`);
