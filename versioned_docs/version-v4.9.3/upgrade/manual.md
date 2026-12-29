---
title: "Manual Upgrades"
sidebar_label: "Manual"
sidebar_position: 1
date: 2022-11-13
description: Learn how to manually upgrade Kairos Active and Recovery images
---

Upgrades can be run manually from the terminal.

Kairos images are released on [quay.io](https://quay.io/organization/kairos).

:::tip Note
Looking to upgrade from a private registry OCI image? Check the [Private registry auth](/docs/advanced/private_registry_auth) page.
:::
## Listing available versions

Using the agent, you can list the newer releases you can upgrade to:

```bash
$ sudo kairos-agent upgrade list-releases
Using registry: quay.io/kairos
Current image:
quay.io/kairos/hadron:v0.6.3-core-amd64-generic-v4.9.0

Available releases with higher version:
quay.io/kairos/hadron:v0.6.3-core-amd64-generic-v4.9.3
quay.io/kairos/hadron:v0.6.3-core-amd64-generic-v4.9.1
```

Each line is a full image reference, so you can pass it to `--source oci:` as it is.

By default the list leaves out pre-releases, and releases built with an older Kubernetes version, since Kubernetes does not support downgrades. These flags change what is listed and how:

- `--pre` also lists pre-releases (rc, beta, alpha).
- `--all` lists every other release, older ones included.
- `--output json` or `--output yaml` prints the list as a JSON or YAML document, for scripts.

Use the `--registry` flag to specify a custom registry to retrieve the versions from, otherwise it will default to quay.io/kairos.

On [trusted boot](/docs/upgrade/trustedboot) installations the command lists no releases, because an upgrade needs a new image built and signed with your keys.

## Upgrading the active system

To specify an image, use the `--source` flag:

```bash
sudo kairos-agent upgrade --source <type>:<address>
```

The `type` selects where the image comes from. `oci`, `ocifile`, `dir`, `file`, `ssh` and `p2p` are supported, and the same types work for install and reset. [Image sources](/docs/reference/image-sources) describes each one, where it can be set, and has an example for every source and action.

For example, to upgrade to the latest available stable release from the default Kairos registry:

```bash
sudo kairos-agent upgrade --source oci:{{< OCI variant="standard" >}}
```

To upgrade offline from a container image previously saved with `docker save` and copied to the node:

```bash
# On a machine with registry access:
docker save {{< OCI variant="standard" >}} -o kairos-upgrade.tar
# Copy kairos-upgrade.tar to the target node, then on the node:
sudo kairos-agent upgrade --source ocifile:/var/share/kairos-upgrade.tar
```

To upgrade from an already extracted root filesystem on the node:

```bash
sudo kairos-agent upgrade --source dir:/tmp/extracted-rootfs
```

To upgrade from another Kairos node, without a registry or a file copy, see [the ssh source](/docs/reference/image-sources/ssh) and [the experimental p2p source](/docs/reference/image-sources/p2p):

```bash
sudo kairos-agent upgrade --source ssh://root@10.0.0.5
```

Once you have tested the new system and are happy with it, you can upgrade the recovery system.

## Upgrading the recovery system

The recovery system is there for a reason, to help you recover the active system in case of failure. This is why we don't allow upgrading the active system and recovery one at the same time and it needs to be done in a separate step. It's advised to also upgrade the recovery system often, to keep it close to the active one. This will make sure you have a familiar system to work with, when you boot to the recovery system instead of an old image you haven't used for quite a long time.

:::warning Warning
Only upgrade the recovery system, when you are sure that the active system is running correctly.
:::
To make this process less error prone, the upgrade command provides an extra flag that will upgrade the recovery only. It uses the same system and flags as the normal upgrade.

```bash
sudo kairos-agent upgrade --recovery --source oci:{{< OCI variant="standard" >}}
```

A recovery system cannot be upgraded from an `ssh` source. A `p2p` source needs the `recovery` image of a node, `p2p://.../recovery`, see [Image sources](/docs/reference/image-sources#where-a-source-can-be-set).

## What about the passive system?

The passive system is a copy of the system you ran before the last upgrade, kept so you can boot it if the new one does not work. You do not upgrade it yourself.

An upgrade first moves the current active image to passive, then writes the new image as active. After the upgrade, passive holds the system you were running before it.

When the machine is booted from the passive system, the upgrade writes the new active image and leaves passive as it is, so a broken active image never replaces a working passive one. Trusted boot installations always move the active entry to passive, even when booted from passive.

Upgrading the recovery system with `--recovery` does not change the passive system.

## Upgrading single entries (trusted boot installations)

On systems installed in ["trusted boot" mode](/docs/architecture/trustedboot/), it's not possible to edit the cmdline
without generating a new bootable image because the cmdline is part of the signed artifact.
For this reason, custom cmdlines are generated as separate artifacts at build time.
Being different artifacts though, means that they will need to be upgraded too.

This can be achieved by passing the name of the `efi` file (without the extension) to the upgrade command like this:

```bash
kairos-agent upgrade --source oci:{{< OCI variant="standard" >}} --boot-entry <efi_file_name_here>
```

You can find the efi file name by listing all the efi files in the installed system:

```bash
ls /efi/EFI/kairos/*.efi
```
