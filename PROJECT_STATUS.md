# CloudNavite DB - Project Status

## 1. Muc tieu hien tai

Lab nay duoc chot lai de demo `PostgreSQL replication + failover` tren `K3s`.

Phan `sharding/Citus` da bi loai bo khoi codebase va khoi cluster de giam do phuc tap va tap trung vao demo replication.

## 2. Lab nay dang dung de lam gi

Repo nay dung Terraform de SSH vao cac VM Linux da co san, sau do bootstrap mot stack gom:

- `K3s`: 1 master + 2 worker
- `CloudNativePG`: operator + cluster PostgreSQL replication
- `pgAdmin 4`: giao dien web de quan tri va demo

Repo nay **khong** tao VM, network hay disk tu cloud provider. VM phai co san truoc.

## 3. Kien truc hien tai

- Master node K3s: xem `master_ip` trong `terraform.tfvars`
- Worker nodes K3s: xem `worker_ips` trong `terraform.tfvars`
- Namespace PostgreSQL: `postgres`
- Cluster CloudNativePG: `postgres-cluster`
- Namespace pgAdmin: `pgadmin`

## 4. Cac thanh phan trong repo

- `modules/k3s`: cai K3s len master va worker
- `modules/cnpg`: cai CloudNativePG operator va tao cluster replication
- `modules/pgadmin`: deploy pgAdmin va pre-config server CNPG

Khong con module `citus`.

## 5. Thong tin truy cap

### pgAdmin

- URL: `http://192.168.111.130:30080`
- Username: `admin@example.com`
- Password: `admin123`

### CloudNativePG application database

- Database: `appdb`
- Username: `appuser`
- Password: nam trong Kubernetes secret `postgres-cluster-app`

Neu can doc password hien tai tu cluster:

```bash
kubectl get secret -n postgres postgres-cluster-app -o jsonpath='{.data.password}' | base64 -d
```

## 6. Trang thai gan nhat

Cap nhat ngay `2026-04-19`:

- Da bat lai cac VM
- Da reconcile lai stack thanh cong bang Terraform
- Da xoa hoan toan phan sharding/Citus khoi cluster va khoi code
- pgAdmin hien chi con `CNPG Replication Cluster`
- `terraform plan` hien tai ra `No changes`

Xac minh ngoai cum:

- Port `30080` dang mo
- Port `30432` cua Citus da tat
- `curl http://192.168.111.130:30080` tra `302 FOUND` toi `/browser/`

## 7. Cach khoi dong lai lab sau khi bat VM

Dung lenh nay de reconcile lai toan bo stack:

```powershell
terraform apply \
  -replace="module.k3s.null_resource.k3s_master" \
  -replace="module.k3s.null_resource.k3s_worker[0]" \
  -replace="module.k3s.null_resource.k3s_worker[1]" \
  -replace="module.cnpg.null_resource.cnpg_operator" \
  -replace="module.cnpg.null_resource.cnpg_cluster" \
  -replace="module.pgadmin.null_resource.pgadmin"
```

Neu chi muon kiem tra truoc:

```powershell
terraform plan \
  -replace="module.k3s.null_resource.k3s_master" \
  -replace="module.k3s.null_resource.k3s_worker[0]" \
  -replace="module.k3s.null_resource.k3s_worker[1]" \
  -replace="module.cnpg.null_resource.cnpg_operator" \
  -replace="module.cnpg.null_resource.cnpg_cluster" \
  -replace="module.pgadmin.null_resource.pgadmin"
```

## 8. Cach kiem tra nhanh sau khi khoi dong

### K3s nodes

```bash
ssh sangtd@192.168.111.130 'kubectl get nodes -o wide'
```

### CNPG cluster

```bash
ssh sangtd@192.168.111.130 'kubectl get cluster -n postgres'
```

### Pods trong namespace postgres

```bash
ssh sangtd@192.168.111.130 'kubectl get pods -n postgres -o wide'
```

## 9. Cach demo replication

### B1. Dang nhap pgAdmin

- Mo `http://192.168.111.130:30080`
- Dang nhap `admin@example.com` / `admin123`
- Mo server `CNPG Replication Cluster`

### B2. Tao bang demo va chen du lieu

```sql
CREATE TABLE IF NOT EXISTS demo_replication (
  id bigserial PRIMARY KEY,
  note text,
  created_at timestamptz DEFAULT now()
);

INSERT INTO demo_replication (note) VALUES
('before failover 1'),
('before failover 2');

SELECT * FROM demo_replication ORDER BY id;
```

### B3. Xac dinh primary pod

```bash
ssh sangtd@192.168.111.130 'kubectl get pods -n postgres -l cnpg.io/cluster=postgres-cluster'
```

### B4. Kill primary pod de demo failover

```bash
ssh sangtd@192.168.111.130 'kubectl delete pod <ten-primary-pod> -n postgres'
```

### B5. Kiem tra cluster len primary moi

```bash
ssh sangtd@192.168.111.130 'kubectl get cluster -n postgres'
ssh sangtd@192.168.111.130 'kubectl get pods -n postgres -o wide'
```

### B6. Quay lai pgAdmin va xac nhan du lieu van con

```sql
SELECT * FROM demo_replication ORDER BY id;
INSERT INTO demo_replication (note) VALUES ('after failover');
SELECT * FROM demo_replication ORDER BY id;
```

Thong diep can demo:

- primary chet
- standby duoc promote
- du lieu khong mat
- ghi moi van tiep tuc duoc

## 10. File quan trong

- `main.tf`: wiring toan bo stack
- `variables.tf`: bien dau vao
- `outputs.tf`: lenh/URL huu ich
- `modules/k3s/main.tf`: bootstrap K3s
- `modules/cnpg/main.tf`: cai operator + tao cluster CNPG
- `modules/pgadmin/templates/pgadmin.yaml.tpl`: cau hinh pgAdmin

## 11. Luu y ky thuat

- Repo dang dung `null_resource` + `remote-exec`, nghia la Terraform dang dong vai tro orchestration script
- Secret van dang nam trong `terraform.tfvars` cho SSH va trong mot so default value. Day la lab, khong phai production setup
- `provider "external"` dang duoc khai bao nhung chua dung toi

## 12. Ket luan

Trang thai hien tai la tot cho demo `replication/failover`.

Khong nen mo rong sharding nua trong lab nay neu muc tieu la demo gon, chac, de bao ve.
