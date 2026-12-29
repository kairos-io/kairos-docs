---
title: "LocalAI"
sidebar_label: "LocalAI"
description: Run LocalAI on Kairos with K3s using the LocalAI community bundle
---

Set up LocalAI by following the upstream documentation: [LocalAI](https://localai.io/).

The rest of this page covers how to run LocalAI on a Kairos node with K3s.

:::warning Warning

AI models are large and performance hungry. Performance on a VM can be poor depending on your host CPU. To get the best performance, use a bare-metal machine.

:::

LocalAI is a self-hosted API compatible with the OpenAI API. It can run on CPU with consumer-grade hardware.

To get started, you'll need to use standard images, which include k3s. Follow the [Installation](../../installation) documentation, and use the following configuration:

```yaml
#cloud-config

hostname: localai-{{ trunc 4 .MachineID }}
users:
- name: kairos
  passwd: kairos
  groups:
  - admin
  ssh_authorized_keys:
    - github:mauromorales

k3s:
  enabled: true

bundles:
  - targets:
      - run://quay.io/kairos/community-bundles:LocalAI_latest
localai:
  serviceType: LoadBalancer
```

There are a few things to note in this configuration file:

- In the `k3s` block, we set it as `enabled: true` because we want Kairos to run k3s for us.
- In the `bundles` block, we add a target pointing to the community bundle of LocalAI.
- We add a `localai` block, where we specify the `serviceType: LoadBalancer` so we can access LocalAI's API outside the cluster.

And that's it! You should now have LocalAI and K3s set up on your Kairos node.

The bundle installs the LocalAI Helm chart without any model. Install a model by following the upstream guide: [Setting up models](https://localai.io/docs/models/setting-up-models/).

The service listens on port 80. To list the models LocalAI has, run:

:::warning Warning

Remember to change the IP with your own.

:::

```shell
curl http://192.168.122.177/v1/models
```

Use the model names it returns in the API calls from the upstream guide.
