---
title: "High availability"
linkTitle: "High availability"
weight: 4
description: Run a control plane of three or five nodes behind one endpoint, and replace nodes without losing quorum.
sidebar_position: 4
---

import StageFlow from '@site/src/components/StageFlow';

To run a control plane that survives the loss of a node, set `KairosControlPlane.spec.replicas` to 3 or 5. The webhook rejects even numbers and anything above 5.

High availability (HA) works on vSphere, KubeVirt and Metal3, with k0s and k3s. It is not exercised on Docker or on [Cluster API Provider Kairos Fleet (CAPKF)](/cluster-api-fleet-docs/). k0s is the fully supported distribution. See [limitations](#limitations) for k3s.

## Set the endpoint

Every node and kubeconfig reaches the API server through one address.

| Infrastructure | Endpoint | `spec.ha.vip` |
|----------------|----------|---------------|
| vSphere, Metal3 | Virtual IP held by kube-vip | Set it |
| KubeVirt | The `LoadBalancer` Service the control plane provider creates | Do not set it |

For vSphere and Metal3, reserve an address outside any DHCP range, and find the interface name with `ip link`:

```yaml
spec:
  replicas: 3
  distribution: k0s
  ha:
    vip:
      address: "192.168.1.50"
      interface: "ens192"
      mode: ARP
```

| Field | Value |
|-------|-------|
| `address` | IPv4, IPv6 or host name |
| `interface` | Linux interface name, 1 to 15 characters |
| `mode` | `ARP` (default, one layer 2 segment) or `BGP` (routed, peering you configure) |

- `Cluster.spec.controlPlaneEndpoint.host` must equal `address`, and on Metal3 so must `Metal3Cluster`'s. Nothing checks this.
- Without `spec.ha.vip` or an endpoint, `Available` is `False` with `WaitingForVIPOrExternalEndpoint`.
- Leave `hostname` empty in the control-plane `KairosConfigTemplate`. Each node then takes its Machine name. A fixed `hostname` gives every node the same name.

## Prepare KubeVirt

etcd members must reach each other directly, and the default `masquerade` interface gives every VM the same address. Add a second, routable interface to each control-plane VM:

```yaml
interfaces:
  - name: default
    masquerade: {}
  - name: etcd-peer
    bridge: {}
networks:
  - name: default
    pod: {}
  - name: etcd-peer
    multus:
      networkName: YOUR_NETWORK_ATTACHMENT
```

For k0s, the image also needs a start gate that keeps `k0scontroller` from starting during the installer boot. Without it, quorum stalls and the control plane still reports `Available`. See the [KubeVirt quickstart](https://github.com/kairos-io/cluster-api-provider-kairos/blob/v0.3.2/docs/QUICKSTART_CAPK.md#k0s-ha-the-image-start-gate).

## Scale up and replace

Nodes join one at a time, so etcd never gains two members at once.

<StageFlow stages={[
  {label: '1', title: 'Create the first node', detail: 'It starts the cluster.'},
  {label: '2', title: 'Wait for a Node', detail: <>The node registers and etcd reports it healthy.</>},
  {label: '3', title: 'Create the next node', detail: 'Repeat until you reach 3 or 5.'},
]} />

- A joiner that never comes up holds the rest. The control-plane controller log names it and the reason.
- Changing `spec.version` replaces nodes one at a time. A new node registers before an old one is removed. Watch `MachinesUpToDate`.
- A single-node control plane is never replaced this way. See [Upgrades](../upgrades).
- Machines are named `NAME-` plus 5 random characters. Order by creation time, not name.

## Check health

| Signal | Meaning |
|--------|---------|
| `EtcdHealthy` `False`, Info | Quorum holds, a member is degraded |
| `EtcdHealthy` `False`, Warning | One more loss breaks quorum |
| Rollout or scale-down held | Removing a node would leave fewer than a majority healthy. The guard covers only the controller's own deletes. A manual or `MachineHealthCheck` delete still goes through |
| `EtcdMemberLeaveTimedOut` event | A k0s leave timed out. Check `k0s etcd member-list` and run `k0s etcd leave --peer-address IP` |
| `WorkloadClusterIdentityChanged` | Membership changes frozen. See the [runbook](https://github.com/kairos-io/cluster-api-provider-kairos/blob/v0.3.2/docs/HIGH_AVAILABILITY.md#day-2-workload-cluster-identity-and-the-freeze) |

On k0s, a node being removed runs `k0s etcd leave` first, and a pre-terminate hook holds the Machine until it finishes. A k0s joiner that finds it started its own cluster stops and refuses to start. Delete its Machine. The [repository guide](https://github.com/kairos-io/cluster-api-provider-kairos/blob/v0.3.2/docs/HIGH_AVAILABILITY.md) covers the rest of day-2.

## Limitations

- **k3s:** replacing a control-plane node leaves its etcd member. The controller emits `EtcdMemberRemoveUnsupportedForK3s`. Remove the member with `etcdctl member remove`.
- **Distribution:** a running control plane cannot change it. A mismatched `spec.distribution` holds all membership changes.
- **Hostname:** do not recreate a control-plane `KairosConfig` with another hostname. Replace the Machine.

## Next

[Upgrades](../upgrades) and [Troubleshooting](../troubleshooting).
