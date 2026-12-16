---
title: "Creating a cluster"
linkTitle: "Creating a cluster"
weight: 2
description: Apply the objects for a Kairos cluster, get its kubeconfig, add workers, and use ClusterClass.
sidebar_position: 2
---

import StageFlow from '@site/src/components/StageFlow';

To create a Kairos cluster, you apply ordinary Cluster API (CAPI) objects. This page builds a single-node cluster on vSphere and adds workers. Other infrastructure differs only in the infrastructure objects. See [Infrastructure providers](../infrastructure-providers).

## What happens after you apply

<StageFlow stages={[
  {label: 'you', title: 'Apply the objects', detail: <><code>Cluster</code>, <code>KairosControlPlane</code> and templates.</>},
  {label: 'control plane provider', title: 'Creates the Machine', detail: <>One <code>KairosConfig</code> and one infrastructure machine per node.</>},
  {label: 'bootstrap provider', title: 'Renders cloud-config', detail: 'Stored in the Machine\'s bootstrap Secret.'},
  {label: 'infrastructure provider', title: 'Boots the machine', detail: 'The machine starts with that cloud-config.'},
  {label: 'control plane provider', title: 'Publishes the kubeconfig', detail: <>The <code>NAME-kubeconfig</code> Secret.</>},
]} />

## Which object references which

| Object | Field | Points to |
|--------|-------|-----------|
| `Cluster` | `spec.controlPlaneRef` | `KairosControlPlane` |
| `Cluster` | `spec.infrastructureRef` | The infrastructure cluster |
| `KairosControlPlane` | `spec.machineTemplate.spec.infrastructureRef` | The infrastructure machine template |
| `KairosControlPlane` | `spec.kairosConfigTemplate` | `KairosConfigTemplate` with `role: control-plane` |
| `MachineDeployment` | `spec.template.spec.bootstrap.configRef` | `KairosConfigTemplate` with `role: worker` |
| `MachineDeployment` | `spec.template.spec.infrastructureRef` | The infrastructure machine template |

You set `Cluster.spec.controlPlaneEndpoint` yourself. The providers never write it, and until it is set the control plane reports `WaitingForInfrastructureControlPlaneEndpoint`.

## Node images

Every node boots a Kairos image that already contains k0s or k3s. The kind of image depends on the infrastructure:

| Infrastructure | Image | `install` block |
|----------------|-------|-----------------|
| KubeVirt | Live installer, installs to a blank second disk | Required, pointing at that disk |
| vSphere, Metal3 | Disk with a complete Kairos install | Leave out |
| [Cluster API Provider Kairos Fleet (CAPKF)](/cluster-api-fleet-docs/) | Node already running Kairos | Leave out |

The [image matrix](/docs/reference/image_matrix/) lists published images. [AuroraBoot](/docs/reference/auroraboot/) builds ISOs and raw disks.

## Credentials

Every `KairosConfig` needs a login, or the webhook rejects it. Set one of `userPasswordSecretRef`, `sshPublicKey`, `githubUser` or `userPassword`. There is no default password. Prefer the Secret: an inline `userPassword` is readable by anyone who can read the `KairosConfig`.

```bash
kubectl create secret generic kairos-user-password \
  --from-literal=password="$(openssl rand -base64 32)"
```

The Secret must be in the same namespace. The password is read from the key `password`.

## Create a single-node cluster on vSphere

You need the [providers installed](../installation) with `KAIROS_MANAGEMENT_API_OVERRIDE` set, the vSphere provider (CAPV) with a `VSphereClusterIdentity` named `vsphere-credentials`, an address for the API server, and a [VM template](../infrastructure-providers#vsphere-capv) built from a Kairos image.

Replace the values in capitals and save the file as `cluster.yaml`:

```yaml
apiVersion: cluster.x-k8s.io/v1beta2
kind: Cluster
metadata:
  name: kairos-cluster
  namespace: default
spec:
  infrastructureRef:
    apiGroup: infrastructure.cluster.x-k8s.io
    kind: VSphereCluster
    name: kairos-cluster
  controlPlaneRef:
    apiGroup: controlplane.cluster.x-k8s.io
    kind: KairosControlPlane
    name: kairos-cp
  controlPlaneEndpoint:
    host: "API_SERVER_ADDRESS"
    port: 6443
---
apiVersion: infrastructure.cluster.x-k8s.io/v1beta1
kind: VSphereCluster
metadata:
  name: kairos-cluster
  namespace: default
spec:
  server: "VCENTER_HOST"
  identityRef:
    kind: VSphereClusterIdentity
    name: vsphere-credentials
---
apiVersion: controlplane.cluster.x-k8s.io/v1beta2
kind: KairosControlPlane
metadata:
  name: kairos-cp
  namespace: default
spec:
  replicas: 1
  version: "v1.36.1+k0s.0"
  # Left out, the control plane takes the distribution of the
  # KairosConfigTemplate. A value set here wins over the template.
  distribution: k0s
  machineTemplate:
    spec:
      infrastructureRef:
        apiGroup: infrastructure.cluster.x-k8s.io
        kind: VSphereMachineTemplate
        name: kairos-cp-machine
  kairosConfigTemplate:
    name: kairos-cp-config
---
apiVersion: infrastructure.cluster.x-k8s.io/v1beta1
kind: VSphereMachineTemplate
metadata:
  name: kairos-cp-machine
  namespace: default
spec:
  template:
    spec:
      datacenter: "DATACENTER"
      datastore: "DATASTORE"
      folder: "FOLDER"
      resourcePool: "RESOURCE_POOL"
      network:
        devices:
          - networkName: "VM Network"
      numCPUs: 4
      memoryMiB: 8192
      diskGiB: 50
      template: "KAIROS_VM_TEMPLATE"
      cloneMode: "fullClone"
---
apiVersion: bootstrap.cluster.x-k8s.io/v1beta2
kind: KairosConfigTemplate
metadata:
  name: kairos-cp-config
  namespace: default
spec:
  template:
    spec:
      role: control-plane
      distribution: k0s
      kubernetesVersion: "v1.36.1+k0s.0"
      userName: kairos
      userPasswordSecretRef:
        name: kairos-user-password
      userGroups:
        - admin
```

Apply it and watch:

```bash
kubectl apply -f cluster.yaml
kubectl get cluster,kairoscontrolplane,machines,kairosconfig
```

The control plane reports `initialized: true` when k0s is up.

## Get the kubeconfig

```bash
clusterctl get kubeconfig kairos-cluster > kairos-cluster.kubeconfig
kubectl --kubeconfig kairos-cluster.kubeconfig get nodes
```

The same value is in the Secret `kairos-cluster-kubeconfig`, key `value`. The node stays `NotReady` until you install a container network interface (CNI) plugin.

## Add workers

A k0s or k3s worker needs a join token from the running cluster. Log in to a control-plane node, then create the token:

| Distribution | Get the token | Reference field |
|--------------|---------------|-----------------|
| k0s | `sudo k0s token create --role=worker` | `workerTokenSecretRef` |
| k3s | `sudo cat /var/lib/rancher/k3s/server/node-token` | `k3sTokenSecretRef` |

Store it in the cluster's namespace:

```bash
kubectl create secret generic kairos-worker-token \
  --from-literal=token='TOKEN_VALUE'
```

Add the worker template and `MachineDeployment`. Create `kairos-worker-machine` by copying `kairos-cp-machine` and changing its name.

```yaml
apiVersion: bootstrap.cluster.x-k8s.io/v1beta2
kind: KairosConfigTemplate
metadata:
  name: kairos-worker-config
  namespace: default
spec:
  template:
    spec:
      role: worker
      distribution: k0s
      kubernetesVersion: "v1.36.1+k0s.0"
      workerTokenSecretRef:
        name: kairos-worker-token
        key: token
      userName: kairos
      userPasswordSecretRef:
        name: kairos-user-password
      userGroups:
        - admin
---
apiVersion: cluster.x-k8s.io/v1beta2
kind: MachineDeployment
metadata:
  name: kairos-workers
  namespace: default
spec:
  clusterName: kairos-cluster
  replicas: 2
  selector:
    matchLabels:
      cluster.x-k8s.io/cluster-name: kairos-cluster
  template:
    metadata:
      labels:
        cluster.x-k8s.io/cluster-name: kairos-cluster
    spec:
      clusterName: kairos-cluster
      version: "v1.36.1+k0s.0"
      bootstrap:
        configRef:
          apiGroup: bootstrap.cluster.x-k8s.io
          kind: KairosConfigTemplate
          name: kairos-worker-config
      infrastructureRef:
        apiGroup: infrastructure.cluster.x-k8s.io
        kind: VSphereMachineTemplate
        name: kairos-worker-machine
```

A single k0s control plane refuses workers on KubeVirt. See [Infrastructure providers](../infrastructure-providers#kubevirt-capk).

## Delete a cluster

The Cluster owns the templates it references. Deleting the last Cluster that owns a template deletes it. Apply the templates again before you recreate a cluster.

## Use ClusterClass

`KairosControlPlane` works with a ClusterClass through a `KairosControlPlaneTemplate`.

- Install CAPI with the `ClusterTopology` gate: `CLUSTER_TOPOLOGY=true clusterctl init ...`. Without it, a Cluster with `spec.topology` is never reconciled.
- Set the machine template in `controlPlane.machineInfrastructure`, and leave `machineTemplate` empty in the template.
- Every Cluster of the class shares one `KairosConfigTemplate`. Since v0.3.2 the ClusterClass owns it.
- The control plane version comes from `spec.topology.version`.

```yaml
apiVersion: controlplane.cluster.x-k8s.io/v1beta2
kind: KairosControlPlaneTemplate
metadata:
  name: kairos-cp
  namespace: default
spec:
  template:
    spec:
      version: "v1.36.1+k0s.0"
      distribution: k0s
      machineTemplate: {}
      kairosConfigTemplate:
        name: kairos-cp-config
```

## Next

Check your [infrastructure provider](../infrastructure-providers), then [high availability](../high-availability).
