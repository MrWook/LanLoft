-- the targets of items and bundles deleted before their delete removed the targets too (a target has no foreign key,
-- see discountTargets.ts). The discount dialog keeps a target it doesn't know, so these would stay forever.
DELETE FROM `discountTargets` WHERE `kind` = 'item' AND NOT EXISTS (SELECT 1 FROM `items` WHERE `items`.`id` = `discountTargets`.`targetId`);
--> statement-breakpoint
DELETE FROM `discountTargets` WHERE `kind` = 'itemGroup' AND NOT EXISTS (SELECT 1 FROM `itemGroups` WHERE `itemGroups`.`id` = `discountTargets`.`targetId`);
