---
title: "Configuration"
linkTitle: "Configuration"
weight: 4
description: The fields of the four CAPKF kinds that you set, with defaults and validation.
sidebar_position: 4
---

Cluster API Provider Kairos Fleet (CAPKF) adds four kinds to `infrastructure.cluster.x-k8s.io/v1alpha1`. The full schema is in the [API reference](https://github.com/kairos-io/cluster-api-provider-kairos-fleet/blob/v0.1.5/docs/API.md), and `kubectl explain kairosfleetcluster.spec` shows it on your cluster.

| Kind | Role |
|---|---|
| `KairosFleetCluster` | AuroraBoot connection and control-plane endpoint. |
| `KairosFleetClusterTemplate` | Template of the above, for ClusterClass. `spec.template.spec` takes the same fields. |
| `KairosFleetMachine` | One Machine, backed by one claimed node. Created by Cluster API. |
| `KairosFleetMachineTemplate` | Template of the above, for control planes, MachineDeployments and MachineSets. |

## KairosFleetCluster

```yaml
apiVersion: infrastructure.cluster.x-k8s.io/v1alpha1
kind: KairosFleetCluster
metadata:
  name: demo
spec:
  controlPlaneEndpoint:
    host: 203.0.113.10
    port: 6443
  auroraboot:
    url: https://auroraboot.example.com:8080
    adminTokenSecretRef:
      name: auroraboot-admin-token
```

| Field | Required | Meaning |
|---|---|---|
| `spec.auroraboot.url` | yes | Base URL of the AuroraBoot fleet API. No trailing slash or path. Minimum length 1. |
| `spec.auroraboot.adminTokenSecretRef.name` | yes | Secret in the same namespace. The token is read from its `token` key and is not logged. Minimum length 1. |
| `spec.controlPlaneEndpoint.host`, `.port` | needed | Address of the workload API server. You supply it. The cluster is not provisioned until the host is set. |

All Machines in the cluster share this connection.

## KairosFleetMachineTemplate

```yaml
apiVersion: infrastructure.cluster.x-k8s.io/v1alpha1
kind: KairosFleetMachineTemplate
metadata:
  name: demo-md-0
spec:
  template:
    spec:
      group: workers
```

| Field | Required | Meaning |
|---|---|---|
| `spec.template.spec.group` | yes | AuroraBoot group to claim from, by name or ID. Minimum length 1. A missing or full group is a wait, not a failure. |
| `spec.template.metadata` | no | Labels and annotations for each worker `KairosFleetMachine`. Control-plane Machines do not get them. |

`providerID` is in the schema but belongs to CAPKF. Leave it out.

## KairosFleetMachine

Cluster API creates these from the template. `kubectl get kairosfleetmachines` shows `Provisioned`, `Group` and `ProviderID`.

| Field | Set by | Meaning |
|---|---|---|
| `spec.group` | template | As above. |
| `spec.providerID` | CAPKF | `kairos-fleet://<node-id>`, set when the node has rejoined. |
| `status.initialization.provisioned` | CAPKF | True once the node is claimed, configured and online. Stays true. |
| `status.addresses` | CAPKF | Hostname and reported addresses. |
| `status.conditions` | CAPKF | One `Ready` condition. See [Troubleshooting](../troubleshooting#machine-reasons). |
| `status.failureReason`, `status.failureMessage` | CAPKF | Set only for `NodeMissing`. |

There are no admission webhooks. Wrong values pass admission and show up as a `Ready` reason. See [Troubleshooting](../troubleshooting).
