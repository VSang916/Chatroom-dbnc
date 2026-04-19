module "k3s" {
  source = "./modules/k3s"

  ssh_user     = var.ssh_user
  ssh_password = var.ssh_password
  master_ip    = var.master_ip
  worker_ips   = var.worker_ips
  k3s_token    = var.k3s_token
}

module "cnpg" {
  source = "./modules/cnpg"

  ssh_user          = var.ssh_user
  ssh_password      = var.ssh_password
  master_ip         = var.master_ip
  k3s_workers_ready = module.k3s.workers_ready
  pg_instances      = var.pg_instances
  pg_storage_size   = var.pg_storage_size
  external_nodeport = var.cnpg_external_nodeport
}

module "pgadmin" {
  source = "./modules/pgadmin"

  ssh_user            = var.ssh_user
  ssh_password        = var.ssh_password
  master_ip           = var.master_ip
  cnpg_cluster_ready  = module.cnpg.cluster_ready
  pgadmin_email       = var.pgadmin_email
  pgadmin_password    = var.pgadmin_password
  pgadmin_nodeport    = var.pgadmin_nodeport
}
