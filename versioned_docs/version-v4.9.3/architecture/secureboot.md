---
title: "SecureBoot support"
sidebar_label: "SecureBoot support"
description: Learn how Kairos supports Secure Boot using signed artifacts to ensure system integrity across distributions.
sidebar_position: 3
date: 2024-01-29
---


## SecureBoot support implementation

Currently Kairos supports SecureBoot based on the upstream artifacts. 
We piggyback on the upstream artifacts to be properly signed in order to support SecureBoot.

Before this was supported, we shipped a single set of artifacts that were signed by one of the upstream distros.
That meant that only that distro was supported under SecureBoot as we needed all artifacts in the chain to be signed with the same key. So that meant that secureboot was only supported on the same distro that we obtained the artifacts from.

 - Shim (signed by X) -> grub (signed by X) -> kernel (signed by X) = SecureBoot
 - Shim (signed by X) -> grub (signed by X) -> **kernel (signed by Y)** = No SecureBoot


Now, instead of using a single set of artifacts, we use the upstream artifacts directly, so we can support SecureBoot on all the distros that support it directly with the upstream signatures. This also allows us to pinpoint specific bugs of a given artifact with the upstream report.


Flavors built from a distribution that ships a signed shim, like Ubuntu, Debian, Fedora, Rocky Linux or openSUSE, can be used with SecureBoot out of the box in UEFI mode on amd64 and arm64.

Hadron builds its own shim from source and does not sign it, so a Hadron image that boots with GRUB does not start with SecureBoot enabled under the default firmware keys. For SecureBoot on Hadron, use [Trusted Boot](./trustedboot.md) with your own keys.

On riscv64 the firmware loads GRUB directly, without a shim, so SecureBoot is not supported there.

Currently Alpine is not supported as it does not provide signed artifacts by default and relies in users generating their own keys to sign those.

#### Artifacts used on each distro

 - shim
 - grub
 - kernel
