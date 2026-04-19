# ─── K3s ─────────────────────────────────────────────────────────────────────

output "k3s_master_ip" {
  value = var.master_ip
}

output "k3s_worker_ips" {
  value = var.worker_ips
}

output "get_kubeconfig_cmd" {
  value       = "ssh ${var.ssh_user}@${var.master_ip} 'sudo cat /etc/rancher/k3s/k3s.yaml'"
  description = "Command to retrieve kubeconfig from master node"
}

output "check_nodes_cmd" {
  value       = "ssh ${var.ssh_user}@${var.master_ip} 'kubectl get nodes -o wide'"
  description = "Command to check K3s cluster nodes"
}

# ─── pgAdmin ─────────────────────────────────────────────────────────────────

output "pgadmin_url" {
  value       = module.pgadmin.pgadmin_url
  description = "pgAdmin 4 Web UI - Login: admin@example.com / admin123"
}

# ─── CloudNativePG ───────────────────────────────────────────────────────────

output "check_cnpg_cluster" {
  value       = "ssh ${var.ssh_user}@${var.master_ip} 'kubectl get cluster -n postgres'"
  description = "Check CloudNativePG replication cluster status"
}

output "cnpg_connect_primary" {
  value       = "ssh ${var.ssh_user}@${var.master_ip} '${module.cnpg.connect_primary_cmd}'"
  description = "Connect to CNPG primary node via psql"
}
