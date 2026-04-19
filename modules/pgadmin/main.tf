resource "null_resource" "pgadmin" {
  connection {
    type     = "ssh"
    user     = var.ssh_user
    password = var.ssh_password
    host     = var.master_ip
    timeout  = "5m"
  }

  provisioner "file" {
    content = templatefile("${path.module}/templates/pgadmin.yaml.tpl", {
      pgadmin_email    = var.pgadmin_email
      pgadmin_password = var.pgadmin_password
      nodeport         = var.pgadmin_nodeport
    })
    destination = "/tmp/pgadmin.yaml"
  }

  provisioner "remote-exec" {
    inline = [
      "echo '=== Deploying pgAdmin 4 ==='",
      "kubectl apply -f /tmp/pgadmin.yaml",
      "echo 'Waiting for pgAdmin to be ready...'",
      "kubectl rollout status deployment/pgadmin -n pgadmin --timeout=180s",
      "echo '=== pgAdmin ready ==='",
      "echo \"Access pgAdmin at: http://${var.master_ip}:${var.pgadmin_nodeport}\"",
      "echo \"Login: ${var.pgadmin_email} / ${var.pgadmin_password}\""
    ]
  }

  triggers = {
    cnpg_cluster_ready = var.cnpg_cluster_ready
    pgadmin_email      = var.pgadmin_email
    pgadmin_password   = var.pgadmin_password
    pgadmin_nodeport   = var.pgadmin_nodeport
  }
}
