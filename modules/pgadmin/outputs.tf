output "pgadmin_ready" {
  value       = null_resource.pgadmin.id
  description = "pgAdmin resource ID"
}

output "pgadmin_url" {
  value       = "http://${var.master_ip}:${var.pgadmin_nodeport}"
  description = "pgAdmin 4 Web UI URL"
}
