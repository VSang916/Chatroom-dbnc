apiVersion: v1
kind: Service
metadata:
  name: postgres-cluster-rw-external
  namespace: postgres
spec:
  type: NodePort
  selector:
    cnpg.io/cluster: postgres-cluster
    cnpg.io/instanceRole: primary
  ports:
    - name: postgres
      port: 5432
      targetPort: 5432
      nodePort: ${node_port}
