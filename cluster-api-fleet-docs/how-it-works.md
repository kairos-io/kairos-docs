---
title: "How CAPKF works"
linkTitle: "How it works"
weight: 3
description: The life of a machine from claim to release, retries, and what the cluster object does.
sidebar_position: 3
---

import StageFlow from '@site/src/components/StageFlow';

Cluster API Provider Kairos Fleet (CAPKF) has two controllers. The `KairosFleetMachine` controller does the work, and the `KairosFleetCluster` controller checks the cluster is usable.

## The machine lifecycle

Each Machine has a `KairosFleetMachine`. The current stage is the reason on its `Ready` condition.

<StageFlow stages={[
  {label: '1 - wait', title: 'Bootstrap data', detail: <>The Machine needs a bootstrap Secret with the key <code>value</code>.</>},
  {label: '2 - claim', title: 'Claim a node', detail: <>From the group in <code>spec.group</code>, keyed on the object UID.</>},
  {label: '3 - apply', title: 'Apply cloud-config', detail: <>Sent unmodified as <code>apply-cloud-config</code>.</>},
  {label: '4 - reboot', title: 'Reboot and rejoin', detail: 'Node must be Online with a newer heartbeat.'},
  {label: '5 - ready', title: 'Provisioned', detail: <>Sets <code>providerID</code> and addresses.</>},
]} />

On delete, CAPKF releases the node with the key it claimed with, then removes its finalizer. The claimed node ID is stored in the annotation `kairos-fleet.infrastructure.cluster.x-k8s.io/node-id`. The other annotations on the object are bookkeeping. Do not edit them.

## The provider ID

`spec.providerID` is `kairos-fleet://<node-id>`, the AuroraBoot node ID. CAPKF sets it when the node has rejoined. Do not set it yourself.

Cluster API matches it against `Node.spec.providerID`. CAPKF never configures the kubelet, so the node must register with the same value and keep it across reboots. The Kairos bootstrap provider's cloud-config does that. Compare the two as shown in [Creating a cluster](../creating-a-cluster#get-the-kubeconfig).

## Addresses

`status.addresses` starts with the node's `Hostname`, then the addresses the node reported, in order. Types other than `Hostname`, `InternalIP`, `ExternalIP`, `InternalDNS` and `ExternalDNS` are dropped, as are empty or over-256-character values and repeats.

## The cluster object

`KairosFleetCluster` does not call AuroraBoot. It checks that `spec.auroraboot.url` is set and the token Secret has a non-empty `token` key. It sets `status.initialization.provisioned` once `spec.controlPlaneEndpoint.host` is set. A wrong URL shows up only when a Machine first calls AuroraBoot.

## Failures and retries

| Situation | CAPKF does |
|---|---|
| Group missing, or no unclaimed node | Waits, checks every 30 seconds. |
| `apply-cloud-config` ends `Failed` or `Expired` | Sets `CloudConfigFailed`, sends a new command after 60 seconds. |
| `reboot` ends `Failed` or `Expired` while the node is Online | Sets `RebootFailed`, sends a new reboot after 60 seconds. |
| Node not back after the reboot | Checks every 15 seconds. No timeout. |
| AuroraBoot unreachable or other error | Fails the reconcile and retries with backoff. No condition names it. Read the controller log. |
| Claimed node gone from AuroraBoot after the reboot | Sets `NodeMissing` and `status.failureReason`. No retry. Delete the Machine. |
| Claimed node gone before the reboot | Fails the reconcile and retries, or stays at `ApplyingCloudConfig`. Read the controller log. |

`status.initialization.provisioned` stays true once set. CAPKF does not poll a provisioned node, so if it goes offline, `Ready` can stay `Provisioned` for hours. Check the node in AuroraBoot.

## Delete releases, never resets

The release is a call to AuroraBoot, not a command to the node. The Machine deletes without a release when the `KairosFleetCluster` or its Secret is gone, or has no URL or token. It does the same when the node is already gone, or when AuroraBoot reports it under another claim key, and logs the node ID. Any other error, such as AuroraBoot being unreachable, is retried and the finalizer stays, so the Machine waits in `Terminating` until AuroraBoot answers.

## Next

[Configuration](../configuration), [Troubleshooting](../troubleshooting).
