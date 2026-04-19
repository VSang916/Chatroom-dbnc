variable "ssh_user" {
  description = "SSH username"
  type        = string
}

variable "ssh_password" {
  description = "SSH password"
  type        = string
  sensitive   = true
}

variable "master_ip" {
  description = "IP address of the K3s master node"
  type        = string
}

variable "k3s_workers_ready" {
  description = "Dependency trigger from k3s module"
  type        = list(string)
}

variable "pg_instances" {
  description = "Number of PostgreSQL instances (1 primary + N-1 standbys)"
  type        = number
  default     = 3
}

variable "pg_storage_size" {
  description = "Storage size per PostgreSQL instance"
  type        = string
  default     = "5Gi"
}

variable "external_nodeport" {
  description = "NodePort used to expose the CNPG read-write service externally"
  type        = number
  default     = 30433
}
