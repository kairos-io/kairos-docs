---
title: "AuroraBoot"
sidebar_label: "AuroraBoot"
sidebar_position: 1
description: Reference documentation for AuroraBoot, a tool for generating bootable images
---

import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';

:::info Note
This is the reference documentation for AuroraBoot. For a complete guide on creating custom cloud images, including how to use AuroraBoot in the context of a full workflow, see [Creating Custom Cloud Images](/docs/advanced/creating_custom_cloud_images/).

This page covers the one-shot CLI. To keep AuroraBoot running and manage nodes from a browser after they are installed, see the [fleet server](/docs/reference/auroraboot-fleet-server/).
:::
**AuroraBoot** is a tool designed to make the process of bootstrapping Kairos machines quick, simple and efficient. It is specifically designed for the Kairos operating system and provides a comprehensive solution for downloading required artifacts and provisioning a machine, both from network or manually via flashing to USB stick.

With AuroraBoot, you can prepare the environment for network-based bootstrapping, download the necessary release assets, and also customize the installation media for USB-based mass-installations. Whether you're looking to install Kairos on a single machine or multiple machines, AuroraBoot makes it easy and efficient.

AuroraBoot can be useful to:

- prepare multiple-nodes in a lab before shipment
- offer a simple, intuitive and streamlined way to deploy Kairos automatically and manually
- deploy Kairos nodes in a network segment where we can already send workload to (running AuroraBoot in an already-existing downstream cluster)
- build artifacts of any type (isos, Trusted Boot, container upgrades, raw images, cloud images)

![AuroraBoot](https://user-images.githubusercontent.com/2420543/217617696-f993a8e3-55ac-4d3e-98f0-c2317cb54cb9.png)

## Scope

**AuroraBoot** has the following scope:

- **Download** release assets in order to provision one or more machines
- **Prepare** automatically the environment to boot from network
- **Provision** machines from network with a version of Kairos and cloud config
- **Customize** The installation media for installations from USB

## Prerequisites

- `docker` or a container engine of your choice

For netbooting:

- Port `8090`, `8080` and `67` free on the host running AuroraBoot
- The machine running AuroraBoot have to be on the same network segment of the nodes to be bootstrapped
- The nodes need to be configured to boot over network, or be capable of booting via USB for offline mode
- `ProxyDHCP` supported by the `DHCP` network attempting to netboot (see also [pixiecore architecture](https://github.com/danderson/netboot/blob/master/pixiecore/README.booting.md#step-1-dhcpproxydhcp)).
   There should be an already running `DHCP` server on your network. AuroraBoot doesn't take over the `DHCP` server, neither require you to do any specific configuration, however a `DHCP` server which is compliant to `ProxyDHCP` requests should be present in the same network running **AuroraBoot** and the machines to boot.

### Enable netboot in Kubernetes

The AuroraBoot Helm chart disables netboot permissions and host networking by default.
Enable each option separately, based on the pod network:

```yaml
netboot:
  enabled: true

hostNetwork:
  enabled: true
  dnsPolicy: ClusterFirstWithHostNet
```

The `netboot.enabled` value adds the `NET_RAW` and `NET_BIND_SERVICE` capabilities to the AuroraBoot container.
These capabilities let the netboot server use the ProxyDHCP socket and bind its service ports.
The chart keeps all capabilities that you set in `securityContext.capabilities.add`.

The `hostNetwork.enabled` value places the pod on the host network.
Enable it when the pod network cannot receive PXE broadcast traffic from the target machines.
Keep it disabled when another interface, such as a Multus macvlan interface, connects the pod to the required layer 2 network.

The default DNS policy for host networking is `ClusterFirstWithHostNet`.
Set `hostNetwork.dnsPolicy` if your cluster requires a different policy.

For an existing release, enable both options with Helm:

```bash
helm upgrade auroraboot ./deploy/helm/auroraboot \
  --reuse-values \
  --set netboot.enabled=true \
  --set hostNetwork.enabled=true
```

Only grant these network capabilities to a trusted AuroraBoot deployment.

## MacOS

Unfortunately for macOS systems we cannot run the netboot through docker as it's run inside a VM, as it can't see the host network.
Building ISOs still works as long as you mount the container `/tmp` disk to a local dir so its exported there like so:

```bash
docker run --rm -ti -v "$PWD"/cloud-config.yaml:/cloud-config.yaml -v ${PWD}:/tmp quay.io/kairos/auroraboot:{{< AuroraBootVersion >}} \
                    --set "artifact_version={{< KairosVersion  >}}" \
                    --set "release_version={{< KairosVersion  >}}" \
                    --set "flavor={{< FlavorCode  >}}" \
                    --set "flavor_release={{< FlavorReleaseCode  >}}" \
                    --set "repository=kairos-io/kairos" \
                    --set "disable_http_server=true" \
                    --set "disable_netboot=true" \
                    --cloud-config /cloud-config.yaml
```

This will build the ISO and put the generated artifacts in the current dir under the `${PWD}/iso` dir.

For netboot, we recommend that you run the AuroraBoot binary directly by grabbing it from the [releases page](https://github.com/kairos-io/kairos/releases), where the `auroraboot_<version>_linux_<arch>.tar.gz` archives of each Kairos release are attached.
This requires just one dependency that you can install via [brew](https://brew.sh/) with `brew install xorriso`

## Windows

Netboot in windows is not supported, only iso creation via the docker image.


## Overview

To run AuroraBoot, simply use `docker` or the container engine of your choice (such as `podman`, ...). AuroraBoot images are published in [quay](https://quay.io/repository/kairos/auroraboot) and the source code is available [in GitHub](https://github.com/kairos-io/kairos/tree/master/auroraboot).

The basic usage of AuroraBoot involves passing it several parameters that define the installation environment, such as the version of Kairos you want to install, the cloud config you want to use, and other customizations you may need. You can pass these parameters either as command-line arguments, or as a full YAML configuration file.

AuroraBoot will download the artifacts required for bootstrapping the nodes, and prepare the environment required for a zero-touch deployment.

For example, to netboot a machine with the latest version of Kairos and <FlavorCode /> using a cloud config, you would run the following command:

```bash
docker run --rm -ti --net host quay.io/kairos/auroraboot:{{< AuroraBootVersion >}} \
                    --set "container_image={{< OCI variant="standard" >}}" \
                    --cloud-config https://...
```

This command will download the necessary artifacts and start the provisioning process. The machine will attempt to boot from network, and will be configured with the specified version of Kairos.

### Network-based bootstrapping

By default AuroraBoot will automatically attempt to bootstrap other machines, which are configured to boot from network, within the same network. No further configuration or settings necessary.

There are only 3 steps involved in the process:

1. Select the release of Kairos that you want to deploy and optionally a cloud config (see also our [examples](/docs/examples/))
1. Run AuroraBoot in your workstation with the appropriate CLI args
1. Boot up other nodes, already configured to boot from network

#### 1. Selecting a release

AuroraBoot bootstraps machines from a Kairos container image. You can use [the Kairos released images](/docs/reference/image_matrix) or [build your own](/docs/advanced/customizing) and pass it with `--set container_image`.

#### 2. Run AuroraBoot

Now we can run AuroraBoot with the container image we selected:

<Tabs>
<TabItem value="container-image" label="Container image">

By indicating a `container_image`, AuroraBoot will pull the image locally and start to serve it for network booting.

```bash
docker run --rm -ti --net host quay.io/kairos/auroraboot:{{< AuroraBootVersion >}} \
                    --set "container_image={{< OCI variant="standard" >}}"
```

</TabItem>
<TabItem value="container-image-with-dockerd" label="Container Image, with dockerd">

By indicating a `container_image` prefixed with `oci:`, AuroraBoot will pull the image from the local daemon and start to serve it for network booting.

This implies that the host has a docker daemon, and we have to give access to its socket with `-v /var/run/docker.sock:/var/run/docker.sock`.

```bash
docker pull {{< OCI variant="standard" >}}
# This will use the container image from the host's docker daemon
docker run --rm -ti -v /var/run/docker.sock:/var/run/docker.sock --net host quay.io/kairos/auroraboot:{{< AuroraBootVersion >}} \
                    --set "container_image=oci:{{< OCI variant="standard" >}}"
```
</TabItem>
</Tabs>

To specify a cloud config, you can set it with `--cloud-config`. See the sections below for further examples.

#### 3. Start nodes

Generic hardware based netbooting is out of scope for this document.

Nodes need to be configured to boot over network, and after AuroraBoot is started should be ready to accept a connection, a typical output of a successfull run is:

```bash
2023/02/08 14:27:30 DHCP: Offering to boot 08:00:27:54:1a:d1
2023/02/08 14:27:30 TFTP: Sent "08:00:27:54:1a:d1/4" to 192.168.68.113:6489
2023/02/08 14:27:36 DHCP: Offering to boot 08:00:27:54:1a:d1
2023/02/08 14:27:36 HTTP: Sending ipxe boot script to 192.168.68.113:45435
2023/02/08 14:27:36 HTTP: Sent file "kernel" to 192.168.68.113:45435
2023/02/08 14:27:36 HTTP: Sent file "initrd-0" to 192.168.68.113:45435
2023/02/08 14:27:49 HTTP: Sent file "other-0" to 192.168.68.113:43044
```

If trying on a VM, for instance on VirtualBox or QEMU, a typical setup might be:

- Set Netboot as first boot in the boot process order

![Screenshot from 2023-02-08 10-37-59](https://user-images.githubusercontent.com/2420543/217587463-cd293842-575e-4484-aee5-de46c4f053fb.png)

- Use bridge networking with the host (if running AuroraBoot and the VM in the same host)

![Screenshot from 2023-02-08 10-38-05](https://user-images.githubusercontent.com/2420543/217587465-35486742-26a1-4971-bee0-3049d9ec329a.png)

### USB-based bootstrapping

AuroraBoot by default prepares an ISO with the custom cloud init prepared for being flashed to an USB stick either with `dd` or with [BalenaEtcher](https://www.balena.io/etcher).

To disable netboot and provide only offline artifacts, run `auroraboot` with `--set disable_netboot=true`.

#### 1. Node configuration

Create a cloud config file, see [our documentation](/docs/examples/) for ready-to use examples, but a minimal configuration that automatically installs, and allows us to login afterward can be the following:

```yaml
#cloud-config

install:
  auto: true
  device: "auto"
  reboot: true

# Define the user accounts on the node.
users:
- name: kairos                       # The username for the user.
  passwd: kairos                      # The password for the user.
  groups:
  - admin
  ssh_authorized_keys:                  # A list of SSH keys to add to the user's authorized keys.
  # - github:mudler                       # A key from the user's GitHub account.
  # - "ssh-rsa AAA..."                    # A raw SSH key.
```

Save the file locally or remotely, you can pass it by in the arguments with `--cloud-config` to AuroraBoot. Note that can also be a remote http(s) path.

#### 2. Create an offline ISO

Run AuroraBoot with a cloud-config to create an ISO with the embedded configuration:

<Tabs>
<TabItem value="container-image" label="Container image">

Check we have the cloud config file:
```bash
ls
# cloud-config.yaml
```

Build the ISO:
```bash
docker run -v "$PWD"/cloud-config.yaml:/cloud-config.yaml \
                    -v "$PWD"/build:/tmp/auroraboot \
                    --rm -ti quay.io/kairos/auroraboot:{{< AuroraBootVersion >}} \
                    --set container_image={{< OCI variant="core" >}} \
                    --set "disable_http_server=true" \
                    --set "disable_netboot=true" \
                    --cloud-config /cloud-config.yaml \
                    --set "state_dir=/tmp/auroraboot"
```

Results should be available under `build/` in the current directory:
```bash
sudo ls -liah build/iso
#
# total 778M
# 34648528 drwx------ 2 root root 4.0K Feb  8 16:39 .
# 34648526 drwxr-xr-x 5 root root 4.0K Feb  8 16:38 ..
# 34648529 -rw-r--r-- 1 root root  253 Feb  8 16:38 config.yaml
# 34649370 -rw-r--r-- 1 root root 389M Feb  8 16:38 kairos.iso
# 34649372 -rw-r--r-- 1 root root 389M Feb  8 16:39 kairos.iso.custom.iso
# 34649371 -rw-r--r-- 1 root root   76 Feb  8 16:39 kairos.iso.sha256
```
</TabItem>
<TabItem value="github-releases" label="Github releases">

Check we have the cloud config file:
```bash
ls
# cloud-config.yaml
```

Build the ISO:
```bash
docker run -v "$PWD"/build:/tmp/auroraboot -v /var/run/docker.sock:/var/run/docker.sock --rm -ti quay.io/kairos/auroraboot:{{< AuroraBootVersion >}} \
                    --set "artifact_version={{< KairosVersion  >}}-{{< K3sVersionOCI  >}}" \
                    --set "release_version={{< KairosVersion  >}}" \
                    --set "flavor={{< FlavorCode  >}}" \
                    --set "flavor_release={{< FlavorReleaseCode  >}}" \
                    --set "repository=kairos-io/provider-kairos" \
                    --set "disable_http_server=true" \
                    --set "disable_netboot=true" \
                    --cloud-config /cloud-config.yaml \
                    --set "state_dir=/tmp/auroraboot"
```

Results should be available under `build/` in the current directory:

```bash
sudo ls -liah build/iso
#
# total 778M
# 34648528 drwx------ 2 root root 4.0K Feb  8 16:39 .
# 34648526 drwxr-xr-x 5 root root 4.0K Feb  8 16:38 ..
# 34648529 -rw-r--r-- 1 root root  253 Feb  8 16:38 config.yaml
# 34649370 -rw-r--r-- 1 root root 389M Feb  8 16:38 kairos.iso
# 34649372 -rw-r--r-- 1 root root 389M Feb  8 16:39 kairos.iso.custom.iso
# 34649371 -rw-r--r-- 1 root root   76 Feb  8 16:39 kairos.iso.sha256
```

</TabItem>
</Tabs>


The result process will write an iso `kairos.iso.custom.iso` under `build/iso`. That is the iso with our embedded cloud-config.

#### 2. Run the image

The iso now is ready to be written to USB stick with either `dd` or with [BalenaEtcher](https://www.balena.io/etcher), or attached to a VM.

<Tabs>
  <TabItem value="machine" label="Machine:" disabled />
  <TabItem value="bare-metal" label="Bare-Metal">

  When deploying on a bare metal server, directly flash the image into a USB stick. There are multiple ways to do this:

  **From the command line using the `dd` command**

  ```bash
  dd if=build/kairos.iso.custom.iso of=/path/to/dev bs=4MB
  ```

  or with [BalenaEtcher](https://www.balena.io/etcher).

  </TabItem>
  <TabItem value="qemu" label="QEMU">
    :::warning Warning
Make sure you have KVM enabled, this will improve the performance of your VM significantly!
    :::
This would be the way to start it via the command line, but you can also use the GUI

    virt-install --name my-first-kairos-vm \
            --vcpus 1 \
            --memory 1024 \
            --cdrom build/kairos.iso.custom.iso \
            --disk size=30 \
            --os-variant opensuse-factory \
            --virt-type kvm

    Immediately after open a viewer so you can interact with the boot menu:

    virt-viewer my-first-kairos-vm

  </TabItem>
</Tabs>

## Configuration

The AuroraBoot configuration file reference is the following:

```yaml
# Corresponding artifact versions from the kairos release page (e.g. kubernetes version included)
artifact_version: "v..."
# Version of the release in github
release_version: "{{< KairosVersion  >}}"

# Flavor
flavor: "{{< FlavorCode  >}}"

# Github repository
repository: "kairos-io/kairos"

# Container image (takes over)
container_image: "..."

# Disable netboot
disable_netboot: true

# Disable http server for serving offline generated ISOs
disable_http_server: true

# Specify a directory that will be used by auroraboot to download artifacts
# Reuse the same to cache artifacts.
state_dir: "/tmp/auroraboot"

# Default http binding port for offline ISO generation
listen_addr: ":8080"

# Cloud config to use when booting the machine.
cloud_config: |
```

| Option                | Description                                                                                                                                                                                                                                                                                           |
|-----------------------|-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `artifact_version`    | Corresponding artifact versions from the Kairos release page (e.g. Kubernetes version included).                                                                                                                                                                                                      |
| `release_version`     | Version of the release in GitHub.                                                                                                                                                                                                                                                                     |
| `flavor`              | The Kairos flavor to use. See [the Kairos support matrix](/docs/reference/image_matrix) for a list.                                                                                                                                                                                     |
| `repository`          | Github repository to use. This can either be `kairos-io/kairos` or `kairos-io/provider-kairos` for images with `k3s` prior to v2.4.0.                                                                                                                                                                 |
| `container_image`     | Container image. It will try to pull from the local docker daemon first and fallback to remote if not found. If a `container_image` is specified, `artifact_version`, `flavor` and `release_version` are ignored.                                                                                     |
| `disable_netboot`     | Disable netboot.                                                                                                                                                                                                                                                                                      |
| `disable_http_server` | Disable http server for serving offline generated ISOs.                                                                                                                                                                                                                                               |
| `netboot_http_port`   | Specify a netboot HTTP port (defaults to `8090`).                                                                                                                                                                                                                                                     |
| `state_dir`           | Specify a directory that will be used by auroraboot to download artifacts and reuse the same to cache artifacts.                                                                                                                                                                                      |
| `listen_addr`         | Default http binding port for offline ISO generation.                                                                                                                                                                                                                                                 |
| `cloud_config`        | Cloud config path to use for the machines. A URL can be specified, use `-` to pass-by the cloud-config from _STDIN_                                                                                                                                                                                   |
| `iso.data`            | **Deprecated.** Use `iso.overlay_iso` instead. If set, its value is automatically migrated to `iso.overlay_iso` and a warning is printed.                                                                                                                                                             |
| `iso.overlay_iso`     | Path to a directory whose contents will be added to the ISO filesystem root. Files are accessible at `/run/initramfs/live` when booted from the ISO. See [Customizing ISO contents](#customizing-iso-contents).                                                                                       |
| `iso.overlay_rootfs`  | Path to a directory whose contents will be added to the OS rootfs (squashfs) inside the ISO. These files become part of the installed system. See [Customizing ISO contents](#customizing-iso-contents).                                                                                              |
| `netboot.cmdline`     | Override the automatically generated cmdline with a custom one to use during netboot. `config_url` and `rootfs`  are automatically constructed. A reasonable value can be `netboot.cmdline=rd.neednet=1 ip=dhcp rd.cos.disable netboot install-mode console=tty0`                                     |
| `disk.state_size`     | Set the minimum size (in MB) for the state partition in raw disk images. By default, the state partition is sized to 3 times the size of the current image plus some additional space for system files. Use this option to override the default size if you need to accommodate larger future images. |
| `disk.efi`            | Generate an EFI-compatible raw disk image (suitable for AWS and QEMU). When set to `true`, the image will be created with EFI boot support.                                                                                                                                                           |
| `disk.size`           | Set the final size (in MB) of the generated disk image. By default, the image size is calculated based on the actual data size. Use this option to create a larger disk image (e.g. `disk.size=16000` will create a 16GB image).                                                                      |
| `disk.bios`           | Generate a BIOS-compatible raw disk image. When set to `true`, the image will be created with legacy BIOS boot support instead of EFI.                                                                                                                                                                |
| `disk.vhd`            | Generate an Azure-compatible VHD image. When set to `true`, the image will be created in VHD format suitable for Azure cloud platform.                                                                                                                                                                |
| `disk.gce`            | Generate a Google Cloud Engine (GCE) compatible image. When set to `true`, the image will be created in a format suitable for Google Cloud Platform.                                                                                                                                                  |
| `disk.maas`           | Generate a Canonical MaaS compatible image. Adds a small `COS_CURTIN` partition containing the curtin hook that MaaS runs after writing the image to disk, and compresses the raw output into the `ddgz` format that MaaS `boot-resources create` accepts. See [Installation with Canonical MaaS](/docs/installation/maas). |
| `disk.boot_active`    | Build the EFI raw disk, and the `disk.vhd` and `disk.gce` images made from it, with `COS_STATE` already filled like an installed system, so the machine boots straight into the active system instead of booting into recovery and resetting on first boot. `COS_PERSISTENT` is still created on first boot and takes the rest of the disk. `after-reset` hooks never run. Cannot be combined with `disk.bios`, `disk.partitions`, `disk.maas` or `iso.extensions`. See [Boot straight into the active system](#boot-straight-into-the-active-system). |
| `disk.state_slots`    | With `disk.boot_active`, size `COS_STATE` for `1`, `2` or `3` system images (default `3`), plus about 10% for filesystem overhead. `disk.state_size` still wins when set. See [State slots](#state-slots). |
| `disk.no_recovery`    | With `disk.boot_active`, do not create the `COS_RECOVERY` partition. Requires `disk.state_slots=1`. Such a node cannot be reset or upgraded in place. `disk.recovery_image_size` still sets the size of the system images. See [Single image nodes](#single-image-nodes). |

To use the configuration file with AuroraBoot, run AuroraBoot specifying the file or URL of the config as first argument:

```bash
docker run --rm -ti -v "$PWD"/cloud-config.yaml:/cloud-config.yaml --net host quay.io/kairos/auroraboot:{{< AuroraBootVersion >}} /cloud-config.yaml
```

The CLI options can be used in place of specifying a file, and to set fields of it. Any field of the YAML file, excluding `cloud_config` can be configured with the `--set` for instance, to disable netboot we can run AuroraBoot with:

```bash
docker run --rm -ti --net host quay.io/kairos/auroraboot:{{< AuroraBootVersion >}} ....  --set "disable_netboot=true"
```

To specify a cloud config file instead, use `--cloud-config` (can be also url):

```bash
docker run --rm -ti -v "$PWD"/cloud-config.yaml:/cloud-config.yaml --net host quay.io/kairos/auroraboot:{{< AuroraBootVersion >}} .... --cloud-config /cloud-config.yaml
```

Both the config file and the cloud-config file can be a URL.

### Customizing ISO contents

AuroraBoot provides several options for adding extra files into the generated ISO artifacts. These fall into two categories: files added to the **ISO filesystem** (accessible only when booted from the live media) and files added to the **OS rootfs** (which become part of the installed system).

#### Comparison

| Option | Where files end up | Accessible at | Part of installed system? | Available in |
|---|---|---|---|---|
| `iso.overlay_iso` / `--overlay-iso` | ISO filesystem root | `/run/initramfs/live` during boot | No | Top-level config / `--set`, `build-iso`, `build-uki` |
| `iso.overlay_rootfs` / `--overlay-rootfs` | OS rootfs (squashfs) | Normal filesystem paths (e.g. `/usr/local/bin/`) | Yes | Top-level config / `--set`, `build-iso`, `build-uki` |

:::warning Deprecation notice
The `iso.data` option is deprecated and will be removed in a future release. Use `iso.overlay_iso` instead, which provides the same functionality. If `iso.data` is set, its value is automatically migrated to `iso.overlay_iso` and a deprecation warning is printed.
:::

#### `--overlay-iso` - Add files to the ISO filesystem

Adds the contents of a directory to the root of the ISO filesystem, just like `iso.data`. Files are accessible at `/run/initramfs/live` during live boot. This option is available as a CLI flag on the `build-iso` and `build-uki` subcommands, and as `iso.overlay_iso` in the top-level YAML configuration.

Use cases include bundling [system extensions for Trusted Boot](/docs/installation/trustedboot/) images and shipping extra files that are needed during installation but should not be part of the final OS.

```bash
# Prepare extra files to include in the ISO
mkdir -p files-iso/extra
cp my-installer-script.sh files-iso/extra/

docker run -v "$PWD"/files-iso:/files-iso \
             -v "$PWD"/build:/tmp/auroraboot \
             --rm -ti quay.io/kairos/auroraboot:{{< AuroraBootVersion >}} \
             build-iso --overlay-iso /files-iso \
             --output /tmp/auroraboot $IMAGE
```

```bash
# Bundling system extensions into a Trusted Boot ISO
docker run -ti --rm \
             -v $PWD/system-extensions:/system-extensions \
             -v $PWD/build:/result \
             -v $PWD/keys/:/keys \
             quay.io/kairos/auroraboot:{{< AuroraBootVersion >}} \
             build-uki -t iso -d /result/ \
             --overlay-iso /system-extensions \
             $CONTAINER_IMAGE
```

```yaml
# aurora.yaml
container_image: "..."
iso:
  overlay_iso: "/path/to/extra-iso-files"
```

:::info Note
When using `build-uki`, the `--overlay-iso` flag is only supported when building ISO artifacts (`-t iso`).
:::

#### `--overlay-rootfs` - Add files to the OS rootfs

Adds the contents of a directory into the OS rootfs. The directory structure is preserved: for example, if your overlay directory contains `usr/local/bin/my-tool`, it will appear at `/usr/local/bin/my-tool` in the final system. These files are included in the squashfs image inside the ISO and **become part of the installed OS**, persisting after installation.

This is the option to use when you need to ship custom binaries, configuration files, or scripts that should be present in the running system.

This option is available as a CLI flag on the `build-iso` and `build-uki` subcommands, and as `iso.overlay_rootfs` in the top-level YAML configuration.

```bash
# Prepare a rootfs overlay with a custom binary
mkdir -p rootfs-overlay/usr/local/bin
cp my-custom-tool rootfs-overlay/usr/local/bin/

docker run -v "$PWD"/rootfs-overlay:/rootfs-overlay \
             -v "$PWD"/build:/tmp/auroraboot \
             --rm -ti quay.io/kairos/auroraboot:{{< AuroraBootVersion >}} \
             build-iso --overlay-rootfs /rootfs-overlay \
             --output /tmp/auroraboot $IMAGE
```

```bash
# Add custom files to the rootfs of a Trusted Boot image
docker run -ti --rm \
             -v $PWD/rootfs-overlay:/rootfs-overlay \
             -v $PWD/build:/result \
             -v $PWD/keys/:/keys \
             quay.io/kairos/auroraboot:{{< AuroraBootVersion >}} \
             build-uki -t iso -d /result/ \
             --overlay-rootfs /rootfs-overlay \
             $CONTAINER_IMAGE
```

```yaml
# aurora.yaml
container_image: "..."
iso:
  overlay_rootfs: "/path/to/rootfs-overlay"
```

### Cloud config

A custom cloud configuration file can be passed either with the `--cloud-config` flag, or in the AuroraBoot configuration file under the `cloud_config` key.

It is possible to apply templating to a cloud config. Indeed any value passed to `--set` is accessible as a template in the cloud config file with the `[[[` and `]]]` delimiter, for instance consider the following cloud config file, which allows to set a password for the `kairos` user and a GitHub handle allowed to login to the machine:

```yaml
#cloud-config

install:
  auto: true
  device: "auto"
  reboot: true

# Define the user accounts on the node.
users:
- name: "kairos"                       # The username for the user.
  passwd: "[[[.kairos.password]]]"                      # The password for the user.
  groups:
  - admin
  ssh_authorized_keys:                  # A list of SSH keys to add to the user's authorized keys.
  - github:[[[.github.user]]]
```

We would then set the user to `mudler` and the password to `foobar` when running AuroraBoot like the following:

```bash
docker run --rm -ti -v "$PWD"/cloud-config.yaml:/cloud-config.yaml --net host \
                                quay.io/kairos/auroraboot:{{< AuroraBootVersion >}} \
                                --cloud-config /cloud-config.yaml \
                                --set "github.user=mudler" \
                                --set "kairos.password=foobar"
```

Config files can be also hosted remotely, and given as URLs to AuroraBoot.

We can indeed use the template in the example folder with the command above:

```bash
docker run --rm -ti --net host \
                        quay.io/kairos/auroraboot:{{< AuroraBootVersion >}} \
                        --cloud-config https://raw.githubusercontent.com/kairos-io/kairos/master/examples/auroraboot/master-template.yaml \
                        --set "github.user=mudler" \
                        --set "kairos.password=foobar"
```

To pass-by a cloud-config via pipes, set `--cloud-config -`, for example:

```yaml
cat <<EOF | docker run --rm -i --net host quay.io/kairos/auroraboot:{{< AuroraBootVersion >}} \
                    --cloud-config - \
                    --set "container_image={{< OCI variant="standard" >}}"
#cloud-config

install:
 device: "auto"
 auto: true
 reboot: true

hostname: metal-bundle-test-{{ trunc 4 .MachineID }}

users:
- name: kairos
  # Change to your pass here
  passwd: kairos
  groups:
  - admin
  ssh_authorized_keys:
  # Replace with your github user and un-comment the line below:
  - github:mudler

k3s:
  enabled: true

# Specify the bundle to use
bundles:
- targets:
  - run://quay.io/kairos/community-bundles:cert-manager_latest
  - run://quay.io/kairos/community-bundles:kairos_latest

kairos:
  entangle:
    enable: true
EOF
```

## Insecure registries

AuroraBoot pulls container images both when it builds artifacts and when it unpacks an image to a directory. By default it requires the registry to be served over HTTPS with a trusted certificate. To pull from a registry served over plain HTTP, or one that presents an untrusted or self-signed TLS certificate, pass the `--allow-insecure-registries` flag:

```bash
# Build an ISO from an image on a plain-HTTP registry
auroraboot build-iso --allow-insecure-registries my-registry.internal:5000/kairos/ubuntu:24.04-core-amd64-generic-v3.5.0

# Unpack an image from a registry with a self-signed certificate to a directory
auroraboot unpack --allow-insecure-registries my-registry.internal:5000/kairos/ubuntu:24.04 /tmp/rootfs
```

The flag is supported by the subcommands that pull images:

- `auroraboot build-iso`
- `auroraboot build-uki`
- `auroraboot unpack`

This is most useful with a local or in-cluster registry, for example `localhost:5000/...`.

:::caution
Disabling TLS verification removes protection against man-in-the-middle attacks. Use it only in controlled environments (such as a local registry you operate), not against public registries.
:::

:::info Note
`--insecure` is a deprecated alias for `--allow-insecure-registries`, kept for backward compatibility. Prefer `--allow-insecure-registries`.
:::

## Examples

:::tip Note
The example below are implying a `cloud-config.yaml` cloud config file to be present in the current directory.
:::
### Offline ISO build from local container image

First make sure we have the image locally with:

```bash
docker pull <IMAGE>
```

Build the custom ISO with the cloud config:

```bash
docker run -v "$PWD"/cloud-config.yaml:/cloud-config.yaml \
             -v "$PWD"/build:/tmp/auroraboot \
             -v /var/run/docker.sock:/var/run/docker.sock \
             --rm -ti quay.io/kairos/auroraboot:{{< AuroraBootVersion >}} \
             --set container_image=oci:<IMAGE> \
             --set "disable_http_server=true" \
             --set "disable_netboot=true" \
             --cloud-config /cloud-config.yaml \
             --set "state_dir=/tmp/auroraboot"
```

### Offline ISO build from container images

Build the custom ISO with the cloud config:

```bash
docker run -v "$PWD"/cloud-config.yaml:/cloud-config.yaml \
             -v "$PWD"/build:/tmp/auroraboot \
             --rm -ti quay.io/kairos/auroraboot:{{< AuroraBootVersion >}} \
             --set container_image=oci:{{< OCI variant="core" >}} \
             --set "disable_http_server=true" \
             --set "disable_netboot=true" \
             --cloud-config /cloud-config.yaml \
             --set "state_dir=/tmp/auroraboot"
```

### Override GRUB config file

It is possible to override the default GRUB config file of the ISO by creating a directory that
contains the files that we want to add or replace in it.

For example, to override the GRUB config file:

```bash
mkdir -p data/boot/grub2
# You can replace this step with your own grub config. This GRUB configuration is the boot menu of the ISO
wget https://raw.githubusercontent.com/kairos-io/kairos/{{< KairosVersion >}}/auroraboot/pkg/constants/grub_live_bios.cfg -O data/boot/grub2/grub.cfg

docker run -v "$PWD"/cloud-config.yaml:/cloud-config.yaml \
             -v "$PWD"/data:/tmp/data \
             -v "$PWD"/build:/tmp/auroraboot \
             --rm -ti quay.io/kairos/auroraboot:{{< AuroraBootVersion >}} \
             --set container_image={{< OCI variant="core" >}} \
             --set "disable_http_server=true" \
             --set "disable_netboot=true" \
             --cloud-config /cloud-config.yaml \
             --set "state_dir=/tmp/auroraboot" \
             --set "iso.overlay_iso=/tmp/data"
```

:::warning Your file replaces the whole menu
AuroraBoot renders its own `grub.cfg` from a template that carries build-time
placeholders. A `grub.cfg` supplied in the overlay replaces that template
completely, so the live console, the extended live cmdline and the
architecture-dependent `nomodeset` no longer reach the menu, whether you set
them with `--live-console` and `--extend-live-cmdline` or with the
`iso.live_console` and `iso.extend-live-cmdline` keys. Put what you need
directly in your own file. Start from the template linked above rather than
from an older copy, or the ISO can boot the unattended install entry instead
of the interactive installer.
:::

### Prepare ISO for Airgap installations

See the [Airgap example](/docs/examples/airgap) in the [examples section](/docs/examples/).

### Netboot from container images

```bash
docker run -v "$PWD"/cloud-config.yaml:/cloud-config.yaml --rm -ti --net host quay.io/kairos/auroraboot:{{< AuroraBootVersion >}} \
        --set container_image={{< OCI variant="core" >}} \
        --cloud-config /cloud-config.yaml
```

### Extract netboot artifacts from an ISO

The `netboot` subcommand pulls the kernel, initrd and squashfs out of a Kairos ISO so they can be served by any netboot infrastructure (pixiecore, dnsmasq, an existing TFTP server, etc.).

```bash
docker run --rm -v $PWD:/work quay.io/kairos/auroraboot:{{< AuroraBootVersion >}} \
    netboot /work/kairos.iso /work/out kairos
```

Positional arguments:
- `iso-file` — path to a Kairos ISO inside the container.
- `output-dir` — directory the extracted artifacts are written to.
- `output-artifact-prefix` — filename prefix for the extracted files. With prefix `kairos` you get `kairos-kernel`, `kairos-initrd` and `kairos.squashfs`.

### Serve existing netboot artifacts with start-pixie

The `start-pixie` subcommand runs Pixiecore against a kernel, initrd and squashfs you already have — for example, the files produced by `netboot` above, or files built by your own pipeline.

```bash
docker run --rm --net host -v $PWD:/work quay.io/kairos/auroraboot:{{< AuroraBootVersion >}} \
    start-pixie /work/cloud-config.yaml /work/out/kairos.squashfs 0.0.0.0 8090 \
                /work/out/kairos-initrd /work/out/kairos-kernel
```

Positional arguments, in order:
1. `cloud-config-file` — cloud-config served to the booted machine.
2. `squashfs-file` — root filesystem.
3. `address` — IP to bind the netboot server (e.g. `0.0.0.0`).
4. `port` — HTTP port (e.g. `8090`).
5. `initrd-file` — initrd image.
6. `kernel-file` — kernel image.

Pixiecore acts as a ProxyDHCP server, so it integrates with whatever DHCP server is already on the network rather than replacing it.

### Generate RAW disk images

:::tip Note
This method differs from the ones documented in the [Build raw images with QEMU](/docs/reference/build_raw_images_with_qemu/) section: this method is suitable if you need to create appliances that have to run a full-installation. AuroraBoot will create instead images pre-installed which will skip the usual Kairos installation process in runtime
:::
Consider the following example:

```bash
docker run --privileged -v /var/run/docker.sock:/var/run/docker.sock \
  -v $PWD:/aurora --rm -ti quay.io/kairos/auroraboot:{{< AuroraBootVersion >}} \
  --debug \
  --set "disable_http_server=true" \
  --set "disable_netboot=true" \
  --set "disk.efi=true" \
  --set "container_image={{< OCI variant="standard" >}}" \
  --set "state_dir=/aurora"
```

The raw disk image will be available in the current directory with the `.raw` image extension. By default, the state partition will be sized to 3 times the size of the current image plus some additional space for system files.

If you need to ensure the state partition can accommodate larger future images, you can override the default size with `disk.state_size`:

```bash
docker run --privileged -v /var/run/docker.sock:/var/run/docker.sock \
  -v $PWD:/aurora --rm -ti quay.io/kairos/auroraboot:{{< AuroraBootVersion >}} \
  --debug \
  --set "disable_http_server=true" \
  --set "disable_netboot=true" \
  --set "disk.efi=true" \
  --set "disk.state_size=6000" \
  --set "container_image={{< OCI variant="standard" >}}" \
  --set "state_dir=/aurora"
```

To generate a BIOS raw image just change `disk.efi=true` for `disk.bios=true`

To generate GCE and VHD images set `disk.gce=true` or `disk.vhd=true` respectively in the AuroraBoot command. For example:

```bash
# Build a GCE-compatible image
docker run --privileged -v /var/run/docker.sock:/var/run/docker.sock \
  -v $PWD:/aurora --rm -ti quay.io/kairos/auroraboot:{{< AuroraBootVersion >}} \
  --debug \
  --set "disable_http_server=true" \
  --set "container_image={{< OCI variant="standard" >}}" \
  --set "disable_netboot=true" \
  --cloud-config /aurora/cloud-config.yaml \
  --set "disk.gce=true" \
  --set "state_dir=/aurora"
```

or for VHD images:

```bash
# Build a VHD image compatible with Azure
docker run --privileged -v /var/run/docker.sock:/var/run/docker.sock \
  -v $PWD:/aurora --rm -ti quay.io/kairos/auroraboot:{{< AuroraBootVersion >}} \
  --debug \
  --set "disable_http_server=true" \
  --set "container_image={{< OCI variant="standard" >}}" \
  --set "disable_netboot=true" \
  --cloud-config /aurora/cloud-config.yaml \
  --set "disk.vhd=true" \
  --set "state_dir=/aurora"
```

To generate a Canonical MaaS image (a raw disk gzipped into the `ddgz` format
that MaaS accepts as a custom uploaded image), set `disk.maas=true`. The image
carries an extra `COS_CURTIN` partition with the curtin hook that MaaS runs
after the write. See [Installation with Canonical MaaS](/docs/installation/maas)
for the end-to-end deployment guide.

```bash
# Build a MaaS-ready image
docker run --privileged -v /var/run/docker.sock:/var/run/docker.sock \
  -v $PWD:/aurora --rm -ti quay.io/kairos/auroraboot:{{< AuroraBootVersion >}} \
  --debug \
  --set "disable_http_server=true" \
  --set 'container_image={{< OCI variant="standard" >}}' \
  --set "disable_netboot=true" \
  --set "disk.maas=true" \
  --set "state_dir=/aurora"
```

AuroraBoot writes two artifacts to the mounted directory: the uncompressed `kairos-*.raw` and the compressed `kairos-*.raw.gz`. The `.raw.gz` is the one you upload to MaaS.

:::warning Note
Note that for creating raw images, the `--privileged` flag is used as the process creates loop devices, which
 requires elevated privileges. This is not needed for the other methods of using AuroraBoot.
:::

#### Boot straight into the active system

By default a raw disk boots into recovery on first boot, partitions the disk and resets into the active system. With `disk.boot_active=true` AuroraBoot builds `COS_STATE` ahead of time, so the machine boots into the active system right away and only `COS_PERSISTENT` is created on first boot.

```bash
docker run --privileged -v /var/run/docker.sock:/var/run/docker.sock \
  -v $PWD:/aurora --rm -ti quay.io/kairos/auroraboot:{{< AuroraBootVersion >}} \
  --debug \
  --set "disable_http_server=true" \
  --set "disable_netboot=true" \
  --set "disk.efi=true" \
  --set "disk.boot_active=true" \
  --set "disk.size=16000" \
  --set "container_image={{< OCI variant="standard" >}}" \
  --set "state_dir=/aurora"
```

Set `disk.size` large enough to leave free space after `COS_RECOVERY` and `COS_STATE` for `COS_PERSISTENT`. A disk with no room for it does not finish its first boot.

:::info Versions
`disk.boot_active`, `disk.state_slots` and `disk.no_recovery` need AuroraBoot v0.29.0 or newer. The messages and boot menu behaviour described below come from the OS image, and need Kairos v4.8.0 or newer.
:::

##### State slots

`disk.state_slots` sets how many system images `COS_STATE` has room for:

| `disk.state_slots` | `COS_STATE` is sized for | `passive.img` on the new disk | Upgrade in place |
|---|---|---|---|
| `1` | `active.img` | no | no |
| `2` | `active.img` and the image an upgrade is built in | no | yes |
| `3` (default) | `active.img`, `passive.img` and the image an upgrade is built in | yes | yes |

An upgrade first builds the new system as a transition image next to `active.img`, then moves the old `active.img` to `passive.img` and the transition image to `active.img`. This is why `1` leaves no room for an upgrade. Use `3` unless the nodes are replaced instead of upgraded.

##### Single image nodes

Some setups replace a node with a fresh disk instead of upgrading it, for example nodes managed through Cluster API. For these, a disk with one system image and no recovery partition is a supported configuration:

```bash
docker run --privileged -v /var/run/docker.sock:/var/run/docker.sock \
  -v $PWD:/aurora --rm -ti quay.io/kairos/auroraboot:{{< AuroraBootVersion >}} \
  --debug \
  --set "disable_http_server=true" \
  --set "disable_netboot=true" \
  --set "disk.efi=true" \
  --set "disk.boot_active=true" \
  --set "disk.no_recovery=true" \
  --set "disk.state_slots=1" \
  --set "disk.size=16000" \
  --set "container_image={{< OCI variant="standard" >}}" \
  --set "state_dir=/aurora"
```

`disk.no_recovery` requires `disk.boot_active` and `disk.state_slots=1`, because one slot leaves no room for the transition image an upgrade needs. The boot menu lists only the active and fallback entries.

On such a node `kairos-agent reset` and `kairos-agent upgrade` stop at once and say why.

- Reset prints `This node has no recovery partition (it was built with disk.no_recovery), so reset is not supported. Replace the node with a fresh disk.`
- Upgrade checks the free space on `COS_STATE` before it downloads anything. When the transition image cannot fit, it stops with a message such as `not enough free space on the state partition (/run/initramfs/cos-state) for the upgrade image: 93 MiB free, about 675 MiB needed. This node was built with a single system image and no recovery partition, so there is no room for the upgrade image. Replace the node with a fresh disk.`

The free space check runs on every node before an upgrade. The explanation about the single system image is added when the node has no `COS_RECOVERY` partition, however it came to lack one.

### Use the config file

Write down an aurora config file as `aurora.yaml`:

```yaml
container_image: "{{< OCI variant="core" >}}"

cloud_config: |
    #cloud-config

    install:
    auto: true
    device: "auto"
    reboot: true

    # Define the user accounts on the node.
    users:
    - name: kairos                       # The username for the user.
      passwd: kairos                      # The password for the user.
      groups:
      - admin
    ssh_authorized_keys:                  # A list of SSH keys to add to the user's authorized keys.
    # - github:mudler                       # A key from the user's GitHub account.
    # - "ssh-rsa AAA..."                    # A raw SSH key.
```

And then run:

```bash
docker run -v "$PWD"/aurora.yaml:/aurora.yaml --rm -ti --net host quay.io/kairos/auroraboot:{{< AuroraBootVersion >}} /aurora.yaml
```


## Booting with UKI and Secure Boot via HTTP Boot

:::warning Version support
This feature is available on AuroraBoot v0.8.1 and later, and requires Kairos version 3.5.x or higher.
Currently, only HTTP boot has been tested and validated for this setup. PXE booting with UKI and Secure Boot is not yet supported and probably wont be.
:::
AuroraBoot supports netbooting **Trusted Boot Images (UKI)**. This process relies on using HTTP Boot to enroll the necessary keys and boot the UKI ISO directly as a virtual CDROM which is a UEFI 2.5 feature.


## How it Works

:::info Info
To use this feature, the machine needs to start in "setup" mode, which means secure boot is disabled and there are no keys enrolled in the firmware. Otherwise the machine won't boot the UKI ISO, as it will not be able to enroll the keys.
:::
1. The machine boots HTTP Boot and loads the ISO.
2. The ISO is loaded on memory and booted and systemd-boot enrolls the keys from the ISO into the firmware, allowing the UKI to boot and enabling Secure Boot.
3. The machine reboots and HTTP boots the UKI ISO again, this time with Secure Boot enabled.
4. The system boots fully from the UKI ISO into memory.
5. The Kernel maps the ISO from the memory and presents it to the OS like any other media, allowing the OS to use it as an install source like if we booted from a USB stick or a CD-ROM.

---

## Preparing the Boot Environment

You must provide:

- A **Trusted Boot Kairos ISO**

For example if your ISO is at `/opt/images/kairos-uki.iso`, start AuroraBoot with:

```bash
docker run --privileged -v /opt/images/:/aurora --rm -ti quay.io/kairos/auroraboot:{{< AuroraBootVersion >}} uki-pxe /aurora/kairos-uki.iso
```

---

## Resources

- [kairos-agent PR #791](https://github.com/kairos-io/kairos-agent/pull/791)
- [AuroraBoot PR #276](https://github.com/kairos-io/AuroraBoot/pull/276)
- [efi-key-enroller repo](https://github.com/kairos-io/efi-key-enroller)
