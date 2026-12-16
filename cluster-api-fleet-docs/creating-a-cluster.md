---
title: "Create a cluster"
linkTitle: "Creating a cluster"
weight: 2
description: Prepare the AuroraBoot fleet, apply a single control plane with a worker pool, and delete the cluster.
sidebar_position: 2
---

Build a cluster with Cluster API Provider Kairos Fleet (CAPKF): one control-plane node and one worker, from two AuroraBoot groups. CAPKF must be [installed](../installation).

## Prepare the fleet

You need three things. AuroraBoot is documented in the [AuroraBoot reference](/docs/reference/auroraboot/).

**Two groups with enrolled nodes.** The examples use `control-plane` and `workers`. Each Machine claims one free node, so keep a spare for rolling updates.

**Nodes that allow `apply-cloud-config` and `reboot`.** CAPKF sends these two commands. The default `phonehome.allowed_commands` policy lacks `apply-cloud-config`, so set it in the node's cloud-config:

```yaml
#cloud-config
phonehome:
  allowed_commands:
    - upgrade
    - upgrade-recovery
    - reboot
    - unregister
    - apply-cloud-config
```

The list replaces the default. Leave `reboot` out and the Machine fails at the reboot step. CAPKF never sends `reset`.

**An admin token Secret** with the key `token`, in the cluster's namespace:

```bash
kubectl create namespace demo
kubectl create secret generic auroraboot-admin-token \
  --namespace demo \
  --from-literal=token="$AURORABOOT_ADMIN_TOKEN"
```

**A login for the nodes.** The webhook rejects a `KairosConfig` without one, and you need it to read the k3s token later:

```bash
kubectl create secret generic kairos-user-password \
  --namespace demo \
  --from-literal=password="$(openssl rand -base64 32)"
```

You also need an address for the workload API server: a virtual IP, load balancer or DNS name that reaches the control-plane node. CAPKF does not create it.

## Apply the manifest

This cluster uses k3s. Only the `KairosFleet*` kinds belong to CAPKF. For the other fields, see the [Cluster API section](/cluster-api-docs/creating-a-cluster/).

```yaml
apiVersion: cluster.x-k8s.io/v1beta2
kind: Cluster
metadata:
  name: demo
  namespace: demo
spec:
  clusterNetwork:
    pods:
      cidrBlocks: ["192.168.0.0/16"]
    services:
      cidrBlocks: ["10.128.0.0/12"]
  controlPlaneRef:
    apiGroup: controlplane.cluster.x-k8s.io
    kind: KairosControlPlane
    name: demo-control-plane
  infrastructureRef:
    apiGroup: infrastructure.cluster.x-k8s.io
    kind: KairosFleetCluster
    name: demo
---
apiVersion: infrastructure.cluster.x-k8s.io/v1alpha1
kind: KairosFleetCluster
metadata:
  name: demo
  namespace: demo
spec:
  # The endpoint the workload API server is reached on. You provide it.
  controlPlaneEndpoint:
    host: 203.0.113.10
    port: 6443
  auroraboot:
    url: https://auroraboot.example.com:8080
    adminTokenSecretRef:
      name: auroraboot-admin-token
---
apiVersion: controlplane.cluster.x-k8s.io/v1beta2
kind: KairosControlPlane
metadata:
  name: demo-control-plane
  namespace: demo
spec:
  # One control-plane Machine is the exercised topology.
  replicas: 1
  # Must match the k3s version the Kairos image ships.
  version: v1.36.1
  distribution: k3s
  machineTemplate:
    spec:
      infrastructureRef:
        apiGroup: infrastructure.cluster.x-k8s.io
        kind: KairosFleetMachineTemplate
        name: demo-control-plane
  kairosConfigTemplate:
    name: demo-control-plane
---
apiVersion: infrastructure.cluster.x-k8s.io/v1alpha1
kind: KairosFleetMachineTemplate
metadata:
  name: demo-control-plane
  namespace: demo
spec:
  template:
    spec:
      group: control-plane
---
apiVersion: bootstrap.cluster.x-k8s.io/v1beta2
kind: KairosConfigTemplate
metadata:
  name: demo-control-plane
  namespace: demo
spec:
  template:
    spec:
      distribution: k3s
      kubernetesVersion: "v1.36.1+k3s1"
      userName: kairos
      userPasswordSecretRef:
        name: kairos-user-password
      userGroups:
        - admin
---
apiVersion: cluster.x-k8s.io/v1beta2
kind: MachineDeployment
metadata:
  name: demo-md-0
  namespace: demo
spec:
  clusterName: demo
  replicas: 1
  selector:
    matchLabels: {}
  template:
    spec:
      clusterName: demo
      version: v1.36.1
      bootstrap:
        configRef:
          apiGroup: bootstrap.cluster.x-k8s.io
          kind: KairosConfigTemplate
          name: demo-md-0
      infrastructureRef:
        apiGroup: infrastructure.cluster.x-k8s.io
        kind: KairosFleetMachineTemplate
        name: demo-md-0
---
apiVersion: infrastructure.cluster.x-k8s.io/v1alpha1
kind: KairosFleetMachineTemplate
metadata:
  name: demo-md-0
  namespace: demo
spec:
  template:
    spec:
      group: workers
---
apiVersion: bootstrap.cluster.x-k8s.io/v1beta2
kind: KairosConfigTemplate
metadata:
  name: demo-md-0
  namespace: demo
spec:
  template:
    spec:
      role: worker
      distribution: k3s
      kubernetesVersion: "v1.36.1+k3s1"
      userName: kairos
      userPasswordSecretRef:
        name: kairos-user-password
      userGroups:
        - admin
      # Created in the next section, once the control plane is up.
      k3sTokenSecretRef:
        name: demo-k3s-token
        key: token
```

```bash
kubectl apply -f cluster.yaml
```

## Watch it come up

```bash
kubectl get kairosfleetmachines -n demo -w \
  -o custom-columns=NAME:.metadata.name,GROUP:.spec.group,REASON:.status.conditions[0].reason
```

A healthy Machine goes through `NodeClaimed`, `ApplyingCloudConfig`, `Rebooting` and `WaitingForNodeRejoin` to `Provisioned`. See [How it works](../how-it-works#the-machine-lifecycle).

The worker waits at `WaitingForBootstrapData` until its join token exists. When the control-plane Machine is `Provisioned`, read the k3s token on that node and create the Secret. The k0s variant is in the [Cluster API section](/cluster-api-docs/creating-a-cluster/).

Log in as `kairos`. The password is the random one from the Secret:

```bash
kubectl get secret kairos-user-password -n demo \
  -o jsonpath='{.data.password}' | base64 -d
```

On the node:

```bash
sudo cat /var/lib/rancher/k3s/server/token
```

Then:

```bash
kubectl create secret generic demo-k3s-token \
  --namespace demo \
  --from-literal=token="<value from the node>"
```

## Get the kubeconfig

```bash
clusterctl get kubeconfig demo -n demo > demo.kubeconfig
kubectl --kubeconfig demo.kubeconfig get nodes \
  -o custom-columns=NAME:.metadata.name,PROVIDERID:.spec.providerID
kubectl get kairosfleetmachines -n demo
```

Every `kairos-fleet://<node-id>` from the first command must appear in the `PROVIDERID` column of the second. When they match, Cluster API links each Machine to its Node.

## Delete the cluster

```bash
kubectl delete cluster demo -n demo
```

Each Machine releases its node to its group. The node is not wiped. To clean it before reuse, reset or reinstall it in AuroraBoot.

Delete the Cluster, not the `KairosFleetCluster`, and keep the admin token Secret until the Cluster is gone. Without them a Machine deletes without a release, and its node stays claimed until you release it in AuroraBoot.

## Next

[How it works](../how-it-works), [Configuration](../configuration).
