---
title: "Choosing Kubernetes Distribution"
sidebar_label: "Choosing Kubernetes Distribution"
description: Build a Kairos image with Kubernetes enabled using the supported provider-kairos options.
---

This example shows how to build Kairos with Kubernetes enabled.

:::info
At the moment, the official `provider-kairos` supports these two distributions (`k3s` and `k0s`). If you need a different Kubernetes distribution, there are community providers that can be used to extend Kairos with other options.
:::

## k3s

To run k3s with the CIS hardening settings, see [CIS and k3s](/docs/security/cis/#cis-k3s).

```dockerfile
FROM ubuntu:24.04

ARG VERSION=v1.0.0

RUN --mount=type=bind,from=quay.io/kairos/kairos-init:{{< KairosInitVersion >}},src=/kairos-init,dst=/kairos-init \
  /kairos-init -l debug -s install --version "${VERSION}" --provider k3s --provider-k3s-version {{< K3sVersion >}} && \
  /kairos-init -l debug -s init --version "${VERSION}"
```

## k0s

To run k0s with the CIS hardening settings, see [CIS and k0s](/docs/security/cis/#cis-k0s).

```dockerfile
FROM ubuntu:24.04

ARG VERSION=v1.0.0

RUN --mount=type=bind,from=quay.io/kairos/kairos-init:{{< KairosInitVersion >}},src=/kairos-init,dst=/kairos-init \
  /kairos-init -l debug -s install --version "${VERSION}" --provider k0s --provider-k0s-version v1.37.4+k0s.0 && \
  /kairos-init -l debug -s init --version "${VERSION}"
```

The provider version must be a release tag from the [k3s releases](https://github.com/k3s-io/k3s/releases) or the [k0s releases](https://github.com/k0sproject/k0s/releases). `latest` is not a release tag and the build fails with it. Leave the version flag out to get the latest stable release.

Build either version with:

```bash
docker build -t my-kairos-k8s:v1.0.0 .
```
