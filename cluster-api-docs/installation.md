---
title: "Installing the providers"
linkTitle: "Installation"
weight: 1
description: Install the Kairos bootstrap and control plane providers into a management cluster, with clusterctl or a single manifest.
sidebar_position: 1
---

To install the providers, you need a management cluster running Cluster API (CAPI). The providers run there, not on the nodes they create.

## Prerequisites

- A management cluster and `kubectl` pointed at it.
- [cert-manager](https://cert-manager.io/), for the webhook certificates.
- Cluster API core v1.13.4 or later.
- An [infrastructure provider](../infrastructure-providers).

`clusterctl init` installs cert-manager and CAPI core if they are missing. The flat manifest does not.

## Install with clusterctl

`clusterctl` v1.15 and later know the provider as `kairos-io`. On v1.13 and v1.14, register it in `~/.cluster-api/clusterctl.yaml` or a file passed with `--config`:

```yaml
providers:
  - name: "kairos-io"
    url: "https://github.com/kairos-io/cluster-api-provider-kairos/releases/latest/bootstrap-components.yaml"
    type: "BootstrapProvider"
  - name: "kairos-io"
    url: "https://github.com/kairos-io/cluster-api-provider-kairos/releases/latest/control-plane-components.yaml"
    type: "ControlPlaneProvider"
```

To pin a version, replace `latest` with `v0.3.2` in both URLs. Keep the `releases/<version>/<file>` shape, without a `download/` segment. `clusterctl` reads that path itself, and with `GOPROXY=off` or `direct` the `download/` form fails.

Install both providers:

```bash
export VSPHERE_USERNAME="administrator@vsphere.local"
export VSPHERE_PASSWORD="<password>"
clusterctl init --bootstrap kairos-io --control-plane kairos-io --infrastructure vsphere
```

The vSphere provider needs the two variables and has no default for them.

Use the infrastructure provider you deploy on. The walkthrough uses vSphere.

`clusterctl init` installs the CAPI version that matches your `clusterctl`. Add `--core cluster-api:v1.13.4` for the tested version.

## Install with the flat manifest

```bash
kubectl apply -f https://github.com/kairos-io/cluster-api-provider-kairos/releases/download/v0.3.2/kairos-capi-provider.yaml
```

It installs both providers in one Deployment, `kairos-capi-controller-manager` in `kairos-capi-system`.

## Pick one install method

The two methods are mutually exclusive on a management cluster. They use different namespaces and labels, and applying the second over the first starts a second set of controllers. To switch, follow the [upgrade guide](https://github.com/kairos-io/cluster-api-provider-kairos/blob/v0.3.2/docs/UPGRADING.md#moving-from-the-flat-install-to-clusterctl-packaging).

## Check the install

| Method | Command | Namespace |
|--------|---------|-----------|
| `clusterctl`, bootstrap | `kubectl get pods -n capi-kairos-bootstrap-system` | `capi-kairos-bootstrap-system` |
| `clusterctl`, control plane | `kubectl get pods -n capi-kairos-control-plane-system` | `capi-kairos-control-plane-system` |
| Flat manifest | `kubectl get pods -n kairos-capi-system` | `kairos-capi-system` |

Every Deployment should be `Available`.

## Let nodes reach the management cluster

Control-plane nodes call back to the management API server. The default URL is the in-cluster Service address, which only KubeVirt machines can reach.

On every other infrastructure, point nodes at a URL they can reach, before you create clusters:

```bash
# clusterctl install
kubectl -n capi-kairos-bootstrap-system set env \
  deployment/capi-kairos-bootstrap-controller-manager \
  KAIROS_MANAGEMENT_API_OVERRIDE=https://MGMT_API_HOST:6443

# flat manifest
kubectl -n kairos-capi-system set env \
  deployment/kairos-capi-controller-manager \
  KAIROS_MANAGEMENT_API_OVERRIDE=https://MGMT_API_HOST:6443
```

Notes:

- The URL is rendered into a node's bootstrap data once. Nodes created earlier keep the old value.
- `clusterctl upgrade` can reset the variable. Check it after each upgrade.
- If a load balancer in front of that URL uses a certificate from another CA, also set `KAIROS_MANAGEMENT_API_CA_FILE` to a PEM file path or the PEM text.
- A kind management cluster listens on `127.0.0.1`. Set `networking.apiServerAddress` in the kind config.

Once a control-plane node is provisioned, test from it. The CA file only exists on a provisioned node:

```bash
curl --cacert /etc/kairos-capi/management-ca.crt https://MGMT_API_HOST:6443/api
```

## Next

[Create a cluster](../creating-a-cluster).
