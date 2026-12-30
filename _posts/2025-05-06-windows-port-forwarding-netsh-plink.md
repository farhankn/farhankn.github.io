---
layout: post
title:  "Port forwarding from Windows: netsh portproxy and plink"
description: "Pivoting when the foothold is a Windows box: the built-in netsh portproxy, and plink for SSH-style tunnels without an SSH client."
date:   2025-05-06 09:00:00 +0000
categories: tutorials
tags: [pivoting, windows, oscp]
---

When your pivot is a Windows host, the Linux playbook does not quite transfer. There is often no `ssh` client you can rely on, and you may be working through a clunky reverse shell rather than a real terminal. Two tools cover the ground: **netsh portproxy**, which is built into Windows, and **plink**, PuTTY's command-line SSH client, when you want a proper tunnel. Same lab as the earlier posts — `kali` at 10.10.14.5, a pivot that can see the internal `172.16.5.0/24`, and `db01` at 172.16.5.30 behind it.

## netsh portproxy: already on the box

`netsh interface portproxy` turns the Windows host into a dumb relay: it listens on a port and forwards every connection to an address you choose. Nothing to upload, which is its whole appeal — though it needs **administrator** rights, so it is a post-privesc tool, not a first move.

Forward a port on the pivot to an internal host. Here, RDP on `db01` is republished on the pivot's external interface:

```
C:\> netsh interface portproxy add v4tov4 listenport=13389 listenaddress=0.0.0.0 connectport=3389 connectaddress=172.16.5.30
```

From your box you now point at the pivot, and land on `db01`:

```
kali$ xfreerdp /v:10.10.14.20:13389 /u:admin
```

List what you have set up, and tear it down when you are done — stale portproxy rules are exactly the kind of mess that gets a pentester remembered:

```
C:\> netsh interface portproxy show all
Listen on ipv4:             Connect to ipv4:
Address      Port           Address        Port
0.0.0.0      13389          172.16.5.30    3389

C:\> netsh interface portproxy delete v4tov4 listenport=13389 listenaddress=0.0.0.0
```

Two things catch people out. First, portproxy rides on the Windows IP Helper (`iphlpsvc`) service — if it is disabled the relay silently does nothing. Second, you still have to get *through the host firewall* to your new listener, so you often need a matching rule (and should remove it afterwards):

```
C:\> netsh advfirewall firewall add rule name=fwd dir=in action=allow protocol=TCP localport=13389
...
C:\> netsh advfirewall firewall delete rule name=fwd
```

portproxy is perfect for a single port — RDP, WinRM, SMB to one box. For scanning a whole range you want a SOCKS proxy instead, which means plink or Chisel.

## plink: SSH tunnels without an SSH client

`plink.exe` is PuTTY's CLI, a single portable binary you can drop onto the pivot. It speaks the same forwarding grammar as OpenSSH, so everything from the [SSH forwarding post](/posts/ssh-port-forwarding/) applies — the useful move on Windows is almost always **remote** forwarding (`-R`) back to an SSH server *you* run on Kali, because the pivot dialling out is what firewalls allow.

Run an SSH server on your box first (`sudo systemctl start ssh`), then on the pivot:

```
C:\> plink.exe -ssh -N -R 1080 kali@10.10.14.5 -pw YourPass
```

A single-port `-R` with no target is a **reverse dynamic SOCKS** proxy, so `kali:1080` is now a proxy that exits on the pivot — scan the internal network through it with proxychains and `nmap -sT`. You can just as well forward one port:

```
C:\> plink.exe -ssh -N -R 3389:172.16.5.30:3389 kali@10.10.14.5 -pw YourPass
```

Through a dumb reverse shell, plink's interactive host-key prompt will hang the session because there is no TTY to answer it. Feed it a `y` so it caches the key and moves on:

```
C:\> cmd.exe /c echo y | plink.exe -ssh -N -R 1080 kali@10.10.14.5 -pw YourPass
```

Prefer key auth with `-i key.ppk` (plink wants PuTTY's `.ppk` format — convert an OpenSSH key with `puttygen`) over `-pw`, so a plaintext password is not sitting in your command line and the host's process list.

## Which to reach for

- **netsh portproxy** when you are already admin, want nothing on disk, and need one or two specific ports. Clean up the portproxy *and* firewall rules.
- **plink** when you want a SOCKS proxy for scanning, or SSH-style tunnels and you have no OpenSSH client. One binary, same `-L`/`-R`/`-D` grammar you already know.

On modern engagements **Chisel and Ligolo-ng** (previous post) have largely taken over even on Windows, because one cross-compiled binary gives you a real interface with no admin requirement. But portproxy is worth knowing precisely because it is *already there* — no upload, no AV verdict, nothing for EDR to flag as a new binary.

## What defenders see

`netsh interface portproxy` writes to the registry under `HKLM\...\Tcpip\Parameters\PortProxy`, which is a tidy hunting location — a portproxy entry on a workstation is almost always an intruder. The IP Helper service handling traffic it never normally would, unexpected listeners in `netstat -ano`, and `plink.exe` (or any PuTTY-family binary) on a server are all strong host signals. On the network it is the same story as every other tunnel: a server making a long-lived outbound connection, especially SSH outbound from a segment that should never originate it.
