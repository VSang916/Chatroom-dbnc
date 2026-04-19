# Bao cao Co so du lieu - Chillin Chatroom

## Pham vi bao cao

Bao cao nay tap trung vao phan co so du lieu cua du an `Chillin-Chatroom`. He thong tong the con su dung `Redis` de phuc vu session, presence va cache, nhung trong tam cua mon hoc la `PostgreSQL` chay tren `CloudNativePG` voi mo hinh `replication`.

He thong hien tai duoc trien khai theo mo hinh:

- Ung dung chat chay local tren may phat trien.
- Co so du lieu PostgreSQL chay tren cum `K3s` qua `CloudNativePG`.
- Cluster PostgreSQL co `3 instance`: `1 primary + 2 standby`.
- Ung dung ket noi toi dich vu read-write cua cluster qua `NodePort 30433`.

Nguon schema thuc te:

- `server/database/migrations.js`
- `server/database/migrate.js`
- `server/database/seed.js`

## 1. Tai lieu phan tich

### 1.1. Tai lieu thiet ke co so du lieu

#### a. Phan tich thuc te

##### Thuc the

- `users`: quan ly thong tin nguoi dung, xac thuc, avatar, trang thai hoat dong.
- `rooms`: quan ly phong chat, quyen rieng tu, mo ta va cau hinh phong.
- `room_members`: bang lien ket nhieu-nhieu giua nguoi dung va phong, luu vai tro thanh vien va thong tin doc/thong bao.
- `messages`: luu noi dung tin nhan, loai tin nhan, quan he tra loi va metadata bo sung.
- `message_reactions`: luu phan ung emoji cua nguoi dung tren tung tin nhan.
- `attachments`: luu metadata cua file dinh kem gan voi tin nhan.
- `sessions`: luu phien ket noi de ho tro reconnection/dong bo session. Trong phien ban hien tai, phan session runtime chu yeu nam o Redis; bang nay dong vai tro bo sung va san sang mo rong.

##### Thuoc tinh

- `users`: thong tin dinh danh (`id`, `username`, `email`), xac thuc (`password`), ho so (`avatar`, `display_name`, `avatar_url`), hien dien (`status`, `status_message`, `last_seen_at`), quan tri he thong (`is_guest`, `created_at`, `updated_at`).
- `rooms`: thong tin dinh danh (`id`, `name`, `slug`), hien thi (`description`, `theme_color`, `icon`), cau hinh (`max_members`, `settings`, `is_archived`), bao mat (`is_private`, `password`), thong tin quan tri (`creator`, `member_count`, `created_at`, `updated_at`).
- `room_members`: khoa lien ket (`room_id`, `user_id`) va thuoc tinh thanh vien (`role`, `nickname`, `notifications`, `joined_at`, `last_read_at`).
- `messages`: khoa dinh danh (`id`), khoa ngoai (`room_id`, `user_id`, `reply_to_id`), thong tin du lieu (`text`, `type`, `metadata`), thong tin truy van nhanh (`room_name`, `username`), thong tin trang thai (`is_edited`, `edited_at`, `is_deleted`), thong tin thoi gian (`timestamp`, `created_at`).
- `message_reactions`: khoa lien ket (`message_id`, `user_id`, `emoji`) va thong tin truy van nhanh (`username`, `created_at`).
- `attachments`: metadata tep dinh kem (`file_name`, `file_size`, `mime_type`, `url`, `thumbnail_url`, `width`, `height`).
- `sessions`: dinh danh phien (`id`), nguoi dung (`username`), ket noi socket (`socket_id`), phong hien tai (`room_name`), moc thoi gian (`created_at`, `last_seen`).

##### Rang buoc, quan he cua thuc the

```mermaid
erDiagram
    USERS ||--o{ ROOM_MEMBERS : tham_gia
    ROOMS ||--o{ ROOM_MEMBERS : chua
    USERS ||--o{ MESSAGES : gui
    ROOMS ||--o{ MESSAGES : chua
    MESSAGES ||--o{ MESSAGES : reply_to
    MESSAGES ||--o{ MESSAGE_REACTIONS : nhan
    USERS ||--o{ MESSAGE_REACTIONS : tao
    MESSAGES ||--o{ ATTACHMENTS : dinh_kem
```

Rang buoc chinh:

- `users.username` duy nhat, khong rong.
- `users.email` duy nhat, cho phep `NULL`.
- `rooms.name` duy nhat, `rooms.slug` duy nhat.
- `room_members` dung khoa chinh kep `(room_id, user_id)` de tranh trung thanh vien trong cung mot phong.
- `messages.room_id` bat buoc tham chieu `rooms.id`.
- `messages.user_id` bat buoc tham chieu `users.id`.
- `messages.reply_to_id` tu tham chieu `messages.id`, xoa message goc thi dat `NULL`.
- `message_reactions` dung khoa chinh kep `(message_id, user_id, emoji)` de dam bao moi user chi duoc tha cung mot emoji mot lan tren moi message.
- `attachments.message_id` bat buoc tham chieu `messages.id`.
- `ON DELETE CASCADE` duoc dung o cac bang lien ket de xoa phong/message thi du lieu phu troi theo.
- `CHECK` duoc dung cho `users.status`, `room_members.role`, `room_members.notifications`, `messages.type`.

#### b. Xay dung luoc do quan he + chuan hoa luoc do

##### Luoc do logic

Luoc do logic cua he thong:

- `USERS(id PK, username AK, password, email AK, avatar, display_name, avatar_url, status, status_message, last_seen_at, is_guest, created_at, updated_at)`
- `ROOMS(id PK, name AK, slug AK, description, theme_color, icon, max_members, is_archived, settings, creator, is_private, password, member_count, created_at, updated_at)`
- `ROOM_MEMBERS(room_id FK -> ROOMS.id, user_id FK -> USERS.id, role, nickname, notifications, joined_at, last_read_at, PK(room_id, user_id))`
- `MESSAGES(id PK, room_id FK -> ROOMS.id, user_id FK -> USERS.id, room_name FK -> ROOMS.name, username, text, type, reply_to_id FK -> MESSAGES.id, metadata, is_edited, edited_at, is_deleted, timestamp, created_at)`
- `MESSAGE_REACTIONS(message_id FK -> MESSAGES.id, user_id FK -> USERS.id, emoji, username, created_at, PK(message_id, user_id, emoji))`
- `ATTACHMENTS(id PK, message_id FK -> MESSAGES.id, file_name, file_size, mime_type, url, thumbnail_url, width, height, created_at)`
- `SESSIONS(id PK, username, socket_id, room_name, created_at, last_seen)`

##### Chuan hoa

Luoc do logic duoc thiet ke theo huong dat den `3NF` cho cac bang nghiep vu cot loi:

- `1NF`: moi cot deu mang gia tri nguyen tu, khong co nhom lap trong mot cot. Du lieu linh hoat duoc dua vao `JSONB` (`rooms.settings`, `messages.metadata`) thay vi co cot lap vo han.
- `2NF`: cac bang co khoa kep nhu `room_members` va `message_reactions` chi luu thuoc tinh phu thuoc vao toan bo khoa, khong phu thuoc mot phan vao tung thanh phan khoa.
- `3NF`: thong tin nguoi dung, phong, thanh vien, tin nhan, phan ung duoc tach thanh cac thuc the rieng. Vi du: thong tin phong khong dat trong bang tin nhan; thong tin nguoi dung khong dat trong bang thanh vien ngoai cac cot truyen tai co y do hieu nang.

Ghi chu ky thuat quan trong:

- Luoc do logic da chuan hoa.
- Luoc do vat ly co chap nhan `phi chuan hoa co kiem soat` o mot so cot de toi uu truy van va payload realtime, cu the la `messages.room_name`, `messages.username`, `message_reactions.username`, `rooms.member_count`.
- Day la su danh doi co y do giua tinh chuan hoa va hieu nang doc trong bai toan chat realtime.

##### Luoc do vat ly

Luoc do vat ly hien tai duoc trien khai trong `PostgreSQL` tren `CloudNativePG`:

- DBMS: `PostgreSQL`
- Nen tang: `K3s + CloudNativePG`
- Cluster: `postgres-cluster`
- So instance: `3` (`1 primary + 2 standby`)
- Database khoi tao: `appdb`
- Database owner: `appuser`
- Ket noi ngoai cum: `192.168.111.130:30433`
- Kich thuoc luu tru mac dinh: `5Gi / instance`

Du lieu vat ly su dung cac kieu du lieu chinh sau:

- `SERIAL` cho khoa chinh tang tu dong.
- `VARCHAR`, `TEXT` cho du lieu van ban.
- `BOOLEAN` cho co hieu logic.
- `TIMESTAMP` cho moc thoi gian.
- `JSONB` cho cau hinh va metadata mo rong.
- `BIGINT` cho kich thuoc tep tin.

##### Data Dictionary

**Bang `users`**

Muc dich: luu thong tin tai khoan, dang nhap va trang thai hien dien cua nguoi dung.

| Cot | Kieu du lieu | Muc dich | Rang buoc |
| --- | --- | --- | --- |
| `id` | `SERIAL` | Ma nguoi dung | `PK` |
| `username` | `VARCHAR(50)` | Ten dang nhap / dinh danh hien thi chinh | `UNIQUE`, `NOT NULL` |
| `password` | `VARCHAR(255)` | Mat khau da bam | `NOT NULL` |
| `email` | `VARCHAR(255)` | Email nguoi dung | `UNIQUE`, cho phep `NULL` |
| `avatar` | `TEXT` | URL avatar chinh | cho phep `NULL` |
| `display_name` | `VARCHAR(100)` | Ten hien thi than thien | cho phep `NULL` |
| `avatar_url` | `TEXT` | URL avatar mo rong / du phong | cho phep `NULL` |
| `status` | `VARCHAR(20)` | Trang thai hien dien | `DEFAULT 'offline'`, `CHECK` |
| `status_message` | `TEXT` | Ghi chu trang thai | cho phep `NULL` |
| `last_seen_at` | `TIMESTAMP` | Lan cuoi hoat dong | cho phep `NULL` |
| `created_at` | `TIMESTAMP` | Thoi diem tao tai khoan | `DEFAULT CURRENT_TIMESTAMP` |
| `updated_at` | `TIMESTAMP` | Thoi diem cap nhat tai khoan | `DEFAULT CURRENT_TIMESTAMP` |
| `is_guest` | `BOOLEAN` | Danh dau guest hay tai khoan chinh thuc | `DEFAULT FALSE` |

**Bang `rooms`**

Muc dich: luu phong chat va cac cau hinh nghiep vu cua phong.

| Cot | Kieu du lieu | Muc dich | Rang buoc |
| --- | --- | --- | --- |
| `id` | `SERIAL` | Ma phong | `PK` |
| `name` | `VARCHAR(100)` | Ten phong dung trong URL va join room | `UNIQUE`, `NOT NULL` |
| `slug` | `VARCHAR(120)` | Bien the khong dau / than thien URL | `UNIQUE`, `NOT NULL` |
| `description` | `TEXT` | Mo ta phong | cho phep `NULL` |
| `theme_color` | `VARCHAR(7)` | Mau chu de (hex) | cho phep `NULL` |
| `icon` | `VARCHAR(50)` | Bieu tuong phong | cho phep `NULL` |
| `max_members` | `INTEGER` | Gioi han thanh vien | cho phep `NULL` |
| `is_archived` | `BOOLEAN` | Danh dau phong da luu tru | `DEFAULT FALSE` |
| `settings` | `JSONB` | Cau hinh mo rong cua phong | `DEFAULT '{}'::jsonb` |
| `creator` | `VARCHAR(50)` | Username nguoi tao phong | cho phep `NULL` |
| `is_private` | `BOOLEAN` | Danh dau phong rieng tu | `DEFAULT FALSE` |
| `password` | `VARCHAR(255)` | Mat khau phong neu la private room | cho phep `NULL` |
| `member_count` | `INTEGER` | So thanh vien hien tai / cache tong hop | `DEFAULT 0` |
| `created_at` | `TIMESTAMP` | Thoi diem tao phong | `DEFAULT CURRENT_TIMESTAMP` |
| `updated_at` | `TIMESTAMP` | Thoi diem cap nhat phong | `DEFAULT CURRENT_TIMESTAMP` |

**Bang `room_members`**

Muc dich: quan ly quan he nhieu-nhieu giua nguoi dung va phong, dong thoi luu vai tro va trang thai thong bao.

| Cot | Kieu du lieu | Muc dich | Rang buoc |
| --- | --- | --- | --- |
| `room_id` | `INTEGER` | Ma phong | `PK`, `FK -> rooms.id`, `NOT NULL` |
| `user_id` | `INTEGER` | Ma nguoi dung | `PK`, `FK -> users.id`, `NOT NULL` |
| `role` | `VARCHAR(20)` | Vai tro trong phong | `DEFAULT 'member'`, `CHECK` |
| `nickname` | `VARCHAR(100)` | Biet danh rieng trong phong | cho phep `NULL` |
| `notifications` | `VARCHAR(20)` | Muc thong bao | `DEFAULT 'all'`, `CHECK` |
| `joined_at` | `TIMESTAMP` | Thoi diem tham gia phong | `DEFAULT CURRENT_TIMESTAMP` |
| `last_read_at` | `TIMESTAMP` | Moc doc cuoi cung | cho phep `NULL` |

**Bang `messages`**

Muc dich: luu noi dung tin nhan va cac metadata can cho chat realtime.

| Cot | Kieu du lieu | Muc dich | Rang buoc |
| --- | --- | --- | --- |
| `id` | `SERIAL` | Ma tin nhan | `PK` |
| `room_id` | `INTEGER` | Ma phong | `FK -> rooms.id`, `NOT NULL` |
| `user_id` | `INTEGER` | Ma nguoi gui | `FK -> users.id`, `NOT NULL` |
| `room_name` | `VARCHAR(100)` | Ten phong de truy van/doc payload nhanh | `FK -> rooms.name`, `NOT NULL` |
| `username` | `VARCHAR(50)` | Username nguoi gui de doc payload nhanh | `NOT NULL` |
| `text` | `TEXT` | Noi dung tin nhan | `NOT NULL` |
| `type` | `VARCHAR(20)` | Loai tin nhan | `DEFAULT 'text'`, `CHECK` |
| `reply_to_id` | `INTEGER` | Ma tin nhan duoc tra loi | `FK -> messages.id`, cho phep `NULL` |
| `metadata` | `JSONB` | Metadata mo rong | `DEFAULT '{}'::jsonb` |
| `is_edited` | `BOOLEAN` | Danh dau da sua | `DEFAULT FALSE` |
| `edited_at` | `TIMESTAMP` | Thoi diem sua | cho phep `NULL` |
| `is_deleted` | `BOOLEAN` | Danh dau xoa mem | `DEFAULT FALSE` |
| `timestamp` | `TIMESTAMP` | Moc thoi gian nghiep vu | `DEFAULT CURRENT_TIMESTAMP` |
| `created_at` | `TIMESTAMP` | Thoi diem tao ban ghi | `DEFAULT CURRENT_TIMESTAMP` |

**Bang `message_reactions`**

Muc dich: luu cac emoji reaction tren message.

| Cot | Kieu du lieu | Muc dich | Rang buoc |
| --- | --- | --- | --- |
| `message_id` | `INTEGER` | Ma tin nhan duoc reaction | `PK`, `FK -> messages.id`, `NOT NULL` |
| `user_id` | `INTEGER` | Ma nguoi reaction | `PK`, `FK -> users.id`, `NOT NULL` |
| `emoji` | `VARCHAR(10)` | Emoji reaction | `PK`, `NOT NULL` |
| `username` | `VARCHAR(50)` | Username nguoi reaction de doc payload nhanh | `NOT NULL` |
| `created_at` | `TIMESTAMP` | Thoi diem tha reaction | `DEFAULT CURRENT_TIMESTAMP` |

**Bang `attachments`**

Muc dich: luu metadata tep dinh kem cua mot message.

| Cot | Kieu du lieu | Muc dich | Rang buoc |
| --- | --- | --- | --- |
| `id` | `SERIAL` | Ma tep dinh kem | `PK` |
| `message_id` | `INTEGER` | Ma tin nhan so huu tep | `FK -> messages.id`, `NOT NULL` |
| `file_name` | `VARCHAR(255)` | Ten tep | `NOT NULL` |
| `file_size` | `BIGINT` | Kich thuoc tep | `NOT NULL` |
| `mime_type` | `VARCHAR(100)` | Loai MIME | `NOT NULL` |
| `url` | `TEXT` | Link tep goc | `NOT NULL` |
| `thumbnail_url` | `TEXT` | Link thumbnail | cho phep `NULL` |
| `width` | `INTEGER` | Chieu rong neu la media | cho phep `NULL` |
| `height` | `INTEGER` | Chieu cao neu la media | cho phep `NULL` |
| `created_at` | `TIMESTAMP` | Thoi diem tao metadata tep | `DEFAULT CURRENT_TIMESTAMP` |

**Bang `sessions`**

Muc dich: luu session ben vung de bo tro reconnect, audit, hoac phuong an fallback khi mo rong theo huong durable session store.

| Cot | Kieu du lieu | Muc dich | Rang buoc |
| --- | --- | --- | --- |
| `id` | `VARCHAR(255)` | Ma session | `PK` |
| `username` | `VARCHAR(50)` | Username cua session | `NOT NULL` |
| `socket_id` | `VARCHAR(255)` | Socket hien tai neu co | cho phep `NULL` |
| `room_name` | `VARCHAR(100)` | Phong dang tham gia | cho phep `NULL` |
| `created_at` | `TIMESTAMP` | Thoi diem tao session | `DEFAULT CURRENT_TIMESTAMP` |
| `last_seen` | `TIMESTAMP` | Lan cuoi hoat dong | `DEFAULT CURRENT_TIMESTAMP` |

## 2. Tai lieu khoi tao CSDL

### 2.1. Migration

He thong su dung migration idempotent trong file:

- `server/database/migrations.js`

Chuc nang:

- Tao cac bang nghiep vu va bang phu tro.
- Tao `CHECK`, `FOREIGN KEY`, `PRIMARY KEY`, `UNIQUE`.
- Tao cac secondary index can thiet cho truy van.
- Co the chay lap lai ma khong pha vo du lieu cu nho `IF NOT EXISTS`.

Script chay migration thu cong:

- `server/database/migrate.js`

Lenh su dung:

```powershell
cd server
npm run db:migrate
```

Ghi chu:

- Ngoai script rieng, `server/index.js` cung tu dong goi migration khi backend khoi dong.
- Tuy nhien, trong bao cao va van hanh, nen uu tien `npm run db:migrate` de tach ro buoc khoi tao schema voi buoc chay ung dung.

### 2.2. Seed

Repo hien tai da bo sung seed script:

- `server/database/seed.js`

Muc dich:

- Tao user demo phuc vu trinh bay.
- Tao phong demo cho mon hoc.
- Tao quan he thanh vien phong.
- Tao mot so message va reaction mau.

Du lieu mau duoc seed:

- 3 user: `demo_owner`, `demo_alice`, `demo_bob`
- 2 room: `database-lab`, `replication-demo`
- 5 membership record
- 4 message mau
- 2 reaction mau

Lenh su dung:

```powershell
cd server
npm run db:seed
```

Tinh chat script:

- Idempotent o muc hop ly: user, room, membership va reaction khong bi nhan ban khi seed lai.
- Message duoc danh dau bang `metadata.seed_key` de tranh insert trung lap.
- Seed script tu dong goi migration truoc khi ghi du lieu mau.

## 3. Tai lieu toi uu CSDL

### 3.1. Danh sach index + muc dich su dung

| Index | Bang | Muc dich |
| --- | --- | --- |
| `idx_users_username` | `users` | Tang toc tim user theo `username` khi login/join/chat |
| `idx_users_email` | `users` | Tang toc tim user theo `email` |
| `idx_users_status` | `users` | Tang toc truy van user dang online/away/busy |
| `idx_rooms_name` | `rooms` | Tang toc tim phong theo `name` |
| `idx_messages_room_created` | `messages` | Toi uu tai lich su chat theo phong va thu tu moi nhat -> cu nhat |
| `idx_messages_user` | `messages` | Toi uu thong ke/truy vet tin nhan theo user |
| `idx_messages_reply` | `messages` | Toi uu truy van chuoi tra loi |
| `idx_message_reactions_message` | `message_reactions` | Toi uu lay danh sach reaction theo message |
| `idx_attachments_message` | `attachments` | Toi uu lay file dinh kem cua message |
| `idx_sessions_username` | `sessions` | Toi uu tim session theo user |
| `idx_sessions_room` | `sessions` | Toi uu tim session theo phong |

Ngoai cac index tren, PostgreSQL tu dong tao index cho:

- `PRIMARY KEY`
- `UNIQUE`

Vi vay, tren mat toi uu thuc dung co 2 nhan xet:

- `users.username`, `users.email`, `rooms.name`, `rooms.slug` da co unique index ngam dinh.
- Do do `idx_users_username`, `idx_users_email`, `idx_rooms_name` co the xem la `du thua mot phan` ve mat vat ly neu muon giam chi phi ghi. Tuy nhien, trong phien ban hien tai cac index nay van khong gay anh huong lon voi quy mo demo.

### 3.2. Cach toi uu dang duoc ap dung

- Tach `room_members` thanh bang lien ket rieng de tranh lap du lieu user/phong.
- Dung `JSONB` cho `settings` va `metadata` de tranh tao qua nhieu cot mo rong som.
- Dung composite key cho `room_members` va `message_reactions` de tranh ban ghi trung lap.
- Dung `idx_messages_room_created` cho use-case quan trong nhat: nap lich su chat theo phong.
- Chap nhan phi chuan hoa co kiem soat (`room_name`, `username`, `member_count`) de giam join trong duong doc realtime.

## 4. Tai lieu sao luu phuc hoi

### 4.1. Chien luoc sao luu

Can phan biet ro:

- `Replication` khong phai `Backup`.
- Replication giup `high availability` khi mot pod/node hong.
- Backup moi giup phuc hoi khi xoa nham du lieu, loi logic, corruption hoac thao tac sai.

Chien luoc de xuat cho du an nay:

1. `HA layer`: dung `CloudNativePG replication` voi `1 primary + 2 standby`.
2. `Backup dinh ky`: dung `pg_dump` hang ngay theo dinh dang custom (`-Fc`).
3. `Backup truoc thay doi lon`: tao ban sao luu truoc khi chay migration lon hoac seed tren moi truong demo.
4. `Kiem tra restore`: dinh ky phuc hoi vao mot database moi de xac minh backup dung duoc, khong chi ton tai ve mat file.

### 4.2. Huong dan sao luu

Sao luu tu may local thong qua NodePort cua CNPG:

```powershell
$env:PGPASSWORD = "<mat-khau-appuser>"
pg_dump -h 192.168.111.130 -p 30433 -U appuser -d appdb -Fc -f .\backup\appdb_yyyymmdd.dump
```

Neu can sao luu roles/global objects:

```powershell
$env:PGPASSWORD = "<mat-khau-appuser>"
pg_dumpall -h 192.168.111.130 -p 30433 -U appuser --globals-only > .\backup\globals_yyyymmdd.sql
```

### 4.3. Huong dan phuc hoi

Phuc hoi vao mot database moi de kiem tra backup:

```powershell
$env:PGPASSWORD = "<mat-khau-appuser>"
createdb -h 192.168.111.130 -p 30433 -U appuser appdb_restore
pg_restore -h 192.168.111.130 -p 30433 -U appuser -d appdb_restore --clean --if-exists .\backup\appdb_yyyymmdd.dump
```

Phuc hoi de thay the database goc can can than hon:

1. Ngan ung dung ghi moi vao DB.
2. Backup them mot ban cuoi cung truoc khi restore.
3. Ngat cac session dang ket noi.
4. Drop/recreate DB hoac restore de len DB goc.
5. Cho app ket noi lai va test nhanh.

Lenh cat session dang ket noi den `appdb`:

```sql
SELECT pg_terminate_backend(pid)
FROM pg_stat_activity
WHERE datname = 'appdb'
  AND pid <> pg_backend_pid();
```

### 4.4. Ghi chu van hanh

- Trong lab hien tai, replication da co san nhung backup operator-level cua CNPG chua duoc cau hinh bang `Backup` CRD hay volume snapshot.
- Neu muon nang cap he thong, nen bo sung backup tu dong theo lich, luu backup sang object storage va bai kiem tra restore dinh ky.

## 5. Diem cong

### 5.1. Replication

Phan diem cong `Replication` da duoc trien khai that.

Bang chung ky thuat:

- Terraform dung `CloudNativePG` tao `postgres-cluster`.
- So instance cau hinh: `3`.
- Mo hinh: `1 primary + 2 standby`.
- Ung dung local ket noi toi read-write service cua cluster qua `192.168.111.130:30433`.
- Da kiem tra failover bang cach xoa primary pod; standby duoc promote va he thong tiep tuc phuc vu.

Gia tri hoc thuat:

- Minh hoa duoc su khac nhau giua `logical schema` va `deployment topology`.
- Cho thay database co the tang tinh san sang ma khong can thay doi logic ung dung.
- La vi du tot cho khai niem `high availability`, `primary/standby`, `failover`.

### 5.2. Sharding

Phan `Sharding` khong duoc dua vao phien ban nop cuoi cung.

Ly do:

- Muc tieu bao ve de tai tap trung vao co so du lieu quan he, migration, toi uu truy van va replication.
- Bai toan demo chat cua de tai nay de chung minh replication va failover ro rang hon so voi sharding.
- He thong hien tai chua trien khai worker node hoac distributed query layer de co the khang dinh da shard that.

Neu mo rong trong tuong lai, huong hop ly la:

- chia message theo `room_id` hoac `tenant_id`
- dung partitioning native cua PostgreSQL hoac mot distributed extension nhu `Citus`

## 6. Ket luan

Thiet ke CSDL cua `Chillin-Chatroom` da dat duoc cac muc tieu chinh cho mot he thong chat co su dung PostgreSQL:

- mo hinh du lieu ro rang, tach thuc the hop ly
- dat den 3NF o luoc do logic
- co mot so phi chuan hoa co kiem soat o luoc do vat ly de phuc vu truy van realtime
- co migration idempotent
- da bo sung seed script phuc vu demo va bao cao
- da co danh sach index va ly do su dung
- da co chien luoc backup/restore va trien khai replication thuc te

Neu can rut gon de nop mon hoc, co the dung chinh file nay lam tai lieu tong hop va tach phu luc script sang cac file:

- `server/database/migrations.js`
- `server/database/migrate.js`
- `server/database/seed.js`
