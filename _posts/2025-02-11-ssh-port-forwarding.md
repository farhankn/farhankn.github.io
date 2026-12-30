---
layout: post
title:  "SSH port forwarding: -L, -R and -D"
description: "Local, remote and dynamic SSH forwarding explained with one three-machine network: which side opens the port, and where the traffic comes out."
date:   2025-02-11 09:00:00 +0000
categories: tutorials
tags: [pivoting, ssh, oscp]
---

Most people meet `-L`, `-R` and `-D` the night before an exam, memorise one working command, and never quite trust which side the port opens on. The three flags are not hard once you hold one picture in your head: a forwarded port is a door, and the only questions are *which machine the door is cut into* and *where someone who walks through it comes out*.

Everything below runs against the same small lab. Build it from three VMs, or read it as a map. Only ever do this on machines you own or are paid to test.

## The lab

```
  ┌───────────┐   10.10.14.0/24   ┌──────────────┐  172.16.5.0/24  ┌──────────────┐
  │   kali    │───────────────────│    web01     │─────────────────│    db01      │
  │ 10.10.14.5│                   │  10.10.14.20 │                 │ 172.16.5.30  │
  │ (you)     │                   │  172.16.5.20 │                 │  :80 intranet│
  └───────────┘                   │  (pivot)     │                 └──────────────┘
                                   │  :8080 admin │
                                   └──────────────┘
   reaches web01 only                two NICs                      reachable only
                                                                   from web01
```

`kali` is your box. `web01` is a web server you have already popped; it has a foot in your network and a foot in `172.16.5.0/24`. `db01` is an internal host you cannot reach yet — its intranet site on port 80, and `web01`'s own admin panel bound to `127.0.0.1:8080`, are both invisible from `kali`.

```
kali$ curl -m3 http://172.16.5.30/
curl: (7) Failed to connect to 172.16.5.30 port 80: No route to host
```

You have SSH access to `web01` as the user `dev`. That one SSH session is enough to reach everything behind it.

## -L: a door in *your* machine

Local forwarding opens a listening port **on the SSH client** (your `kali`) and sends anything that arrives there out of the **far** end of the SSH connection.

```
kali$ ssh -L 8000:172.16.5.30:80 dev@10.10.14.20
```

Read the argument as `listen_here:reach_there`. Port `8000` opens on `kali`; a connection to it pops out at `web01` and is dialled onward to `172.16.5.30:80`.

```
kali$ curl http://127.0.0.1:8000/
DB01 here. You are 172.16.5.20
```

Note who `db01` thinks it is talking to: `172.16.5.20`, the pivot. The last hop is made *by web01*, which is the whole point — you borrow its position in the network.

The target can also be the pivot's own loopback. `web01`'s admin panel is bound to `127.0.0.1:8080`, so only `web01` can normally see it. From its own point of view, though, that address is perfectly reachable:

```
kali$ ssh -L 8081:127.0.0.1:8080 dev@10.10.14.20
kali$ curl http://127.0.0.1:8081/
WEB01 admin panel here. You are 127.0.0.1
```

Add `-fN` to push SSH into the background without a shell (`-f` backgrounds it, `-N` runs no command) when you just want the tunnel. Add `-o ExitOnForwardFailure=yes` so SSH actually fails instead of connecting anyway when the local port is taken:

```
kali$ ssh -N -o ExitOnForwardFailure=yes -L 8000:172.16.5.30:80 dev@10.10.14.20
channel_setup_fwd_listener_tcpip: cannot listen to port: 8000
Could not request local forwarding.
```

## -R: a door in the *far* machine

Remote forwarding is the mirror image: the listening port opens **on the SSH server** (the far end), and traffic is sent back out of the **client** end. You use it when the connection can only be made *from* the pivot *to* you — a reverse shell has landed on `web01`, say, and from that shell you SSH back to `kali`.

Run this **on web01**, connecting to your box:

```
dev@web01$ ssh -fN -R 9000:172.16.5.30:80 kali@10.10.14.5
```

Now port `9000` is open on `kali`, and anything hitting it is carried over the tunnel and dialled from `web01` to `db01`:

```
kali$ curl http://127.0.0.1:9000/
DB01 here. You are 172.16.5.20
```

Same destination as the `-L` example, opposite plumbing. The rule of thumb: **the port opens on whichever machine is named *after* the flag's direction** — `-L`ocal opens locally, `-R`emote opens remotely.

One trap costs people a lot of time. By default a `-R` port binds to `127.0.0.1` on the server *even if you write `0.0.0.0`*, because `sshd` ships with `GatewayPorts no`. So a tunnel you meant to share with the rest of the internal network is quietly listening on loopback only. You either need `GatewayPorts clientspecified` (or `yes`) in the server's `sshd_config`, or you forward to a port you then reach locally.

## -D: one door, any destination

Local and remote forwarding each pin you to a single `host:port`. Dynamic forwarding opens a **SOCKS proxy** instead, and lets the far end dial wherever each connection asks:

```
kali$ ssh -fN -D 1080 dev@10.10.14.20
```

Port `1080` on `kali` is now a SOCKS server. Point a SOCKS-aware tool at it and every connection is made from `web01`:

```
kali$ curl --socks5-hostname 127.0.0.1:1080 http://172.16.5.30/
DB01 here. You are 172.16.5.20
```

For tools that are not SOCKS-aware, put `proxychains` in front. Set its config to your proxy:

```
# /etc/proxychains4.conf
[ProxyList]
socks5 127.0.0.1 1080
```

```
kali$ proxychains -q curl http://172.16.5.30/
DB01 here. You are 172.16.5.20
```

OpenSSH even does **reverse dynamic** forwarding — a SOCKS proxy on your box, fed from a tunnel the pivot opened back to you — by giving `-R` a single port with no target:

```
dev@web01$ ssh -fN -R 1081 kali@10.10.14.5     # SOCKS proxy now on kali:1081
```

## The one that quietly breaks: SYN scans through a proxy

A SOCKS proxy only understands full TCP connections. Nmap's default `-sS` SYN scan hand-crafts raw packets and never completes a handshake, so there is nothing for the proxy to carry. Run it through proxychains and you get nonsense or nothing:

```
kali$ proxychains -q nmap -Pn -sS -p 80,81 172.16.5.30
setup_target: failed to determine route to 172.16.5.30
```

With a default route present it is worse — the scan "succeeds" and reports every port as `filtered`, which is simply wrong. The fix is to force a connect scan, which uses the OS's own `connect()` and so travels the proxy cleanly:

```
kali$ proxychains -q nmap -Pn -sT -p 80,81 172.16.5.30
PORT   STATE  SERVICE
80/tcp open   http
81/tcp closed hosts2-ns
```

Also pass `-n` (no DNS) unless `proxy_dns` is set, and expect SOCKS scanning to be slow — scan a short port list, not all 65535. This single gotcha explains most "nmap says the box is down but I can curl it" confusion when pivoting. The next post looks at [Chisel and Ligolo-ng](/posts/pivoting-without-ssh-chisel-ligolo/), which sidestep the SYN-scan problem entirely by giving you a real network interface.

## What defenders see

None of this is subtle on the wire. A long-lived outbound SSH session from a web server, a server opening listening ports it never normally would, or SSH connecting *out* from a DMZ host toward the internet are all strong signals. Watch for `AllowTcpForwarding` left at `yes` on servers that have no business forwarding, and for `sshd` processes with `-R`/`-L` in their command line. On the host, `ss -tnp` shows the forwarded listeners and the `ssh` PIDs behind them.

## Cheat sheet

| Goal | Command | Port opens on |
|------|---------|---------------|
| Reach one internal `host:port` from your box | `ssh -L 8000:172.16.5.30:80 dev@pivot` | you |
| Reach the pivot's own loopback service | `ssh -L 8081:127.0.0.1:8080 dev@pivot` | you |
| Expose an internal service when only the pivot can reach you | `ssh -R 9000:172.16.5.30:80 you@kali` (run on pivot) | you |
| Proxy anywhere through the pivot | `ssh -D 1080 dev@pivot` + proxychains | you |
| Reverse SOCKS from a shell on the pivot | `ssh -R 1081 you@kali` (run on pivot) | you |

Keep `-fN` for background tunnels, remember `GatewayPorts` for shared `-R` ports, and never run a SYN scan through a SOCKS proxy.
