resource "null_resource" "k3s_master" {
  connection {
    type     = "ssh"
    user     = var.ssh_user
    password = var.ssh_password
    host     = var.master_ip
  }

  provisioner "remote-exec" {
    inline = [
      "echo '${var.ssh_password}' | sudo -S curl -sfL https://get.k3s.io | K3S_TOKEN=${var.k3s_token} sh -s - --write-kubeconfig-mode 644",
      "echo 'Waiting for K3s to start...'",
      "timeout 120 bash -c \"until kubectl get nodes; do sleep 5; done\" || (echo 'K3s failed to start within 2 minutes' && sudo journalctl -u k3s --no-pager -n 20 && exit 1)"
    ]
  }
}

resource "null_resource" "k3s_worker" {
  count = length(var.worker_ips)

  connection {
    type     = "ssh"
    user     = var.ssh_user
    password = var.ssh_password
    host     = var.worker_ips[count.index]
  }

  provisioner "remote-exec" {
    inline = [
      "echo '${var.ssh_password}' | sudo -S curl -sfL https://get.k3s.io | K3S_URL=https://${var.master_ip}:6443 K3S_TOKEN=${var.k3s_token} sh -"
    ]
  }

  depends_on = [null_resource.k3s_master]
}
