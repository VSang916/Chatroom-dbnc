# Chillin-Chatroom - Local Run with CNPG

## Muc tieu

Chay `Chillin-Chatroom` tren may local, nhung luu du lieu vao PostgreSQL replication cluster dang chay bang CloudNativePG trong lab K3s.

## Trang thai hien tai

Da sua xong de luong chinh chay duoc:

- frontend React chay local
- backend Node.js chay local
- backend noi Redis local
- backend noi PostgreSQL CNPG qua `NodePort`
- REST API chay
- Socket.IO join room, message history, send message, typing va room member list chay
- build client pass

Da verify runtime:

- `GET /health` pass
- socket smoke test pass
- auth register pass
- create room pass
- room list pass

## Endpoint dang dung

### Frontend

- URL: `http://localhost:3000`

### Backend

- URL: `http://localhost:5000`
- `http://localhost:5000/` chi la backend root va se tra `Server is running!`

### PostgreSQL CNPG

- Host: `192.168.111.130`
- Port: `30433`
- Database: `appdb`
- Username: `appuser`
- Password: dang duoc dat trong `server/.env`

## Redis local

Backend can Redis de quan ly session, presence va Socket.IO adapter.

Redis local dang duoc chay bang:

```powershell
podman run -d --name chillin-redis -p 6379:6379 redis:7-alpine
```

Neu container da ton tai:

```powershell
podman start chillin-redis
```

## Cau hinh server local

`server/.env` da duoc tao san de tro vao CNPG va tat MinIO.

Server nay da duoc sua de nap `.env` bang `dotenv`, nen chay local khong can export env thu cong nua.

## Cach chay

### Server

```powershell
cd server
npm install
npm start
```

### Client

```powershell
cd client
npm install
npm start
```

## Cac thay doi chinh da duoc sua

### Backend

- `auth.js` chuyen sang DB-backed thay vi JSON file
- `rooms.js` chuyen sang DB-backed thay vi JSON file
- `Message.create()` duoc sua de insert dung `room_id` va `user_id`
- `Room.create()` duoc sua de ghi them `slug`
- `Reaction.js` duoc sua de dung bang `message_reactions`
- them `dotenv` va nap `server/.env`
- websocket auth chuyen sang optional token thay vi bat buoc
- websocket flow duoc lam lai de tuong thich voi client hien tai:
  - `join`
  - `sendMessage`
  - `typing`
  - `stopTyping`
- van giu Redis cho session/presence
- room `lobby` co the auto-create khi join lan dau

### Frontend

- bo hardcode API/socket endpoint vao `client/src/config.js`
- socket hook gui `authToken` neu co
- sua loop reconnect/disconnect do callback bi tao lai sau moi render
- `RoomList` va `Auth` dung chung config endpoint
- build client pass sau khi sua

## Ghi chu van hanh

- `localhost:5000` la backend, khong phai trang UI chinh
- trang UI chinh la `localhost:3000`
- CNPG dang duoc dung theo huong `replication-only`
- app nay hien da hop voi demo ghi doc du lieu qua PostgreSQL replication

## Ghi chu trung thuc

Luong chinh da chay duoc. Tuy nhien mot so tinh nang UI nang hon nhu file upload/reaction/reply van chua duoc verify end-to-end de xem nhu production-ready.

Cho muc tieu demo chat + luu du lieu vao PostgreSQL replication thi trang thai hien tai la du dung.
