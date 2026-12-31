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
docker compose up -d
```

push 
```
echo $GITHUB_PRIVAT_ACCESS_TOKEN | docker login ghcr.io -u USERNAME --password-stdin

docker tag lanloft-frontend:latest ghcr.io/mrwook/lanloft-frontend:latest
docker tag lanloft-backend:latest ghcr.io/mrwook/lanloft-backend:latest

docker push ghcr.io/mrwook/lanloft-frontend:latest
docker push ghcr.io/mrwook/lanloft-backend:latest
```

Idee für preview modus:
neue seite preview mode
dort kann man sich eine preview zusammen bauen
sprich wir bauen usn ein array mit navigation urls und timeouts zusammen
[
{
    url: '/',
    timeout: 5000,
},
{
    url: '/gaming/playing',
    timeout: 6000,
}
{
url: '/general/faq',
timeout: 3000,
}
]
Dann kann man auf starten klicken und der navigiert solange hin und her bis es ein mausklick gibt
das preview array wird im localstorage gespeichert


## create db
create DATABASE lanloft CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
create USER 'lanloft' IDENTIFIED BY 'sdfsdf';
grant USAGE ON . TO 'lanloft'@localhost IDENTIFIED BY 'dsfsdf';
grant all privileges on lanloft.* TO 'lanloft'@localhost;
grant USAGE ON . TO 'lanloft'@127.0.0.1 IDENTIFIED BY 'sdfsdf';
grant all privileges on lanloft.* TO 'lanloft'@'%';
FLUSH PRIVILEGES;
