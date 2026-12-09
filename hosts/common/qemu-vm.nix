# Shared x86_64 QEMU/Proxmox VM layout: legacy BIOS on /dev/sda, ext4 root
# labeled "nixos", no swap.
{ lib, modulesPath, ... }:

{
  imports = [
    (modulesPath + "/profiles/qemu-guest.nix")
  ];

  boot = {
    initrd.availableKernelModules = [
      "ata_piix"
      "uhci_hcd"
      "virtio_pci"
      "virtio_blk"
      "virtio_scsi"
      "ahci"
      "nvme"
      "sd_mod"
      "sr_mod"
    ];
    initrd.kernelModules = [ ];
    extraModulePackages = [ ];

    # Legacy BIOS boot. Set this to the VM's whole disk (e.g. /dev/sda or /dev/vda).
    loader.grub = {
      enable = true;
      device = lib.mkDefault "/dev/sda";
    };
  };

  fileSystems."/" = {
    device = "/dev/disk/by-label/nixos";
    fsType = "ext4";
  };
}
