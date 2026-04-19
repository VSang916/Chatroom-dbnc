variable "ssh_user" {
  description = "SSH username for the nodes"
  type        = string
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
  sensitive   = true
}
