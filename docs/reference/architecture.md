---
title: "Architecture"
sidebar_label: "Architecture"
sidebar_position: 1
date: 2022-11-13
description: Explore the internal design of Kairos and how its modular, container-based approach supports secure, reproducible infrastructure.
---

This section contains references to how Kairos works internally.

## Setup process

`kairos` node at first boot will start the `kairos-agent` service, you can always check what's happening by running `journalctl -fu kairos-agent`.

This service sets up Kubernetes (`k3s` or `k0s`) and, with P2P, `edgevpn` dynamically on first boot. Once it configures the machine it does not run on boot anymore, unless `/usr/local/.kairos/deployed` is removed.

Those are the steps executed in sequence by the `kairos-agent` service:

- With P2P (`p2p.network_token` set), it creates an `edgevpn@kairos` service and enables it on start. The configuration for the connection is stored in `/etc/systemd/system.conf.d/edgevpn-kairos.env` and depends on the cloud-init configuration file provided during installation time
- With P2P, automatic role negotiation starts, nodes will co-ordinate for an IP and a role
- Once roles are defined a node will set the `k3s` or `k3s-agent` service, or `k0scontroller` or `k0sworker` for k0s. The environment of each service is stored in `/etc/sysconfig/<service name>`, for example `/etc/sysconfig/k3s` and `/etc/sysconfig/k3s-agent`

## Paths

The following paths are relevant for Kairos:

| Path                        | Description                                                                                    |
| :-------------------------- | :--------------------------------------------------------------------------------------------- |
| /usr/local/.kairos/deployed | Sentinel file written after bootstrapping is complete. Remove to retrigger automatic bootstrap |
| /usr/local/.kairos/lease    | Directory with the IP lease of the node in the P2P network. Delete to change IP address of the node |
