---
title: "Cluster API Provider Kairos Fleet (CAPKF)"
linkTitle: "Fleet Provider"
weight: 5
description: |
    Build Kubernetes clusters from Kairos nodes you already own, by claiming them from an AuroraBoot fleet with Cluster API.
sidebar_position: 0
---

import StageFlow from '@site/src/components/StageFlow';

You have Kairos nodes enrolled in [AuroraBoot](/docs/reference/auroraboot/) and want [Cluster API](https://cluster-api.sigs.k8s.io/) to turn them into Kubernetes clusters. Cluster API Provider Kairos Fleet (CAPKF) is the infrastructure provider that does it. It claims an existing node for each Machine, hands it its cloud-config, reboots it, and returns it to its group on delete. The current release is v0.1.5.

<StageFlow stages={[
  {label: 'Cluster API', title: 'Machine', detail: 'Asks for infrastructure.'},
  {label: 'Kairos bootstrap provider', title: 'Cloud-config', detail: 'Produces the node configuration.'},
  {label: 'CAPKF', title: 'Claim and configure', detail: 'Claims a node, applies the config, reboots it.'},
  {label: 'AuroraBoot', title: 'Fleet API', detail: 'Holds the groups and the enrolled nodes.'},
  {label: 'Kairos node', title: 'Joins the cluster', detail: 'Rejoins AuroraBoot after the reboot.'},
]} />

## What CAPKF does

- Claims one enrolled, unclaimed node from a named AuroraBoot group per Machine.
- Applies the bootstrap cloud-config unmodified, then reboots the node.
- Publishes `providerID` and addresses once the node is back online.
- Releases the node to its group on delete.

## What CAPKF does not do

- Install an operating system. Nodes must already be enrolled in AuroraBoot.
- Allocate a control-plane endpoint. You provide a virtual IP, load balancer or DNS name.
- Generate the cloud-config or choose the distribution. The Kairos bootstrap and control-plane providers do, in the [Cluster API section](/cluster-api-docs/).
- Wipe a node on delete. The node is released, not reset.

CAPKF needs two things from the other providers: the cloud-config in the Machine's bootstrap Secret under the key `value`, and a kubelet that registers as `kairos-fleet://<node-id>`. See [How it works](how-it-works#the-provider-id).

## Supported versions

| Component | Version |
|---|---|
| CAPKF | v0.1.5, API `infrastructure.cluster.x-k8s.io/v1alpha1` |
| Cluster API | v1.13, `v1beta2` contract |
| AuroraBoot | v0.27.0 or later (first release with the group claim and release endpoints) |
| Kairos | v4.1.2, used for the hardware validation |
| Distribution | k3s or k0s, chosen in the bootstrap and control-plane providers |

## Limitations

- Pre-1.0 `v1alpha1` API. Fields can change.
- The exercised topology is one control-plane Machine plus a worker MachineDeployment. More than one control-plane Machine is not blocked and has not been validated against a fleet.
- The hardware validation used v0.1.3 of the Kairos bootstrap and control-plane providers. It predates CAPKF v0.1.4 and v0.1.5, which are covered by unit and envtest suites.
- The tests run the claim, apply, reboot and rejoin flow against an in-memory AuroraBoot, not a real one.

## Get started

1. [Install CAPKF](installation).
2. [Create a cluster](creating-a-cluster).
3. [Troubleshoot](troubleshooting) a Machine that stops moving.
