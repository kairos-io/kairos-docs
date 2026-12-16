---
title: "Kubeadm workers"
linkTitle: "Kubeadm workers"
weight: 5
description: Join Kairos worker nodes to a Kamaji or KubeadmControlPlane control plane that this provider does not run.
sidebar_position: 5
---

import StageFlow from '@site/src/components/StageFlow';

To run Kairos workers under a [Kamaji](https://kamaji.clastix.io/) `KamajiControlPlane` or a Cluster API `KubeadmControlPlane`, set `distribution: kubeadm` on the worker `KairosConfigTemplate`.

Kubeadm is for workers only. A `KairosControlPlane` is always k0s or k3s, and a kubeadm worker cannot join one of those. The path has been run against Kamaji and against `KubeadmControlPlane` on KubeVirt.

## Prerequisites

| You provide | Detail |
|-------------|--------|
| Initialized control plane | `Cluster.spec.controlPlaneRef` points at it in the same namespace, and `controlPlaneEndpoint` is set |
| Node image | kubeadm, kubelet and containerd at exactly `Machine.spec.version`, for example `v1.36.1`. `kubeadm version -o short` must match |
| Persistent paths | The image keeps `/etc/kubernetes`, `/var/lib/kubelet` and `/var/lib/containerd`. The first two must be mount points |
| Network | Bootstrap provider to the workload API server. Workers to `controlPlaneEndpoint` |
| CNI | A container network interface plugin. Nodes stay `NotReady` without one |
| Login | See [Credentials](../creating-a-cluster#credentials) |

The images from [provider-kubernetes](/provider-kubernetes-docs/) are the reference. Keep a cluster that uses an upstream `KubeadmControlPlane` in its own namespace, apart from any k0s or k3s Kairos cluster.

## Create the workers

Replace `my-cluster` and the infrastructure reference, and create the password Secret first.

```yaml
apiVersion: bootstrap.cluster.x-k8s.io/v1beta2
kind: KairosConfigTemplate
metadata:
  name: kairos-kubeadm-worker
  namespace: default
spec:
  template:
    spec:
      role: worker
      distribution: kubeadm
      # Required by the schema. The version that counts is Machine.spec.version
      # below, so keep the two equal.
      kubernetesVersion: "v1.36.1"
      userName: kairos
      userPasswordSecretRef:
        name: kairos-user-password
      userGroups:
        - admin
---
apiVersion: cluster.x-k8s.io/v1beta2
kind: MachineDeployment
metadata:
  name: kairos-kubeadm-workers
  namespace: default
spec:
  clusterName: my-cluster
  replicas: 2
  selector:
    matchLabels:
      cluster.x-k8s.io/cluster-name: my-cluster
  template:
    metadata:
      labels:
        cluster.x-k8s.io/cluster-name: my-cluster
    spec:
      clusterName: my-cluster
      version: "v1.36.1"
      bootstrap:
        configRef:
          apiGroup: bootstrap.cluster.x-k8s.io
          kind: KairosConfigTemplate
          name: kairos-kubeadm-worker
      infrastructureRef:
        apiGroup: infrastructure.cluster.x-k8s.io
        kind: YOUR_MACHINE_TEMPLATE_KIND
        name: YOUR_MACHINE_TEMPLATE_NAME
---
apiVersion: cluster.x-k8s.io/v1beta2
kind: MachineHealthCheck
metadata:
  name: kairos-kubeadm-workers
  namespace: default
spec:
  clusterName: my-cluster
  selector:
    matchLabels:
      cluster.x-k8s.io/deployment-name: kairos-kubeadm-workers
  checks:
    nodeStartupTimeoutSeconds: 1800
```

```bash
kubectl get kairosconfig,machines -l cluster.x-k8s.io/cluster-name=my-cluster
```

Use a `MachineDeployment`. A `MachinePool` is refused.

## How a worker joins

<StageFlow stages={[
  {label: '1', title: 'Check the control plane', detail: 'Allowed kind, kubeconfig Secret owned by it.'},
  {label: '2', title: 'Create a token', detail: <>A 15 minute bootstrap token in <code>kube-system</code>.</>},
  {label: '3', title: 'Render the join', detail: <>A <code>JoinConfiguration</code> and a one-shot unit.</>},
  {label: '4', title: 'Join on the node', detail: <>The unit runs <code>kubeadm join</code> once.</>},
]} />

- The controller extends the token while the Machine has no node, for up to 24 hours. After that `BootstrapReady` is `False` with `BootstrapTokenRefreshCapExceeded`. With the `MachineHealthCheck` above, a Machine with no node is replaced after 30 minutes, well before that cap.
- A join that did not finish is not retried on the node. Replace the Machine.
- The token Secret is deleted once the Machine has a `nodeRef`.

## Customize the join

Set `spec.kubeadm.joinConfiguration` for kubeadm `JoinConfiguration` fields such as `nodeRegistration.kubeletExtraArgs`. The controller owns `discovery`, one taint and the `providerID` patch. It sets the node name to the Machine name unless you set `nodeRegistration.name`. Set `spec.serverAddress` when workers reach the API server at another address, which must be in its certificate.

The webhook rejects inline tokens, `unsafeSkipCAVerification`, file discovery, control-plane joins and `role: control-plane`. It checks `KairosConfig`, not `KairosConfigTemplate`, so a bad template fails when the `KairosConfig` is created. The [repository guide](https://github.com/kairos-io/cluster-api-provider-kairos/blob/v0.3.2/docs/KUBEADM_WORKERS.md) has the full list and the `--kubeadm-extra-controlplane-kinds` flag for other control-plane kinds.

## If a worker does not join

Read `KairosConfig.status.failureMessage`. After the fix, delete the Machine to get a new `KairosConfig`.

| Message contains | Cause |
|------------------|-------|
| `is not controller-owned by the cluster's control-plane object` | The `NAME-kubeconfig` Secret belongs to another object |
| `is not on the kubeadm trust allowlist` | Unsupported control-plane kind |
| `kubeconfig CA does not match` | Differs from the `NAME-ca` Secret |
| `requires Machine.spec.version` | Set `version` on the `MachineDeployment` |
| `does not support MachinePool` | Use a `MachineDeployment` |

On the node, `journalctl -u kairos-kubeadm-post-bootstrap.service` shows `kubeadm version mismatch` when the image and `Machine.spec.version` differ.

## Next

[Troubleshooting](../troubleshooting) and [Upgrades](../upgrades).
