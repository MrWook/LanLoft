-- The routes of these permissions are gone, so their rows and with them every group's grant go too
DELETE FROM `permissions` WHERE `name` IN ('filesCreate', 'filesDelete');
