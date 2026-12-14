---
title: "Troubleshooting"
linkTitle: "Troubleshooting"
weight: 7
description: Where to look when a cluster is stuck, and the failures people hit most often.
sidebar_position: 7
---

To find out why a cluster is stuck, start at the top of the object chain and work down.

## Where to look

```bash
kubectl get cluster,kairoscontrolplane,machines,kairosconfig -n NAMESPACE
kubectl describe kairoscontrolplane NAME -n NAMESPACE
```

| Source | What it shows |
|--------|---------------|
| `Ready`, `Available` on `KairosControlPlane` | A reason for what it waits on |
| `KubeconfigReady` | Whether the kubeconfig is published |
| `BootstrapReady`, `status.failureMessage` on `KairosConfig` | Why bootstrap data is missing. The message clears when the cause is fixed |
| Events | Warnings such as `DistributionOverride`, `EtcdMemberLeaveTimedOut` |
| Controller logs | Namespaces below |

```bash
# clusterctl install
kubectl logs -n capi-kairos-bootstrap-system deployment/capi-kairos-bootstrap-controller-manager
kubectl logs -n capi-kairos-control-plane-system deployment/capi-kairos-control-plane-controller-manager
# flat manifest
kubectl logs -n kairos-capi-system deployment/kairos-capi-controller-manager
```

Decode the bootstrap data to see what a node booted with. It holds tokens and credentials, so keep it out of tickets:

```bash
SECRET=$(kubectl get kairosconfig NAME -n NAMESPACE -o jsonpath='{.status.dataSecretName}')
kubectl get secret "$SECRET" -n NAMESPACE -o jsonpath='{.data.value}' | base64 -d
```

A top-level `k0s:` or `k3s:` block on a control-plane node, or `k0s-worker:` or `k3s-agent:` on a worker, shows the rendered distribution. On a node, read `journalctl -u UNIT` for `k0scontroller`, `k0sworker`, `k3s` or `k3s-agent`.

## A machine waits

| Reason | Cause | Action |
|--------|-------|--------|
| `WaitingForClusterInfrastructure` | Infrastructure cluster not provisioned, or no endpoint | Check the infrastructure cluster object |
| `WaitingForKubeconfigPushTarget` | The control plane has not started reconciling | Check the `KairosControlPlane` exists |
| `ManagementCAUnavailable` | No certificate authority (CA) for nodes | Set `KAIROS_MANAGEMENT_API_CA_FILE` and restart the bootstrap Deployment |
| `WaitingForInfrastructureControlPlaneEndpoint` | `Cluster.spec.controlPlaneEndpoint` is empty | Set it. The providers never do |

## The webhook rejects an object

| Cause | Fix |
|-------|-----|
| No login | Set `userPasswordSecretRef`, `sshPublicKey`, `githubUser` or `userPassword` |
| Worker with no token | k0s: `workerToken` or `workerTokenSecretRef`. k3s: `k3sTokenSecretRef`, `k3sToken` or the worker forms |
| `replicas` not 1, 3 or 5 | Use an odd number up to 5 |
| Update to `role`, `distribution` or a control-plane `hostname` | Replace the Machine |
| Secret reference in another namespace | Use the object's namespace |

The webhook checks `KairosConfig`, not `KairosConfigTemplate`. A bad template fails when the `KairosConfig` is created.

## The control plane runs the wrong distribution

An explicit `KairosControlPlane.spec.distribution` wins over the `KairosConfigTemplate` and emits `DistributionOverride`. Set to `k0s` over a k3s image, it renders a k0s cloud-config and k3s does not start. A `KairosControlPlaneTemplate` from v0.2.1 or earlier stores `k0s` the same way.

Decode the bootstrap data and look for `k0s:` or `k3s:`. Set `distribution` to match the template and image, or remove it. Once Machines exist their `KairosConfig` decides, and a mismatch holds membership changes with `DistributionMismatch`. Wrongly bootstrapped Machines need a new Cluster.

## The kubeconfig never appears

`KubeconfigReady` is `False` with `WaitingForNodePush` until a control-plane node reports in. It turns to Warning after 10 minutes. Usually the node cannot reach the management API.

1. Check `KAIROS_MANAGEMENT_API_OVERRIDE`. See [Installation](../installation#let-nodes-reach-the-management-cluster). Nodes created before you set it keep the old URL, so replace them.
2. From the node, run `curl --cacert /etc/kairos-capi/management-ca.crt MGMT_URL/api`. A CA failure means setting `KAIROS_MANAGEMENT_API_CA_FILE`.

| Reason | Meaning |
|--------|---------|
| `NodePushRejected` | The node's kubeconfig failed a shape check. Redeploy the node |
| `NodePushCAMismatch` | A different CA than the pinned one. The published kubeconfig is emptied. If the new CA is expected, annotate the `KairosControlPlane` with `controlplane.cluster.x-k8s.io/kubeconfig-repin=true` |
| `KubeconfigSecretNotOwned` | A `NAME-kubeconfig` Secret exists that this control plane does not own. Delete it |
| `KubeconfigCertificateExpired` | On an HA control plane, replace a control-plane Machine to refresh it. Never on a single node: the replacement starts a separate, empty cluster |

If nodes cannot reach the management cluster at all, enable the opt-in secure shell (SSH) fallback: `spec.sshFallback.enabled: true` with `identitySecretRef` (key `ssh-privatekey`) and `knownHostsSecretRef` (key `known_hosts`). Defaults are user `kairos`, port 22 and `activateAfter: 15m`, which must exceed 10 minutes. Add the public key through `sshPublicKey` or `githubUser`.

## A machine stays in Provisioning

| Infrastructure | Check |
|----------------|-------|
| vSphere | The VM template needs `open-vm-tools`, or no address is reported |
| Metal3 | The image must be a complete install. A node in recovery has no active partition |
| KubeVirt | Set `virtualMachineBootstrapCheck.checkStrategy: none`. Check the installer DataVolume is `Succeeded` and each VM has its own disks |
| Any | Read the infrastructure machine and its provider's logs. The Kairos providers only produce bootstrap data |

## A control-plane node never joins

| Sign | Action |
|------|--------|
| Next joiner not created | It waits for the previous node to register. The control-plane controller log names the held joiner |
| k0s on KubeVirt, `Available` but API unreachable | The image likely lacks the start gate. See [High availability](../high-availability#prepare-kubevirt) |
| `/var/lib/k0s/.kairos-join-refused` on the node | The joiner started its own cluster. Delete its Machine |
| `WorkloadClusterIdentityChanged` | Membership is frozen. Follow the [runbook](https://github.com/kairos-io/cluster-api-provider-kairos/blob/v0.3.2/docs/HIGH_AVAILABILITY.md#day-2-workload-cluster-identity-and-the-freeze) |

## A worker does not join

| Sign | Action |
|------|--------|
| Worker waits | The token Secret is missing. Create it in the same namespace, key `token` by default |
| Single k0s control plane on KubeVirt | It refuses workers. Use k3s or three control planes |
| Joined but `NotReady` | Install a container network interface (CNI) plugin |
| kubeadm worker | See [Kubeadm workers](../kubeadm-workers#if-a-worker-does-not-join) |

## Report a problem

Open an issue on [kairos-io/kairos](https://github.com/kairos-io/kairos/issues). Include the provider version, the infrastructure provider, the conditions of the `KairosControlPlane` and `KairosConfig`, and log lines. Leave out decoded bootstrap data.
