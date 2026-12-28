---
title: "provider CLI (formerly kairosctl)"
sidebar_label: "provider CLI"
description: Learn how to use the Kairos provider CLI to register nodes, generate tokens, and manage VPN connections securely and efficiently.
sidebar_position: 3
date: 2022-11-13
---

:::warning `kairosctl` has been replaced
The separate `kairosctl` binary no longer exists. [kairos-io/kairos#4393](https://github.com/kairos-io/kairos/pull/4393) absorbed it into the provider, which is a strict superset of the commands it had. The last release that shipped a `kairosctl-*` asset was `provider-kairos` v2.17.0, in a repository that is now archived.

The same commands are now reached in two ways:

- on a node running a standard image, through the multi-call `kairos` binary: `kairos provider <command>`
- from a workstation, by running the `provider-kairos` binary straight out of the release tarball: `./provider-kairos <command>`
:::

The `provider-kairos` binary is published with every Kairos release. Use it from an external machine to generate network tokens and pair nodes on first boot.

```bash
curl -L https://github.com/kairos-io/kairos/releases/download/{{< KairosVersion >}}/provider-kairos-{{< KairosVersion >}}-linux-amd64.tar.gz -o - | tar -xvzf - -C .
```

`amd64`, `arm64` and `riscv64` Linux builds are published, plus a `-fips` variant of each. There is no macOS or Windows build.

```bash
# optionally, install the CLI locally
mv provider-kairos /usr/local/bin/provider-kairos
chmod +x /usr/local/bin/provider-kairos
```

On a node, the provider is installed at `/system/providers/agent-provider-kairos`, which is not on `PATH`. Reach it through the dispatcher instead:

```
kairos provider --help
NAME:
   kairos provider - kairos CLI to bootstrap, upgrade, connect and manage a kairos network

USAGE:
   kairos provider [global options] command [command options]

VERSION:
   {{< KairosVersion >}}

COMMANDS:
   recovery-ssh-server  Starts SSH recovery service
   register             Registers and bootstraps a node
   bridge               Connect to a kairos VPN network
   get-kubeconfig       Return a deployment kubeconfig
   role                 Set or list node roles
   create-config, c     Creates a pristine config file
   generate-token, g    Creates a new token
   rotate-token         Rewrites the network token in the node's config and reconfigures edgevpn
   validate             Validates a cloud config file
   version
   help, h              Shows a list of commands or help for one command

GLOBAL OPTIONS:
   --help, -h     show help
   --version, -v  print the version
```

On a core image, or anywhere else with no provider installed, `kairos provider` prints an error saying so.

The examples below use the workstation form. Replace `./provider-kairos` with `kairos provider` to run them on a node.

## create-config

Generates a new Kairos configuration file which can be used as cloud-init, with a new unique EdgeVPN network token:

```
$ ./provider-kairos create-config
#cloud-config

p2p:
    network_token: b3RwOgogIGRodDoKICAgIGludGVydmFsOiA5MjIzMzcyMDM2ODU0Nzc1ODA3CiAgICBrZXk6IEVCMzJJMlNXTjJCNFBHNEtCWTNBUVBBS0FWRTY0Q0VLVUlDTktTUFVWVU5BWTM0QklEQ0EKICAgIGxlbmd0aDogMzIKICBjcnlwdG86CiAgICBpbnRlcnZhbDogOTIyMzM3MjAzNjg1NDc3NTgwNwogICAga2V5OiBDMk1RRk5DWEFVRElPWjVHM1pZUUIzVEVHTzVXVEdQR1pZSEVQQkY3SFEyVUROUlZCTkxRCiAgICBsZW5ndGg6IDMyCnJvb206IGp6Q29kQVVOWUZSUklQU3JISmx4d1BVUnVxTGJQQnh4CnJlbmRlenZvdXM6IG5NckRCbllyVVBMdnFPV0Z2dWZvTktXek1adEJIRmpzCm1kbnM6IGpQUUhIbVZza2x6V29xbWNkeVlnbVhMSVFjTE1HUFN6Cm1heF9tZXNzYWdlX3NpemU6IDIwOTcxNTIwCg==
```

Now you can use this in your configuration file to create new Kairos nodes:

```yaml
#cloud-config
p2p:
  network_token: b3RwOgogIGRodDoKICAgIGludGVydmFsOiA5MjIzMzcyMDM2ODU0Nzc1ODA3CiAgICBrZXk6IEVCMzJJMlNXTjJCNFBHNEtCWTNBUVBBS0FWRTY0Q0VLVUlDTktTUFVWVU5BWTM0QklEQ0EKICAgIGxlbmd0aDogMzIKICBjcnlwdG86CiAgICBpbnRlcnZhbDogOTIyMzM3MjAzNjg1NDc3NTgwNwogICAga2V5OiBDMk1RRk5DWEFVRElPWjVHM1pZUUIzVEVHTzVXVEdQR1pZSEVQQkY3SFEyVUROUlZCTkxRCiAgICBsZW5ndGg6IDMyCnJvb206IGp6Q29kQVVOWUZSUklQU3JISmx4d1BVUnVxTGJQQnh4CnJlbmRlenZvdXM6IG5NckRCbllyVVBMdnFPV0Z2dWZvTktXek1adEJIRmpzCm1kbnM6IGpQUUhIbVZza2x6V29xbWNkeVlnbVhMSVFjTE1HUFN6Cm1heF9tZXNzYWdlX3NpemU6IDIwOTcxNTIwCg==

stages:
  network:
    - name: "Setup users"
      authorized_keys:
        kairos:
          - github:yourhandle!
```

## generate-token

Generates a new EdgeVPN network token which can be used in a configuration file:

```
$ ./provider-kairos generate-token
b3RwOgogIGRodDoKICAgIGludGVydmFsOiA5MjIzMzcyMDM2ODU0Nzc1ODA3CiAgICBrZXk6IFhMMjRYUk1MTlFOQ1pJQTU0SVFLQ1laMk83SENQWEFBU1ZKN0tZSTQ3MzVaUkpKSktRSEEKICAgIGxlbmd0aDogMzIKICBjcnlwdG86CiAgICBpbnRlcnZhbDogOTIyMzM3MjAzNjg1NDc3NTgwNwogICAga2V5OiBMR1dMWFBTUllaU0ZERDdOT0pBNzdKV0ZWQjRHVkZBMjJIWlZPWU1VT0lNSFVYNFZXUURRCiAgICBsZW5ndGg6IDMyCnJvb206IFRtcUt5VnFHQ1ZZam9TRm9CTEVNRGVEdmJzelBkVEdoCnJlbmRlenZvdXM6IGttb3J4Q21sY2NjVVppWmdkSW5xTERvTGJtS3ZGdm9mCm1kbnM6IEZkWVdQc2R4aHdvWHZlb0VzSXNnVHRXbEJUbE9IVHJmCm1heF9tZXNzYWdlX3NpemU6IDIwOTcxNTIwCg==
```

And now:

```yaml
#cloud-config
p2p:
  network_token: b3RwOgogIGRodDoKICAgIGludGVydmFsOiA5MjIzMzcyMDM2ODU0Nzc1ODA3CiAgICBrZXk6IFhMMjRYUk1MTlFOQ1pJQTU0SVFLQ1laMk83SENQWEFBU1ZKN0tZSTQ3MzVaUkpKSktRSEEKICAgIGxlbmd0aDogMzIKICBjcnlwdG86CiAgICBpbnRlcnZhbDogOTIyMzM3MjAzNjg1NDc3NTgwNwogICAga2V5OiBMR1dMWFBTUllaU0ZERDdOT0pBNzdKV0ZWQjRHVkZBMjJIWlZPWU1VT0lNSFVYNFZXUURRCiAgICBsZW5ndGg6IDMyCnJvb206IFRtcUt5VnFHQ1ZZam9TRm9CTEVNRGVEdmJzelBkVEdoCnJlbmRlenZvdXM6IGttb3J4Q21sY2NjVVppWmdkSW5xTERvTGJtS3ZGdm9mCm1kbnM6IEZkWVdQc2R4aHdvWHZlb0VzSXNnVHRXbEJUbE9IVHJmCm1heF9tZXNzYWdlX3NpemU6IDIwOTcxNTIwCg==

stages:
  network:
    - name: "Setup users"
      authorized_keys:
        kairos:
          - github:yourhandle!
```

## rotate-token

Switches a node to a new network token without a reinstall. Run it as root on every node of the network: it changes only the machine it runs on, and does not create the token. Generate the new token first with `generate-token`, then pass it as the argument (or with `--token`, or the `TOKEN` environment variable).

The command rewrites `p2p.network_token` in every config file that already has one under `/etc/kairos` and `/oem` (override with `--config-dir`, which can be repeated), and regenerates the edgevpn service configuration from the merged config. Add `--restart` to restart the edgevpn service so the new token takes effect right away.

```bash
NEW_TOKEN=$(./provider-kairos generate-token)
# then, on each node (as root, since it writes /etc/kairos, /oem and /etc/systemd):
sudo kairos provider rotate-token --restart "$NEW_TOKEN"
```

```
USAGE:
   rotate-token [--config-dir DIR ...] [--api URL] [--root-dir DIR] [--restart] NEW_TOKEN

OPTIONS:
   --config-dir value [ --config-dir value ]  Directory to scan for config files. May be repeated. (default: "/etc/kairos", "/oem")
   --token value                              New network token. Overridden by a positional argument. [$TOKEN]
   --root-dir value                           Root directory the edgevpn service files are written under. (default: "/")
   --restart                                  Restart the edgevpn service after writing the new config. (default: false)
   --api value                                Edgevpn API endpoint. Accepts a TCP URL (e.g. http://127.0.0.1:8080) or a unix socket path with the 'unix://' prefix (e.g. unix:///run/edgevpn.sock). Defaults to whatever the local edgevpn daemon was configured to listen on, and to the address the bridge command serves when there is no local daemon, so it normally needs no setting. (default: "http://127.0.0.1:8080") [$EDGEVPN_API]
   --network-id value                         Kubernetes Network Deployment ID (default: "kairos") [$EDGEVPN_NETWORK_ID]
```

## register

The `register` command can be used to register and drive installation of nodes via QR code with a `cloud-init` config file (with `--config`).

```
NAME:
    register -

USAGE:
    register [command options] [arguments...]

OPTIONS:
   --config value     Kairos YAML configuration file
   --device value     Device used for the installation target
   --reboot           Reboot node after installation (default: false)
   --poweroff         Shutdown node after installation (default: false)
   --log-level value  Set log level
   --timeout value    Give up if the node has not paired within this duration. 0 waits forever. (default: 15m0s)
```

When booting Kairos via ISO, the boot process ends up in displaying a QR code which can be parsed by `provider-kairos register` from another machine.

### Taking a screenshot

`register` by default takes a screenshot and tries to find a QR code in it:

```
./provider-kairos register
```

### Providing a QR code image/screenshot manually

It can be also be specified an image:

```
./provider-kairos register <file.png>
```

After the pairing is done, the node will start installation with the provided options.

A `--device` and a `--config` file are required in order to have a functional installation.

## bridge

Connect to the nodes in the VPN P2P network by creating a tun device on the host.

It needs a `--token` (`$EDGEVPNTOKEN`) argument and exposes an API endpoint available at [localhost:8080](http://localhost:8080) to monitor the network status.

## get-kubeconfig

Returns the `kubeconfig` of the cluster. It talks to the network API, so run it either from a node or with `bridge` running in another terminal.

## role

Sets or lists node roles:

```
./provider-kairos role list
./provider-kairos role set <UUID> master
```

The UUID comes from `kairos agent uuid` on the target node, and a role must be set before that node joins the network.

## validate

The `validate` command can be used to validate a cloud config file.

```
NAME:
   kairos provider validate - Validates a cloud config file

USAGE:
   kairos provider validate [command options] [arguments...]

DESCRIPTION:

   The validate command expects a configuration file as its only argument. Local files and URLs are accepted.


OPTIONS:
   --help, -h  show help
```
