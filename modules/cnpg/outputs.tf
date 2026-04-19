output "operator_ready" {
  value       = null_resource.cnpg_operator.id
  description = "CNPG operator resource ID"
}

output "cluster_ready" {
  value       = null_resource.cnpg_cluster.id
  description = "CNPG cluster resource ID"
}

output "connect_primary_cmd" {
  value       = "kubectl exec -it -n postgres $(kubectl get pod -n postgres -l cnpg.io/cluster=postgres-cluster,role=primary -o jsonpath=\"{.items[0].metadata.name}\") -- psql -U appuser appdb"
  description = "Command to connect to CNPG primary node"
}
