---
title: "Configuring partitions"
sidebar_label: "Configuring partitions"
sidebar_position: 1
---

Kairos configuration mechanism for partitions is based on the [cloud-config](/docs/reference/configuration) file 
given during installation to override the default values set by the installer.

We allow certain flexibility in the sizes used for the default install, and allow to create extra partitions as well.

For example, the following cloud-config will make the `oem` partition have a size of 512Mb and
recovery a size of 10000Mb, while leaving the rest of the partitions to their default sizes.

```yaml
#cloud-config

install:
  device: "/dev/sda"
  auto: true
  partitions:
    oem:
      size: 512
    recovery:
      size: 10000
```

The partitions that can be configured are: `efi`, `oem`, `recovery`, `state` and `persistent`.

`size` is the only key you can set on them. The name, the filesystem label and the filesystem
are fixed: Kairos finds each of these partitions at `/dev/disk/by-label/COS_*` from the
initramfs, and the initramfs only carries the drivers for the filesystems the installer
creates. Setting `name`, `label` or `fs` to anything else makes the install fail with an error
that names the value the installer uses instead. Making the filesystem configurable is tracked
in [kairos#2159](https://github.com/kairos-io/kairos/issues/2159).

`efi` is the EFI system partition. It defaults to 64MiB and is only created on machines that boot with EFI
firmware. Some boards keep firmware updates on it and need a bigger one:

```yaml
#cloud-config

install:
  device: "/dev/sda"
  auto: true
  partitions:
    efi:
      size: 512
```

On a Trusted Boot install the system images live on the EFI partition, so there it defaults to 15GiB, or three
times the image size when that is bigger. A size set here replaces that value, so leave it unset there unless
you need more room.

The `fs` key is honored on extra partitions, which Kairos does not mount itself. See below.

And the following config will leave the default partitions as is, but create 2 new extra partitions with the given sizes, filesystems and labels:

```yaml
#cloud-config

install:
  device: "/dev/sda"
  auto: true
  extra-partitions:
    - name: first_partition
      size: 512
      fs: ext3
    - name: second_partition
      size: 100
      fs: ext2
      label: PARTITION_TWO
```

Only one partition can expand to the rest of the disk. 
Either persistent or one of the extra-partitions. 
In case you want the latter, you need to specify the size of persistent to a fixed value.

An example of this would be as follows:

```yaml
#cloud-config

install:
  device: "/dev/sda"
  auto: true
  partitions:
    persistent:
      size: 500
  extra-partitions:
    - name: big_partition
      size: 0
      fs: ext3
```


Note that there are some caveats in the `extra partitions` setup:
 - Only `size`, `fs`, `name` and `label` are used for the partition creation, the name is currently used for the partition label.
 - If `fs` is not set for an extra partition, it defaults to `ext2`.
 - If a partition should be created without formatting, set `fs` to `none`.
 - No mounting of any type is done during installation to the extra partitions. That part should be done on the stages of the cloud-config manually, with something like the following step:

```yaml
  initramfs:
    - name: "Mount PARTITION_TWO under /opt/extra"
      commands:
        - mkdir -p /opt/extra
        - mount -o rw /dev/disk/by-label/PARTITION_TWO /opt/extra
```

## Manual partitioning

In some cases, it's desired that the user has full control over the partitioning of the disk.
This can be achieved by setting the `no-format` option to `true` and making sure the disk
is prepared with the desired partitions before running the installer.

Here is an example config that instructs the installer to use the "second" disk (/dev/vdb)
and makes sure the disk is prepared with the desired partitions:

```yaml
#cloud-config

install:
  no-format: true
  auto: false
  poweroff: false
  reboot: false

users:
  - name: "kairos"
    passwd: "kairos"

stages:
  kairos-install.pre.before:
  - if:  '[ -e "/dev/vdb" ]'
    name: "Create partitions"
    commands:
      - |
        parted --script --machine -- "/dev/vdb" mklabel gpt
        # Legacy bios
        sgdisk --new=1:2048:+1M --change-name=1:'bios' --typecode=1:EF02 /dev/vdb
    layout:
      device:
        path: "/dev/vdb"
      add_partitions:
        # For efi (comment out the legacy bios partition above)
        #- fsLabel: COS_GRUB
        #  size: 64
        #  pLabel: efi
        #  filesystem: "fat"
        - fsLabel: COS_OEM
          size: 64
          pLabel: oem
        - fsLabel: COS_RECOVERY
          size: 8500
          pLabel: recovery
        - fsLabel: COS_STATE
          size: 18000
          pLabel: state
        - fsLabel: COS_PERSISTENT
          pLabel: persistent
          size: 0
          filesystem: "ext4"
```


## Dynamic disk selection with `script://`

When the target device name is not known ahead of time — for example because the same image is deployed to machines with different hardware — you can use a `script://` URI in place of a literal device path for both `install.device` and `layout.device.path`.

The value after `script://` is executed as a command. Its stdout (whitespace-trimmed) is used as the device path. A non-zero exit code or empty output is treated as a fatal error.

**Example: dynamic `install.device`**

```yaml
#cloud-config

install:
  device: "script:///usr/local/bin/pick-disk.sh"
  auto: true
```

Where `/usr/local/bin/pick-disk.sh` might look like:

```sh
#!/bin/sh
# Install to the first disk that is present on this machine.
for dev in /dev/vda /dev/sda /dev/nvme0n1; do
  [ -b "$dev" ] && echo "$dev" && exit 0
done
echo "no suitable disk found" >&2
exit 1
```

**Example: dynamic `layout.device.path`**

```yaml
#cloud-config

stages:
  kairos-install.pre.before:
    - name: "Partition the dynamically selected disk"
      layout:
        device:
          path: "script:///usr/local/bin/pick-disk.sh"
        add_partitions:
          - fsLabel: COS_STATE
            size: 18000
            pLabel: state
          - fsLabel: COS_PERSISTENT
            pLabel: persistent
            size: 0
            filesystem: "ext4"
```

The script can be any executable (shell script with a shebang, compiled binary, etc.). The value is a `script://` resolver string/command prefix, not a strict URI. Arguments are supported; when including them, quote the entire YAML value, for example: `"script:///usr/local/bin/pick-disk.sh arg1 arg2"`.

:::warning Script must exist in the live environment
The `script://` command is resolved at install time, before any partitions are created and before there is any persistent storage to write to. This means the script **cannot** be written by the same cloud-config that references it (e.g. via `write_files`). The script must already be present in the live/installation environment — either baked into a custom Kairos image or included on the installation media.
:::

For more information about the full config available for partitions and extra partitions see the full [cloud-config page](/docs/reference/configuration)
