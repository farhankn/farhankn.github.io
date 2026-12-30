---
title: "Networking"
lead: "From OSI layers and DNS to TLS, Tor and BGP: how traffic moves, and who can interfere with it."
order: 1
level: 2
---

## The OSI Model — walk me through all 7 layers

**Headline:** OSI is a 7-layer conceptual model — Physical, Data Link, Network, Transport, Session, Presentation, Application ("Please Do Not Throw Sausage Pizza Away") — that separates concerns so each layer only talks to the one above and below it; in the real world TCP/IP collapses it into 4, but OSI is the shared vocabulary for reasoning about *where* a problem or an attack lives.

{% include explorer.html id="osi" %}

**Depth:**

The whole point of layering is encapsulation and independence. Each layer adds its own header (and sometimes trailer) as data moves down the stack on the sender, and strips it on the way up at the receiver. A payload becomes a segment (L4), then a packet (L3), then a frame (L2), then bits on the wire (L1). This means I can swap Wi-Fi for Ethernet at L1/L2 without touching TCP, or swap TCP for QUIC without rewriting the application.

- **L1 Physical** — raw bits, voltages, light pulses, radio. Cables, hubs, repeaters, NICs. *Security angle:* physical taps, cable splicing, evil-twin/rogue APs, TEMPEST/emanation, keystroke sniffing, and the most underrated control — physical access. If someone owns L1, higher-layer crypto is your only defense. Jamming and fiber taps live here.
- **L2 Data Link** — framing, MAC addressing, switching, error detection (CRC/FCS). Split into MAC and LLC sublayers. Devices: switches, bridges. *Security angle:* ARP spoofing, MAC flooding / CAM-table overflow, VLAN hopping, DHCP starvation, STP manipulation. L2 attacks are devastating because they're usually inside the trust boundary and invisible to L3 firewalls.
- **L3 Network** — logical addressing (IP) and routing between networks. Devices: routers, L3 switches. Protocols: IP, ICMP, routing (BGP/OSPF). *Security angle:* IP spoofing, routing attacks (BGP hijack), ICMP tunneling, fragmentation attacks, packet-level DDoS.
- **L4 Transport** — end-to-end delivery, segmentation, ports, reliability. TCP (reliable, ordered, congestion-controlled) vs UDP (fire-and-forget). *Security angle:* SYN floods, port scanning, session hijacking via sequence prediction, TCP reset attacks.
- **L5 Session** — establishes, manages, tears down sessions/dialogs. RPC, NetBIOS, session tokens conceptually. *Security angle:* session fixation/hijacking conceptually maps here.
- **L6 Presentation** — translation, encoding, compression, encryption. Character sets, TLS is often placed here (though it spans 5–7). *Security angle:* TLS/SSL flaws, compression side channels (CRIME/BREACH), deserialization of untrusted data.
- **L7 Application** — the protocols apps speak: HTTP, DNS, SMTP, SSH, FTP. *Security angle:* the richest attack surface — injection, auth flaws, app-layer DDoS, protocol abuse.

The honest senior take: OSI is a teaching tool. Real stacks are TCP/IP's Link → Internet → Transport → Application. TLS notoriously doesn't fit cleanly (it sits above L4 but below L7). Use OSI to *localize* problems — "is this an L2, L3, or L7 issue?" is one of the most useful triage questions in networking and IR.

**Follow-up trap:** "Where does TLS live?" — say honestly it spans 5–7, sits on top of TCP (L4), and doesn't map cleanly; that's a known wart. Then they may ask "what layer is a load balancer?" — answer: depends, L4 LBs route on IP:port, L7 LBs terminate HTTP and route on host/path/headers, and that distinction changes what they can inspect and what attacks they can absorb.

## What's the difference between a switch, a router, and a hub?

**Headline:** A hub is a dumb L1 repeater that copies every bit to every port (one collision domain); a switch is an L2 device that learns MAC addresses and forwards frames only to the right port (per-port collision domains, one broadcast domain); a router is an L3 device that forwards packets *between* networks using IP and separates broadcast domains.

**Depth:**

A hub has no intelligence — every frame is flooded everywhere, so all ports share one collision domain and everyone can sniff everyone (great for attackers, terrible for performance). Switches fixed this: they build a CAM/MAC table mapping MAC → port, so a frame for a known MAC goes out exactly one port. Each switch port is its own collision domain (which is why full-duplex switched networks essentially eliminated collisions), but by default all ports share a broadcast domain unless you carve VLANs.

Routers operate on IP. They don't care about MACs beyond the local hop; they make forwarding decisions using the routing table and longest-prefix match, decrement TTL, and separate broadcast domains — broadcasts don't cross a router. This is why "broadcast domain = VLAN = subnet" is the mental model.

*Security angle:* On a hub, sniffing is free. On a switch, an attacker must actively subvert L2 (ARP spoofing to become a MitM, or CAM-table overflow to force the switch to fail-open and flood like a hub). Routers are where ACLs and L3 firewalls typically enforce policy between segments.

**Follow-up trap:** "How would you sniff traffic not destined for you on a switched network?" — ARP spoofing (poison the victim's and gateway's ARP caches so traffic flows through you), CAM overflow (macof-style flooding to exhaust the MAC table and make the switch flood), or a SPAN/mirror port / network tap if you have admin access.

## Broadcast domain vs collision domain

**Headline:** A collision domain is the set of devices that can collide on the wire if they transmit simultaneously (an L1/L2 concern, killed by switches and full-duplex); a broadcast domain is the set of devices that receive each other's broadcasts (an L2 concern, bounded by routers and VLANs).

**Depth:**

Collision domains are a legacy of shared media (coax, hubs, half-duplex). CSMA/CD was the protocol that detected collisions and backed off. A hub = one big collision domain. A switch gives each port its own collision domain; full-duplex means a device can send and receive simultaneously, so collisions effectively disappear on modern switched links.

Broadcast domains are about reach of a broadcast frame (destination MAC ff:ff:ff:ff:ff:ff), like ARP requests and DHCP discovers. A switch forwards broadcasts out every port, so a flat switched network is one broadcast domain. To split it you either route (a router won't forward the broadcast) or configure VLANs (which create separate broadcast domains on the same physical switch).

*Security angle:* Big flat broadcast domains are noisy and dangerous — every host sees ARP/DHCP traffic, enabling spoofing and rogue-DHCP attacks. Segmenting into VLANs/subnets shrinks the blast radius of L2 attacks and limits lateral movement.

**Follow-up trap:** "Does a VLAN provide security isolation?" — it provides *segmentation*, not strong isolation. VLAN hopping (double tagging, switch spoofing) can defeat it if the switch is misconfigured (native VLAN, DTP auto-trunking). Real isolation needs L3 controls plus hardened switch config.

## Explain firewalls — the different types

**Headline:** A firewall enforces a security policy on traffic crossing a boundary; the evolution runs packet filter (stateless, L3/L4 rules) → stateful inspection (tracks connection state) → application/proxy firewall (understands L7) → NGFW (adds IPS, app-ID, TLS inspection, user identity).

**Depth:**

- **Packet-filtering (stateless):** matches each packet independently against rules on src/dst IP, port, protocol, flags. Fast, cheap, but dumb — it can't tell an established connection from a spoofed packet, so you end up writing rules for both directions and it's easy to make mistakes (allowing return traffic on high ports opens holes).
- **Stateful inspection:** keeps a state table of active connections (the 5-tuple + TCP state). Return traffic for an established, allowed connection is permitted automatically; unsolicited packets are dropped. This is the baseline for modern firewalls. It also catches invalid state transitions (e.g., an ACK with no prior SYN).
- **Application-layer / proxy firewall:** terminates the connection and re-originates it, fully parsing L7 (HTTP, FTP). It can enforce protocol correctness, strip dangerous methods, and hide internal structure. Slower, but deep visibility. WAFs are a specialized L7 firewall for HTTP.
- **NGFW:** stateful core + integrated IPS, application identification (recognizes apps regardless of port), user/identity awareness (ties rules to AD users), and often TLS decryption. This is what "enterprise firewall" means today.

*Design principles:* default-deny (whitelist what's allowed, drop everything else), least privilege per rule, egress filtering (most orgs obsess over ingress and leave egress wide open — that's how C2 and exfil succeed), and log everything. A firewall is only as good as its ruleset and the discipline maintaining it.

**Follow-up trap:** "Ingress vs egress — which matters more for stopping a breach?" — ingress stops the initial exploit, but egress filtering is what contains an *already-compromised* host: blocking outbound to arbitrary hosts/ports kills C2 callbacks, DNS exfil, and data theft. Mature shops enforce both; egress is the commonly neglected half.

## What is NAT, and how does it differ for IPv4 vs IPv6?

**Headline:** NAT rewrites IP addresses (and usually ports, via PAT) as packets cross a boundary — in IPv4 it exists mainly to let many private hosts share few public addresses because we ran out of IPv4; in IPv6 there's effectively unlimited address space, so NAT is discouraged and largely unnecessary, with security handled by stateful firewalling instead.

**Depth:**

Classic IPv4 NAT is really **PAT / NAT overload**: the router keeps a translation table mapping (internal IP:port) ↔ (public IP:port) and rewrites the source on the way out, then reverses it on the return. Many internal hosts multiplex onto one public IP distinguished by port. Types: static NAT (1:1 fixed), dynamic NAT (1:1 from a pool), and PAT (many:1 via ports — the common home/enterprise case).

A side effect people *mistake* for its purpose: NAT provides a crude inbound-connection barrier, because there's no translation entry for unsolicited inbound traffic, so it's dropped. But that's a byproduct of statefulness, **not** a security control — NAT is not a firewall. It breaks end-to-end connectivity, complicates protocols that embed IPs in the payload (FTP, SIP — needing ALGs), and hampers peer-to-peer (hence STUN/TURN/ICE for NAT traversal).

IPv6 has 2^128 addresses; every device can have a globally routable address, so the address-conservation reason for NAT vanishes. The IPv6 philosophy restores end-to-end reachability and puts security in a **stateful firewall** that denies unsolicited inbound — same protection, no address mangling. NAT66 exists but is frowned upon. IPv6 does use privacy extensions (RFC 4941) so hosts rotate their interface identifier rather than exposing a stable MAC-derived address.

*Security angle:* Don't let anyone tell you NAT = security. The security came from the stateful "no inbound entry" behavior; a stateful firewall gives you that explicitly and auditable. NAT also hurts security by obscuring which internal host did what (logging must correlate NAT tables to attribute activity).

**Follow-up trap:** "If NAT isn't security, why do NAT'd networks feel safer?" — because the stateful mapping table implicitly drops unsolicited inbound. Remove NAT, add a default-deny stateful firewall, and you keep the protection while regaining end-to-end and clean logging. Then: "How do you attribute activity behind NAT?" — you must log the full translation table with timestamps (source IP:port ↔ translated port), which is a real forensics burden and a CGNAT legal headache for ISPs.

## Walk me through DNS — records, transport, and resolution

**Headline:** DNS is the distributed, hierarchical directory that maps human names to records (mostly IPs); a resolver walks root → TLD → authoritative servers, caching answers by TTL, and it runs over UDP/53 for normal queries with fallback to TCP/53 for large responses and zone transfers.

{% include diagram.html id="dns" %}

**Depth:**

Resolution flow (recursive): your stub resolver asks a **recursive resolver**, which if uncached queries a **root** server (returns the TLD nameservers), then the **TLD** server (e.g., .com — returns the domain's authoritative nameservers), then the **authoritative** server for the final answer. The recursive resolver caches each step by TTL and hands you the answer. Root hints bootstrap the whole thing; there are 13 root server *identities* (A–M), massively anycast worldwide.

**Record types you must know:**
- **A** — name → IPv4 address.
- **AAAA** — name → IPv6 address.
- **CNAME** — alias → canonical name (can't coexist with other records at the same name; can't be at the zone apex).
- **MX** — mail exchanger for the domain, with priority values.
- **NS** — delegates a zone to authoritative nameservers.
- **SOA** — Start of Authority: the zone's primary NS, admin email, serial number, and refresh/retry/expire/minimum (negative-cache) timers. One per zone.
- **PTR** — reverse mapping IP → name, lives in the `in-addr.arpa` (IPv4) / `ip6.arpa` (IPv6) trees.
- Bonus: **TXT** (SPF/DKIM/DMARC, verification), **SRV** (service location), **CAA** (which CAs may issue), **DNSKEY/RRSIG/DS** (DNSSEC).

**Transport:** UDP/53 by default — one datagram, low overhead, perfect for small queries. TCP/53 is used when the response exceeds what fits (historically 512 bytes; EDNS0 raises the UDP limit) or when the response is truncated (TC bit set → retry over TCP), and always for **zone transfers (AXFR/IXFR)**. Modern encrypted variants: DoT (853/TCP), DoH (443/HTTPS), DoQ (QUIC).

**Caching:** every layer caches by TTL — browser, OS stub, recursive resolver. Negative answers (NXDOMAIN) are cached too, governed by the SOA minimum/negative TTL. Caching is what makes DNS scale, and it's also what makes DNS-based failover slow (clients honor stale TTLs).

**Reverse lookup mechanics:** to resolve 192.0.2.5 you query `5.2.0.192.in-addr.arpa` PTR (octets reversed because DNS is hierarchical most-significant-on-the-right). IPv6 reverses each nibble under `ip6.arpa`. Reverse DNS is used for mail sanity checks, logging readability, and it is *not* guaranteed to match forward DNS (FCrDNS = forward-confirmed reverse DNS checks both agree).

*Security angle:* DNS cache poisoning / Kaminsky (spoofing responses to inject bad records — mitigated by source-port randomization, query-ID randomization, and ultimately DNSSEC which cryptographically signs records). DNS is also the internet's soft underbelly for surveillance and control.

**Follow-up trap:** "Why UDP for DNS if it's unreliable?" — speed and low overhead for tiny transactions; the app layer retries, and TCP fallback handles the large/critical cases. Then: "What's a DNS sinkhole?" (next question) and "How does DNSSEC actually stop poisoning?" — it signs RRsets with a chain of trust from the root DS/DNSKEY down, so a resolver validates signatures and rejects forged records; note DNSSEC provides *integrity/authenticity*, not confidentiality.

## What is a DNS sinkhole?

**Headline:** A DNS sinkhole is a resolver deliberately configured to return a false/controlled answer (or NXDOMAIN, or a monitored IP) for specific malicious domains, so infected hosts trying to reach C2 or malware domains get redirected to a dead end or a monitoring box instead.

**Depth:**

Because every host asks DNS before connecting, DNS is a powerful chokepoint. A sinkhole answers queries for known-bad domains with an IP you control — often an internal honeypot/logger — so you can (a) prevent the malware from reaching its real C2, and (b) *detect* which internal hosts are infected by watching who queries the sinkholed name. This is how the WannaCry killswitch worked: registering and sinkholing the killswitch domain caused the malware to think it was in a sandbox and stop.

Sinkholes are deployed via RPZ (Response Policy Zones) on resolvers, threat-intel feeds of malicious domains, or by law enforcement/registrars seizing domains and pointing them at sinkhole infrastructure (e.g., taking over a botnet's C2 domain to enumerate victims).

*Security angle:* Defensive detection + containment. The flip side: attackers evade with DGA (domain generation algorithms) that produce thousands of pseudo-random domains, fast-flux, or DoH to bypass the org resolver entirely — which is exactly why security teams increasingly force internal DNS and block/inspect external DoH.

**Follow-up trap:** "How does an attacker beat your sinkhole?" — DGA (too many domains to blocklist all), DoH/DoT to an external resolver (bypasses your logging), hardcoded IPs (skip DNS entirely), or domain fronting. Counter: block outbound 53/853 except your resolvers, detect/limit DoH, and monitor for DGA-like query entropy.

## How does DNS exfiltration work, and how do you detect it?

**Headline:** DNS exfiltration smuggles data out by encoding it into DNS queries — the victim encodes stolen bytes into subdomain labels of an attacker-controlled domain, and because the recursive resolver dutifully forwards those queries to the attacker's authoritative nameserver, the data leaks even from networks that block everything except DNS.

{% include lab.html id="exfil" %}

**Depth:**

The trick exploits three facts: DNS is almost never blocked (you break the internet if you do), recursive resolvers forward queries for any domain to its authoritative server, and subdomain labels can carry arbitrary encoded data. The malware base32/hex-encodes a chunk of data and prepends it as a label: `<base32-chunk>.exfil.attacker.com`. The org resolver, not having it cached, recurses out to `attacker.com`'s nameserver — which is the attacker's server. It logs the label (the data) and can even respond with commands encoded in TXT/CNAME records, giving bidirectional C2 (iodine, dnscat2 do exactly this).

It's slow (limited by label/qname length, ~a few hundred bytes per query after encoding overhead) and noisy, but it's reliable and traverses restrictive networks and captive portals.

**Detection signals:** abnormally high query *volume* to a single domain; long, high-entropy subdomain labels (random-looking base32); unusual record types (lots of TXT/NULL); many unique subdomains under one parent (high cardinality); query rates that don't match human browsing. Statistical/ML detection on label entropy and query frequency per domain is the standard defense, plus egress control forcing all DNS through inspecting resolvers.

*Security angle:* This is a favorite for data theft and C2 precisely because it's a covert channel over an allowed protocol. Same class as ICMP tunneling and HTTPS C2 — the lesson is "allowed protocol ≠ safe protocol; inspect it."

**Follow-up trap:** "How would you exfil 1GB this way, and would you?" — you wouldn't; the bandwidth is terrible and the volume screams anomaly. It's for small secrets (keys, creds) or C2, not bulk. Then: "How do you detect it without decrypting?" — behavioral analytics on qname entropy, volume, and unique-subdomain cardinality per parent domain; you don't need payload contents.

## Explain ARP and ARP spoofing

**Headline:** ARP maps an IP address to a MAC address on a local L2 segment via a broadcast "who has this IP?" request and a unicast reply; ARP spoofing abuses the fact that ARP is stateless and unauthenticated — an attacker sends forged replies claiming the gateway's IP maps to the attacker's MAC, poisoning victims' caches so traffic flows through the attacker (classic MitM).

{% include diagram.html id="arp" %}

**Depth:**

On an Ethernet/IPv4 network, to send an IP packet to a local host you need its MAC. ARP broadcasts "Who has 192.0.2.1? Tell 192.0.2.50," and the owner replies with its MAC. Hosts cache the mapping in the ARP table for a while. The fatal flaw: ARP has **no authentication and no state** — a host will accept and cache an ARP reply it never asked for (gratuitous ARP), and will believe the most recent one.

The attacker exploits this by sending forged replies to the victim ("the gateway is at *my* MAC") and to the gateway ("the victim is at *my* MAC"). Now both send their traffic to the attacker, who forwards it on (to stay stealthy) while sniffing or modifying — a full man-in-the-middle. Tools: arpspoof (dsniff), ettercap, bettercap. From here the attacker can strip TLS (sslstrip on plaintext-initiated sessions), inject content, or just capture credentials.

*Security angle & defenses:* Dynamic ARP Inspection (DAI) on switches validates ARP against the DHCP snooping binding table and drops forgeries; static ARP entries for critical hosts; port security; and crucially, end-to-end encryption (TLS, SSH, VPN) so that even a successful L2 MitM only sees ciphertext. This is why "assume the network is hostile" and encrypt everything is the modern posture.

**Follow-up trap:** "You're MitM via ARP spoofing — the victim browses an HTTPS site. What can you actually see/do?" — you see the SNI/destination and traffic sizing/timing, but not the plaintext; you can't forge a valid cert without a trusted CA, so active interception triggers a browser warning. You could attempt sslstrip only if the initial request is HTTP and the site lacks HSTS. HSTS preload defeats that. That naturally leads into PitM + PKI.

## Explain DHCP — the DORA handshake and its modes

**Headline:** DHCP automatically assigns IP configuration to hosts via a four-step DORA exchange — Discover, Offer, Request, Acknowledge — using UDP with the server on port 67 and the client on port 68, and it supports dynamic, automatic, and manual (reservation) allocation.

{% include diagram.html id="dhcp" %}

**Depth:**

A booting client has no IP, so it broadcasts:
1. **Discover** — client broadcasts "any DHCP servers out there?" (src 0.0.0.0:68 → 255.255.255.255:67).
2. **Offer** — server(s) broadcast/unicast an offer with a candidate IP, lease time, gateway, DNS, subnet mask.
3. **Request** — client broadcasts a request for one specific offer (identifying the chosen server), so other servers know their offers were declined.
4. **Ack** — the chosen server acknowledges and commits the lease (or NAK if it can't). The client may ARP-probe the address to check for conflicts.

Ports: **server 67, client 68**, both UDP. It's broadcast-based because the client has no address yet; across subnets a **DHCP relay agent (ip helper-address)** forwards the broadcast to a central server as unicast.

**Allocation modes:**
- **Dynamic** — IPs leased from a pool for a limited time, reused when the lease expires (the common case). Clients renew at T1 (50% of lease) via unicast and rebind at T2 (~87.5%) via broadcast.
- **Automatic** — server permanently assigns a free IP from the pool (no expiry), often keyed to a client.
- **Manual / reservation (static)** — admin binds a specific IP to a specific MAC, so that host always gets the same address (used for printers, servers).

*Security angle:* Two big attacks. **Rogue DHCP server** — attacker answers Discovers first, handing out its own IP as the gateway/DNS to become MitM. **DHCP starvation** — attacker floods Discovers with spoofed MACs to exhaust the pool, causing DoS or forcing clients onto a rogue server. Defenses: **DHCP snooping** (switch trusts DHCP offers only from designated trusted ports, drops rogue-server traffic and builds the binding table that DAI and IP source guard rely on) and port security to limit MACs per port.

**Follow-up trap:** "Why is DHCP snooping the foundation for other L2 defenses?" — because it builds the authoritative IP↔MAC↔port binding table that Dynamic ARP Inspection and IP Source Guard consume to validate ARP and IP traffic. Without snooping, DAI has nothing to check against. Then: "Client at 50% lease — what happens?" → unicast RENEW to the leasing server; if silent by ~87.5% it broadcasts REBIND to any server; if the lease fully expires it must restart DORA.

## What is multiplexing in networking?

**Headline:** Multiplexing is combining multiple independent signals or conversations onto a shared medium so they can travel together and be separated at the other end — in TCP/IP the key example is transport-layer multiplexing, where **port numbers** let one host run many simultaneous connections over one IP.

**Depth:**

At the physical layer, multiplexing is TDM (time-division — take turns), FDM (frequency-division — different frequencies, like radio/DSL), and WDM (wavelength-division — different light colors on one fiber, the backbone of modern optical networks). These pack many streams onto one physical channel.

At the transport layer, the OS multiplexes connections using the **5-tuple**: (protocol, src IP, src port, dst IP, dst port). A web server listens on 443; thousands of clients connect, each distinguished by their unique src IP:port, so the kernel demultiplexes incoming segments to the right socket. Your browser opening six connections to one site is multiplexing over one interface via six ephemeral source ports. HTTP/2 adds *application-layer* multiplexing — many logical streams inside one TCP connection (fixing HTTP/1.1 head-of-line blocking at the app layer); HTTP/3 over QUIC pushes multiplexing into the transport to also fix TCP-level head-of-line blocking.

*Security angle:* Understanding the 5-tuple is core to firewalling, NAT (PAT is literally port multiplexing), connection tracking, and flow logs. Port-based demux is also why port scanning maps services and why session identification for hijacking hinges on the tuple + sequence numbers.

**Follow-up trap:** "How does the server tell two clients apart if they share the same public IP behind NAT?" — by source *port*; the NAT box assigns each internal connection a distinct translated source port, so the 5-tuple stays unique end to end.

## How does traceroute work, and what does initial TTL tell you?

**Headline:** Traceroute maps the hops to a destination by exploiting the IP TTL field — it sends packets with TTL=1, 2, 3… and each router that decrements TTL to zero returns an ICMP "Time Exceeded" from its own address, revealing the path one hop at a time; and because different OSes start with different default TTLs, the *initial* TTL is a cheap OS fingerprint.

{% include diagram.html id="traceroute" %}

{% include lab.html id="ttl" %}

**Depth:**

TTL (Time To Live) is an 8-bit IP field decremented by 1 at each router; at zero the router discards the packet and sends back **ICMP Type 11 Time Exceeded**. Traceroute weaponizes this: send a probe with TTL=1 → first router replies → that's hop 1. TTL=2 → second router replies → hop 2. Increment until the destination is reached (which replies differently — an ICMP Port Unreachable for UDP probes, or the SYN-ACK/RST for TCP, or ICMP Echo Reply for ICMP probes). It sends several probes per hop to measure latency and jitter.

Probe types differ by OS: classic Unix traceroute uses UDP to high ports; Windows `tracert` uses ICMP Echo; `tcptraceroute`/`traceroute -T` uses TCP SYN to a real port (443) to slip past firewalls that drop UDP/ICMP. `*` means no reply (router configured not to send Time Exceeded, or filtering) — not necessarily a dead hop.

**Initial-TTL OS fingerprinting:** hosts start TTL at OS-specific defaults — commonly **64** (Linux/macOS/Unix), **128** (Windows), **255** (many network devices/Cisco/Solaris). When you receive a packet, you see the *remaining* TTL; round it up to the nearest of {64,128,255} and the difference tells you both the likely source OS and roughly how many hops away it is. p0f and nmap use this (plus TCP window size, options ordering) for passive/active OS detection.

*Security angle:* Recon — attackers map network topology, find firewall/filtering boundaries (where replies stop), and fingerprint OSes to pick exploits. Defenders rate-limit or drop ICMP Time Exceeded and normalize TTLs to frustrate mapping, though that trades away legitimate diagnostics.

**Follow-up trap:** "You see a host reply with TTL 122 — what do you infer?" — nearest default above 122 is 128, so likely **Windows**, about 6 hops away (128−122). Then: "Why might traceroute show different paths on consecutive runs?" — ECMP load balancing, asymmetric routing (the return path differs from the forward path and traceroute only sees forward hops via reverse ICMP), and per-flow hashing.

## What is nmap and how would you use it?

**Headline:** nmap is the standard network scanner for host discovery, port scanning, service/version detection, OS fingerprinting, and scripted enumeration (NSE) — you use it to answer "what's alive, what ports are open, what's running on them, and what version" during recon or defensive inventory.

**Depth:**

Core scan types:
- **TCP SYN scan (-sS, "half-open"):** sends SYN, gets SYN-ACK (open) or RST (closed), then sends RST instead of completing the handshake. Fast and historically stealthier (no full connection logged by simple apps). Needs raw-socket privilege.
- **TCP connect (-sT):** full 3-way handshake via the OS; used when you lack raw-socket privileges; noisier (apps log it).
- **UDP scan (-sU):** slow and ambiguous — open UDP ports often stay silent, and "open\|filtered" is common because no response could mean open or dropped; ICMP Port Unreachable indicates closed. Essential for DNS/SNMP/DHCP.
- **Stealth/edge scans:** FIN/NULL/Xmas exploit RFC 793 behavior (closed ports RST, open ports silent) to evade some filters; ACK scan maps firewall rules (stateful vs stateless) rather than open ports.

Beyond ports: **-sV** probes for service/version banners, **-O** does OS fingerprinting (TTL, window size, TCP options), **-A** is aggressive (version + OS + traceroute + default scripts), and **NSE (--script)** runs Lua scripts for vuln checks, brute force, and enumeration. Timing templates **-T0..-T5** trade speed for stealth (T4 typical, T0 for IDS-evasion crawls). Output **-oA** for grepable/XML for pipelines.

*Security angle:* It's dual-use — attacker recon and defender asset inventory / attack-surface management. Scanning hosts you don't own/authorize is often illegal. Loud scans trip IDS; that's sometimes intentional (blue-team validation) and sometimes an OPSEC failure.

**Follow-up trap:** "Difference between a port being 'closed' and 'filtered'?" — *closed* = host reachable and actively refused (RST/ICMP), so nothing listening; *filtered* = a firewall dropped the probe silently, so you can't tell if anything listens. The distinction maps out where the firewall sits. Then: "How do you scan through a firewall that drops SYN to closed ports?" — ACK scans to infer statefulness, source-port tricks (53/443), fragmentation, timing evasion, or pivoting.

## Man-in-the-middle (PitM) intercepts and how PKI defends against them

**Headline:** A person-in-the-middle sits between two parties, relaying and possibly altering traffic while each side thinks it's talking directly to the other; PKI defeats this for TLS by binding a server's public key to its identity through a certificate signed by a trusted CA, so the client can cryptographically verify it's talking to the real server, not an interceptor.

{% include diagram.html id="pki" %}

**Depth:**

MitM positioning comes from ARP spoofing, rogue AP/evil twin, rogue DHCP (poisoned DNS/gateway), BGP/DNS hijack, or a malicious proxy. Once positioned, a passive attacker sniffs; an active one strips encryption, injects, or downgrades.

**Why PKI stops it:** TLS uses asymmetric crypto — the server has a private key and publishes a public key inside an **X.509 certificate**. A **Certificate Authority** vouches for the binding "this public key belongs to example.com" by signing the cert with the CA's private key. Your client trusts a set of **root CAs** (the root store). During the handshake the server presents its cert (and intermediates); the client validates the **chain of trust** up to a trusted root, checks the name matches (SAN), the validity dates, and revocation (CRL/OCSP). An interceptor can copy the cert but **cannot possess the matching private key**, so it can't complete the handshake as the real server. If it substitutes its own cert, the chain won't validate against a trusted root and the browser throws a warning.

This is why active TLS MitM requires either a CA-signed cert for that domain (mis-issuance, or a CA the victim trusts — e.g., a corporate MitM proxy whose root you've been forced to install) or tricking the user past a warning. Corporate TLS inspection works precisely by installing a company root CA on managed devices so the proxy can mint trusted certs on the fly.

*Hardening:* HSTS (forces HTTPS, kills sslstrip), HSTS preload, certificate pinning (app trusts only specific keys/CAs), Certificate Transparency (public logs make mis-issuance detectable), CAA records (limit which CAs may issue). Mutual TLS authenticates the client too.

**Follow-up trap:** "How does a corporate proxy legitimately MitM TLS?" — it installs its own root CA into the managed device's trust store, then dynamically generates per-site certs signed by that root; the client validates against the now-trusted corporate root, so no warning. Then: "How would you detect a MitM you didn't authorize?" — cert fingerprint/issuer mismatch, unexpected issuing CA, CT-log absence, pinning failures.

## Explain VPNs

**Headline:** A VPN creates an encrypted tunnel over an untrusted network so traffic between endpoints is confidential and integrity-protected — either connecting a remote user into a private network (remote-access) or linking two networks (site-to-site) — with the two dominant technologies being IPsec (L3) and TLS-based VPNs like OpenVPN/WireGuard.

**Depth:**

The tunnel encapsulates your packets inside encrypted packets addressed to the VPN gateway, which decrypts and forwards them into the private network. Two families:
- **IPsec** operates at L3 with two modes: **transport** (encrypts payload only, host-to-host) and **tunnel** (encrypts the whole original packet inside a new one, gateway-to-gateway — the site-to-site norm). It uses **IKE** for authenticated key exchange and **ESP** for encryption+integrity (AH provides integrity only, rarely used). Runs over UDP 500/4500 (NAT-T).
- **TLS/SSL VPNs** (OpenVPN, AnyConnect) ride over TLS, easily traversing firewalls on 443. **WireGuard** is the modern minimalist — small codebase, fixed modern crypto (Curve25519, ChaCha20-Poly1305), UDP, fast, easier to audit.

*What a VPN does and doesn't do:* it protects data in transit against local sniffers and hides your traffic *from* the local network/ISP, terminating trust at the VPN provider — who now sees your traffic. A commercial "privacy VPN" just shifts trust from your ISP to the VPN company; it is **not anonymity** (the provider can log, and the exit IP still correlates). Split tunneling sends only corporate traffic through the tunnel (performance) vs full tunnel (security/monitoring).

*Security angle:* VPN gateways are prime targets (a foothold gives network access) — patch them (many major breaches started with unpatched VPN CVEs), enforce MFA, and monitor. The endpoint trust model matters: a VPN gives an infected remote laptop a direct pipe into your network, hence zero-trust models that verify per-request rather than trusting "inside the VPN."

**Follow-up trap:** "Does a VPN make you anonymous?" — no. It encrypts the local hop and hides traffic from your ISP, but the VPN provider sees everything and can log; the destination sees the exit IP; timing/volume still correlate. Anonymity needs something like Tor. Then: "IPsec transport vs tunnel mode?" — transport protects payload host-to-host; tunnel wraps the entire packet for gateway-to-gateway, hiding internal addressing.

## How does Tor work, and how does law enforcement deanonymize users?

**Headline:** Tor anonymizes by onion-routing your traffic through three volunteer relays (guard, middle, exit) with layered encryption, so no single relay knows both who you are and where you're going; but it's vulnerable to **traffic correlation** — an adversary who can observe both ends (entry and exit) can statistically match timing and volume to link you to your destination.

{% include diagram.html id="tor" %}

**Depth:**

You build a circuit through three relays. Your client wraps the data in three layers of encryption (hence "onion"). The **guard** (entry) knows your IP but not your destination. The **middle** knows neither endpoint. The **exit** decrypts the final layer and talks to the destination in the clear (to the destination it's just the exit's IP) but doesn't know who you are. Each relay peels one layer; no single relay sees both ends. Circuits rotate periodically; guards are kept stable to resist a specific attack class. Hidden services (.onion) let both ends stay inside Tor via rendezvous points, so there's no clear-text exit.

**How anonymity breaks:**
- **End-to-end traffic correlation / confirmation:** Tor explicitly does *not* protect against a global-ish adversary who watches both the guard-side and exit-side. By correlating packet timing, sizes, and volume bursts at both ends, you can confirm a flow with high confidence — no decryption needed. This is the fundamental, documented limitation.
- **Exit-node eavesdropping:** exit traffic is plaintext unless the site uses TLS; malicious exits sniff creds or inject. (Doesn't deanonymize by itself, but harvests data.)
- **Application/OPSEC leaks:** the biggest real-world cause. Browser exploits (the FBI's NIT malware in Freedom Hosting / Playpen cases), leaking your real IP via a non-Tor app, WebRTC, DNS leaks, logging into a personal account, EXIF metadata, writing style (stylometry), or reusing a handle. Tor protects the network layer; it can't fix the human.
- **Malicious/compromised relays** and Sybil attacks (flooding the network with controlled relays to increase the odds of owning both ends of a circuit).
- **Global passive adversary + netflow:** nation-states with broad visibility can approach the correlation attack at scale.

*Security angle:* Real cases (Silk Road's Ross Ulbricht, Playpen) were cracked mostly via **OPSEC failures and server-side compromise/NITs**, not by breaking Tor's crypto. The lesson: anonymity systems fail at the edges (endpoint, human behavior), not usually in the math.

**Follow-up trap:** "If you controlled 2% of relays, could you deanonymize?" — probabilistically, over time, for some users, via correlation when you happen to own a circuit's guard and exit (or observe them); guards exist to reduce how often a given user rotates into an adversary's entry position. Then: "Does Tor over VPN help?" — it changes who sees what but doesn't defeat end-to-end correlation; it can help or hurt depending on threat model, and mostly it complicates OPSEC.

## "Why won't 7 proxies save you?" — proxies vs real anonymity

**Headline:** Chaining proxies feels like anonymity but isn't, because each proxy still *knows* the hop before and after it and typically **logs**, so anyone who can subpoena or compromise the chain can unwind it hop by hop — proxies (unlike Tor) don't layer encryption or distribute trust, so the whole chain is only as private as its most cooperative or compromised link.

**Depth:**

The "7 proxies" meme captures a real misconception. A plain proxy relays your traffic and sees your source IP and destination; it can log both. Chain seven and you've just created seven log entries that, correlated (by law enforcement with legal process, or an attacker who owns/compromises them), reconstruct the path. There's no layered encryption hiding the chain's structure from each node the way onion routing does, and many "free" proxies are honeypots run precisely to harvest traffic.

Contrast with Tor: onion encryption ensures no single relay knows both ends, relays are run by independent volunteers (distributed trust), and there's deliberately no logging by design. Even then, Tor falls to correlation and OPSEC — so a plain proxy chain, which lacks even those protections, is far weaker.

Proxies are still *useful* — for caching, content filtering, hiding your IP from a casual observer or a single website, geo-unblocking, or inserting inspection (a forward proxy for egress control, a reverse proxy/WAF in front of servers). Just don't confuse "the website doesn't see my IP" with "no one can trace me."

*Security angle:* Attribution is about *who can correlate the logs*, not how many hops you take. Anonymity requires distributed trust, no-logging by design, and traffic mixing — plus disciplined OPSEC. Adding hops that all log is theater.

**Follow-up trap:** "So how do serious actors stay hidden?" — compromised infrastructure they don't own (bulletproof hosts, other victims' boxes as relays), constantly rotated, in non-cooperative jurisdictions, combined with Tor and strict OPSEC — and they still get caught on OPSEC mistakes. Then: "Forward vs reverse proxy?" — forward proxy acts on behalf of clients (egress control, anonymization); reverse proxy acts on behalf of servers (load balancing, TLS termination, WAF, hiding origin).

## Explain BGP and BGP hijacking

**Headline:** BGP is the internet's inter-domain routing protocol — Autonomous Systems announce which IP prefixes they can reach and BGP picks paths between them — and it's built on *trust*, so **BGP hijacking** happens when an AS announces prefixes it doesn't own (or a shorter/more-specific path), and other networks believe it, redirecting traffic to the attacker for interception, blackholing, or spam.

{% include diagram.html id="bgp" %}

**Depth:**

The internet is ~tens of thousands of Autonomous Systems (each an ISP, cloud, or large org with an AS number). BGP is a **path-vector** protocol: neighbors ("peers") advertise reachable prefixes along with the AS_PATH (the list of ASes to traverse). Routers select best paths by policy (local preference, AS_PATH length, etc.), not purely shortest-distance. Crucially, classic BGP has **no built-in authentication** that an AS actually owns the prefix it announces — routing runs on trust and peering relationships.

**Hijacking mechanics:**
- **Prefix hijack:** an AS announces someone else's prefix; nearby networks route to it.
- **More-specific hijack:** announce a longer prefix (e.g., /24 inside a victim's /16) — longest-prefix match means the more specific route *wins globally*, a very effective and hard-to-contain attack.
- **AS-path manipulation / route leaks:** violate the intended propagation (e.g., a customer re-advertising a provider's routes), sometimes accidental misconfiguration (the famous "Pakistan/YouTube" and various cloud-route leak incidents).

Consequences: traffic interception/MitM (redirect, decrypt if possible, re-forward to stay stealthy — used to steal crypto by hijacking DNS/wallet traffic), denial of service (blackhole), and spam (announce dead space, spew, withdraw).

**Defenses:** **RPKI** (Resource PKI) with **ROAs (Route Origin Authorizations)** cryptographically assert which AS may originate a prefix, so peers can do Route Origin Validation and drop invalid announcements — now widely deployed. **BGPsec** (path validation) is stronger but barely deployed. Plus prefix filtering, max-prefix limits, IRR filtering, and monitoring (BGPStream, RIPE, Cloudflare Radar). Encryption at higher layers limits the damage of interception (they get ciphertext).

*Security angle:* BGP is a systemic single point of fragility for the whole internet; incidents affect millions. It's the macro version of "routing built on trust," mirroring ARP at L2 and DNS at L7 — the recurring theme that core internet protocols assumed a friendly network.

**Follow-up trap:** "Why does a more-specific announcement win even if my legitimate route is present?" — longest-prefix match: routers always prefer the most specific matching prefix regardless of AS_PATH length, so a /24 beats a /16 everywhere it propagates, which is why sub-prefix hijacks are so potent. Then: "Does RPKI stop all hijacks?" — no; ROV validates *origin* only, not the full path, so path manipulation and leaks from a valid origin can still occur (that's BGPsec's unfinished job).

## Wireshark, tcpdump, and Burp — when do you reach for each?

**Headline:** tcpdump is the lightweight CLI packet capturer for grabbing traffic on a server or piping to a file; Wireshark is the deep GUI protocol analyzer for dissecting and following that traffic across hundreds of protocols; and Burp Suite is an HTTP(S)-focused intercepting proxy for actively testing web apps — capture/analyze L2–L7 with the first two, manipulate web requests with the third.

**Depth:**

- **tcpdump** — runs anywhere, minimal footprint, ideal on a remote/headless host. Uses BPF filters (`tcp port 443 and host 10.0.0.5`) to capture selectively, writes pcap (`-w file.pcap`) you can move to Wireshark. Great for "is traffic even arriving?" triage, capturing at line rate, and long unattended captures. You must filter tightly or you drown in data.
- **Wireshark** — the analysis powerhouse. Opens pcaps, dissects protocols, reassembles TCP streams ("Follow TCP Stream"), shows the handshake, decodes TLS (given keys / SSLKEYLOGFILE), and has display filters (`http.request.method == "POST"`) distinct from capture filters. Use it to understand *what happened* — retransmits, resets, malformed packets, protocol errors. tshark is its CLI form. Note: capturing on a switched network only shows your own traffic unless you're on a SPAN port/tap or have done L2 MitM.
- **Burp Suite** — a web pentester's intercepting proxy. It sits between browser and server (you install Burp's CA to see HTTPS), letting you pause, read, and *modify* requests/responses, replay (Repeater), fuzz (Intruder), spider, and scan. It operates at L7 on HTTP specifically — you're not looking at raw packets but at requests you can tamper with to test authz, injection, IDOR, etc. (OWASP ZAP is the open-source analog.)

*Security angle:* tcpdump/Wireshark are passive observation (network forensics, IR, protocol debugging); Burp is active manipulation (offensive web testing). Capturing traffic you're not authorized to, or intercepting others' TLS, has legal/ethical limits.

**Follow-up trap:** "You captured HTTPS in Wireshark but it's all encrypted — how do you read it?" — you need the session keys: set `SSLKEYLOGFILE` so the browser logs per-session keys and point Wireshark at it, or supply the server's RSA private key *only if* a non-forward-secret cipher was used (modern ECDHE forward secrecy makes the private key useless for decryption — that's the whole point of PFS). Or terminate/inspect at a proxy like Burp.

## Walk me through HTTP and HTTPS — request/response structure, headers, status codes

**Headline:** HTTP is a stateless text-based request/response protocol at L7; a request has a method + path + version, headers, and an optional body, and a response has a status line, headers, and body — HTTPS is simply HTTP carried inside a TLS tunnel so it's encrypted, authenticated, and integrity-protected.

**Depth:**

**Request:** start line `GET /path HTTP/1.1`, then headers (key: value), a blank line, then optional body (POST/PUT). Methods: GET (retrieve, safe/idempotent), POST (submit, non-idempotent), PUT (replace, idempotent), PATCH (partial), DELETE, HEAD (headers only), OPTIONS (capabilities/CORS preflight).

**Key request headers:** `Host` (mandatory in 1.1, enables virtual hosting), `User-Agent`, `Cookie`, `Authorization`, `Content-Type`, `Content-Length`, `Referer`, `Accept*`, `Origin` (CORS/CSRF signal), `X-Forwarded-For` (client IP through proxies — spoofable).

**Response:** status line `HTTP/1.1 200 OK`, headers, blank line, body.

**Status code classes:**
- **1xx** informational (100 Continue, 101 Switching Protocols).
- **2xx** success (200 OK, 201 Created, 204 No Content).
- **3xx** redirection (301 permanent, 302 found/temporary, 304 Not Modified — caching).
- **4xx** client error (400 Bad Request, 401 Unauthorized = *not authenticated*, 403 Forbidden = *authenticated but not allowed*, 404 Not Found, 429 Too Many Requests).
- **5xx** server error (500 Internal, 502 Bad Gateway, 503 Unavailable, 504 Gateway Timeout).

**Security headers (response):** `Strict-Transport-Security` (HSTS), `Content-Security-Policy` (XSS mitigation), `X-Content-Type-Options: nosniff`, `X-Frame-Options`/CSP frame-ancestors (clickjacking), `Set-Cookie` flags (`Secure`, `HttpOnly`, `SameSite`), `Access-Control-Allow-Origin` (CORS — a permissive `*` on authenticated endpoints is a classic bug).

Statelessness is why we bolt on **cookies/sessions/tokens** for state — and that layer is where a huge share of web vulns live (session fixation, CSRF, token theft).

**Follow-up trap:** "401 vs 403?" — 401 = *who are you?* (missing/invalid credentials, authenticate and retry); 403 = *I know who you are and you still can't* (authenticated but unauthorized). Then: "How does HTTPS protect the URL path?" — the full request line including path is inside the TLS tunnel, so it's encrypted; only the destination IP and the TLS **SNI** (hostname) leak on the wire (Encrypted Client Hello aims to hide SNI too).

## Explain the TLS handshake and forward secrecy

**Headline:** The TLS handshake authenticates the server (via its certificate), negotiates a cipher suite, and establishes a shared symmetric session key over an insecure channel — modern TLS 1.3 does this in one round trip using an ephemeral Diffie-Hellman exchange (ECDHE) that provides forward secrecy, then all application data is encrypted with fast symmetric crypto (AES-GCM/ChaCha20).

{% include diagram.html id="tls" %}

**Depth:**

TLS 1.2 flow: **ClientHello** (supported ciphers, random, extensions/SNI) → **ServerHello** (chosen cipher, random) + **Certificate** (+ chain) + key-exchange params (ServerKeyExchange for ECDHE) → client validates the cert chain to a trusted root, checks name/dates/revocation → both derive the shared secret via ECDHE → **Finished** messages verify the handshake integrity → symmetric-encrypted application data. Asymmetric crypto is used only to authenticate and agree the key; the bulk data uses symmetric crypto because it's orders of magnitude faster.

**TLS 1.3** streamlined this: removed legacy/weak options (static RSA key exchange, CBC MACs, RC4, renegotiation, compression), mandated forward-secret (EC)DHE, and cut the handshake to **1-RTT** (with 0-RTT resumption, which has replay caveats).

**Forward secrecy (PFS):** because the DH keys are *ephemeral* (thrown away after the session), compromising the server's long-term private key later does **not** let an attacker decrypt previously recorded sessions — each session's key can't be reconstructed. This is why "capture now, decrypt later" is defeated by PFS, and why supplying a server private key to Wireshark can't decrypt ECDHE traffic.

*Security angle:* Cert validation is the anchor (see PKI). Cipher negotiation is a downgrade-attack surface — an active attacker may try to force weak ciphers/versions (hence removing weak options and adding downgrade-protection signaling in 1.3).

**Follow-up trap:** "Why use asymmetric crypto at all if the session is symmetric?" — to bootstrap trust and key agreement over an untrusted channel without a pre-shared secret: asymmetric authenticates the server and protects the key exchange; symmetric then does the fast bulk encryption. Then: "What does the cert actually prove?" — that a trusted CA vouches the public key belongs to that name; it proves identity/key-binding, not that the site is safe.

## Name and explain the classic TLS/SSL attacks: POODLE, BEAST, CRIME, BREACH, Heartbleed

**Headline:** These are the canonical TLS-era breaks — POODLE (SSLv3 CBC padding oracle), BEAST (TLS 1.0 CBC IV predictability), CRIME (TLS compression leaking secrets via size), BREACH (HTTP-response compression version of CRIME), and Heartbleed (an OpenSSL heartbeat buffer over-read leaking memory) — and each teaches a distinct lesson about protocol/implementation weakness.

**Depth:**

- **POODLE (2014):** exploits **SSLv3's** CBC mode, which doesn't fully specify padding, enabling a padding-oracle attack to decrypt a byte at a time. Trigger by downgrading a client to SSLv3. *Fix:* disable SSLv3 entirely; TLS_FALLBACK_SCSV to block downgrade. Lesson: kill obsolete protocol versions.
- **BEAST (2011):** attacks **TLS 1.0** CBC — the predictable IV (chained from the previous block) lets a chosen-plaintext attacker recover data (e.g., cookies). *Fix:* TLS 1.1+ (per-record random IV), or RC4 as a stopgap (later itself broken). Lesson: CBC + predictable IV is dangerous.
- **CRIME (2012):** attacks **TLS compression** — since compression size depends on content, an attacker who can inject guesses and observe compressed size can recover secrets (session cookies) via the size side channel. *Fix:* disable TLS compression. Lesson: compressing secret+attacker-controlled data together leaks.
- **BREACH (2013):** same idea but against **HTTP response** gzip compression rather than TLS — if a secret (CSRF token) and reflected attacker input share a compressed response, response size leaks the secret. *Fix:* don't compress sensitive responses, mask/randomize tokens, separate secrets from reflected input. Lesson: the CRIME class lives at the app layer too.
- **Heartbleed (2014, CVE-2014-0160):** an **OpenSSL implementation bug** in the TLS heartbeat extension — the server trusts a client-supplied length and reads *beyond* the actual payload, returning up to 64KB of adjacent process memory per request. That memory could contain private keys, session cookies, passwords. Not a protocol flaw — a missing bounds check. *Fix:* patch OpenSSL, revoke/reissue certs, rotate secrets. Lesson: a single memory-safety bug in ubiquitous crypto code is catastrophic; validate all length inputs.

*Security angle:* Grouping them: POODLE/BEAST = CBC/protocol-version weaknesses (fix by dropping old versions); CRIME/BREACH = compression side channels (fix by not compressing secrets); Heartbleed = implementation memory-safety (fix by patching + memory-safe code). A strong answer articulates these *categories*, not just names.

**Follow-up trap:** "Which of these required no crypto weakness at all?" — Heartbleed; it was a plain buffer over-read, crypto was fine. Then: "Post-Heartbleed, why rotate certs and not just patch?" — because the private key may already have been exfiltrated from memory before you patched, so the old cert must be assumed compromised, revoked, and reissued.

## TCP vs UDP — and explain congestion control

**Headline:** TCP is connection-oriented, reliable, ordered, and flow/congestion-controlled — you pay handshake and overhead for guarantees — while UDP is connectionless, unreliable, and unordered but lightweight and fast; and TCP's congestion control is the set of algorithms (slow start, congestion avoidance, fast retransmit/recovery) that dynamically throttle sending to avoid collapsing the network.

{% include diagram.html id="tcp" %}

{% include diagram.html id="reflection" %}

**Depth:**

**TCP** establishes a connection via the **3-way handshake** (SYN → SYN-ACK → ACK), numbers bytes with **sequence numbers**, acknowledges receipt, retransmits losses, reorders, and tears down with FIN/ACK (or RST to abort). It offers **flow control** (receiver's advertised window prevents overwhelming a slow receiver) and **congestion control** (prevents overwhelming the *network*). Used where correctness matters: HTTP, SSH, email, file transfer.

**UDP** just sends datagrams — no handshake, no ACKs, no ordering, no congestion control. Tiny 8-byte header. The app handles whatever reliability it needs. Used where speed/latency beats completeness or where you build your own reliability: DNS, DHCP, VoIP, video streaming, gaming, QUIC (which reimplements reliability + congestion control on top of UDP).

**Congestion control** (TCP): the network has no central throttle, so senders infer congestion from loss/delay and back off — this cooperative restraint is what keeps the internet from collapsing.
- **Slow start:** begin with a small congestion window (cwnd) and grow it *exponentially* each RTT until a threshold (ssthresh) or loss.
- **Congestion avoidance:** past ssthresh, grow *linearly* (additive increase) to probe capacity gently.
- **Loss response (AIMD):** on loss, cut sharply (multiplicative decrease) — classic Reno halves cwnd. Triple duplicate ACKs → **fast retransmit** + **fast recovery** (don't drop back to slow start); a full timeout → back to slow start (treated as severe congestion).
- Modern variants: CUBIC (default in Linux, better for high-bandwidth-delay networks), BBR (models bandwidth and RTT instead of treating loss as the only signal).

*Security angle:* UDP's connectionless nature makes it the workhorse of **amplification/reflection DDoS** (spoof the victim's source IP, send small queries to DNS/NTP/memcached, they blast large replies at the victim) because there's no handshake to prove the source. TCP's handshake is abused by **SYN floods** (half-open connections exhaust the backlog — mitigated by SYN cookies).

**Follow-up trap:** "Why is UDP the DDoS amplification favorite and TCP mostly not?" — no handshake means you can spoof the source IP freely and the server replies to the victim; amplification factor (reply size ÷ request size) can be huge for DNS/NTP/memcached. TCP's handshake requires completing SYN/SYN-ACK/ACK, which defeats naive source spoofing. Then: "What's a SYN cookie?" — the server encodes connection state into the initial sequence number instead of allocating memory on SYN, so a flood of half-open SYNs can't exhaust the backlog.

## What is ICMP and what is it used for (and abused for)?

**Headline:** ICMP is the IP control/diagnostic protocol (not for carrying app data) — it reports errors and delivers diagnostics like Echo Request/Reply (ping) and Time Exceeded (traceroute) — and it's abused for reconnaissance, covert tunneling, and DoS.

**Depth:**

ICMP rides directly on IP (protocol 1; ICMPv6 = 58). Key message types: **Echo Request/Reply (8/0)** = ping, measuring reachability and RTT; **Time Exceeded (11)** = TTL hit zero, powering traceroute; **Destination Unreachable (3)** with codes for network/host/port unreachable and **fragmentation-needed** (critical for Path MTU Discovery); **Redirect (5)**; **Source Quench** (deprecated). ICMPv6 additionally carries **Neighbor Discovery** (replacing ARP) and Router Advertisement — so blocking ICMPv6 wholesale breaks IPv6.

*Security angle:*
- **Recon:** ping sweeps map live hosts; Time Exceeded/Unreachable reveal topology and filtering.
- **ICMP tunneling / covert channel:** stuff data into Echo payloads (ping tunnels) to exfiltrate or run C2 through firewalls that allow ping — same covert-channel class as DNS exfil.
- **DoS:** Smurf (spoofed broadcast pings amplify to a victim — historic), ping flood, Ping of Death (oversized fragmented ping crashing old stacks — historic).
- **PMTUD breakage:** overzealously blocking *all* ICMP breaks Path MTU Discovery, causing mysterious hangs for large packets — so "just block ICMP" is a classic over-correction. Allow the necessary types (frag-needed, in IPv6 the ND messages), rate-limit the rest.

**Follow-up trap:** "Should you block all ICMP at the firewall?" — no. Block/limit Echo from untrusted zones if you want to reduce recon, but you must permit `Fragmentation Needed` (Type 3 Code 4) for PMTUD and, on IPv6, Neighbor Discovery — otherwise you break connectivity. It's a scalpel, not a hammer. Then: "How does ICMP enable a covert channel?" — Echo Request/Reply payloads are arbitrary bytes; encode data there and if the firewall permits ping, you have a tunnel.

## Email protocols — SMTP, IMAP, POP3 and their ports

**Headline:** SMTP *sends/relays* mail between servers and from client to server (port 25 server-to-server, 587 for authenticated submission, 465 for implicit-TLS submission), while IMAP (143, or 993 with TLS) and POP3 (110, or 995 with TLS) are *retrieval* protocols — IMAP syncs mail on the server across devices, POP3 downloads and typically deletes.

**Depth:**

- **SMTP (Simple Mail Transfer Protocol)** is push: your client submits to your provider, which relays hop-by-hop to the recipient's mail server (found via the domain's **MX** records). **Port 25** is the classic server-to-server relay port (often blocked outbound on residential ISPs to curb spam bots); **587** is the modern authenticated *submission* port (STARTTLS); **465** is submission over implicit TLS. SMTP by itself has no authentication of the *sender identity*, which is why spoofing "From" is trivial and why we added **SPF** (which IPs may send for a domain), **DKIM** (cryptographic signature on messages), and **DMARC** (policy tying SPF/DKIM to the visible From + reporting).
- **POP3 (110 / 995 TLS):** downloads messages to one device and (by default) removes them from the server — simple, offline-oriented, poor for multi-device.
- **IMAP (143 / 993 TLS):** keeps mail on the server and synchronizes state (read/flagged/folders) across all clients — the modern default.

*Security angle:* Email is a top attack vector — spoofing/phishing (mitigated by SPF/DKIM/DMARC), plaintext credential capture on the legacy non-TLS ports, and open relays (a misconfigured SMTP server that relays for anyone → spam abuse). Always enforce TLS variants (993/995/587-STARTTLS) and authentication.

**Follow-up trap:** "Why can I forge the From address so easily?" — SMTP was designed in a trusting era with no sender authentication; the envelope sender and the header From are separate and unverified by the base protocol. SPF/DKIM/DMARC bolt on verification, but they're advisory unless recipients enforce DMARC `reject`. Then: "SPF vs DKIM vs DMARC?" — SPF authorizes sending IPs (breaks on forwarding), DKIM signs content (survives forwarding), DMARC aligns them to the visible domain and sets policy + reporting.

## Explain SSH and its key exchange

**Headline:** SSH is the encrypted remote-access protocol (port 22) that gives you a secure shell, tunneling, and file transfer over an untrusted network; it establishes a session by negotiating algorithms, doing a Diffie-Hellman key exchange to derive a shared symmetric key, authenticating the *server* via its host key, and then authenticating the *user* — usually via public-key auth.

**Depth:**

Connection setup:
1. **Version/algorithm negotiation** — both sides agree on KEX, cipher, MAC, and host-key algorithms.
2. **Key exchange (KEX)** — typically ECDH/DH: both derive a shared secret without transmitting it. From it they derive symmetric session keys (and rekey periodically). The **server presents its host key**, and the client checks it against `known_hosts` — this is the TOFU (trust-on-first-use) model: the first connection you accept the fingerprint, and later mismatches scream "possible MitM" (or a legitimately rebuilt server).
3. **User authentication** — password (weak, brute-forceable) or, preferably, **public-key**: the user has a private key; the server has the corresponding public key in `authorized_keys`; the client proves possession by signing a challenge. No secret crosses the wire. Add a passphrase on the private key and an agent for usability; go further with hardware keys or SSH certificates (a CA signs short-lived user/host certs, eliminating `known_hosts`/`authorized_keys` sprawl).

Beyond shells: **port forwarding/tunneling** (local, remote, dynamic/SOCKS) to tunnel other protocols through SSH, and **SCP/SFTP** for file transfer.

*Security angle:* Server hardening — disable password auth (keys only), disable root login, change/limit exposure, use fail2ban/rate-limiting, and monitor. The host-key check is your anti-MitM anchor; blindly accepting a changed host key defeats it. Stolen/unpassphrased private keys and over-broad `authorized_keys` are common lateral-movement enablers.

**Follow-up trap:** "You SSH in and get 'REMOTE HOST IDENTIFICATION HAS CHANGED' — what does it mean and what do you do?" — the server's host key no longer matches `known_hosts`: either a legitimate rebuild/key rotation or a MitM. Verify the new fingerprint out-of-band before accepting; don't just delete the line and reconnect. Then: "Password vs key auth security?" — keys resist brute force and phishing of a reusable secret, and nothing guessable crosses the wire; but a stolen unpassphrased private key is game over, so protect keys and prefer short-lived certs.

## What is Telnet and why is it dangerous?

**Headline:** Telnet is a legacy remote-terminal protocol (port 23) that transmits everything — including your username and password — in **cleartext**, so anyone who can sniff the path captures full credentials and session content; it's been superseded by SSH and should never be used over untrusted networks.

**Depth:**

Telnet predates ubiquitous encryption; it gives an interactive terminal to a remote host with zero confidentiality or integrity. On any shared or MitM-able path (ARP spoof, hub, tap), the credentials and every keystroke are readable. It also has weak/no real authentication beyond the host's login.

It survives in niches: quick TCP port testing (`telnet host 80` to poke a service and type raw HTTP), legacy network gear, and lab environments — but for actual remote administration it's an anti-pattern. Its existence on a network is itself a finding.

*Security angle:* Finding open port 23 in a scan is a red flag — either legacy risk or a honeypot. IoT/router botnets (Mirai) spread largely by brute-forcing Telnet with default creds on exposed devices. Replace with SSH; if you must test connectivity, use `nc`/`telnet` to a port but never for credentialed sessions.

**Follow-up trap:** "When is typing `telnet host 443` still useful?" — as a crude TCP connectivity/banner check (though `openssl s_client` is right for TLS); you're using it as a raw socket, not for remote login. Then: "Why did Mirai love Telnet?" — millions of IoT devices exposed Telnet with hardcoded/default credentials, so a dictionary of defaults yielded a massive botnet.

## What are IRC and botnets, and how are they connected?

**Headline:** IRC is an old real-time text chat protocol (typically port 6667, or 6697 with TLS) organized into channels; it became infamous as the original **botnet command-and-control** channel — malware-infected hosts ("bots") would join a hidden IRC channel and take commands from the botmaster, giving centralized, real-time control of thousands of machines.

**Depth:**

IRC's model — a server hosting channels that clients join and receive broadcast messages in real time — was a perfect cheap C2: infected hosts connect out to an IRC server (outbound connections often allowed), join a channel, and parse the topic/messages as commands (DDoS, spam, download-and-execute). One botmaster types a command; every bot obeys. Cheap, simple, real-time.

The weakness of IRC C2 is its **centralization**: take down or sinkhole the server/channel and the botnet is decapitated. So attackers evolved to HTTP(S) C2 (blends with web traffic), **DGA** (bots compute rotating rendezvous domains so you can't just block one), fast-flux DNS, P2P botnets (no central server — resilient), and social-media/cloud dead-drop C2. Modern C2 hides in TLS to defeat inspection.

*Security angle:* Detection has shifted from "block IRC ports" to behavioral: beaconing patterns (regular callbacks with jitter), DGA-like DNS entropy, and anomalous outbound connections. The classic defense lesson — **egress filtering and outbound monitoring** — catches bots phoning home regardless of the C2 flavor.

**Follow-up trap:** "Why did attackers move off IRC?" — central point of failure (sinkhole the server, kill the botnet) and IRC ports are easy to block/flag; HTTPS/DGA/P2P C2 are far more resilient and stealthier. Then: "How do you detect C2 without decrypting TLS?" — beaconing periodicity, connection metadata, JA3/TLS fingerprints, destination reputation, and DNS anomaly analysis.

## FTP vs SFTP (and FTPS)

**Headline:** FTP is the legacy file-transfer protocol that sends control (port 21) and data (port 20 or negotiated) — and critically your credentials — in **cleartext**; SFTP is a completely different protocol that runs file transfer *over SSH* (port 22, fully encrypted); FTPS is old FTP wrapped in TLS. Prefer SFTP.

**Depth:**

**FTP** uses two channels: a **control connection (21)** for commands and a **data connection** for the actual file bytes. In **active mode** the server opens the data connection back to the client (port 20) — which breaks with NAT/firewalls since the client is often unreachable inbound. **Passive mode** has the server tell the client a port to connect to — friendlier to NAT, the common default. Everything, including login, is plaintext.

**SFTP (SSH File Transfer Protocol)** is *not* FTP-over-SSL; it's a distinct protocol carried inside an SSH session, so it inherits SSH's encryption, host-key server auth, and key-based user auth — single port 22, firewall-friendly, secure.

**FTPS** is literally FTP + TLS (explicit via `AUTH TLS` on 21, or implicit on 990). It encrypts but keeps FTP's awkward dual-channel/NAT complexity and cert management.

*Security angle:* Plain FTP leaks credentials and data and enables bounce attacks (FTP_bounce via the PORT command to port-scan third parties) — flag any plaintext FTP. Use SFTP for administrative/automated transfers; it's simpler to firewall and secure.

**Follow-up trap:** "Active vs passive FTP and why does NAT matter?" — active: server connects *back* to client for data (fails when the client is behind NAT/firewall with no inbound); passive: client initiates the data connection to a server-provided port (works through NAT). Then: "Is SFTP just FTP with TLS?" — no; that's FTPS. SFTP is an entirely separate protocol running over SSH.

## What is RPC?

**Headline:** RPC (Remote Procedure Call) is a paradigm that lets a program invoke a function on a remote machine as if it were local — the mechanics of marshalling arguments, sending them over the network, executing remotely, and returning results are hidden behind a normal-looking function call; examples span ONC/Sun RPC, Microsoft RPC (DCE/RPC), gRPC, and JSON-RPC.

**Depth:**

The client calls a **stub** that marshals (serializes) the arguments, ships them to the server, where a skeleton unmarshals, runs the real procedure, and returns the serialized result. This abstraction underlies distributed systems — NFS, Windows domain operations (SMB/DCOM/MSRPC), and modern microservices (**gRPC** over HTTP/2 with protobuf). Sun RPC uses a **portmapper/rpcbind (port 111)** so clients discover which dynamic port a service listens on.

*Security angle:* RPC is a historically rich attack surface. Windows MSRPC endpoints have hosted numerous critical vulns (the class behind worms like Blaster/MS-RPC DCOM, and more recently PrintNightmare, ZeroLogon abusing Netlogon RPC). rpcbind/portmapper is used for reflection DDoS and service enumeration. The core risks: exposed RPC endpoints, weak/no authentication on the procedures, and deserialization of untrusted arguments (RCE). Lock RPC to internal networks, authenticate, patch aggressively, and don't expose portmapper to the internet.

**Follow-up trap:** "Why is RPC dangerous from a security standpoint?" — it exposes *code execution* endpoints over the network; if auth is weak or a parser/deserializer is buggy, an attacker gets remote code execution — many wormable Windows CVEs are RPC-based. Then: "What does rpcbind/portmapper do and why block it?" — maps RPC program numbers to dynamic ports (port 111); exposed, it enables service enumeration and UDP amplification DDoS.

## Well-known, registered, and dynamic port ranges

**Headline:** Ports are 16-bit (0–65535) and split into three IANA ranges — **well-known 0–1023** (standard services, historically needing root/privilege to bind), **registered 1024–49151** (assigned to specific applications), and **dynamic/ephemeral 49152–65535** (short-lived client source ports) — and knowing the map is core to firewalling and scanning.

**Depth:**

- **Well-known (0–1023):** the canonical services — 22 SSH, 25/587/465 SMTP, 53 DNS, 80 HTTP, 110/995 POP3, 143/993 IMAP, 443 HTTPS, 20/21 FTP, 23 Telnet, 67/68 DHCP, 123 NTP, 161/162 SNMP, 389/636 LDAP. On Unix, binding these historically requires root/CAP_NET_BIND_SERVICE — a mild security property (only privileged processes claim standard service ports).
- **Registered (1024–49151):** vendor/app-assigned — 3306 MySQL, 5432 Postgres, 3389 RDP, 8080 HTTP-alt, 6667 IRC, 1433 MSSQL, 6379 Redis.
- **Dynamic/ephemeral (49152–65535):** the OS hands these out as *source* ports for outbound connections; the exact range varies by OS (Linux often 32768–60999). These make the 5-tuple unique for multiplexing and NAT.

*Security angle:* A service running on a non-standard port is an evasion/OPSEC tactic (and a detection challenge — port ≠ protocol, so NGFWs do app-ID). Port scanning maps which of these are open; the ephemeral range is where client-side and reverse-shell connections often live.

**Follow-up trap:** "Does a service *have* to run on its well-known port?" — no; ports are conventions. SSH can run on 2222, C2 can hide HTTP on 443 or masquerade on random ports — which is exactly why modern firewalls do application identification rather than trusting the port number. Then: "Why does binding <1024 need privilege on Unix?" — a legacy trust control so unprivileged users can't impersonate standard services on a multi-user host.

## The UDP header — what fields does it have?

**Headline:** The UDP header is tiny and fixed at 8 bytes with just four 16-bit fields — **Source Port, Destination Port, Length, and Checksum** — reflecting its minimalist, connectionless design with no sequencing, acknowledgment, or flow control.

**Depth:**

- **Source Port (16 bits):** sender's port, optional in UDP (can be 0 if no reply expected) — used for demultiplexing replies.
- **Destination Port (16 bits):** identifies the receiving service.
- **Length (16 bits):** length of header + data in bytes (minimum 8 = header only).
- **Checksum (16 bits):** covers header, data, and a pseudo-header (src/dst IP, protocol, length) for basic corruption detection; optional in IPv4 (0 = unused) but **mandatory in IPv6**.

Contrast with TCP's 20-byte (minimum) header carrying sequence/ack numbers, flags (SYN/ACK/FIN/RST/PSH/URG), window size, and options — all the machinery for reliability and congestion control that UDP deliberately omits. That 8-vs-20+ byte difference and the absence of connection state is *why* UDP is lean and fast.

*Security angle:* No connection state + spoofable source port/IP is the root of UDP reflection/amplification DDoS. The tiny header and lack of handshake mean less overhead but zero built-in protection — everything (reliability, auth, ordering) is the application's job (see QUIC building it all back on top).

**Follow-up trap:** "Is the UDP checksum required?" — optional in IPv4 (may be 0 to skip), but **mandatory in IPv6** because IPv6 dropped the network-layer header checksum, so the transport must catch corruption. Then: "Why no sequence numbers?" — UDP is fire-and-forget by design; if you need ordering/reliability you either use TCP or build it in the app (as QUIC does over UDP).

## What is a root store (trust store)?

**Headline:** A root store is the curated set of trusted root CA certificates baked into an operating system or browser; it's the anchor of the entire PKI trust model — a TLS certificate is trusted only if its chain validates up to a root already in your store, so whoever controls the root store controls what your machine trusts.

**Depth:**

When validating a server cert, the client builds a **chain**: server cert → one or more intermediate CA certs → a **root CA** that must be present in the local trust store. Roots are self-signed and distributed with the OS/browser (Microsoft, Apple, Mozilla/NSS, Google each maintain programs with strict audit/inclusion requirements). Intermediates are used day-to-day so the ultra-sensitive root private key can stay offline.

*Security angle:* The root store is a massive trust concentration and attack target.
- **Rogue/added roots:** malware or a corporate MDM that installs an extra root can silently MitM *all* your TLS (this is exactly how enterprise TLS inspection works — and how the Superfish adware compromised users by shipping a root with a shared private key).
- **CA compromise/mis-issuance:** a trusted CA issuing a fraudulent cert (DigiNotar 2011 — used to MitM Gmail in Iran, leading to DigiNotar's removal from stores and bankruptcy) means anyone trusting that CA is exposed. Countermeasures: **Certificate Transparency** (public append-only logs make mis-issuance detectable), **CAA** records (domain says which CAs may issue), pinning, and browser vendors distrusting misbehaving CAs.
- Because *any* root in your store can vouch for *any* domain, the security of TLS is only as strong as the *weakest* trusted CA — the "weakest link" problem of PKI.

**Follow-up trap:** "If I add one malicious root CA to your machine, what can I do?" — silently MitM every TLS connection, because certs I mint chain to a now-trusted root and pass validation with no browser warning; it's total TLS interception (the corporate-proxy and Superfish scenario). Then: "How is CA mis-issuance detected today?" — Certificate Transparency logs (browsers require SCTs), monitored by domain owners for unexpected certs, plus CAA to constrain issuance.

## Explain a CAM table overflow (MAC flooding)

**Headline:** A CAM table overflow (MAC flooding) attacks a switch by flooding it with frames from thousands of bogus source MAC addresses until its **CAM/MAC table** (finite memory mapping MAC → port) fills up; once full, the switch can't learn legitimate mappings and **fails open**, flooding frames out all ports like a hub — so the attacker can now sniff traffic that isn't theirs.

{% include diagram.html id="cam" %}

**Depth:**

A switch normally forwards a frame only out the port where it learned the destination MAC lives (from the CAM table it builds by observing source MACs). That table is a fixed-size hardware structure. An attacker (tool: `macof`) blasts frames with random spoofed source MACs, rapidly exhausting the table. With no room to store real mappings — and unable to look up the destination — the switch defaults to **flooding unknown-destination frames to every port** on the VLAN. The attacker's port now receives everyone's traffic and can passively capture credentials, sessions, and data. It effectively downgrades a switched segment to a shared/hub-like one.

*Security angle & defenses:* **Port security** is the primary control — limit the number of MAC addresses learned per port and take action (shutdown/restrict/protect) when exceeded, which stops the flood at its source port. Combine with **DHCP snooping** + **Dynamic ARP Inspection** for a hardened L2, 802.1X for port authentication, and disabling unused ports. This is one of a family of L2 attacks (with ARP spoofing, VLAN hopping, STP attacks) that all exploit switches trusting the local segment.

**Follow-up trap:** "Why does filling the CAM table cause sniffing rather than a total outage?" — the switch's fail-open behavior floods unknown-destination unicast to all ports (to preserve connectivity), which is precisely what lets the attacker see others' traffic; it degrades to hub behavior rather than dropping everything. Then: "One config that stops it?" — port security capping MACs per port (e.g., `switchport port-security maximum N` with violation shutdown), so an attacker can't register thousands of MACs on their port.
