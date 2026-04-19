output "master_ready" {
  value       = null_resource.k3s_master.id
  description = "K3s master resource ID (used as dependency trigger)"
}

output "workers_ready" {
  value       = null_resource.k3s_worker[*].id
  description = "K3s worker resource IDs (used as dependency trigger)"
}
