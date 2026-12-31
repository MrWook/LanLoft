-- A pasted image was stored with the absolute url of the API (e.g. ![x.png](http://192.168.0.2:3000/public/files/x.png)),
-- which broke once the API moved to another address. It is stored relative now, the markdown renderer puts the API url
-- of the moment in front, so the images stored before get the relative path as well.
UPDATE `markupContent` SET `content` = REGEXP_REPLACE(`content`, '(!\\[[^\\]]*\\]\\()https?://[^/)\\s]+/public/files/', '\\1/public/files/');
--> statement-breakpoint
UPDATE `gameInformation` SET `content` = REGEXP_REPLACE(`content`, '(!\\[[^\\]]*\\]\\()https?://[^/)\\s]+/public/files/', '\\1/public/files/');
