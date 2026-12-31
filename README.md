# LanLoft

curl -X POST -F ‘data=./apps/frontend/public/image-not-found.png’ http:/localhost:3000/api/files

local
admin
***REMOVED***

stage
admin
rNoLJUqW566H


## docker

build
```
docker build -t lanloft-frontend -f ./apps/frontend/Dockerfile .
docker build -t lanloft-backend -f ./apps/backend/Dockerfile .
```

run
```
docker run -i --init -p 2999:2999 lanloft-frontend
docker run -i --init -p 3000:3000 -e APP_ENV=stage lanloft-backend
```