resource "null_resource" "cnpg_operator" {
  connection {
    type     = "ssh"
    user     = var.ssh_user
    password = var.ssh_password
    host     = var.master_ip
    timeout  = "5m"
  }

  provisioner "remote-exec" {
    inline = [
      "echo '=== Installing CloudNativePG Operator ==='",
      "kubectl apply --server-side -f https://raw.githubusercontent.com/cloudnative-pg/cloudnative-pg/release-1.24/releases/cnpg-1.24.1.yaml",
      "echo 'Waiting for CNPG operator to be ready...'",
      "kubectl rollout status deployment -n cnpg-system cnpg-controller-manager --timeout=180s",
      "echo '=== CNPG Operator ready ==='"
    ]
  }

  # Depend on k3s workers being ready
  triggers = {
    workers_ready = join(",", var.k3s_workers_ready)
  }
}

resource "null_resource" "cnpg_cluster" {
  connection {
    type     = "ssh"
    user     = var.ssh_user
    password = var.ssh_password
    host     = var.master_ip
    timeout  = "10m"
  }

  provisioner "file" {
    content = templatefile("${path.module}/templates/postgres-cluster.yaml.tpl", {
      instances    = var.pg_instances
      storage_size = var.pg_storage_size
    })
    destination = "/tmp/postgres-cluster.yaml"
  }

  provisioner "remote-exec" {
    inline = [
      "echo '=== Creating PostgreSQL Cluster with Replication ==='",
      "kubectl create namespace postgres 2>/dev/null || true",
      "kubectl apply -f /tmp/postgres-cluster.yaml",
      "echo 'Waiting for PostgreSQL cluster to be ready (may take 3-5 minutes)...'",
      "kubectl wait cluster/postgres-cluster -n postgres --for=condition=Ready --timeout=300s || echo 'Cluster still initializing - check: kubectl get cluster -n postgres'"
    ]
  }

  depends_on = [null_resource.cnpg_operator]
}

resource "null_resource" "cnpg_external_rw_service" {
  connection {
    type     = "ssh"
    user     = var.ssh_user
    password = var.ssh_password
    host     = var.master_ip
    timeout  = "5m"
  }

  provisioner "file" {
    content = templatefile("${path.module}/templates/postgres-rw-nodeport.yaml.tpl", {
      node_port = var.external_nodeport
    })
    destination = "/tmp/postgres-rw-nodeport.yaml"
  }

  provisioner "remote-exec" {
    inline = [
      "echo '=== Exposing CNPG read-write service externally ==='",
      "kubectl apply -f /tmp/postgres-rw-nodeport.yaml",
      "kubectl rollout status statefulset/postgres-cluster-1 -n postgres --timeout=120s || true",
      "kubectl get svc postgres-cluster-rw-external -n postgres"
    ]
  }

  triggers = {
    cluster_ready = null_resource.cnpg_cluster.id
    node_port     = tostring(var.external_nodeport)
  }

  depends_on = [null_resource.cnpg_cluster]
}
