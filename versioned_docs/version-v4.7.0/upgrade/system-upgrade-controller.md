---
title: "Installing system-upgrade-controller (Deprecated)"
sidebar_label: "System Upgrade Controller (Deprecated)"
sidebar_position: 4
date: 2024-10-02
description: Install the system-upgrade-controller (deprecated - use Kairos operator instead)
---

:::warning Deprecated
The system-upgrade-controller approach is deprecated. We recommend using the [Kairos operator](/operator-docs/) instead, which provides a more integrated and Kairos-specific way to manage upgrades and operations.
:::
To upgrade Kairos with Kubernetes using the legacy approach, it is necessary to have [system-upgrade-controller](https://github.com/rancher/system-upgrade-controller) deployed on the target cluster.

[The upstream documentation](https://github.com/rancher/system-upgrade-controller#deploying) installs it with `kubectl apply -k github.com/rancher/system-upgrade-controller`. That command needs `git` to clone the repository, and Kairos images don't include `git`.

Each system-upgrade-controller release also ships a manifest that needs only `kubectl`, so you can apply it from the Kairos node itself:

```bash
kubectl apply -f https://github.com/rancher/system-upgrade-controller/releases/download/v0.21.1/system-upgrade-controller.yaml
```

Change `v0.21.1` to the [release](https://github.com/rancher/system-upgrade-controller/releases) you want.
