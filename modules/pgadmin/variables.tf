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

variable "cnpg_cluster_ready" {
  description = "Dependency trigger from cnpg module"
  type        = string
}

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
  description = "NodePort for pgAdmin service"
  type        = number
  default     = 30080
}
