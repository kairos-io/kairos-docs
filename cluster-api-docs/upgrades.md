---
title: "Upgrades"
linkTitle: "Upgrades"
weight: 6
description: Upgrade the providers, roll out new node images, and move a cluster to another management cluster.
sidebar_position: 6
---

To upgrade, treat three things separately: the providers, the node images, and the management cluster a cluster lives in. Upgrading the providers does not touch running nodes. Bootstrap data is rendered once per Machine, so only new Machines get changes.

## Upgrade the providers

The project is pre-1.0. Read the release notes, and read every section of the [upgrade guide](https://github.com/kairos-io/cluster-api-provider-kairos/blob/v0.3.2/docs/UPGRADING.md) between your version and the target.

With `clusterctl`, upgrade both providers:

```bash
clusterctl upgrade plan
clusterctl upgrade apply \
  --bootstrap kairos-io:v0.3.2 \
  --control-plane kairos-io:v0.3.2
```

With the flat manifest:

```bash
kubectl apply -f https://github.com/kairos-io/cluster-api-provider-kairos/releases/download/v0.3.2/kairos-capi-provider.yaml
```

- You cannot change one install method into the other by upgrading. See [Installation](../installation#pick-one-install-method).
- If you installed under the older name `kairos`, keep the two `kairos` entries in `clusterctl.yaml` and use `kairos` in the commands.
- After `clusterctl upgrade`, check `KAIROS_MANAGEMENT_API_OVERRIDE` on the bootstrap Deployment.

### Notes for the v0.3 series

| Version | What to know |
|---------|--------------|
| v0.3.2 | The control plane role needs `get` on `clusterclasses`. Add it if you manage RBAC yourself |
| v0.3.1 | k0s worker tokens name the control-plane endpoint. Only new workers get it |
| v0.3.0 | `machineTemplate.infrastructureRef` is deprecated for `machineTemplate.spec.infrastructureRef` |

Earlier releases added checks you may meet: `KairosConfig` validation rules (v0.2.3), a distribution check (v0.2.2), and random control-plane Machine names with a workload identity pin on HA clusters (v0.2.1). Each has a section in the guide with steps to take before upgrading.

## Roll out new node images

| Node type | How |
|-----------|-----|
| Workers | Point the `MachineDeployment` at a new machine template or `KairosConfigTemplate`. It replaces Machines by its rollout strategy |
| HA control plane | Point `machineTemplate.spec.infrastructureRef` at a template with the new image, then change `spec.version`. Nodes are replaced one at a time |
| Single-node control plane | Never replaced. `MachinesUpToDate` is `False` with `SingleNodeRolloutUnsupported` |

Upgrade a single node in place with Kairos tooling such as the [Kairos operator](/operator-docs/nodeop-upgrade/). Keep `spec.version` equal to what the image ships.

## Move a cluster to another management cluster

`clusterctl move` moves the Cluster API objects. Nodes keep running. The objects are deleted from the source afterwards.

1. Install the same provider versions on the target.
2. Create the Secrets your objects reference, with the same names, in the target namespace. They are not moved: `userPasswordSecretRef`, `tokenSecretRef`, `workerTokenSecretRef`, `k3sTokenSecretRef` and the `sshFallback` Secrets.
3. Every Machine must have a `nodeRef`. Then run:

```bash
clusterctl move --to-kubeconfig=/path/to/target.kubeconfig --namespace default --dry-run
clusterctl move --to-kubeconfig=/path/to/target.kubeconfig --namespace default
```

For a Cluster created before v0.1.4, let its control plane reconcile once under a newer version first. See the [repository guide](https://github.com/kairos-io/cluster-api-provider-kairos/blob/v0.3.2/docs/MIGRATION.md).

## Next

[Troubleshooting](../troubleshooting).
