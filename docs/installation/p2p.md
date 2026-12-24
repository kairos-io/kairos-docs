---
title: "P2P support"
sidebar_label: "P2P support"
sidebar_position: 6
date: 2022-11-13
description: Install Kairos with p2p support
---

import Tabs from '@theme/Tabs';
import TabItem from '@theme/TabItem';

:::warning Network
This feature is experimental and has only been tested on local setups. Run in production servers at your own risk.
Feedback and bug reports are welcome, as we are improving the p2p aspects of Kairos.
:::
Deploying Kubernetes at the Edge can be a complex and time-consuming process, especially when it comes to setting up and managing multiple clusters. To make this process easier, Kairos leverages peer-to-peer technology to automatically coordinate and create Kubernetes clusters without the need of a control management interface.

With this feature, users don't need to specify any network settings. They can just set the desired number of master nodes (in the case of an HA cluster) and the necessary configuration details, and Kairos will take care of the rest. The peer-to-peer technology allows the nodes in the cluster to communicate and coordinate with each other, ensuring that the clusters are set up correctly and efficiently with K3s.

This makes it easier to deploy and manage Kubernetes clusters at the Edge, saving user's time and effort, allowing them to focus on running and scaling their applications. For more information about how does it work behind the scenes, [check out the architecture section](/docs/architecture/network).

You can find full examples in our [examples section](/docs/examples/):
- [Full end to end example to bootstrap a self-coordinated cluster with Kairos and AuroraBoot](/docs/examples/p2p_e2e)
- [Self-coordinated K3s HA cluster with KubeVIP](/docs/examples/multi-node-p2p-ha-kubevip)
- [Multi-node, single master setup](/docs/examples/multi-node-p2p)
- [Multi-node, HA setup](/docs/examples/multi-node-p2p-ha)
- [Single-node setup](/docs/examples/single-node-p2p)

This feature is currently experimental and can be optionally enabled by adding the following configuration to the node deployment file. If you are not familiar with the installation process, it is suggested to follow the [quickstart](/quickstart/):

```yaml
p2p:
 # Disabling DHT makes co-ordination to discover nodes only in the local network
 disable_dht: true #Enabled by default
 # Automatic cluster deployment configuration
 auto:
   ha:
     # Enables HA control-plane
     enabled: true
     # number of HA master node (beside the one used for init) for the control-plane
     master_nodes: 2
 # network_token is the shared secret used by the nodes to co-ordinate with p2p.
 # Setting a network token implies auto.enabled = true.
 # To disable, just set auto.enabled = false
 network_token: "YOUR_TOKEN_GOES_HERE"


```

The token `p2p.network_token` is a base64 encoded string which
contains an [`edgevpn` token](https://github.com/mudler/edgevpn/blob/master/docs/content/en/docs/Concepts/Token/_index.md).

To enable the automatic cluster deployment with peer-to-peer technology, specify a `p2p.network_token`. To enable HA, set `p2p.auto.ha.master_nodes` to the number of wanted HA/master nodes. Additionally, the p2p block can be used to configure the VPN and other settings as needed.

With these settings used to deploy all the nodes, those will automatically communicate and coordinate with each other to deploy and manage the Kubernetes cluster without the need for a control management interface and user intervention.

## Configuration

A minimum configuration file, that bootstraps a cluster with a simple single-master topology, can look like the following:

```yaml
#cloud-config
hostname: "kubevip-{{ trunc 4 .MachineID }}"

users:
- name: "kairos"
  passwd: "kairos"
  ssh_authorized_keys:
  - github:mudler
p2p:
 network_token: "YOUR_TOKEN_GOES_HERE"
```

The `p2p` block is used to configure settings related to the mesh functionalities. The minimum required argument is the `network_token` and there is no need to configure `k3s` manually with the `k3s` block as it is already implied.

:::tip Note
The `k3s` block can still be used to override other `k3s` settings, e.g. `args`.

:::
The network token is a shared secret available to all the nodes of the cluster. It allows the node to co-ordinate and automatically assign roles. To generate a network token, see [documentation](/docs/installation/p2p#network_token).

Simply applying the same configuration file to all the nodes should eventually bring one master and all the other nodes as workers. Adding nodes can be done also in a later step, which will automatically setup the node without any further configuration.

Full example:


```yaml
#cloud-config

install:
  auto: true
  device: "auto"
  reboot: true

hostname: "kubevip-{{ trunc 4 .MachineID }}"
users:
- name: "kairos"
  passwd: "kairos"
  ssh_authorized_keys:
  - github:mudler

## Sets the Elastic IP used in KubeVIP
kubevip:
  eip: "192.168.1.110"
  # Specify a manifest URL for KubeVIP. Empty uses default
  manifest_url: ""
  # Enables KubeVIP
  enabled: true
  # Specifies a KubeVIP Interface
  interface: "ens18"

p2p:
 role: "" # Set an hardcoded role, optional
  # Disabling DHT makes co-ordination to discover nodes only in the local network
 disable_dht: true #Enabled by default
 # Configures a VPN for the cluster nodes
 vpn:
   create: false # defaults to true
   use: false # defaults to true
   env:
      .....
 # Automatic cluster deployment configuration
 auto:
   # Enables Automatic node configuration (self-coordination)
   # for role assignment
   enabled: true
   # HA enables automatic HA roles assignment.
   # A master cluster init is always required,
   # Any additional master_node is configured as part of the 
   # HA control plane.
   # If auto is disabled, HA has no effect.
   ha:
     # Enables HA control-plane
     enabled: true
     # Number of HA additional master nodes.
     # A master node is always required for creating the cluster and is implied.
     # The setting below adds 2 additional master nodes, for a total of 3.
     master_nodes: 2
     # Use an External database for the HA control plane
     external_db: "external-db-string"
 # network_token is the shared secret used by the nodes to co-ordinate with p2p
 network_token: "YOUR_TOKEN_GOES_HERE"
```

In the YAML configuration example, there are several important keywords that control the behavior of the automatic cluster deployment:

| Keyword | Description |
| --- | --- |
| `p2p` | Configures the peer to peer networking of the cluster |
| `p2p.disable_dht` | Disables the distributed hash table for cluster discovery |
| `p2p.network_token` | The shared secret used by the nodes to coordinate with p2p |
| `p2p.network_id` | Optional, unique identifier for the kubernetes cluster. It allows bootstrapping of multiple cluster using the same network token |
| `p2p.role` | Force a specific role for the node of the cluster |
| `p2p.vpn` | Configures a VPN for the cluster nodes |
| `p2p.vpn.create` | Enables the creation of the VPN |
| `p2p.vpn.use` | Enables the use of the VPN for routing Kubernetes traffic of the cluster |
| `p2p.vpn.env` | Configures the environment variables used to start for the VPN |
| `p2p.vpn.auto` | Configures the automatic deployment of the cluster |
| `p2p.auto.enabled` | Enables automatic node configuration for role assignment |
| `p2p.auto.ha` | Configures the high availability settings for the cluster |
| `p2p.auto.ha.enabled` | Enables the high availability settings |
| `p2p.auto.ha.master_nodes` | The number of additional HA master nodes expected in the cluster. |
| `p2p.auto.ha.external_db` | The external database used for high availability |


## DNS

When the `p2p.dns` is set to `true` the embedded DNS is configured on the node. This allows to propagate custom records to the nodes by using the blockchain DNS server. For example, this is assuming `provider-kairos bridge` is running in a separate terminal:

```bash
curl -X POST http://localhost:8080/api/dns --header "Content-Type: application/json" -d '{ "Regex": "foo.bar", "Records": { "A": "2.2.2.2" } }'
```

It will add the `foo.bar` domain with `2.2.2.2` as `A` response.
Every node with DNS enabled will be able to resolve the domain after the domain is correctly announced.

You can check out the DNS in the [DNS page in the API](http://localhost:8080/dns.html), see also the [EdgeVPN docs](https://mudler.github.io/edgevpn/docs/concepts/overview/dns/).

Furthermore, it is possible to tweak the DNS server which are used to forward requests for domain listed outside, and as well, it's possible to lock down resolving only to nodes in the blockchain, by customizing the configuration file:

```yaml
#cloud-config

p2p:
  network_token: "...."
  # Enable embedded DNS See also: https://mudler.github.io/edgevpn/docs/concepts/overview/dns/
  dns: true
  vpn:
    env:
      # Disable DNS forwarding
      DNSFORWARD: "false"
      # Set cache size
      DNSCACHESIZE: "200"
      # Set DNS forward server
      DNSFORWARDSERVER: "8.8.8.8:53"
```

## Elastic IP

If deploying a cluster in a Local network, it might be preferable to disable the VPN functionalities.

We use KubeVIP to provide an elastic ip for the control plane that can be configured via a specific block:

```yaml

p2p:
 network_token: ".."
 vpn:
   # Disable VPN, so traffic is not configured with a VPN
   create: false
   use: false

## Sets the Elastic IP used in KubeVIP
kubevip:
  eip: "192.168.1.110"
  # Specify a manifest URL for KubeVIP. Empty uses default
  manifest_url: ""
  # Enables KubeVIP
  enabled: true
  # Specifies a KubeVIP Interface
  interface: "ens18"
```


| Keyword | Description |
| --- | --- |
| `kubevip` | Block to configure KubeVIP for the cluster |
| `kubevip.eip` | The Elastic IP used for KubeVIP. Specifying one automatically enables KubeVIP. Choose a free IP that is not in a DHCP range of your network.  |
| `kubevip.manifest_url` | The URL for the KubeVIP manifest |
| `kubevip.enabled` | Enables KubeVIP for the cluster |
| `kubevip.interface` | The interface used for KubeVIP |

A full example, with KubeVIP and HA:

```yaml

#cloud-config

install:
  auto: true
  device: "auto"
  reboot: true

hostname: "kubevip-{{ trunc 4 .MachineID }}"
users:
- name: "kairos"
  passwd: "kairos"
  ssh_authorized_keys:
  - github:mudler

p2p:
 network_token: "..."
 ha:
   master_nodes: 2
 vpn:
   # Disable VPN, so traffic is not configured with a VPN
   create: false
   use: false

kubevip:
  eip: "192.168.1.110"
```

## `network_token`

The `network_token` is a unique code that is shared among nodes and can be created with the Kairos CLI or `edgevpn`. This allows nodes to automatically connect to the same network and generates private/public key pairs for secure communication using end-to-end encryption.

To generate a new token, run:
<Tabs>
<TabItem value="docker" label="docker">
```bash
docker run -ti --rm quay.io/mudler/edgevpn -b -g
```
</TabItem>
<TabItem value="cli" label="CLI">
```bash
kairos generate-token
```
</TabItem>
</Tabs>

### Rotate the network token

To replace the token on a running node without reinstalling, use `kairos provider rotate-token`. It rewrites `p2p.network_token` in every config file that already carries one, regenerates the `edgevpn` service configuration against the merged config, and can restart the service in place.

```bash
kairos provider rotate-token [--config-dir DIR ...] [--api URL] \
    [--root-dir DIR] [--restart] NEW_TOKEN
```

The new token can be passed as a positional argument, as `--token`, or via the `TOKEN` environment variable. A positional argument wins over the others.

The most common form on a live node is:

```bash
sudo kairos provider rotate-token --restart "$NEW_TOKEN"
```

Without `--restart` the new token is written to disk and picked up on the next `edgevpn` start. With `--restart`, the running service is reloaded so peers converge on the new network immediately.

Flags:

| Flag | Default | Purpose |
| --- | --- | --- |
| `--config-dir` | `/etc/kairos`, `/oem` | Directories to scan for config files that hold a `p2p.network_token`. Read-only overlays like `/run/initramfs/live` and the baked-in `/system/oem` are left out so the write always lands somewhere the node itself owns. Repeatable. |
| `--token` | none | New token, when not given as a positional argument. |
| `--api` | edgevpn's default socket | Edgevpn API endpoint used to regenerate the service config. Accepts a TCP URL (`http://127.0.0.1:8080`) or a unix socket path with the `unix://` prefix. Also set by `EDGEVPN_API`. |
| `--root-dir` | `/` | Root directory the edgevpn service files are written under. Matches the location `SetupVPN` uses at boot. |
| `--restart` | off | Restart the edgevpn service after writing the new config so the running node picks up the change without a reboot. |

Rotate on every node that shares the network. Nodes still holding the old token cannot rendezvous with nodes that already rotated.

## Join new nodes

To add new nodes to the network, follow the same process as before and use the same configuration file for all machines. Unless you have specified roles for each node, no further changes to the configuration are necessary. The machines will automatically connect to each other, whether they are on a local or remote network.

## Connect to the nodes

To connect to the nodes, you can use the [provider CLI](/docs/reference/kairosctl/) and provide the network_token to establish a tunnel to the nodes network.

```bash
sudo ./provider-kairos bridge --network-token <TOKEN>
```

This command creates a TUN device on your machine and allows you to communicate with each node in the cluster.

:::info Note
The command requires root permissions in order to create a TUN/TAP device on the host.
:::
An API will be also available at [localhost:8080](http://localhost:8080) for inspecting the network status.

## Get kubeconfig

To get the cluster `kubeconfig`, you can log in to the master node and retrieve it from the engine (e.g., it is located at `/etc/rancher/k3s/k3s.yaml` for K3s) or use the Kairos CLI. If using the CLI, you must be connected to the bridge or logged in from one of the nodes and run the following command in the console:

```bash
./provider-kairos get-kubeconfig > kubeconfig
```

:::info Note
Note that you must run kairos bridge in a separate window as act like `kubectl proxy` and access the Kubernetes cluster VPN. Keep the kairos bridge command running to operate the cluster.

:::

## Troubleshooting

### Low-MTU links: QUIC needs at least 1308 bytes

The p2p mesh dials peers over both QUIC and TCP. QUIC has a hard lower bound
on the path MTU, and Kairos cannot configure it away.

On an IPv4 path, QUIC stops working when the link MTU drops below **1308
bytes**. On IPv6 the bound is **1328 bytes**. It is a cliff, not a slow
degradation: the handshake sends the same oversized packet until it times out.

Just under the bound the mesh still comes up: QUIC is gone, TCP carries it, and
nothing in the logs says so. A cluster on a tunnel, a VPN or an MTU-clamped
virtual network can therefore run for a long time on one transport without
knowing it, and lose the mesh the moment that transport is also blocked.

Lower still, it stops coming up at all. On a 1300-byte link the mesh converged
in 4 seconds; on a 1200-byte link it never converged, not even over TCP alone,
for a reason not yet known. The point where the mesh stops forming lies
somewhere between 1200 and 1300 bytes; it has not been pinned down.

A mesh on a link at or above 1500 bytes is unaffected. A link at 1308 bytes or
more (1328 for IPv6) clears the QUIC bound; below that, raise the path MTU
where you can. A cluster that fails to form on a link above the bound, such as
the 1450-byte case in
[kairos-io/kairos#2358](https://github.com/kairos-io/kairos/issues/2358), has a
different cause that this section does not cover.

:::info Why Kairos cannot lower it

QUIC pads its first handshake packet to a fixed size and never retries with a
smaller one. The QUIC library allows that size to be lowered to the protocol
floor of 1200 bytes of UDP payload (a 1228-byte IPv4 link), but `go-libp2p`
does not expose the setting, so the default stands for every libp2p
application. Nothing in the Kairos cloud config, in `provider-kairos` or in
`edgevpn` can reach it. Lifting the bound needs a change in `go-libp2p` itself.

:::

:::warning `EDGEVPNPACKETMTU` is not a workaround

`EDGEVPNPACKETMTU` sizes the buffer `edgevpn` reads a frame from the tun
device into. It does not change the size of the packets put on the link, so
setting it has no effect on a low-MTU path. `EDGEVPNMTU` sets the MTU of the
`edgevpn0` tun interface and does not change it either.

:::
