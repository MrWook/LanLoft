-- The admin logs page was never built, so its menu entry goes away.
DELETE FROM `menu` WHERE `titleKey` = 'logs';
