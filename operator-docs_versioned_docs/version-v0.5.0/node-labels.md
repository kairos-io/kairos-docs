---
title: "Node labels and annotations"
linkTitle: "Node labels and annotations"
weight: 7
description: The labels and annotations the operator writes on every Kairos node, and how to select on them.
---

The operator runs a node-labeler on every node in the cluster. On a Kairos
node it reads `/etc/kairos-release` and `/proc/cmdline` and writes the result
as node labels and node annotations, all under the `kairos.io/` prefix.

These are the labels you select on in the `nodeSelector` of a
[NodeOp](../nodeop/) or a [NodeOpUpgrade](../nodeop-upgrade/). Read them from a
running cluster with:

```bash
kubectl get nodes -o json | jq '.items[].metadata.labels | with_entries(select(.key | startswith("kairos.io/")))'
```

## Labels

`kairos.io/managed` is always `"true"` on a Kairos node. Every other label is
written only when the matching key in `/etc/kairos-release` has a value, so a
selector must tolerate an absent label rather than assume one.

| Label | Source key | Example value | What it is |
|---|---|---|---|
| `kairos.io/managed` | none | `true` | The node is a Kairos node. Set on every labeled node. |
| `kairos.io/id` | `KAIROS_ID` | `kairos` | Always `kairos` on an image built by kairos-init. |
| `kairos.io/family` | `KAIROS_FAMILY` | `debian`, `redhat`, `alpine` | The distribution family of the base image. |
| `kairos.io/flavor` | `KAIROS_FLAVOR` | `ubuntu`, `fedora` | The base distribution. |
| `kairos.io/flavor-release` | `KAIROS_FLAVOR_RELEASE` | `24.04`, `42` | The version of that distribution. |
| `kairos.io/variant` | `KAIROS_VARIANT` | `core`, `standard` | `standard` carries a Kubernetes distribution, `core` does not. |
| `kairos.io/release` | `KAIROS_RELEASE` | `v3.5.2` | The Kairos version, with a leading `v`. |
| `kairos.io/model` | `KAIROS_MODEL` | `generic`, `rpi4` | The hardware model the image was built for. |
| `kairos.io/arch` | `KAIROS_ARCH` | `amd64`, `arm64` | The image architecture. |
| `kairos.io/trusted-boot` | `KAIROS_TRUSTED_BOOT` | `true`, `false` | Whether the image was built for Trusted Boot. |
| `kairos.io/fips` | `KAIROS_FIPS` | `true`, `false` | Whether the image was built with FIPS support. |
| `kairos.io/software-version-prefix` | `KAIROS_SOFTWARE_VERSION_PREFIX` | `k3s`, `k0s` | The Kubernetes distribution in the image. Absent on a `core` image. |
| `kairos.io/software-version` | `KAIROS_SOFTWARE_VERSION` | `v1.32.1-k3s1` | The version of that distribution. Absent on a `core` image. |

### Boot state

`kairos.io/boot-state` does not come from `/etc/kairos-release`. The labeler
reads `/proc/cmdline` and reports which image the node booted:

| Value | The node booted |
|---|---|
| `active` | The active image, which is the normal case. |
| `passive` | The passive image, which is the previous active image after an upgrade. |
| `recovery` | The recovery image. |
| `livecd` | Live media, an ISO or a netboot, so there is no installed system in use. |
| `unknown` | The command line carries none of the tokens above. |

A node showing `passive` has fallen back, so it is running the image it ran
before its last upgrade. A node showing `recovery` or `livecd` is not running
an installed system, and an upgrade targeted at it does not do what you mean.

**On a Trusted Boot node the value is always `unknown`.** The labeler reads the
kernel command line, and a UKI node carries no boot state token there: the
agent copies one UKI artifact into the `active`, `passive` and `recovery`
roles, so all of them boot with the same embedded command line. The role the
node actually booted is recorded by systemd-boot in an EFI variable, which the
labeler does not read. So a selector on `kairos.io/boot-state` matches no
Trusted Boot node at all, whichever image it booted. Tracked in
[kairos-io/kairos#5206](https://github.com/kairos-io/kairos/issues/5206).

## Annotations

Values that are too long, or that hold characters a Kubernetes label value
cannot carry, are written as annotations instead. You cannot select on an
annotation.

| Annotation | Source key | Example value |
|---|---|---|
| `kairos.io/name` | `KAIROS_NAME` | `kairos-standard-ubuntu-24.04` |
| `kairos.io/id-like` | `KAIROS_ID_LIKE` | `kairos-standard-ubuntu-24.04` |
| `kairos.io/version` | `KAIROS_VERSION` | `v3.5.2` |
| `kairos.io/init-version` | `KAIROS_INIT_VERSION` | `v0.5.17` |
| `kairos.io/bug-report-url` | `KAIROS_BUG_REPORT_URL` | `https://github.com/kairos-io/kairos/issues` |
| `kairos.io/home-url` | `KAIROS_HOME_URL` | `https://github.com/kairos-io/kairos` |

`kairos.io/name` and `kairos.io/id-like` carry the same string, because
kairos-init writes `kairos-<variant>-<flavor>-<flavor-release>` into both
`KAIROS_NAME` and `KAIROS_ID_LIKE`. Neither of them names the base
distribution, so read `kairos.io/flavor` and `kairos.io/variant` for that.

## Three behaviours to know before you write a selector

**Label values are sanitized, so the value is not always the value in
`/etc/kairos-release`.** A Kubernetes label value accepts only
`[a-zA-Z0-9-_.]`. The labeler replaces every other character with `-`, trims
leading and trailing `-`, `_` and `.`, and truncates to 63 characters. A
flavour recorded as `quay.io/centos/centos:stream9` becomes
`quay.io-centos-centos-stream9`. Annotations are written unchanged. When a
selector does not match, compare it against the label on the node, not
against the release file.

**Stale keys are removed.** Each run replaces the whole `kairos.io/` set: any
`kairos.io/` label or annotation on the node that the current read does not
produce is deleted. A label does not survive an upgrade to an image that no
longer sets it, and you cannot add your own label under the `kairos.io/`
prefix, because the next run deletes it. Use a prefix of your own.

**A non-Kairos node is left alone.** If the node has no
`/etc/kairos-release`, and its `/etc/os-release` `ID` does not contain
`kairos`, the labeler writes nothing at all, not even `kairos.io/managed`.
That is what makes `kairos.io/managed: "true"` mean "Kairos nodes only" in
the examples on the other pages.

## When a node never gets labeled

The operator labels a node the first time by running a one-off Job named
`kairos-node-labeler-<node>` on it. Once that Job succeeds the node carries
`kairos.io/managed=true`, and from then on the node-labeler DaemonSet, which
selects on that label, keeps the labels up to date.

The operator creates that Job once per node and does not retry it. Kubernetes
already retries the Pod with its usual back-off, and if the Job still ends up
`Failed` the cause usually needs a person to look at it: a broken image, a
missing RBAC binding, a taint the Pod does not tolerate. While the failed Job
exists the operator treats the node as handled, so the node stays without
`kairos.io/` labels and every NodeOp or NodeOpUpgrade that selects on them
skips it.

Find failed labeler Jobs, in whichever namespace the operator runs:

```bash
kubectl get jobs -A -l app=kairos-node-labeler -o wide
kubectl logs -n <namespace> job/kairos-node-labeler-<node>
```

Fix what the logs point at, then delete the Job:

```bash
kubectl delete job -n <namespace> -l app=kairos-node-labeler,node=<node>
```

The operator creates a fresh Job the next time it reconciles that Node, which
happens on the next Node update, usually within a few minutes. Check the
result with `kubectl get node <node> --show-labels`.

## Selector examples

Every Kairos node, which is the selector used throughout these docs:

```yaml
nodeSelector:
  matchLabels:
    kairos.io/managed: "true"
```

Only the FIPS nodes on arm64:

```yaml
nodeSelector:
  matchLabels:
    kairos.io/fips: "true"
    kairos.io/arch: "arm64"
```

Every Kairos node that booted its active image, which skips the nodes sitting
in recovery or on live media:

```yaml
nodeSelector:
  matchLabels:
    kairos.io/managed: "true"
    kairos.io/boot-state: "active"
```

This one also skips every Trusted Boot node, for the reason given under
[Boot state](#boot-state).

Every node that runs a Kubernetes distribution, whichever one it is:

```yaml
nodeSelector:
  matchExpressions:
  - key: kairos.io/software-version-prefix
    operator: Exists
```

Every Kairos node except the Trusted Boot ones:

```yaml
nodeSelector:
  matchExpressions:
  - key: kairos.io/managed
    operator: In
    values: ["true"]
  - key: kairos.io/trusted-boot
    operator: NotIn
    values: ["true"]
```
