apiVersion: postgresql.cnpg.io/v1
kind: Cluster
metadata:
  name: postgres-cluster
  namespace: postgres
spec:
  instances: ${instances}
  primaryUpdateStrategy: unsupervised
  storage:
    size: ${storage_size}
  postgresql:
    parameters:
      max_connections: "200"
      shared_buffers: 256MB
  bootstrap:
    initdb:
      database: appdb
      owner: appuser
