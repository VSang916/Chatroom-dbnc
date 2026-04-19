# ─── K3s Cluster ─────────────────────────────────────────────────────────────

variable "ssh_user" {
  description = "SSH username for the nodes"
  type        = string
  default     = "root"
}

variable "ssh_password" {
  description = "SSH password for the nodes"
  type        = string
  sensitive   = true
}

variable "master_ip" {
  description = "IP address of the K3s master node"
  type        = string
}

variable "worker_ips" {
  description = "List of IP addresses for the K3s worker nodes"
  type        = list(string)
}

variable "k3s_token" {
  description = "Pre-defined K3s cluster token"
  type        = string
  default     = "k3s-demo-token-12345"
  sensitive   = true
}

# ─── CloudNativePG ───────────────────────────────────────────────────────────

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

variable "cnpg_external_nodeport" {
  description = "NodePort used to expose the CNPG read-write service externally"
  type        = number
  default     = 30433
}

# ─── pgAdmin ─────────────────────────────────────────────────────────────────

variable "pgadmin_email" {
  description = "pgAdmin admin email"
  type        = string
  default     = "admin@example.com"
}

variable "pgadmin_password" {
  description = "pgAdmin admin password"
  type        = string
  default     = "admin123"
  sensitive   = true
}

variable "pgadmin_nodeport" {
  description = "NodePort for pgAdmin service (30000-32767)"
  type        = number
  default     = 30080
}
