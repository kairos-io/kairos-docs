---
title: "Install CAPKF"
linkTitle: "Installation"
weight: 1
description: Prerequisites, clusterctl registration and verification for Cluster API Provider Kairos Fleet.
sidebar_position: 1
---

Install Cluster API Provider Kairos Fleet (CAPKF) in your management cluster with `clusterctl`, together with the Kairos bootstrap and control-plane providers.

## Prerequisites

- A management cluster with Cluster API v1.13 and a matching `clusterctl`.
- AuroraBoot v0.27.0 or later, reachable from the management cluster, with an admin token.
- Enrolled nodes sorted into groups. See [Creating a cluster](../creating-a-cluster#prepare-the-fleet).

## Register CAPKF

The `clusterctl` name is `kairos-io-fleet`. `clusterctl` v1.15 and later know it. With v1.13 or v1.14, add it to `clusterctl.yaml` (default `~/.cluster-api/clusterctl.yaml`):

```yaml
providers:
  - name: "kairos-io-fleet"
    url: "https://github.com/kairos-io/cluster-api-provider-kairos-fleet/releases/latest/infrastructure-components.yaml"
    type: "InfrastructureProvider"
```

Replace `latest` with `v0.1.5` to pin. Keep the `releases/<version>/<file>` form, with no `download/` segment. The bootstrap and control-plane providers need entries too. See the [Cluster API installation page](/cluster-api-docs/installation/).

## Initialize

```bash
clusterctl init \
  --infrastructure kairos-io-fleet \
  --bootstrap kairos-io \
  --control-plane kairos-io
```

## Let nodes reach the management cluster

Control-plane nodes push their kubeconfig to the management API server. Fleet nodes cannot reach its in-cluster address, so set a URL they can reach on the Kairos bootstrap provider, before you create clusters:

```bash
kubectl -n capi-kairos-bootstrap-system set env \
  deployment/capi-kairos-bootstrap-controller-manager \
  KAIROS_MANAGEMENT_API_OVERRIDE=https://MGMT_API_HOST:6443
```

Without it, `clusterctl get kubeconfig` never succeeds. The [Cluster API installation page](/cluster-api-docs/installation/#let-nodes-reach-the-management-cluster) covers the CA and kind options.

## Verify

```bash
kubectl get deployment -n capi-kairos-fleet-system
kubectl get crds | grep kairosfleet
```

Expect the Deployment `capi-kairos-fleet-controller-manager` with one available replica, and four CRDs: `kairosfleetclusters`, `kairosfleetclustertemplates`, `kairosfleetmachines`, `kairosfleetmachinetemplates`. If it is not available:

```bash
kubectl logs -n capi-kairos-fleet-system deployment/capi-kairos-fleet-controller-manager
```

## Uninstall

Delete your Clusters first, so each Machine can release its node. Then:

```bash
clusterctl delete --infrastructure kairos-io-fleet
```

This keeps the CRDs and namespace. Add `--include-crd --include-namespace` to remove them and every `KairosFleet*` object.

## Next

[Create a cluster](../creating-a-cluster).
