---
title: "Interactive"
sidebar_label: "Interactive"
sidebar_position: 2
date: 2022-11-13
description: Install Kairos interactively
---

The interactive installation can be accessed from the LiveCD ISO and guides the user into the installation process.

It generates a configuration file, which is later accessible after installation in the `/oem/90_custom.yaml` file.

## From the boot menu

When you boot a Kairos ISO, GRUB shows the menu below. The first entry, `Kairos (install)`, is the default and starts the installer.

![Kairos ISO boot menu with Kairos (install) as the first entry](/images/interactive-install/grub-menu.png)

If the configuration the node gets (bundled in the image, from a datasource or from `config_url`) sets `install.auto: true`, the node installs without asking anything. Otherwise the installer shows a welcome page. Press Enter to continue in the text installer, open one of the listed addresses from a browser on another machine to use the web installer, or press Ctrl+T for a shell.

![Interactive installer welcome page with the web installer addresses](/images/interactive-install/welcome.png)



## Manually

The interactive installer can be also started manually with `kairos-agent interactive-install` from the LiveCD. To install another image than the one on the ISO, pass `--source`, for example `kairos-agent interactive-install --source oci:{{< OCI variant="standard" >}}`. See [Image sources](/docs/reference/image-sources) for the types it takes.

## Customization

The interactive installer appearance and behavior can be customized through branding options. For details, see the [Branding](/docs/reference/branding) reference page.
