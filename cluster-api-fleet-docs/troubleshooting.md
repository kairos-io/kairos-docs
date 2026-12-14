---
title: "Troubleshoot CAPKF"
linkTitle: "Troubleshooting"
weight: 5
description: The Ready condition reasons CAPKF sets, and how to tell the common failures apart.
sidebar_position: 5
---

Cluster API Provider Kairos Fleet (CAPKF) reports progress on one condition, `Ready`, on each `KairosFleetMachine` and `KairosFleetCluster`. Read the reason first:

```bash
kubectl get kairosfleetmachines -n demo -o custom-columns=NAME:.metadata.name,GROUP:.spec.group,REASON:.status.conditions[0].reason
kubectl describe kairosfleetmachine -n demo <name>
kubectl logs -n capi-kairos-fleet-system deployment/capi-kairos-fleet-controller-manager
```

## Machine reasons

| Reason | Meaning | Action |
|---|---|---|
| `WaitingForBootstrapData` | No `spec.bootstrap.dataSecretName` yet. | Check the bootstrap provider. For a k3s worker, create the join token Secret. |
| `WaitingForClusterInfrastructure` | The `KairosFleetCluster` is missing, or a read failed. | `kubectl get kairosfleetcluster`, then the log. |
| `WaitingForAuroraBootSecret` | The admin token Secret does not exist. | Create it in the cluster's namespace. |
| `AuroraBootConnectionIncomplete` | No `spec.auroraboot.url`, or no `token` key. Waiting does not fix it. | Edit the cluster or the Secret. The message says which. |
| `GroupNotFound` | `spec.group` matches no group by ID or name. | Fix the name or create the group. |
| `WaitingForCapacity` | No unclaimed node in the group. | Enrol or release a node. |
| `NodeClaimed`, `ApplyingCloudConfig`, `Rebooting` | Normal progress. | None. |
| `CloudConfigFailed` | `apply-cloud-config` failed or expired. A new command follows in 60 seconds. | See below. |
| `RebootFailed` | `reboot` failed or expired while the node was online. | Add `reboot` to the node's policy. |
| `WaitingForNodeRejoin` | No Online heartbeat newer than the reboot. Also shown if a provisioned node goes offline. | See below. |
| `NodeMissing` | The claimed node is gone from AuroraBoot. No retry. | Delete the Machine. |
| `Provisioned` | Claimed, configured, online. | None. |

## Cluster reasons

| Reason | Meaning | Action |
|---|---|---|
| `AuroraBootConnectionNotReady` | URL empty, or Secret missing, unreadable or without `token`. | Fix it. The log names which. |
| `WaitingForControlPlaneEndpoint` | `spec.controlPlaneEndpoint.host` is empty. | Set it. |
| `Provisioned` | Connection resolves and endpoint is set. | None. |

## CloudConfigFailed: not permitted by the phonehome policy

The message reads `command "apply-cloud-config" is not permitted by the phonehome policy`. The node's `phonehome.allowed_commands` lacks the command. Add `apply-cloud-config` and `reboot` as shown in [Creating a cluster](../creating-a-cluster#prepare-the-fleet), then restart the agent on the node:

```bash
systemctl restart kairos-agent-phonehome
```

Do not delete the Machine. The next command succeeds.

## Stuck at WaitingForNodeRejoin

In AuroraBoot, check that the node is `Online` again and its last heartbeat advances. A node whose agent does not start, or whose network is down, never satisfies the check. There is no timeout.

## Provisioned, but no Node in the workload cluster

Compare the provider IDs as in [Creating a cluster](../creating-a-cluster#get-the-kubeconfig). If the Node has none or a different one, the cloud-config from the bootstrap provider did not set it. See the [Cluster API troubleshooting page](/cluster-api-docs/troubleshooting/).

## AuroraBoot unreachable

No reason names this. The log shows the request error. Check that the URL is reachable from the controller pod and the token is valid.

## A node stayed claimed after delete

If the `KairosFleetCluster` or its Secret was deleted before the Machines, no release was possible. Release the node in AuroraBoot.

## Next

[Overview](../).
