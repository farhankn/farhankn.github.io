---
title: "Quick review"
lead: "The short version of every topic, for the night before."
order: 9
level: 3
quick: true
---

## How to answer

**The structure of a good answer.** Interviewers are evaluating a *thought process*, not a
lookup table. So every answer below follows the same shape you should reproduce live:

1. **Repeat/clarify** the question ("Just to check — you want me to explain how TLS
   establishes a secure channel, end to end?").
2. **State assumptions** ("I'll assume TLS 1.3 unless you want 1.2 specifically, since
   the handshake differs").
3. **Give the one-sentence answer first** (the "headline"), then expand.
4. **Go from low level upward**, and offer to go deeper ("I can drill into the key
   schedule if useful").
5. **Name the trade-off.** Senior signal = you always know what you gave up.

If you don't know something: *"I don't know that exactly, but if I had to derive it..."*
and then reason from primitives. That scores far higher than silence.

## Networking

### Walk me through what happens when you type a URL and press enter.

**Headline:** "It's a chain of resolution → connection → encryption → request → render,
and each layer is a place I'd look for both bugs and attacks."

{% include diagram.html id="url" %}

**Depth (the full chain):**

1. **DNS resolution.** The browser checks its own cache, then the OS cache, then asks a
   resolver (usually over UDP/53). The resolver walks the hierarchy: root → TLD (`.com`)
   → authoritative nameserver, following `NS` records, finally getting an `A`/`AAAA`
   record. *Security angle:* this is unauthenticated by default — hence cache poisoning,
   and why DNSSEC (signs records) and DoH/DoT (encrypts the query) exist. DNS is also a
   classic **exfiltration channel** because queries often aren't logged like HTTP is.
2. **TCP handshake.** SYN → SYN/ACK → ACK establishes a reliable, ordered byte stream.
   *Angle:* half-open connections (SYN with no final ACK) are how SYN-flood DoS and
   stealth port scans work.
3. **TLS handshake.** Negotiate cipher suite, authenticate the server via its
   certificate chain (up to a trusted root store), and agree a symmetric key. (Full
   detail in the crypto section.)
4. **HTTP request.** Method + path + version, then headers (Host, Cookie, Accept-*,
   User-Agent...). *Angle:* the `Host` header enables virtual hosting and is a common
   SSRF/routing bug source.
5. **Response + render.** Status code, headers (`Content-Type`, `Set-Cookie`,
   `Strict-Transport-Security`, `Content-Security-Policy`), body. The browser parses
   HTML, runs JS in a sandbox governed by the **same-origin policy**.

**Follow-up trap:** "Where would you insert yourself as an attacker?" — Answer per layer:
DNS spoofing, ARP spoofing on the LAN, a rogue CA / stripped TLS (sslstrip), a malicious
proxy, or a compromised CDN. This shows you map *architecture → attack surface*.

### Explain the OSI model and why it matters operationally.

**Headline:** "It's a mental scaffold that lets me localize a problem to a layer — most
debugging and most attacks are 'which layer is lying to me?'"

- **L1 Physical** — bits on a medium. (Cut cable, TEMPEST emanations.)
- **L2 Data link** — frames, MAC addresses, switching. (ARP spoofing, CAM table
  overflow to force a switch into hub mode and sniff everything.)
- **L3 Network** — IP, routing. (IP spoofing, BGP hijacking.)
- **L4 Transport** — TCP/UDP, ports. (SYN floods, port scanning.)
- **L5–6 Session/Presentation** — often folded into the app; TLS conceptually sits here.
- **L7 Application** — HTTP, DNS, SMTP. (Most modern attacks: XSS, SQLi, etc.)

**Why senior engineers like it:** when an incident comes in, you can ask "is this an L3
routing problem, an L4 exhaustion problem, or an L7 logic bug?" and cut the search space.

### TCP vs UDP — when and why?

**Headline:** "TCP trades latency for reliability; UDP trades reliability for latency.
Pick based on whether a lost packet is worth retransmitting."

- **TCP:** connection-oriented, ordered, retransmits, and **backs off** when it detects
  loss (congestion control). Great for web, file transfer, SSH. The back-off matters:
  one heavy TCP stream can throttle itself while UDP streaming on the same link keeps
  hogging bandwidth.
- **UDP:** fire-and-forget. No ordering, no retransmit. Perfect for VoIP, live video,
  DNS, and traceroute — a slightly lost frame is better than a late one.

**Follow-up:** "How does traceroute use this?" — It sends packets with increasing TTL
(hop limit); each router that decrements TTL to 0 replies with ICMP Time Exceeded,
revealing the path. Initial TTL is 64 on *nix, 128 on Windows — a nice passive OS
fingerprinting trick.

### How does ARP work and why is it dangerous?

**Headline:** "ARP maps an IP to a MAC on the local segment, and it's trust-by-default —
any host can claim to be any IP."

A host broadcasts "who has 10.0.0.1?" and caches the reply. There's no authentication, so
an attacker can **gratuitously** reply "10.0.0.1 is me," poisoning caches and becoming a
person-in-the-middle for the gateway. Defenses: dynamic ARP inspection, static entries
for critical hosts, and detecting duplicate/rapidly-changing MAC↔IP bindings.

### Why "seven proxies won't help you."

**Headline:** "Proxies move the observation point; they don't remove the observability.
Correlation, timing, and endpoint compromise defeat naive chaining."

Even chained proxies leak via traffic timing/volume correlation, a single logging hop,
DNS leaks outside the tunnel, or compromise of an endpoint. This is exactly why Tor uses
layered encryption with *no single node* knowing both source and destination — and even
Tor falls to global passive adversaries doing traffic correlation.

## Web Application Security

### Explain the Same-Origin Policy and CORS.

**Headline:** "SOP is the browser's foundational isolation boundary: script from origin A
can't read responses from origin B. CORS is the *controlled* relaxation of that."

**Depth:** An "origin" = scheme + host + port. Under SOP, JS on `evil.com` can *send* a
request to `bank.com` but can't *read* the response, which is what stops a malicious page
from silently reading your bank balance. CORS lets `bank.com` opt in: the browser sends a
**preflight** `OPTIONS` request asking "is `evil.com` allowed, and can it send
credentials?" The server answers with `Access-Control-Allow-Origin` /
`-Allow-Credentials`. **Classic bug:** reflecting the `Origin` header back with
`Allow-Credentials: true` — that's effectively "allow everyone with cookies," a full
account-read vuln.

### CSRF vs XSS — contrast them precisely.

This is the interview's favourite "do you actually understand the boundary?" question.

- **XSS = the attacker runs script in *your* origin.** It breaks SOP from the inside.
  Because the script runs as the origin, it can read the DOM, steal `document.cookie` (if
  not `HttpOnly`), and act as the user. Types: **reflected** (payload in the request,
  echoed back), **stored/persistent** (payload saved server-side, hits every viewer —
  worst), and **DOM-based** (the sink is client-side JS, server never sees it).
- **CSRF = the attacker makes *your browser* send a request** using your ambient cookies,
  *without* being able to read the response. It abuses the fact that browsers attach
  cookies automatically.

**The key contrast line to say:** "XSS is a *confidentiality + integrity* break because
the attacker executes as me; CSRF is purely an *integrity* break — they can make me *do*
things but can't *see* the results."

**Defenses:** XSS → context-aware output encoding + `Content-Security-Policy` + `HttpOnly`
cookies. CSRF → anti-CSRF tokens (unpredictable, per-session) and `SameSite` cookies,
which stop the cookie being attached on cross-site requests in the first place.

### Explain SQL injection, including blind SQLi.

**Headline:** "SQLi is a *confusion of code and data* — user input crosses into the query
plan. The fix is to never let it cross: parameterized queries."

**Depth:**
- **Classic:** `... WHERE user='$x'` with `x = ' OR '1'='1` returns all rows.
- **Union-based:** `UNION SELECT` to pull data from other tables into the visible output.
- **Blind — boolean:** no data returned, but the *page differs* on true/false, so you ask
  yes/no questions one bit at a time (`AND SUBSTRING(password,1,1)='a'`).
- **Blind — time-based:** even the page doesn't differ, so you make the DB *sleep* on
  true (`IF(condition, SLEEP(5), 0)`) and measure latency.

**Why parameterization beats sanitization:** sanitization is a denylist you'll eventually
get wrong; parameterized queries send the query *structure* and the *data* on separate
channels, so input can never be reinterpreted as SQL. Add least-privilege DB accounts as
defense in depth.

### What is SSRF and why is it so dangerous in cloud?

**Headline:** "SSRF tricks the *server* into making requests on the attacker's behalf —
and in cloud, the server can reach things the attacker never could."

The nightmare case: a server-side "fetch this URL" feature is pointed at the cloud
**metadata endpoint** (`169.254.169.254`), which historically handed out IAM credentials.
That's how SSRF becomes full cloud account compromise (the Capital One pattern). Defenses:
block link-local/internal ranges, require IMDSv2 (session-token metadata), and enforce an
egress allowlist.

### Directory traversal / LFI / RFI.

**Headline:** "All three are 'the app trusts a path/filename it shouldn't.'"

- **Directory traversal:** `../../etc/passwd` escapes the intended directory.
- **Local File Inclusion:** the app *includes/executes* a local file chosen by input.
- **Remote File Inclusion:** it includes a *remote* URL — rarer now because remote-include
  is disabled by default in modern stacks.

Fix: canonicalize the resolved path and verify it stays within an allowed base directory;
never pass user input to include/exec.

## Cryptography

### Encryption vs Encoding vs Hashing vs Obfuscation vs Signing.

This is *the* crypto screening question. Nail the "purpose" of each in one word:

| Primitive | Purpose | Reversible? | Key? |
|---|---|---|---|
| **Encryption** | Secrecy | Yes, with key | Yes |
| **Encoding** | Compatibility | Yes, trivially | No |
| **Hashing** | Integrity | No (one-way) | No |
| **Obfuscation** | Hindrance | Yes, with effort | No |
| **Signing** | Authenticity | Verify only | Yes (private/public) |

**The line that scores:** "The most common real-world mistake is treating encoding
(Base64) as if it provides security. It provides *zero* confidentiality — it's a
representation change, not a secret."

### Symmetric vs asymmetric — and why do we use both?

**Headline:** "Asymmetric solves *key distribution* but is slow; symmetric is fast but
needs a shared secret. So we use asymmetric to *bootstrap* a symmetric key, then switch."

- **Symmetric (AES, ChaCha20):** one shared key, fast, great for bulk data.
- **Asymmetric (RSA, ECC):** public/private keypair. Encrypt-to-public / decrypt-with-
  private for secrecy; sign-with-private / verify-with-public for authenticity. Slow, so
  never used for bulk.
- **The hybrid:** TLS uses (EC)DHE to agree a symmetric key, then AES-GCM for the actual
  traffic. Best of both.

### Walk me through the TLS handshake.

**Headline (TLS 1.3):** "Client and server agree a cipher suite, do an ephemeral
Diffie-Hellman key exchange, the server proves its identity with a certificate, and both
derive the same symmetric keys — all in one round trip."

**Depth:**
1. **ClientHello:** supported cipher suites + a DH key share.
2. **ServerHello:** chosen suite, its DH key share, its **certificate**, and a signature
   over the handshake (proving it owns the private key for that cert).
3. Both sides now have the shared DH secret → run it through a **key schedule** (HKDF) to
   derive traffic keys.
4. Client verifies the cert chains to a trusted **root store** and isn't revoked/expired.
5. Encrypted application data flows under AES-GCM (or ChaCha20-Poly1305).

**The crucial concept — Forward Secrecy:** because the DH keys are **ephemeral** (thrown
away per session), stealing the server's long-term private key *later* does **not** let
you decrypt *past* captured traffic. That's the whole point of (EC)DHE over old RSA key
transport.

**Follow-up traps:** POODLE/BEAST (CBC/padding issues in old TLS), Heartbleed (a *memory
disclosure* bug in OpenSSL, **not** a crypto weakness — great to point out the
distinction), CRIME/BREACH (compression + secrets = leakage).

### Why can't you just hash passwords with SHA-256?

**Headline:** "Fast hashes are the problem — attackers want speed too. Password hashing
must be *deliberately slow* and *salted*."

- **Salt** (unique per user) defeats precomputed rainbow tables and stops identical
  passwords from having identical hashes.
- **Slow / memory-hard** functions (bcrypt, scrypt, Argon2) make each guess expensive, so
  offline brute force becomes infeasible.
- **Pepper** (a secret not stored with the hash) adds defense in depth.

### MAC vs HMAC vs signature — who can verify?

- **MAC/HMAC:** symmetric — anyone who can *verify* can also *forge*, because it's the
  same key. Good for integrity between two parties who already share a secret.
- **Signature:** asymmetric — only the private-key holder can *create*, but *anyone* can
  *verify* with the public key. This gives **non-repudiation**, which a MAC cannot.

## Authentication & Identity

### Authentication vs Authorization vs Identity.

**Headline:** "AuthN = who are you. AuthZ = what may you do. Identity = the durable thing
those claims attach to."

The classic one-liner: *"Authentication is showing your passport; authorization is the
visa stamp that says which countries you may enter."*

### Cookies vs Sessions vs Tokens.

- **Session:** state lives **server-side**; the cookie just holds an opaque session ID.
  Revocation is easy (delete server-side).
- **Token (JWT):** state lives **client-side**, signed by the server so it can't be
  tampered with. Scales statelessly, but **revocation is hard** — the token is valid
  until it expires. That trade-off (scalability vs revocability) is the answer they want.
- **Bearer tokens & auth cookies share a weakness:** possession = access. Steal it and
  you *are* the user — which is why `HttpOnly`, `Secure`, `SameSite`, and short lifetimes
  matter.

### Explain Kerberos, and what pass-the-hash / golden ticket mean.

**Headline:** "Kerberos is ticket-based SSO: you authenticate once to a trusted third
party (the KDC) and get tickets to present to services, so your password never traverses
the network repeatedly."

**Depth:** The client gets a **TGT** (Ticket Granting Ticket) from the KDC, then exchanges
it for **service tickets**. Attacks:
- **Pass-the-hash:** NTLM lets you authenticate with the *hash* of a password, so you
  never need to crack it — stealing the hash is enough.
- **Golden ticket:** compromise the `krbtgt` account's key and you can **forge TGTs for
  anyone, indefinitely** — total domain compromise.
- **Silver ticket:** forge a service ticket for one specific service.
- **Mimikatz** is the canonical tool that pulls these secrets from LSASS memory.

### Why is MFA / FIDO (U2F) so effective against phishing?

**Headline:** "Hardware FIDO keys are phishing-resistant because the cryptographic
challenge is *bound to the origin* — a fake domain literally cannot produce a valid
response."

Unlike a TOTP code (which a user can be tricked into typing into a phishing page), a
Yubikey signs a challenge tied to the real domain. The attacker's `bank-login.evil.com`
gets a signature scoped to `evil.com`, useless against the real bank. **Biometrics
contrast:** convenient, but you *can't rotate a fingerprint* after a breach — so treat
biometrics as a username-ish factor, not a rotatable secret.

### Service accounts vs user accounts — why do attackers love service accounts?

**Headline:** "Service accounts are non-interactive, often over-privileged, rarely
rotated, and nobody notices when they log in at 3am — perfect for lateral movement."

In cloud especially, a compromised service account (or an exported key, or **impersonation
via ActAs/JWT**) lets an attacker pivot and escalate. The mitigations: least privilege,
short-lived credentials over static keys, and alerting on anomalous service-account use.

## OS, Infrastructure & Cloud

### MAC vs DAC access control.

- **DAC (Discretionary):** the *owner* decides permissions (classic Unix `rwx`). Flexible,
  but a compromised user process inherits the user's power.
- **MAC (Mandatory):** a *system policy* enforces access regardless of owner intent
  (SELinux, AppArmor). Even root is constrained. This contains a compromised process:
  a web server exploited via RCE still can't read `/etc/shadow` if policy forbids it.

### How do containers isolate, and how do they differ from VMs?

**Headline:** "VMs virtualize *hardware* under a hypervisor; containers virtualize the
*OS* — they share the host kernel. So containers are lighter but have a *weaker* security
boundary."

**Depth:** Containers are just Linux processes fenced by **namespaces** (isolate what the
process can *see* — PIDs, mounts, network) and **cgroups** (limit what it can *use* — CPU,
memory). Because they share the kernel, a **kernel exploit = container escape**. VMs put a
hypervisor between guest and hardware, a stronger boundary (but "hyperjacking" the
hypervisor is the corresponding catastrophic escape).

### What is BeyondCorp / zero trust?

**Headline:** "Trust the *authenticated, verified device and user*, not the *network
location*. There's no magic safe 'inside.'"

The old model: firewall perimeter, and once you're inside the LAN you're trusted.
BeyondCorp flips it: every request is authenticated and authorized based on device state
and user identity, so being 'on the corp network' grants nothing. This is what makes VPN-
less, work-from-anywhere secure — and it kills the flat-network lateral-movement game.

### Explain Spectre/Meltdown at a high level.

**Headline:** "They're **side-channel** attacks: the CPU's *speculative execution* leaves
traces in the cache that leak data across trust boundaries, even though the speculated
instructions were 'never supposed to run.'"

The CPU guesses ahead to stay fast; when it guesses wrong it rolls back the *architectural*
state — but the *microarchitectural* state (cache timing) still changed, and you can
measure it to exfiltrate memory you shouldn't read. The lesson to voice: "performance
optimizations can silently become security boundaries."

## Exploits & Mitigations

### Explain a buffer overflow and the modern mitigations against it.

**Headline:** "You write past a buffer's bounds into adjacent memory — classically
overwriting a saved return address to redirect execution to your shellcode."

**The mitigation arms race (say them as a *layered* story):**
1. **Non-executable stack / DEP (NX):** mark data pages non-executable, so injected
   shellcode on the stack won't run. → Attackers respond with **ROP** (Return-Oriented
   Programming): chain existing executable code fragments ("gadgets") instead of injecting
   new code.
2. **ASLR:** randomize memory layout so the attacker doesn't know *where* the gadgets/
   libraries are. → Attackers respond with info-leaks to defeat randomization.
3. **Stack canaries:** a random value before the return address; if it's clobbered on
   return, abort. → Attackers try to leak or avoid the canary.
4. **Compiler/CFI:** control-flow integrity restricts where execution can jump.

The senior signal is telling it as **attack ↔ defense co-evolution**, not a flat list.

### Bind shell vs reverse shell — why do attackers prefer reverse?

- **Bind shell:** victim opens a port and listens; attacker connects *in*. Problem:
  inbound connections are what firewalls block best.
- **Reverse shell:** victim connects *out* to the attacker's C2. Egress is usually far
  more permissive than ingress, so reverse shells sail through. That asymmetry —
  "outbound is trusted, inbound is filtered" — is the whole reason.

### The three attack surfaces — social, physical, network.

**Headline:** "Humans, hardware, and wires. The cheapest and most reliable is almost
always the human."

- **Social:** phishing, spear phishing, watering holes, baiting (dropped USBs),
  tailgating. Exploits cognitive bias, not code.
- **Physical:** boot from USB, pull the disk (is it encrypted? TPM-bound?), keyloggers,
  RF/TEMPEST emanations.
- **Network:** scan (nmap), find CVEs on exposed services, intercept unencrypted traffic.

## Malware & Reversing

### Static vs dynamic analysis.

- **Static:** examine without running — strings, disassembly (Ghidra/IDA), signatures.
  Safe and complete-ish, but **packing/obfuscation** blinds it.
- **Dynamic:** run it in a sandbox and watch behavior — network, files, registry. Sees
  through packing (the code must unpack to run), but malware **detects sandboxes** and
  stays dormant (anti-sandbox: check for VM artifacts, sleep out the analysis window,
  require user interaction).

The mature answer: "You need both — static to triage at scale, dynamic to confirm
behavior, and you assume the malware is actively fighting each one."

### How does malware achieve resilient command-and-control?

**Headline:** "It assumes its C2 domains/IPs will be taken down, so it builds in
*redundancy and unpredictability*."

- **Domain-flux (DGA):** algorithmically generate hundreds of candidate domains per day;
  the operator only registers one. Defenders must reverse the algorithm to pre-register/
  sinkhole.
- **Fast-flux:** rapidly rotate the IPs behind a domain through a botnet of proxies.
- **Covert channels:** hide C2 in DNS queries, HTTPS, or even steganography in images.
- **Process hollowing:** spawn a legit process, gut it, and run malicious code under its
  trusted name to evade detection.

## Detection

### Signature-based vs anomaly/behaviour-based detection.

**Headline:** "Signatures catch the *known* with high precision; behavioural catches the
*unknown* with high recall but more noise. You run both."

- **Signature (Snort, YARA, AV):** match known-bad patterns — a malware hash, a C2 domain,
  an exploit byte-sequence. Precise, low false positives, but **zero-day blind**.
- **Anomaly/behavioural:** model 'normal' (login hours, data volumes, process trees) and
  flag deviation. Catches novel attacks, but generates false positives and needs tuning —
  which leads straight to **analyst fatigue**, the real operational failure mode.

**Host signatures** = registry changes, files created, malware strings in binaries.
**Network signatures** = DNS lookups to known C2, exploit patterns on the wire.

### Design a detection for data exfiltration.

Walk it as a layered approach (and *state assumptions*: "assume we collect DNS, netflow,
and proxy logs for 90 days"):
1. **Volume:** unusual outbound byte counts, especially to new/rare destinations.
2. **DNS:** long/high-entropy subdomains → DNS tunnelling; high query rates to one domain.
3. **Timing:** beaconing — regular, periodic callbacks (jittered but statistically
   detectable) vs. bursty human traffic.
4. **Destination reputation:** cloud storage, paste sites, code repos as egress targets.
5. **Correlation:** tie the egress back to a host + user + preceding suspicious activity.

Then name the attacker counter-play: **slow-and-low** exfil to stay under thresholds, and
deliberately noisy decoy attacks to bury the real one.

### What's a honeypot / canary token good for?

**Headline:** "A near-zero-false-positive tripwire. Nobody has a legitimate reason to
touch it, so *any* interaction is signal."

A fake internal service, a decoy 'passwords.xlsx', or a canary token (a unique URL/AWS key
that alerts when used) turns an attacker's own reconnaissance against them. It's the rare
detection with essentially no noise.

## Digital Forensics

### What's the order of volatility, and why does it drive your process?

**Headline:** "Collect most-volatile first, because the act of investigating destroys
evidence. Memory before disk before archives."

Rough order: CPU registers/cache → RAM (running processes, network connections,
**encryption keys**, injected code) → disk → logs/backups. **Memory is the crown jewel**
because it holds things that never touch disk — decrypted data, fileless malware, keys.
This is why you image RAM *before* pulling the plug.

### What is chain of custody and why obsess over it?

**Headline:** "It's the documented, unbroken record of who handled evidence, when, and
how — because forensics that can't be trusted is forensics that's useless (in court *and*
in a serious incident)."

Hash evidence at acquisition, work on copies never originals, log every handover. If you
can't prove the evidence wasn't tampered with, it doesn't matter what it shows.

### Name some anti-forensics techniques.

**Timestomping** (falsify file MAC times), log wiping, packing/encryption, living-off-the-
land (use built-in tools so nothing new is dropped), and fileless/in-memory-only malware.
The takeaway: defenders should ship logs *off-host* in real time, because on-host evidence
is exactly what a competent attacker erases.

## Incident Management

### Walk me through handling an incident end to end.

**Headline:** "I'd follow a structured lifecycle — PICERL — and the hardest calls are
*when to contain* and *who to tell*, not the technical bits."

**PICERL:**
1. **Preparation** — playbooks, logging, access, comms channels ready *before* the fire.
2. **Identification** — confirm it's real, scope it, assign severity, start a **timeline**.
3. **Containment** — stop the bleeding. **The key tension:** containing too early *tips
   off the attacker* (they burn their access, wipe logs, or detonate); too late and damage
   spreads. You explicitly weigh "risk of alerting attacker" vs "ongoing harm."
4. **Eradication** — remove the root cause (not just the symptom — reimage, rotate creds,
   close the vuln).
5. **Recovery** — restore to known-good, monitor for re-entry.
6. **Lessons learned** — blameless post-mortem; fix the *class* of problem.

**Things that score:**
- **Symptom vs root cause** — "a beaconing host is a symptom; the phished credential is
  the cause." Fix the cause or it recurs.
- **Roles & comms** — designate an incident commander, a scribe, and a comms lead;
  communicate out-of-band (assume the attacker is reading your Slack/email).
- **Assume good intent internally** — most 'insider' alerts are misconfigurations; work
  *with* people, not against them.
- **Know when to involve legal / management / users** — privacy incidents especially have
  disclosure obligations, and that's a legal call, not an engineering one.

**Privacy incident vs security incident:** not the same. Data can be *exposed* (privacy)
without any *breach of controls* (security), e.g. a misconfigured share — and vice versa.
Knowing the distinction drives *who* you notify.

## Threat Modelling

### How do you threat model a system?

**Headline:** "Understand the system, find the trust boundaries, enumerate what can go
wrong at each, then propose proportionate mitigations. STRIDE is my enumeration crutch."

**Process:**
1. **Draw a Data Flow Diagram** — components, data stores, and the flows between them.
2. **Mark trust boundaries** — where data crosses from less-trusted to more-trusted (user
   → server, internet → VPC, service → service). *This is where the bugs live.*
3. **Enumerate threats per element** using **STRIDE**:
   - **S**poofing → violates *authenticity* → mitigate with authn.
   - **T**ampering → *integrity* → signatures, hashes, access control.
   - **R**epudiation → *accountability* → logging, audit trails.
   - **I**nformation disclosure → *confidentiality* → encryption, least privilege.
   - **D**enial of service → *availability* → rate limits, quotas, redundancy.
   - **E**levation of privilege → *authorization* → strict authz, sandboxing.
4. **Prioritize** — by risk (likelihood × impact). DREAD is one framework, but say the
   honest thing interviewers respect: **DREAD's scores are subjective and it's largely
   fallen out of favour**; a simple risk matrix is usually more defensible.
5. **Propose mitigations** and note residual risk.

**When to do it:** design phase ("secure by design" is cheapest), when prioritizing
bugs/features, for risk assessments, and to drive detection development.

## Coding & Algorithms

### How would you approach a security coding challenge live?

**Headline:** "Clarify the input/output contract, write pseudocode first, state
complexity, then implement — and I narrate the whole time."

Reminders that matter under pressure:
- **Write pseudocode** so you're not juggling everything in your head.
- **Write a test case + expected output** *before* coding; run your logic against it.
- **State Big-O** for time *and* space, and note the trade-off you chose.
- Know your parsing tools cold — most security coding is **text parsing and manipulation**
  (logs, packets, metadata), plus basic data structures (hash maps for counting/dedup are
  the workhorse).

### A concrete example — parse logs and extract indicators.

Talk through it: read line by line (streaming, so you don't blow memory on huge logs), use
a **regex** to extract fields (IPs, domains, timestamps), normalize them, and aggregate in
a **dict/hash map** for counts or dedup. Mention the regex caveat: matching is usually
O(n), but pathological patterns (catastrophic backtracking) can go exponential — a real
ReDoS denial-of-service vector, which is itself a nice security aside to drop.

**Other classic prompts** (say how you'd *start* each): a simple cipher (map/shift chars),
a port scanner (attempt TCP connect across a port range, handle timeouts/concurrency), a
PDF metadata extractor (mini forensics tool), a password brute-forcer (generate + test,
store hits), and a YARA-style signature matcher (scan bytes for known patterns).

## Closing Meta-Answers

### What do you do when you genuinely don't know?

Say it out loud and reason from primitives: *"I don't know that specific mechanism, but if
I had to derive it from what I know about [adjacent thing], it would work like this..."*
Interviewers are testing how you handle the edge of your knowledge — which is where the
job actually happens.

### Why security? (the values question)

Two principles worth internalizing from the notes, because they signal maturity:

- **"Insecure by exception."** You don't try to make everything perfectly secure — you
  improve the baseline by 99% and grant *deliberate, documented* exceptions where the job
  requires it. Absolutism fails in practice.
- **"Don't blame the user."** Security exists to protect people. If users keep 'doing the
  wrong thing,' the *system* is badly designed. Build technology people can trust rather
  than blaming them for its failures.

### The one habit that wins interviews

**Think out loud.** The interviewer scores what you *say*. Every partial idea, every
assumption, every trade-off you name is a data point in your favour. Silence — even
correct silence — scores nothing.

*Good luck. Treat the interviewer as a collaborator: repeat the question, state
assumptions, reason from first principles, name the trade-offs, and keep talking.*
