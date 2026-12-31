# LanLoft

## Dev

### Setup datebase

1. Start docker with `docker compose up -d`
2. Generate migration files `yarn migrate:generate`
3. Apply migration files to DB `yarn migrate:apply`
4. Fill database with seed data `yarn db:seed`

### Swagger

Can be accessed with http://localhost:3000/documentation/


Add new menu point:
- add to table `menu`
- add in frontend to file getMenu


## ETI game images
- use https://upscayl.org/ to upscale images with x4 and than again with x2
- use https://tinypng.com/ to reduce image size. Beware you can only use 20 images per ip
- 