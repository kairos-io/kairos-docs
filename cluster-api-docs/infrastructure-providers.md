---
title: "Infrastructure providers"
linkTitle: "Infrastructure providers"
weight: 3
description: What changes per infrastructure provider, from the image format to the endpoint and networking.
sidebar_position: 3
---

The Kairos objects look the same on every infrastructure. This page lists only what differs. The worked example is in [Creating a cluster](../creating-a-cluster).

| | Docker | KubeVirt | vSphere | Metal3 | CAPKF |
|---|--------|----------|---------|--------|-------|
| `install` block | n/a | Required | Leave out | Leave out | Leave out |
| Needs `KAIROS_MANAGEMENT_API_OVERRIDE` | Yes | No | Yes | Yes | Yes |
| Endpoint | You set it | Load balancer Service | You set it, or kube-vip | You set it, or kube-vip | From the fleet cluster |

On every provider you set `Cluster.spec.controlPlaneEndpoint` yourself, except where the infrastructure cluster supplies it. For the override, see [Installation](../installation#let-nodes-reach-the-management-cluster).

## Docker (CAPD)

Development only. CAPD runs machines as containers with its own node image, so it exercises the Cluster API contract and not a Kairos node.

`DockerMachineTemplate` needs an explicit `spec: {}` under `spec.template`. Samples: [`config/samples/capd`](https://github.com/kairos-io/cluster-api-provider-kairos/tree/v0.3.2/config/samples/capd).

## KubeVirt (CAPK)

The VM boots a live installer from one disk and installs to a blank second disk.

```yaml
# KairosConfigTemplate spec.template.spec
install:
  auto: true
  device: "/dev/vda"
  reboot: true
```

- The control plane provider creates a `LoadBalancer` Service, `CLUSTER-control-plane-lb`, named after the `Cluster`. Set `Cluster.spec.controlPlaneEndpoint` to the address it gets.
- Set `virtualMachineBootstrapCheck.checkStrategy: none` on the `KubevirtMachineTemplate`. CAPK's default check waits on SSH and never passes.
- Give each VM its own disks with `dataVolumeTemplates`. One ReadWriteOnce disk attaches to one VM.
- A single k0s control plane runs in standalone `--single` mode and refuses workers. Use k3s, or three control planes.

Samples and guide: [`config/samples/capk`](https://github.com/kairos-io/cluster-api-provider-kairos/tree/v0.3.2/config/samples/capk), [QUICKSTART_CAPK.md](https://github.com/kairos-io/cluster-api-provider-kairos/blob/v0.3.2/docs/QUICKSTART_CAPK.md).

## vSphere (CAPV)

The machine is cloned from a VM template built from a Kairos raw disk, with EFI firmware.

- CAPV reads the VM's IP from VMware Tools. The image needs `open-vm-tools`, or the Machine stays in `Provisioning`. The repository has a [Dockerfile](https://github.com/kairos-io/cluster-api-provider-kairos/blob/v0.3.2/docs/examples/vsphere/Dockerfile) for a Hadron base.
- Set `VSphereCluster.spec.server` to a bare host, not a URL.
- The endpoint is an address you allocate: a load balancer address or a virtual IP.

Samples and guide: [`config/samples/capv`](https://github.com/kairos-io/cluster-api-provider-kairos/tree/v0.3.2/config/samples/capv), [QUICKSTART_CAPV.md](https://github.com/kairos-io/cluster-api-provider-kairos/blob/v0.3.2/docs/QUICKSTART_CAPV.md).

## Metal3 (CAPM3)

Ironic writes a raw disk as it is and adds a config-drive. The disk must already be a complete Kairos install, with an active and a persistent partition. A disk that installs itself on first boot boots into recovery.

- Set the same endpoint host on `Cluster` and `Metal3Cluster`. For one node, use its address, fixed by a DHCP reservation.
- Set `Metal3Cluster.spec.cloudProviderEnabled: false`. The node sets its own `providerID`.
- Under `Metal3MachineTemplate` `spec.template.spec.image`, set `url`, `checksum`, `checksumType` and `diskFormat: raw`.

Samples and guide: [`config/samples/capm3`](https://github.com/kairos-io/cluster-api-provider-kairos/tree/v0.3.2/config/samples/capm3), [QUICKSTART_CAPM3.md](https://github.com/kairos-io/cluster-api-provider-kairos/blob/v0.3.2/docs/QUICKSTART_CAPM3.md).

## Cluster API Provider Kairos Fleet (CAPKF)

[CAPKF](/cluster-api-fleet-docs/) supplies `KairosFleetCluster`, `KairosFleetMachine` and `KairosFleetMachineTemplate`. This is what the Kairos providers do with them:

- The control plane provider creates one `KairosFleetMachine` per Machine, copying `spec.template.spec` from the template.
- The cloud-config carries no `providerID`. The node derives its own.
- The endpoint comes from the fleet cluster, through Cluster API.

A single control plane plus workers is the exercised shape. Samples: [`config/samples/fleet`](https://github.com/kairos-io/cluster-api-provider-kairos/tree/v0.3.2/config/samples/fleet).

## Any other provider

A provider with a standard `KindMachineTemplate` works without a guide. The control plane provider clones `spec.template.spec` into an infrastructure machine, and the bootstrap provider renders the same cloud-config as for vSphere. Check that:

1. The machine boots an installed Kairos image, with no `install` block.
2. The machine receives the bootstrap Secret as its cloud-config.
3. Control-plane nodes reach the management API URL.
4. The endpoint is set, and for high availability (HA), `spec.ha.vip` too.

Test a single node before an HA cluster.

## Next

[High availability](../high-availability), or [Troubleshooting](../troubleshooting).
