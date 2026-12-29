---
title: "Encrypting User Data with Kairos"
sidebar_label: "Encrypting User Data with Kairos"
sidebar_position: 5
description: This section describes how to encrypt partition with LUKS in Kairos.
---

Kairos offers the ability to encrypt user data partitions with `LUKS`. User-data partitions are dedicated to persist data for a running system, stored separately from the OS images. This encryption mechanism can also be used to encrypt additional partitions created during the installation process.

Kairos supports the following encryption scenarios:

1. **Offline mode** - Encryption key for partitions is stored on the machine inside the TPM chip.
1. **Online mode (Automated)** - Keypair used to encrypt the partition passphrase is stored on the TPM chip, and an external server is used to store the encrypted passphrases.
1. **Online mode (Manually configured)** - Plaintext passphrase is stored in the KMS server and returned to the node after TPM challenging.
1. **Passphrase mode** - A passphrase you choose is typed on the console at every boot. No TPM or KMS is needed.

![encryption1_1674470732563_0](https://user-images.githubusercontent.com/2420543/214405291-97a30f2d-d70a-45ba-b842-5282c722c79e.png)

Kairos uses the TPM chip to encrypt partition passphrases, and for offline encryption, it stores the passphrase in the non-volatile registries of the chip.
To enable encryption, you will need to specify the labels of the partitions you want to encrypt, a minimum configuration for offline encryption can be seen below:

```yaml
#cloud-config

install:
  # Label of partitions to encrypt
  # COS_PERSISTENT is the OS partition
  # dedicated to user-persistent data.
  encrypted_partitions:
  - COS_PERSISTENT
```

Please note that for online mode, you will also need to specify the key management server address that will be used to store the keys, a complete configuration reference is the following:

```yaml
#cloud-config

# Install block
install:
  # Label of partitions to encrypt
  # COS_PERSISTENT is the OS partition
  # dedicated to user-persistent data.
  encrypted_partitions:
  - COS_PERSISTENT

# Kcrypt configuration block
kcrypt:
  challenger:
    # External KMS Server address. This must be reachable by the node
    challenger_server: "http://192.168.68.109:30000"
    # (optional) Instructs the client to lookup the KMS using mdns
    mdns: false
    # (optional) PEM certificate the node uses to verify the KMS.
    # Only for an https challenger_server. See "Verifying the KMS" below.
    certificate: ""
  # (optional) Custom Non-Volatile index to use to store encoded blobs
  nv_index: ""
  # (optional) Custom Index for the RSA Key pair
  c_index: ""
  # (optional) Custom TPM device
  tpm_device: ""
```

| Option | Description |
| --- | --- |
| `install.encrypted_partitions` | Label of partitions to encrypt |
| `kcrypt.challenger.challenger_server` | External KMS Server address |
| `kcrypt.challenger.mdns` | Discover KMS using mdns. Defaults to `false` |
| `kcrypt.challenger.certificate` | PEM certificate used to verify the KMS. See [Verifying the KMS](#verifying-the-kms) |
| `kcrypt.nv_index` | Custom Non-Volatile index to use to store encoded blobs |
| `kcrypt.c_index` | Custom Index for the RSA Key pair |
| `kcrypt.tpm_device` | Custom TPM device |
| `kcrypt.method` | Set to `passphrase` to unlock with a passphrase typed at boot instead of the TPM or a KMS. See [Passphrase mode](#passphrase-mode) |
| `kcrypt.passphrase_file` | File that holds the passphrase when `kcrypt.method` is `passphrase`. Read at install time only |
| `kcrypt.passphrase_fallback` | Ask for a passphrase on the console when the TPM or the KMS cannot unlock a partition. Defaults to `false`. See [Passphrase fallback](#passphrase-fallback) |
| `kcrypt.passphrase_timeout` | Seconds the fallback prompt waits before the boot fails. Defaults to `300` |

## What is not encrypted

Outside Trusted Boot, every scenario on this page, whether the partitions are encrypted during installation or on first boot, covers only the partitions listed in `install.encrypted_partitions`, normally `COS_PERSISTENT`. The OEM partition, mounted at `/oem`, stays in plain text, and it is where Kairos keeps a node's configuration:

- the cloud config given at install time, which the installer writes to `/oem/90_custom.yaml`;
- the user data pulled from a datasource (a NoCloud ISO, VMware guestinfo, or a cloud provider's metadata service), which Kairos saves to `/oem/95_userdata` on the first boot that finds it, and keeps there.

:::warning Secrets in the OEM partition are not protected
If either file carries secrets, such as a Kubernetes join token or registry credentials, encrypting `COS_PERSISTENT` does not protect them: they are readable by anyone with the disk. Prefer tokens that expire once the node has joined, for example one created with `k3s token create --ttl 1h`. Cloud config files you place under `/usr/local/cloud-config` live on `COS_PERSISTENT` and are protected when it is encrypted (see [Notes](#notes)).
:::

Listing `COS_OEM` in `install.encrypted_partitions` encrypts it during installation, but outside Trusted Boot that is only partly supported today: not everything the boot assessment and next-boot selection write to OEM is handled when OEM is encrypted, so do not rely on it in production. Trusted Boot images encrypt both OEM and persistent by default, and seal the disk key to the local TPM. They do not have this limit. An encrypted OEM together with a remote KMS on Trusted Boot has not been verified yet.

## Requirements

The host machine must have a TPM chip version 2.0 or higher to use encryption with Kairos. A list of TPM chips/HW can be found [in the list of certified products](https://trustedcomputinggroup.org/membership/certification/tpm-certified-products/), however, any modern machine has a TPM 2.0 chip.

## Components

The Kairos encryption design involves three components to manage partitions encryption and decryption lifecycle:

- [kcrypt](https://github.com/kairos-io/kairos/tree/master/kcrypt) runs on the machine and attempts to unlock partitions by using plugins to delegate encryption/decryption business logic.
- [kcrypt-discovery-challenger](https://github.com/kairos-io/kairos/tree/master/kcrypt/discovery) runs on the machine, it is called by `kcrypt` and uses the TPM chip to retrieve the passphrase as described below.
- [kcrypt-challenger](https://github.com/kairos-io/kairos/tree/master/kcrypt/challenger) is the KMS (Key Management Server) component, deployed in Kubernetes, which manages secrets and partitions of the nodes.

### Which method a node uses

Kairos can encrypt partitions in four ways. It tries them in the order below and uses the first one that applies. It makes this choice again at every unlock.

| Order | Method | Used when | Where the passphrase is kept | Needs |
| --- | --- | --- | --- | --- |
| 1 | Passphrase | `kcrypt.method` is `passphrase` | Nowhere. You type it on the console at every boot. | A file named in `kcrypt.passphrase_file` at install time |
| 2 | Remote KMS | `kcrypt.challenger.challenger_server` is set, or `kcrypt.challenger.mdns` is `true` | On the KMS, in a Kubernetes Secret named by the node's `SealedVolume` | A network connection in the initramfs, so the node can reach the KMS |
| 3 | TPM with PCR policy | The image uses [Trusted Boot](/docs/installation/trustedboot/) | Not stored. The disk key is sealed to the TPM, which only releases it for a boot that matches the signed policy. | systemd 252 or higher, and a TPM 2.0 device at `/dev/tpmrm0` |
| 4 | Local TPM NV passphrase | Everything else | In the TPM's non-volatile memory | A TPM 2.0 device at `/dev/tpmrm0` |

Because the KMS is tried before the TPM policy, a Trusted Boot node that has a challenger server set uses the KMS.

### Relation to `systemd-cryptenroll`

Kairos uses `systemd-cryptenroll`. On Trusted Boot it adds the TPM policy to the disk. Kairos then removes the password key slot, so the passphrase used during install cannot unlock the disk afterwards. At boot, `systemd-cryptsetup` unlocks the disk through the TPM.

kcrypt adds two things that `systemd-cryptenroll` does not do:

- It can fetch the passphrase from a KMS over the network. The disk then opens only while the KMS is reachable and still trusts that TPM. If someone takes the disk away, or you set `quarantined` on the node's `SealedVolume`, the disk stays locked even when the TPM goes with it.
- It works on images without systemd. The local TPM NV method reads the passphrase from the TPM and opens the disk directly.

If you only want one machine to unlock itself from its own TPM, Trusted Boot without a KMS is enough, and `systemd-cryptenroll` does the work.

## Offline mode

This scenario covers encryption of data at rest without any third party or KMS server. The keys used to encrypt the partitions are stored in the TPM chip.

### Scenario: Offline encryption

A high level overview of the interaction between the components can be observed here:

![offline](https://user-images.githubusercontent.com/2420543/214795800-f7d54309-2a3c-4d29-b6da-c74644424244.png)

A complete cloud config example for this scenario can be:

```yaml
#cloud-config

install:
  encrypted_partitions:
  - COS_PERSISTENT

hostname: metal-{{ trunc 4 .MachineID }}
users:
- name: kairos
  # Change to your pass here
  passwd: kairos
  groups:
  - admin
  ssh_authorized_keys:
  # Replace with your github user and un-comment the line below:
  # - github:mudler
```

Note, we define a list of partition labels that we want to encrypt. In the example above we set `COS_PERSISTENT` to be encrypted, which in turns will encrypt all the user-data of the machine (this includes, for instance, Kubernetes pulled images, or any runtime persisting data on the machine).

## Passphrase mode

A machine without a TPM can still encrypt its partitions with a passphrase you choose. Nothing stores the passphrase: you type it on the console at every boot.

Put the passphrase in a file on the machine that runs the installer, and point `kcrypt.passphrase_file` at it. Do not put the passphrase in the configuration itself, because the install configuration is saved to the unencrypted OEM partition (see [What is not encrypted](#what-is-not-encrypted)).

```yaml
#cloud-config

install:
  encrypted_partitions:
  - COS_PERSISTENT

kcrypt:
  method: passphrase
  passphrase_file: /tmp/disk-passphrase
```

Things to know:

- The file is read once, when the partitions are encrypted. Delete it after the install.
- The passphrase must be at least 8 characters long. A trailing newline in the file is ignored.
- At boot the prompt waits until the right passphrase is typed. A wrong one asks again. If several partitions share the passphrase, it is asked for once.
- A [reset](/docs/reference/reset) that has to encrypt a partition again needs `kcrypt.passphrase_file` too. Without a readable file the reset stops before it formats anything.

## Passphrase fallback

With the TPM or a KMS, a node that cannot get its key does not boot: for example after the TPM was cleared, or while the KMS is unreachable. `kcrypt.passphrase_fallback` adds a last chance. When the automatic unlock fails, Kairos asks on the console for a passphrase for each partition that is still locked, then fails the boot as before if nobody answers.

```yaml
#cloud-config

kcrypt:
  passphrase_fallback: true
  # Seconds to wait for the passphrase before the boot fails. Defaults to 300.
  passphrase_timeout: 300
```

The fallback only helps if the partition has a passphrase in one of its LUKS keyslots, next to the key Kairos manages. Kairos does not add one for you. A recovery key added with `systemd-cryptenroll --recovery-key` works too, and turns the prompt on by itself, with the default timeout, even when `passphrase_fallback` is not set. That matters on Trusted Boot, where the configuration lives on the encrypted OEM partition and cannot be read before the unlock.

## Online mode

Online mode involves an external service (the Key Management Server, **KMS**) to boot the machines. The KMS role is to enable machine to boot by providing the encrypted secrets, or passphrases to unlock the encrypted drive. Authentication with the KMS is done via TPM challenging.

In this scenario, we need to first deploy the KMS server to an existing Kubernetes cluster, and associate the TPM hash of the nodes that we want to manage. During deployment, we specify the KMS server inside the cloud-config of the nodes to be provisioned.

### Requirements

- A Kubernetes cluster
- Kcrypt-challenger reachable by the nodes attempting to boot

### Install the KMS (`kcrypt-challenger`)

To install the KMS (`kcrypt-challenger`), you will first need to make sure that certificate manager is installed. You can do this by running the following command:

```
kubectl apply -f https://github.com/jetstack/cert-manager/releases/latest/download/cert-manager.yaml
kubectl wait --for=condition=Available deployment --timeout=2m -n cert-manager --all
```

To install `kcrypt-challenger` on a Kubernetes cluster with `helm`, you can use the commands below:

```
# Install the helm repository
helm repo add kairos https://kairos-community.github.io/helm-charts
helm repo update

# Install the Kairos CRDs
helm install kairos-crd kairos/kairos-crds

# Deploy the KMS challenger
helm install kairos-challenger kairos/kairos-challenger --set service.challenger.type="NodePort"

# we can also set a specific port and a version. The challenger image is
# released with Kairos, so image.tag takes a Kairos release tag:
# helm install kairos-challenger kairos/kairos-challenger --set image.tag="v4.9.3" --set service.challenger.type="NodePort" --set service.challenger.nodePort=30000
```

A service must be used to expose the challenger. If using the node port, we can retrieve the address with:

```bash
export EXTERNAL_IP=$(kubectl get nodes -o jsonpath='{.items[].status.addresses[?(@.type == "ExternalIP")].address}')
export PORT=$(kubectl get svc kairos-challenger-escrow-service -o json | jq '.spec.ports[0].nodePort')
```

### Register a node

In order to register a node on the KMS, the TPM hash of the node needs to be retrieved first. The TPM hash is a SHA256 sum of the EK public key, which is part of the EK key pair that is present on the TPM from the manufacturer. The EK private key cannot be changed and is unique to the TPM and therefore, the EK public key can be used to uniquely challenge the device. During the challenge, the node will send its public key to the challenger, which will generate a SHA256 checksum and compare it to a local database of checksums. In order to build this database, the checksum needs to be registered with the challenger.

You can get a node TPM hash by running `/system/discovery/kcrypt-discovery-challenger` as root from the LiveCD:

```
kairos@localhost:~> ID=$(sudo /system/discovery/kcrypt-discovery-challenger)
kairos@localhost:~> echo $ID
7441c78f1976fb23e6a5c68f0be35be8375b135dcb36fb03cecc60f39c7660bd
```

This is the TPM hash you should use in the definition of the `SealedVolume` in the examples below.

### Scenario: Automatically generated keys

![encryption3_1674472162848_0](https://user-images.githubusercontent.com/2420543/214405310-78f7deec-b43e-4581-a99b-a358492cc7ac.png)

The TPM chip generates unique RSA keys for each machine during installation, which are used to encrypt a generated secret. These keys can only be accessed by the TPM and not by the KMS, thus ensuring that both the KMS and the TPM chip are required to boot the machine. As a result, even if the machine or its disks are stolen, the drive remains sealed and encrypted.
Deployment using this method, will store the encrypted key used to boot into the KMS, and the keypair used to encrypt it in the TPM chip of the machine during installation. This means that, only the TPM chip can decode the passphrase, and the passphrase is stored in the KMS such as it can't be decrypted by it. As such, nodes can boot only with the KMS, and the disk can be decrypted only by the node.

To register a node to kubernetes, use the TPM hash retrieved before (see section ["Register a node"](#register-a-node))
and replace it in this example command:

```bash
cat <<EOF | kubectl apply -f -
apiVersion: keyserver.kairos.io/v1alpha1
kind: SealedVolume
metadata:
    name: test2
    namespace: default
spec:
  TPMHash: "7441c78f1976fb23e6a5c68f0be35be8375b135dcb36fb03cecc60f39c7660bd"
  partitions:
    - label: COS_PERSISTENT
  quarantined: false
EOF
```

This command will register the node on the KMS.

A node can use the following during deployment, specifying the address of the challenger server:

:::warning Trusted Boot uses a different cmdline mechanism
`install.grub_options` is read on GRUB installations only. On [Trusted Boot](/docs/installation/trustedboot/) the cmdline is part of the signed EFI artifact, so `rd.neednet=1` set this way is discarded, the initramfs comes up without networking, and the node cannot reach the challenger server. Build the artifact with the parameter instead, as described in [Additional efi entries](/docs/installation/trustedboot/#additional-efi-entries).
:::

``` yaml
#cloud-config

install:
  encrypted_partitions:
  - COS_PERSISTENT
  grub_options:
    extra_cmdline: "rd.neednet=1"

kcrypt:
  challenger:
    challenger_server: "http://192.168.68.109:30000"
  nv_index: ""
  c_index: ""
  tpm_device: ""

hostname: metal-{{ trunc 4 .MachineID }}
users:
- name: kairos
  # Change to your pass here
  passwd: kairos
  groups:
  - admin
  ssh_authorized_keys:
  # Replace with your github user and un-comment the line below:
  # - github:mudler
```

### Scenario: Static keys

![encryption4_1674472306435_0](https://user-images.githubusercontent.com/2420543/214405316-63882311-ca27-4b6e-9465-70d702ab6dc1.png)

In this scenario the Kubernetes administrator knows the passphrase of the nodes, and sets explicitly during configuration the passphrase for each partitions of the nodes. This scenario is suitable for cases when the passphrase needs to be carried over, and not to be tied specifically to the TPM chip.
The TPM chip is still used for authentication a machine. The discovery-challenger needs still to know the TPM hash of each of the nodes before installation.
To register a node to kubernetes, replace the `TPMHash` in the following example with the TPM hash retrieved before, and specify a passphrase with a secret reference for the partition:

```bash
cat <<EOF | kubectl apply -f -
apiVersion: v1
kind: Secret
metadata:
  name: mysecret
  namespace: default
type: Opaque
stringData:
  pass: "awesome-plaintext-passphrase"
---
apiVersion: keyserver.kairos.io/v1alpha1
kind: SealedVolume
metadata:
    name: test2
    namespace: default
spec:
  TPMHash: "7441c78f1976fb23e6a5c68f0be35be8375b135dcb36fb03cecc60f39c7660bd"
  partitions:
    - label: COS_PERSISTENT
      secret:
       name: mysecret
       path: pass
  quarantined: false
EOF
```

The node doesn't need any specific configuration beside the kcrypt challenger, so for instance:

:::warning Trusted Boot uses a different cmdline mechanism
As in the scenario above, `install.grub_options` does not apply on [Trusted Boot](/docs/installation/trustedboot/). Put `rd.neednet=1` in the signed artifact at build time, see [Additional efi entries](/docs/installation/trustedboot/#additional-efi-entries).
:::

```yaml
#cloud-config

install:
  encrypted_partitions:
  - COS_PERSISTENT
  grub_options:
    extra_cmdline: "rd.neednet=1"

kcrypt:
  challenger:
    challenger_server: "http://192.168.68.109:30000"
  nv_index: ""
  c_index: ""
  tpm_device: ""

hostname: metal-{{ trunc 4 .MachineID }}
users:
- name: kairos
  # Change to your pass here
  passwd: kairos
  groups:
  - admin
  ssh_authorized_keys:
  # Replace with your github user and un-comment the line below:
  # - github:mudler
```

## Encrypting on first boot (templates and cloud images)

The scenarios above encrypt partitions during installation, which requires a TPM to be present at install time. A node can instead encrypt its partitions on the first boot: the image carries only the encryption policy, and the LUKS material is created on each machine against that machine's own TPM.

This is aimed at golden images and templates. A typical flow on a virtualization platform looks like this:

1. Install Kairos once in a VM, without a TPM attached and without `encrypted_partitions` in the install config. Power the VM off and mark it as a template.
2. Add the encryption policy below to the template's OEM partition, for example as `/oem/91_encrypt_on_boot.yaml`. The policy is plain configuration and contains no key material, so the template stays safe to copy, snapshot and export.
3. For each new node, clone the template, attach a fresh virtual TPM and boot.

On the first boot of each clone, Kairos notices that partitions configured for encryption are still plaintext, encrypts them against the clone's own TPM before they are mounted, unlocks them and continues booting. Every later boot detects the partitions are already encrypted and does nothing.

```yaml
#cloud-config

install:
  # Same key the install time scenarios use.
  encrypted_partitions:
  - COS_PERSISTENT

kcrypt:
  # Explicit opt-in for encrypting on boot. Defaults to false.
  encrypt_on_boot: true
```

Without a KMS configured the passphrase is stored in the local TPM, as in offline mode. The online scenarios apply too: add the usual `kcrypt.challenger` block to the policy and the passphrase is managed by the KMS instead.

:::warning
Encrypting a partition destroys the data on it. The boot time step only runs when `kcrypt.encrypt_on_boot` is explicitly set to `true`, but enabling it on an existing node whose listed partitions hold plaintext data will destroy that data on the next boot. In the template flow this is what you want, since a fresh template holds nothing of value in its persistent partition.
:::

There is no plaintext fallback. If the configuration says a partition must be encrypted and the machine cannot do it, for example because no TPM is attached or the KMS cannot be reached, the boot halts with a message describing the problem, and the partition is left untouched. The same applies when the configuration itself cannot be read on boot: since the node might have opted in, the boot stops rather than continue with a policy it cannot see.

Notes:

- Partitions the running boot depends on cannot be encrypted this way: the OEM partition (the policy itself is read from it), the state and recovery partitions (they hold the system that is booting) and the EFI partition. Listing one of them halts the boot with a message saying so.
- As in every other scenario, the OEM partition stays in plain text, including the user data each clone receives on its first boot. See [What is not encrypted](#what-is-not-encrypted).
- Trusted Boot (UKI) images always encrypt during installation, so this flow does not apply to them.

## Verifying the KMS

The examples above reach the KMS over plain `http`. On that path the node sends
its TPM attestation, and receives the passphrase that unlocks its disk, to
whatever answers on that address. Nothing proves the answer came from your KMS.

Set `kcrypt.challenger.certificate` to close that. The node then verifies the
KMS against the certificate you pin, and refuses to talk to anything else:

```yaml
#cloud-config

kcrypt:
  challenger:
    challenger_server: "https://kms.example.com"
    certificate: |
      -----BEGIN CERTIFICATE-----
      MIIBkTCB+wIJAJ...
      -----END CERTIFICATE-----
```

Three things to know about the value:

- It is the **PEM text itself**, not a path to a file. The node appends it to
  its system CA pool, so it can be either the KMS server certificate or the CA
  that signed it.
- It only takes effect when `challenger_server` is an `https` URL. With `http`
  there is no TLS handshake to verify and the setting does nothing.
- The `kcrypt-challenger` deployment serves plain HTTP itself. TLS is terminated
  by whatever fronts it, typically an Ingress, and the certificate you pin here
  is the one that endpoint presents.

Without this setting the connection is unauthenticated. Treat it as required for
any KMS that is not on a network you fully control.

## Discoverable Key Management Server (KMS)

By setting `kcrypt.challenger.mdns` to `true` in the config, Kairos will try to
discover the KMS using the [mdns protocol](https://en.wikipedia.org/wiki/Multicast_DNS).
For that to work, the `kcrypt.challenger.challenger_server` options should also
be a domain ending in `.local`. If a server exists in the same network and responds to the request,
Kairos will use the information from the response to connect to the server.

The server running in the kubernetes cluster (See the [Components section](#components)) does not
implement the mDNS protocol and thus it won't respond to the client's request. That is because
the server is running inside Kubernetes, which has its own network and it won't receive
the client's broadcast message.

A server is needed that runs in the same network as the Kairos node and responds
with the IP address and port where the KMS is reachable.
There may be tools that can be configured for the job, but we also provide a little
utility that does exactly that: https://github.com/kairos-io/simple-mdns-server/ (archived, but its
releases are still downloadable and the tool still works).

The process to deploy the KMS is similar to the [Online mode](#online-mode).
An example on how to test this feature locally, can be found [in this document](https://github.com/kairos-io/kairos/blob/master/kcrypt/mdns-notes.md).

## Troubleshooting
- Invoking `/system/discovery/kcrypt-discovery-challenger` without arguments returns the TPM pubhash.
- Invoking `kcrypt-discovery-challenger` with 'discovery.password' triggers the logic to retrieve the passphrase, for instance can be used as such:
```bash
echo '{ "data": "{ \"label\": \"LABEL\" }"}' | sudo /system/discovery/kcrypt-discovery-challenger "discovery.password"
```

The url of the KMS server is looked up in the kairos config (In directories`/oem` and `/sysroot/oem`).

## Notes

If encryption is enabled and `COS_PERSISTENT` is set to be encrypted, every cloud config file in `/usr/local/cloud-config` will be protected and can be used to store sensitive data. However, it's important to keep in mind that although the contents of /usr/local are retained between reboots and upgrades, they will not be preserved during a [resets](/docs/reference/reset).
