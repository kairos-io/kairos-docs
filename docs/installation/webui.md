---
title: "WebUI"
sidebar_label: "WebUI"
sidebar_position: 2
date: 2022-11-13
description: Use the WebUI at boot to drive the installation
---

When you boot the live ISO with the default `Kairos (install)` entry, the
[interactive installer](./interactive.md) starts on the console, and next to it a
web installer that listens on port `8080` on every network interface. The
installer's welcome screen lists the addresses it answers on, with a QR code
for a phone. Both installers drive the same install, so use whichever is
closer.

![Kairos web installer, first step of the wizard](/images/webui/wizard.png)

The WebUI is a step-by-step wizard with the same steps as the terminal
installer: the disk to install to, a user and password, SSH keys, the hostname,
timezone and keyboard, system extensions, provider settings when the image has
a provider, and what to do when the install finishes. Each answer is checked as
you go. The last step, **Review and install**, shows the cloud config the
answers make. You can edit it by hand there before you install, and it is
checked against the schema. You can find a [full example in our
documentation](/docs/reference/configuration) or navigate to our [examples
section](../../examples).

The plain `kairos-agent install` flow and a configuration with
`install.auto: true` install without asking anything, so they serve no WebUI.

## Settings

The WebUI reads its settings from `/etc/kairos/agent.yaml` when it starts. An
image can ship that file, or a cloud config can write it in the `boot` stage,
as the token example below does. All keys are optional:

```yaml
webui:
  # Do not start the WebUI at all. The terminal installer still runs.
  disable: false
  # Where to listen. The default is ":8080", every interface.
  listen_address: ":8080"
  # Ask every request for this token. Empty, the default, leaves it open.
  token: ""
mcp:
  # Do not serve the MCP endpoint described below.
  disable: false
```

## Requiring a token

The WebUI answers on every network interface of the machine, and the form it
serves installs that machine. On a network where not everyone may do that, ask
it for a token. Write `/etc/kairos/agent.yaml` from the cloud config, the same
file the other WebUI settings are read from:

```yaml
#cloud-config

stages:
  boot:
    - name: "Require a token for the WebUI"
      files:
        - path: /etc/kairos/agent.yaml
          permissions: 0600
          content: |
            webui:
              token: "a secret only the installer harness knows"
```

With a token set, a request that does not carry it is answered with `401` and
nothing else. There are three ways to carry it:

| How | Who uses it |
|---|---|
| `Authorization: Bearer <token>` | an unattended install, a script, an agent harness |
| `?token=<token>` on the URL | a person, once, from the address the installer prints |
| a cookie | the browser, on everything after that first URL |

An unattended install sends the header:

```bash
curl -H "Authorization: Bearer $TOKEN" \
  -F cloud-config="$(cat config.yaml)" \
  -F installation-device=/dev/sda \
  http://the-machine:8080/install
```

A person opens the address the interactive installer shows on its welcome
screen, or scans the QR code beside it. Both already carry `?token=`, so there
is nothing to type, and the cookie the first page sets keeps the rest of the
session working.

Leave `token` out, which is the default, and the WebUI stays open. That is what
a live ISO booted on a machine you are standing at is expected to do.

:::warning
The WebUI speaks plain HTTP, so a token protects the install from somebody who
cannot read the traffic, not from somebody who can. Treat it as a way to keep
the wrong machine from being installed on a trusted network, not as a way to
expose the installer to an untrusted one.
:::

## Driving the install from an agent

The WebUI also serves a [Model Context Protocol](https://modelcontextprotocol.io)
endpoint at `/mcp` on the same address, so an AI agent or another MCP client can
drive the install. It sits behind the same token as the browser pages. Set
`mcp.disable: true` to turn it off and keep the browser installer.
