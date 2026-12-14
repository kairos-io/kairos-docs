---
title: "Cluster API Provider"
linkTitle: "Cluster API Provider"
weight: 5
description: |
    Create and manage Kubernetes clusters of Kairos nodes with Cluster API, using k0s or k3s control planes and workers.
sidebar_position: 0
---

To build Kubernetes clusters from Kairos nodes with [Cluster API](https://cluster-api.sigs.k8s.io/) (CAPI), install the [Cluster API provider for Kairos](https://github.com/kairos-io/cluster-api-provider-kairos). It ships two CAPI providers from one container image:

- The **bootstrap provider** turns a `KairosConfig` into the cloud-config a node boots with.
- The **control plane provider** runs the control-plane machines through a `KairosControlPlane`.

This page covers v0.3.2. The API is `v1beta2` and pre-1.0, so fields can still change. Read the release notes before every upgrade.

## What it does

- Renders a Kairos cloud-config for each Machine.
- Creates, replaces and scales control-plane machines, and publishes the workload cluster's kubeconfig.
- Runs control planes of 1, 3 or 5 nodes with embedded etcd.
- Bootstraps workers for a `MachineDeployment`, and works with ClusterClass.
- Joins Kairos workers to a Kamaji or `KubeadmControlPlane` control plane.

## What it does not do

- It does not create machines. The infrastructure provider does.
- It does not install a container network interface (CNI) plugin or other add-ons.
- It does not run a kubeadm control plane. See [Kubeadm workers](kubeadm-workers).
- It does not build node images. See [Node images](creating-a-cluster#node-images).
- It does not manage existing nodes. That is the [Kairos operator's](/operator-docs/) job.

## Distributions

| Distribution | Control plane | Workers | Note |
|--------------|---------------|---------|------|
| `k0s` | Yes | Yes | Default. Fully supported for high availability. |
| `k3s` | Yes | Yes | Replacing a control-plane node leaves an etcd member to remove by hand. |
| `kubeadm` | No | Yes | Joins a Kamaji or `KubeadmControlPlane` control plane. |

The Kubernetes version that runs is the one in the Kairos image. Version fields on the objects are recorded and do not select it.

## Supported infrastructure

| Infrastructure | Single node | High availability | Note |
|----------------|-------------|-------------------|------|
| vSphere (CAPV) | Yes | Yes | |
| KubeVirt (CAPK) | Yes | Yes | k0s needs an image start gate. |
| Metal3 (CAPM3) | Yes | Yes | |
| [Cluster API Provider Kairos Fleet (CAPKF)](/cluster-api-fleet-docs/) | Yes | Not exercised | |
| Docker (CAPD) | Yes | Not exercised | Development only. |
| Any other | Generic path | Not exercised | Standard machine template contract. |

See [Infrastructure providers](infrastructure-providers).

## Validated versions

| Component | Version |
|-----------|---------|
| Cluster API core | v1.13.4 or later (`v1beta2`) |
| Kairos | v4.1.2, standard and Hadron |
| k0s and k3s | Kubernetes v1.36.1 |
| CAPV | v1.17.x |
| CAPK | v0.11.x, KubeVirt v1.7 to v1.9 |
| CAPM3 | v1.13 or later, Bare Metal Operator v0.13 or later |

These are versions the project ran against, not a compatibility guarantee.

## Getting started

1. [Install the providers](installation).
2. [Create a cluster](creating-a-cluster), then add workers.
3. Check what differs for your [infrastructure](infrastructure-providers).
4. Move to [high availability](high-availability) when you need it.
5. Plan [upgrades](upgrades). Keep [troubleshooting](troubleshooting) at hand.
