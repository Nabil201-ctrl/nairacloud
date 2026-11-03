export type Distro = {
  slug: string
  name: string
  logo: string
}

export const DISTROS: Distro[] = [
  { slug: "ubuntu-22.04", name: "Ubuntu 22.04", logo: "https://cdn.simpleicons.org/ubuntu/E95420" },
  { slug: "ubuntu-24.04", name: "Ubuntu 24.04", logo: "https://cdn.simpleicons.org/ubuntu/E95420" },
  { slug: "debian-12", name: "Debian 12", logo: "https://cdn.simpleicons.org/debian/A81D33" },
  { slug: "almalinux-9", name: "AlmaLinux 9", logo: "https://cdn.simpleicons.org/almalinux/0F4266" },
]
