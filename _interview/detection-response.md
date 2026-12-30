---
title: "Detection, forensics and response"
lead: "Threat modelling, intrusion detection, SIEMs, evidence handling and running an incident."
order: 7
level: 2
---

## When should threat modelling be done, and why "secure-by-design"?

**Headline:** Threat model as early as possible — ideally in the design phase, before code exists — because the cost of fixing a design flaw grows by orders of magnitude the later it is caught.

**Depth:** Threat modelling is a structured exercise to answer four questions: *What are we building? What can go wrong? What are we going to do about it? Did we do a good enough job?* Doing it at design time is the essence of "secure-by-design" / "shift-left": you bake in mitigations (auth boundaries, input validation, least privilege, encryption) rather than bolting them on. Beyond design, threat models serve several downstream purposes: (1) **prioritization** — they rank which threats matter most so limited engineering effort goes to the highest risk; (2) **detection development** — every identified threat that you *accept* or *cannot fully mitigate* becomes a candidate for a detection/alert, so the threat model directly seeds your SIEM/IDS rules; (3) **risk assessment** — they feed the org's broader risk register with concrete, enumerated scenarios rather than hand-waving. A living threat model is revisited whenever the architecture, trust boundaries, or data sensitivity changes.

**Follow-up trap:** *"Isn't threat modelling a one-time gate you pass before launch?"* No — that's the anti-pattern. A threat model is a living artifact. New features add new data flows and trust boundaries; a model that isn't updated becomes stale and gives false assurance. The correct answer ties revisiting to *change triggers* (new external dependency, new PII, new trust boundary) rather than a calendar.

## Walk me through the threat modelling process.

**Headline:** Decompose the system into a data flow diagram, mark trust boundaries, then enumerate threats element-by-element.

{% include diagram.html id="dfd" %}

**Depth:** The canonical steps: (1) **Model the system** — build a Data Flow Diagram (DFD) with the standard elements: external entities (users, third parties), processes (your services/code), data stores (DBs, queues, caches), and data flows (the arrows). (2) **Draw trust boundaries** — lines where the level of trust changes: internet↔DMZ, DMZ↔internal, user-space↔kernel, one microservice↔another, or across privilege *tiers*. Every flow that crosses a boundary is where an attacker's controlled data enters a more-trusted zone, so those crossings are the highest-value inspection points. (3) **Enumerate threats per element** — walk each element and each crossing systematically (this is where STRIDE shines: apply each STRIDE category to each element). (4) **Mitigate / rank** — decide for each threat: mitigate, eliminate, transfer, or accept. (5) **Validate** — confirm the diagram matches reality and the mitigations are real.

**Follow-up trap:** *"Why per-element instead of just brainstorming attacks?"* Free brainstorming misses whole classes because humans anchor on familiar attacks. A systematic per-element/per-boundary pass (STRIDE-per-element) forces coverage — you're far less likely to forget, say, repudiation on a logging flow or tampering on a message queue.

## What frameworks structure threat enumeration, and how do they differ?

**Headline:** MITRE ATT&CK catalogs *how real adversaries behave*, STRIDE catalogs *what security property can be violated*, and threat matrices map attacker goals to techniques for a specific platform.

**Depth:** **MITRE ATT&CK** is a knowledge base of real-world adversary tactics (the "why", e.g. Initial Access, Persistence, Exfiltration) and techniques (the "how", e.g. spearphishing, DLL side-loading). It's descriptive/empirical — great for detection coverage mapping ("do I have a detection for each technique?") and red/blue exercises. A **threat matrix** is a domain-specific ATT&CK-style grid (e.g. Kubernetes or cloud threat matrices) laying tactics across columns and techniques down rows. **STRIDE** is prescriptive/analytical — it's used at design time to derive threats from the DFD. These are complementary: STRIDE at design, ATT&CK for detection/ops.

**Follow-up trap:** *"Can you use ATT&CK at design time and STRIDE for detection?"* You *can* cross them, but it's awkward. ATT&CK assumes a running system with observable telemetry; at design there's nothing to observe. STRIDE derives abstract threats but doesn't tell you the concrete TTP to detect. Strong answer: use STRIDE to find the flaw, then map the resulting threat to ATT&CK techniques to build the detection.

## Explain STRIDE and the property each letter violates.

**Headline:** STRIDE is the inverse of the six core security properties: each threat category is the violation of one property.

{% include explorer.html id="stride" %}

**Depth:**
- **S — Spoofing** violates **Authenticity** (pretending to be someone/something you're not). Mitigation: authentication (MFA, mutual TLS, signed tokens).
- **T — Tampering** violates **Integrity** (unauthorized modification of data/code, in transit or at rest). Mitigation: hashes/MACs, digital signatures, TLS, ACLs.
- **R — Repudiation** violates **Non-repudiation / Accountability** (denying an action you took). Mitigation: secure audit logs, signed logs, timestamps.
- **I — Information Disclosure** violates **Confidentiality** (exposing data to those not authorized). Mitigation: encryption, access control, least privilege.
- **D — Denial of Service** violates **Availability** (making a resource unusable). Mitigation: rate limiting, quotas, autoscaling, filtering.
- **E — Elevation of Privilege** violates **Authorization** (doing something you're not permitted to). Mitigation: least privilege, input validation, sandboxing, authz checks.

**Follow-up trap:** *"Which STRIDE category most often maps to external entities vs data stores?"* External entities are subject to **S** and **R** (they can be spoofed and can repudiate). Data stores are subject to **T, I, D** and sometimes **R** (they hold logs). Processes can suffer all six. Knowing the element-to-category affinity is what STRIDE-per-element formalizes.

## Why is DREAD considered subjective and largely obsolete?

**Headline:** DREAD scores risk on five axes (Damage, Reproducibility, Exploitability, Affected users, Discoverability) but the scores are gut-feel numbers with no consistent scale, so two analysts produce wildly different results.

**Depth:** DREAD tries to quantify risk by rating each factor (often 1–10) and averaging. The problems: (1) the ratings are **subjective** — "Damage: 7" means something different to everyone; (2) it's **not reproducible** across analysts or over time; (3) **Discoverability** actively encourages security-through-obscurity thinking (rating a bug lower because it's "hard to find"), which is dangerous; (4) averaging loses signal — a catastrophic-damage, low-discoverability bug averages down to "medium". Microsoft, which popularized it, deprecated it internally. Modern practice prefers **CVSS** (standardized, vendor-neutral, reproducible base/temporal/environmental metrics) or qualitative risk matrices tied to business impact.

**Follow-up trap:** *"So should we never quantify?"* Quantify — but with a defensible, standardized rubric (CVSS) and, ideally, calibrate against business impact and likelihood. The critique of DREAD is about *arbitrary* scales, not about quantification per se.

## Compare PASTA, TRIKE, and OCTAVE.

**Headline:** PASTA is risk/attacker-centric and business-aligned, TRIKE is requirements/risk-management-centric with an emphasis on acceptable risk defined by stakeholders, and OCTAVE is org-level operational risk (asset-driven, not system-driven).

**Depth:** **PASTA** (Process for Attack Simulation and Threat Analysis) is a 7-stage, risk-centric methodology that starts from business objectives and ends by simulating attacks and scoring residual risk — it explicitly ties technical threats to business impact and involves attacker emulation. **TRIKE** is a framework built around a requirements model and an implementation model; it assigns acceptable risk levels per asset/actor and uses that to drive whether a threat is tolerable, making stakeholder-defined risk acceptance first-class. **OCTAVE** (Operationally Critical Threat, Asset, and Vulnerability Evaluation) is an organizational/operational risk assessment — it's asset- and business-process-driven, run by the org itself (self-directed), and is less about a single application's DFD and more about enterprise risk posture.

**Follow-up trap:** *"Which would you pick for a single new microservice vs an enterprise security program?"* For a single service at design time: STRIDE (fast, element-level) possibly wrapped in PASTA if leadership needs business-risk framing. For enterprise posture and asset prioritization: OCTAVE. Picking OCTAVE for one microservice, or STRIDE for enterprise-wide risk, signals a mismatch of scope to tool.

## IDS: signature-based vs behavior/anomaly-based detection.

**Headline:** Signature detection matches known-bad patterns (low false positives, blind to novel attacks); behavior/anomaly detection flags deviations from a learned baseline (catches novel attacks, higher false positives).

**Depth:** **Signature-based** IDS (Snort, Suricata in signature mode, YARA for files) compares traffic/files against a database of known indicators — a specific byte string, packet header pattern, or file hash. Strengths: precise, explainable, cheap to run, near-zero false positives when the signature is tight. Weakness: it only catches what's already known; zero-days and polymorphic malware slip through, and signatures need constant updating. **Behavior/anomaly-based** builds a statistical model of "normal" (traffic volume, connection patterns, process trees, login times) and alerts on deviation. Strengths: can catch previously-unseen attacks and insider misuse. Weaknesses: requires a clean baseline (if you learn "normal" while already compromised, you bake in the badness), suffers false positives from legitimate change, and is harder to explain to an analyst. Mature stacks run both: signatures for the known, anomaly detection for the unknown.

**Follow-up trap:** *"Your anomaly model has a 2% false-positive rate — is that good?"* On high-volume networks 2% is catastrophic — millions of flows means tens of thousands of false alerts, guaranteeing analyst fatigue and missed true positives. The right frame is *alerts per analyst per shift* and precision at the volume you actually run, not a raw percentage.

## How do you write a Snort/Suricata rule, and how does YARA differ?

**Headline:** Snort/Suricata rules match network traffic (header + payload conditions); YARA rules match file/memory content (strings + boolean conditions). Both are signature engines but at different layers.

**Depth:** A **Snort/Suricata** rule has an action, protocol, source/dest IP:port with direction, and options in parentheses. Example concept: `alert tcp $EXTERNAL_NET any -> $HOME_NET 80 (msg:"SQLi attempt"; content:"UNION SELECT"; nocase; sid:1000001; rev:1;)` — action `alert`, then the header tuple, then `content` payload matches, `nocase`, a unique `sid`, and `rev`. Good rules are anchored (offset/depth, `flow:established,to_server`) to reduce cost and false positives. Suricata adds multi-threading, protocol parsers, and can emit rich EVE JSON. **YARA** describes malware families via `strings:` (text/hex/regex) and a `condition:` (boolean logic, e.g. `2 of ($a,$b,$c) and filesize < 200KB`). YARA runs on files, disk images, and memory dumps (great with Volatility), not live packets.

**Follow-up trap:** *"You wrote a Snort rule on a payload string — the attacker uses TLS. Now what?"* Payload content matching fails on encrypted traffic. You pivot to: TLS metadata (JA3/JA3S fingerprints, SNI, cert anomalies), flow/behavioral features (size, timing, beaconing), or endpoint/host detection (YARA on the decrypted-in-memory artifact). Recognizing that content signatures die at encryption is the key insight.

## What is a host-based IDS like OSSEC, and how does it complement network IDS?

**Headline:** A HIDS runs on the endpoint and watches things the network can't see — file integrity, logs, rootkits, registry, running processes.

**Depth:** **OSSEC** (and Wazuh, its popular fork) does log analysis, file integrity monitoring (FIM), rootkit detection, and active response, all from an agent on the host. It sees post-decryption activity, local privilege escalation, config tampering, and log content that never crosses the wire. Network IDS (NIDS) like Snort/Suricata sees lateral movement, scanning, and C2 traffic between hosts but is blind inside an encrypted session or on an isolated host. The two are complementary: NIDS gives breadth (whole segment), HIDS gives depth (what actually happened on the box). Correlating both in a SIEM is where real detections live.

**Follow-up trap:** *"If I have EDR, do I still need NIDS?"* EDR/HIDS can miss things with no endpoint agent (IoT, printers, unmanaged BYOD, network appliances) and can be disabled by an attacker with root. NIDS observes from outside the host's control. Defense-in-depth wants both; "EDR replaces the network entirely" is overconfident.

## What is a SIEM (e.g. Splunk) and where does it sit in the detection pipeline?

**Headline:** A SIEM centralizes logs/telemetry from everywhere, normalizes and correlates them, and is the *triage* layer where signals become investigable alerts.

{% include diagram.html id="pipeline" %}

**Depth:** Think of the pipeline in three roles: **signal creation** (things that *generate* suspicious events — Snort sensors, honeypots, EDR, firewall logs), **triage/correlation** (the SIEM — Splunk, ArcSight, QRadar — ingests, parses, normalizes to a common schema, correlates across sources, and runs saved searches/correlation rules), and **alerting humans** (surfacing prioritized alerts to analysts, increasingly with ML to rank/dedupe). Splunk's model: forwarders ship data, indexers store it, search heads run SPL (Search Processing Language) for dashboards, correlation searches, and notable events. The SIEM's value is *correlation*: one failed login is noise; 500 across your fleet from one IP followed by one success is an alert.

**Follow-up trap:** *"Just send everything to the SIEM, right?"* No — indiscriminate ingestion blows up cost (Splunk licenses by volume), buries signal, and slows searches. You tune what you ingest, at what verbosity, and *raise* verbosity selectively on suspicion (see anomaly detection). Log management is an economic and signal-to-noise problem, not just a plumbing one.

## What is an IOC, and what are its limits?

**Headline:** An Indicator of Compromise is a forensic artifact that suggests an intrusion — a hash, IP, domain, filename, mutex, or registry key — but IOCs are the *lowest, most brittle* rung of detection.

**Depth:** IOCs are concrete atomic observables (file hash of malware, C2 IP/domain, a specific user-agent). They're easy to share (STIX/TAXII, threat feeds) and cheap to match. Their weakness is captured by the **Pyramid of Pain**: hashes are trivial for an attacker to change (recompile → new hash), IPs and domains only slightly harder, but *TTPs* (behaviors) are painful for the attacker to alter. So IOC matching catches yesterday's campaign; robust detection targets behavior (TTPs / ATT&CK techniques) higher up the pyramid.

**Follow-up trap:** *"You blocked the malware's hash — are you protected?"* Barely. A one-byte change yields a new hash and walks right past you. Hash-blocking is the most evadable defense; you note it as a stopgap and invest detection effort in behaviors (process lineage, persistence mechanisms) that cost the attacker real work to change.

## Signal creation vs triage vs alerting humans — why separate them?

**Headline:** Detection is a funnel: many raw signals → correlated/triaged events → a small number of high-confidence alerts a human can actually act on. Confusing these layers produces either blindness or fatigue.

**Depth:** **Signal creation** (honeypots, Snort, canaries, EDR) is about *generating* evidence — you want high sensitivity here. **Triage** (SIEM correlation, enrichment, dedup) is about *raising precision* — combine weak signals into strong ones, add context (asset criticality, user role, threat intel). **Alerting humans** is the scarce resource: analysts have finite attention, so ML/scoring ranks and suppresses to fight **analyst fatigue** (alert overload → real alerts ignored → breaches missed). The design goal: analysts see few alerts, each high-value.

**Follow-up trap:** *"Why not just alert on every signal?"* Because analyst attention is the bottleneck and alert fatigue is a leading cause of missed breaches (Target 2013 — the alerts fired, humans ignored them). More alerts ≠ more security; past a threshold it's *less*. The engineering win is precision, not recall-at-any-cost.

## Host signatures vs network signatures — when do you use each?

**Headline:** Network signatures catch attacks in transit and lateral movement between hosts; host signatures catch what happens *on* the endpoint, including post-decryption and offline activity.

**Depth:** Network signatures (Snort/Suricata/Zeek) are placement-efficient — one sensor covers a whole segment — and see scanning, C2 beaconing, exploit payloads on the wire, and data exfil volume. They fail on encrypted payloads and can't see purely local actions. Host signatures (YARA, OSSEC FIM, EDR behavioral rules) see process trees, file writes, registry/persistence, and in-memory artifacts — including malware after TLS decryption. They require an agent and can be tampered with if the host is fully compromised. Choose based on what's observable and where you have placement: exfil-by-volume → network; fileless PowerShell persistence → host.

**Follow-up trap:** *"Attacker uses living-off-the-land binaries (LOLBins) like certutil — network or host?"* Host, primarily — the malicious use of a legitimate signed binary looks normal on the wire but anomalous in *process lineage and arguments* (e.g. `certutil -urlcache -f http://... file.exe`). Network might catch the download, but the behavioral tell is on the endpoint.

## Explain anomaly/behaviour detection — learning normal and increasing verbosity on suspicion.

**Headline:** Baseline what "normal" looks like, alert on statistically significant deviation, and dynamically crank up logging on entities that look suspicious so you capture detail *before* you're sure.

**Depth:** You profile normal behavior per entity — a server's typical outbound volume, a user's usual login hours/geos, a process's normal children. Deviation (a DB server suddenly making outbound HTTPS to a new ASN; a user logging in from two continents an hour apart — "impossible travel") triggers detection. A powerful operational pattern: **adaptive verbosity** — run cheap/coarse logging by default, and when an entity crosses a suspicion threshold, *increase* log verbosity (full packet capture, command-line auditing, process creation events) for that entity so you have forensic depth if it escalates, without paying that storage cost fleet-wide.

**Follow-up trap:** *"How do you avoid poisoning the baseline?"* Two risks: (1) learning normal while *already compromised* (bakes malicious activity into "normal") — mitigate with a known-clean training window and periodic re-validation; (2) attacker **slow-and-low drift** — moving the baseline gradually so each step looks normal — mitigate with long-window comparisons and hard invariants (a payroll DB should *never* talk to Tor, regardless of baseline).

## What detections can you build purely from firewall rules/logs?

**Headline:** Brute force (many failed connections/logins), port scans (SYN without completing the handshake), and exfiltration (anomalous upload volume) are all detectable from firewall/flow data.

**Depth:** From firewall + flow logs you can detect: (1) **Brute force** — a source generating many auth failures or repeated connections to an auth port in a short window. (2) **Port scanning** — a source sending **SYN** packets to many ports/hosts but never completing the three-way handshake (no corresponding **SYN-ACK**/ACK), i.e. lots of half-open connections; horizontal scan (many hosts, one port) vs vertical scan (one host, many ports). (3) **Exfiltration** — abnormal *outbound* data volume, especially from a host or to a destination that never sends much, or bytes-out ≫ bytes-in on a normally-inbound service. (4) **Beaconing** — regular, periodic small connections to the same external endpoint (C2 heartbeat).

**Follow-up trap:** *"Attacker does one SYN per port every 10 minutes across a week — still a scan?"* Rate-threshold detections miss slow scans. You need long-window aggregation and cross-source correlation (same source touching many distinct dst ports over days), or you flip to detecting the *goal* (unexpected service enumeration) rather than the rate. Any purely rate-based rule has a slow-and-low bypass.

## Honeypots and canary tokens — why near-zero false positives?

**Headline:** A honeypot/canary has *no legitimate reason to be touched*, so any interaction is by definition suspicious — that gives an extremely high signal-to-noise ratio.

**Depth:** A **honeypot** is a decoy system/service with no production purpose; a **canary token** is a tripwire artifact (a fake AWS key, a beaconing document, a decoy DB row, a bogus admin URL). Because nobody legitimate should ever access them, an access event is almost certainly an attacker probing/pivoting — hence near-zero false positives, the opposite of anomaly detection's noise problem. They're cheap, catch attackers *inside* the perimeter (post-breach lateral movement), and the fake-credential variant tells you the moment stolen creds are used. Honeypots also yield intel on attacker TTPs.

**Follow-up trap:** *"So deploy honeypots instead of a SIEM?"* No — they're a *complement*. Honeypots only fire when an attacker happens to touch the decoy; they have terrible *recall* (an attacker who ignores the decoy is invisible). High precision, low coverage. You pair their pristine signal with broad SIEM/anomaly coverage. Also: a badly-isolated honeypot becomes a *pivot point into your real network* — isolation is mandatory.

## How do attackers evade detection, and how do you counter?

**Headline:** Slow-and-low pacing, deliberate noise/decoys, IP spoofing, encryption, and log tampering — countered by long-window analysis, correlation, TTL/behavioral tells, and out-of-band tamper-evident logging.

**Depth:** Common evasions: (1) **Slow-and-low** — spread activity below rate thresholds (counter: long-window aggregation, behavioral invariants). (2) **Noise/flooding** — generate many decoy alerts to bury the real one and exhaust analysts (counter: correlation, prioritization by asset criticality). (3) **IP spoofing** — forge source addresses; but a spoofed source can't complete a TCP handshake, and the **TTL** value often betrays the true hop-distance/OS (an attacker forging an IP usually can't perfectly forge the TTL consistent with that IP's real topology), so TTL analysis can flag spoofing. (4) **Encryption/tunneling** (DNS tunneling, HTTPS C2) — counter with metadata/flow analysis and endpoint visibility. (5) **Geolocation obfuscation** — VPNs, Tor, compromised hosts in-region make attribution and geo-based detection unreliable (geolocation is *hard* and easily defeated, so don't over-rely on it). (6) **Log/timestamp tampering** — see anti-forensics.

**Follow-up trap:** *"You geo-blocked the attacker's country — solved?"* Weak. They pivot through a VPN exit or a compromised host inside your allowed geo in minutes. Geolocation is a coarse signal, trivially bypassed; treating it as a control rather than one weak signal is a classic mistake.

## Which logs matter most for detection?

**Headline:** Authentication logs, process/command-line execution, network flow/DNS, and audit logs of privileged actions — the events that reveal access, execution, movement, and abuse.

**Depth:** High-value sources: **auth logs** (successful/failed logins, Kerberos/AD events like 4624/4625/4768, sudo, SSH); **process creation with full command line** (Windows 4688 + Sysmon, Linux auditd/execve) — the single richest endpoint detection source; **DNS logs** (reveals C2, tunneling, newly-registered domains); **network flow/NetFlow** (volume, beaconing, lateral movement); **firewall/proxy logs** (egress, exfil); **object access/audit logs** on sensitive data; **cloud control-plane logs** (CloudTrail — API calls, IAM changes, key usage). The principle: log *access, execution, and privilege change*, and make sure clocks are synced (NTP) so cross-source timelines line up.

**Follow-up trap:** *"You have logs but detection is still blind — why?"* Common causes: verbosity too low (command-line auditing off, so you see "a process ran" but not *what*), retention too short (attacker dwelled 90 days, logs rotate at 30), no time sync (can't correlate), or logs are on the compromised host itself (attacker wipes them). Having logs ≠ having *useful, trustworthy, correlated* logs.

## Name the key detection/forensics tools and what each is for.

**Headline:** SIEM (Splunk/ArcSight/QRadar), network (Zeek/tcpdump/Wireshark), NDR/behavioral (Darktrace), IDS (Snort/Suricata), file/memory (YARA/Volatility) — grouped by layer.

**Depth:**
- **Splunk / ArcSight / QRadar** — SIEMs for log ingestion, correlation, dashboards, alerting.
- **Darktrace** — ML/behavioral network detection & response (NDR), self-learning "immune system" baseline.
- **Zeek (Bro)** — network security monitor that turns traffic into rich structured logs (conn, dns, http, ssl, files) — analysis-grade metadata rather than raw packets.
- **tcpdump** — CLI packet capture/filtering (BPF), lightweight, scriptable.
- **Wireshark** — GUI deep packet inspection, protocol dissection, follow-stream analysis.
- **Snort / Suricata** — signature (and Suricata behavioral) network IDS/IPS.
- **YARA** — pattern matching on files/memory for malware families.
- **Volatility** — memory forensics framework.

**Follow-up trap:** *"tcpdump vs Zeek vs Wireshark — when each?"* tcpdump to *capture* cheaply at line rate on a sensor; Wireshark to *manually dissect* a small capture in depth; Zeek to *continuously summarize* traffic into queryable logs for detection at scale. Reaching for Wireshark to monitor a production link, or tcpdump to do protocol-level forensic dissection of one flow, is the wrong tool for the job.

## Explain the order of volatility in forensics.

**Headline:** Collect evidence from most-fleeting to most-persistent: CPU/cache and network state first, then RAM, then disk — because the volatile stuff vanishes the moment you act.

{% include explorer.html id="volatility" %}

**Depth:** The classic order (per RFC 3227): (1) **registers, cache, CPU state** — gone in microseconds; (2) **network state & live connections / ARP / routing tables** — change constantly and disappear on disconnect; (3) **RAM / running processes / memory** — lost on power-off; (4) **temp filesystems / swap**; (5) **disk** — persistent; (6) **remote logs / backups / archival media** — most durable. The rule drives sequencing: capture volatile network connections and a memory image *before* you pull the plug or image the disk, because pulling power destroys RAM and network state but preserves disk. Every acquisition step should be documented and hashed.

**Follow-up trap:** *"The host is actively exfiltrating — do you preserve volatility order or pull the network cable?"* Containment can override pure forensic order — stopping active harm may justify isolating the host, but you weigh that against destroying volatile evidence and *tipping the attacker*. Ideally you capture memory/connections first (seconds) then isolate; a rigid "always follow order" or "always yank the cable" answer misses the containment-vs-evidence tradeoff.

## What is network forensics — DNS, passive DNS, NetFlow, sampling?

**Headline:** Reconstruct what happened over the wire from metadata — DNS resolutions, flow records, and captures — since you rarely have full packet capture of everything.

**Depth:** **DNS logs** show what domains a host tried to resolve — often the first evidence of C2 or tunneling. **Passive DNS (pDNS)** is a historical database of observed domain→IP mappings over time; it lets you answer "what IP did this malicious domain point to last Tuesday?" and pivot to other domains sharing infrastructure — invaluable for attribution and scoping. **NetFlow/IPFIX** records flow metadata (src/dst IP:port, protocol, bytes, packets, timestamps) without payload — cheap to keep at scale, great for volume/beaconing/lateral-movement analysis and reconstructing "who talked to whom". **Sampling** (e.g. 1:1000 flows) is a scale compromise — you can't store everything on a high-throughput link, so you sample; that means small/rare flows may be missed, a real limitation for stealthy activity.

**Follow-up trap:** *"You have NetFlow but need to prove what data left — enough?"* No — flow gives volume and endpoints but *not content*. You can show "2GB left to this IP" but not *what*. Proving exfil content needs full packet capture (if you had it), the endpoint artifact, or the received data. Knowing flow ≠ payload is the distinction.

## Walk me through disk forensics.

**Headline:** Take a forensically sound (write-blocked, hashed) image, then analyze filesystem structures, event logs, deleted-file carving, and build a super-timeline.

**Depth:** First, **imaging** — a bit-for-bit copy via a write blocker, with a hash (MD5/SHA) of source and image to prove integrity; work only on the copy. Then analyze per filesystem: **NTFS** (Windows — $MFT holds file metadata/timestamps, $LogFile/$UsnJrnl track changes, Volume Shadow Copies hold prior states), **ext3/4** (Linux — inodes, journal), **APFS/HFS+** (macOS). Pull **event logs** (Windows .evtx: logons, service installs, PowerShell; Linux /var/log, auth.log). **File carving** recovers deleted/unallocated data by file-header/footer signatures even without filesystem metadata. **plaso/log2timeline** ingests dozens of artifact types and produces a **super timeline** — one chronologically-sorted view across MFT, registry, logs, browser history, etc. Tooling: **FTK Imager** (imaging/preview), **EnCase** (commercial suite), **The Sleuth Kit/Autopsy** (open source).

**Follow-up trap:** *"The MFT timestamp says the file was created *after* the intrusion — case closed?"* Timestamps are attacker-manipulable (**timestomping**). NTFS keeps *two* timestamp sets — the **$STANDARD_INFORMATION** attribute (what most tools show, easily faked) and **$FILE_NAME** (harder to alter, updated by the kernel). Comparing them, plus $UsnJrnl and shadow copies, exposes timestomping. Trusting a single timestamp is a rookie error.

## Explain memory forensics.

**Headline:** Acquire RAM, then parse it to recover processes, network connections, injected code, and secrets that never touch disk — while accounting for smear, hibernation files, and address-translation nuances.

**Depth:** **Acquisition** captures physical RAM to a file (tools like WinPMEM, LiME on Linux, or from a VM's saved-state/snapshot). A key artifact: **smear** — because RAM changes *while* you're dumping it, a live acquisition is not a consistent point-in-time snapshot; structures can be half-updated. **Hibernation files** (hiberfil.sys) and pagefile/swap contain compressed/paged memory recoverable offline. **Virtual vs physical** addresses: analysis tools must walk page tables to translate a process's virtual addresses to physical offsets in the dump. **Kernel vs user space**: kernel space holds the process list, network stack, drivers/rootkits; user space holds process heaps, strings, keys. **Volatility** (2/3) is the dominant framework — plugins like `pslist`/`psscan` (processes, including hidden ones found by pool scanning), `netscan`, `malfind` (injected code), `cmdline`, `hashdump`. **Rekall** and **GRR** (Google Rapid Response — remote live forensics at fleet scale) are relatives; **WinDbg** is Microsoft's kernel/user debugger, useful for deep manual analysis and crash dumps.

**Follow-up trap:** *"pslist and psscan disagree on the process list — which is right?"* That discrepancy is itself the finding. `pslist` walks the OS's linked list (which a rootkit can unlink to hide a process — DKOM); `psscan` scans memory pools for process object signatures and finds unlinked ones. A process visible in `psscan` but *not* `pslist` is a strong indicator of active process-hiding malware.

## What's distinct about mobile forensics (Android vs iPhone, jailbreak implications)?

**Headline:** Mobile is harder because storage is encrypted-by-default, sealed, and OS-locked; acquisition depth often depends on whether you can root/jailbreak, which itself alters the device.

**Depth:** Phones use full-disk/file-based encryption tied to hardware keys and secure enclaves, sealed bootloaders, and no easy write-blocked imaging. **Android** is more fragmented but often more accessible — bootloader unlock, custom recovery, or ADB can enable physical/file-system extraction (varies wildly by OEM/chipset; MTK/Qualcomm EDL modes). **iPhone** is more locked-down — extraction is largely logical/backup-based unless you have a jailbreak or a specialized exploit (e.g. checkm8-class bootrom bugs on older models) enabling a physical acquisition. **Jailbreak/root implications** are the crux: gaining that access to extract data *modifies the device*, breaking the "don't alter the evidence" principle and raising admissibility questions — so it must be documented, justified, and ideally done with validated tooling (Cellebrite, GrayKey, Magnet). Cloud backups (iCloud/Google) are often a richer, legally-distinct evidence source.

**Follow-up trap:** *"Just jailbreak it and pull everything?"* Jailbreaking changes system files and may trip anti-forensic wipes; it can render evidence inadmissible and is sometimes technically impossible on current hardware/OS. You weigh acquisition depth against integrity, prefer least-invasive methods first, and document every change. "Just root it" ignores both the legal and technical minefield.

## What is anti-forensics — timestomping, log wiping, fileless?

**Headline:** Techniques attackers use to destroy, falsify, or avoid producing evidence — altering timestamps, clearing logs, and operating only in memory.

**Depth:** **Timestomping** falsifies file MAC times to hide when tools were dropped (counter: $FILE_NAME vs $STANDARD_INFORMATION, $UsnJrnl, journal). **Log wiping/manipulation** — clearing event logs (Windows event 1102 = audit log cleared, itself a detection), editing syslog, disabling auditing (counter: ship logs off-box in real time to a WORM/SIEM the attacker can't reach). **Fileless malware** — living entirely in memory (PowerShell, WMI, reflective DLL injection) so there's no file on disk to find (counter: memory forensics, command-line/script-block logging, EDR behavioral telemetry). Others: secure deletion/wiping, encryption of payloads, packing/obfuscation, and using legitimate tools (LOLBins) to blend in.

**Follow-up trap:** *"They wiped the logs — investigation over?"* No — the *act of wiping* is evidence (the 1102 event, gaps in a sequence, off-box copies the attacker couldn't reach). And fileless/memory artifacts, network flow at the SIEM, and endpoint telemetry survive local wiping. Robust programs assume local artifacts are untrustworthy and centralize evidence *off* the endpoint precisely so anti-forensics can't erase it.

## What is chain of custody and why does it matter?

**Headline:** A documented, unbroken record of who handled evidence, when, why, and how — establishing integrity so it holds up legally and analytically.

**Depth:** Chain of custody logs every transfer and access of an evidence item from collection onward: who collected it, timestamp, hash at acquisition, storage location, and every subsequent handler/action. It's paired with **hashing** (image hash matches at every step proves no tampering) and **write blocking** (analysis never alters the original). It matters because: (1) legal admissibility — a broken chain lets opposing counsel argue evidence was altered/planted; (2) analytical trust — you need to know the artifact you're analyzing is the one you collected. Even for a purely internal incident, disciplined custody prevents self-inflicted doubt about your own findings.

**Follow-up trap:** *"It's an internal-only incident, no court — skip chain of custody?"* Risky. Incidents escalate — an "internal" matter can become HR action, litigation, regulatory reporting, or law-enforcement referral *after* the fact, and by then you can't retro-fit custody. Cheap discipline up front preserves options; assuming it'll never go legal is how good evidence gets thrown out.

## Distinguish a privacy incident from an infosec incident.

**Headline:** An infosec incident is a compromise of confidentiality/integrity/availability of *systems*; a privacy incident is unauthorized access/use/disclosure of *personal data* — they overlap but trigger different obligations.

**Depth:** A security incident may involve no personal data at all (a DoS on a stateless service, defacement, crypto-mining). A privacy incident specifically concerns **personal/PII** and can occur *without* a classic breach — e.g. an employee legitimately with access using data for an improper purpose, a misdirected email, or excessive data retention. The distinction matters because privacy incidents carry **regulatory/legal** duties (GDPR 72-hour breach notification, data-subject rights, DPA involvement) and often *mandatory* notification to affected users/regulators, whereas a pure security incident may not. Many real incidents are both (ransomware that also exfiltrates customer PII), so you assess each lens.

**Follow-up trap:** *"No hacker got in, so no privacy incident — right?"* Wrong. Privacy incidents include *authorized* insiders misusing data, accidental disclosure, or over-collection — no attacker required. Conflating "privacy incident" with "external breach" causes teams to miss reportable events and blow regulatory deadlines.

## When do you involve legal, users, and management during an incident?

**Headline:** Escalate to legal early when there's PII/regulatory exposure or potential litigation/law enforcement; inform management per severity; notify users when required by law or when they must act — but time disclosure carefully.

**Depth:** **Legal** comes in early for anything touching personal data (notification obligations, privilege), contracts/SLAs, potential law-enforcement referral, or employee/HR dimensions — legal counsel can also extend **privilege** over investigation materials. **Management** is informed on a severity-scaled basis; major incidents invoke exec/crisis comms and possibly the board. **Users/customers** are notified when (a) law/regulation mandates it (breach-notification laws with statutory deadlines), (b) they need to take protective action (reset passwords, watch accounts), or (c) transparency/trust demands it — but you balance against tipping the attacker and against announcing before facts are confirmed. Communications should be pre-planned in the playbook, not improvised.

**Follow-up trap:** *"Notify everyone immediately for transparency?"* Premature notification can be wrong (facts change), can tip an attacker still in the network, and can cause needless panic — while *late* notification can violate statutory deadlines and destroy trust. The judgment is *appropriate, accurate, timely* disclosure driven by legal requirement and user need, coordinated with legal — not reflexive speed nor silence.

## How do you run an incident — roles, comms, containment timing?

**Headline:** Assign clear roles (a single incident commander who delegates), communicate out-of-band, and decide contain-now vs watch-and-learn based on active harm versus the risk of tipping the attacker.

**Depth:** **Roles/delegation:** a single **Incident Commander** owns coordination and decisions (but doesn't do all the hands-on work); they delegate to leads — investigation/forensics, remediation/containment, communications, and a scribe keeping the timeline. This prevents the chaos of everyone doing everything or nobody owning the call. **Comms out-of-band:** assume the attacker may be reading your normal channels (email, Slack) — coordinate over a separate, trusted channel so you don't reveal that you've detected them or telegraph your response. **Containment timing:** the core tension — containing (isolating hosts, killing accounts) stops harm but **tips the attacker**, who may then burn their access, deploy destructive payloads, or go quieter/deeper. If active destruction/exfil is underway, contain immediately; if the attacker is quietly persistent and you're still scoping, you may *watch* briefly to map full extent before a coordinated, complete eviction (partial eviction just alerts them). **Priorities/metrics:** protect life/safety, then limit damage, then preserve evidence, then restore service — tracked by MTTD (mean time to detect) and MTTR (respond/recover). **Playbooks** pre-script common scenarios so you're not inventing process under pressure.

**Follow-up trap:** *"Attacker detected — isolate the box instantly, always?"* Not always. Instant, *partial* containment can tip a sophisticated actor who has multiple footholds; they see one host die and either detonate ransomware or vanish to their other implants, and you've lost both the intel and the chance at complete eviction. Mature IR often *scopes fully, then evicts everything at once* — unless active destruction forces immediate action. Blanket "isolate now" ignores the tradeoff.

## Root cause vs symptom — why the distinction matters.

**Headline:** Treating symptoms (reimage the box, block the IP) without finding root cause (the initial access vector, the unpatched vuln, the phished credential) guarantees reinfection.

**Depth:** The symptom is what you observed (malware on host X, alerts, a defaced page). The root cause is *how the attacker got there and why it was possible* — the vulnerable service, the missing MFA, the over-privileged account, the phishing email. If you only remediate symptoms, you leave the door open and the attacker (or the next one) walks back in — often you'll see re-compromise within days. Proper IR drives to root cause via the timeline and forensic evidence, then remediates the underlying weakness *and* checks for other footholds the attacker established for persistence.

**Follow-up trap:** *"You reimaged the infected host — done?"* If you didn't find *initial access* and *persistence*, no. Reimaging one host while the attacker still holds valid stolen credentials, a second implant, or the unpatched entry point just resets the clock. "Reimage and move on" is the classic incomplete-eradication failure.

## How do you build an incident timeline, and what is assume-good-intent?

**Headline:** Correlate timestamped evidence across all sources into one chronological narrative of attacker actions; "assume good intent" is a blameless-culture stance that keeps the investigation focused on facts, not fault.

**Depth:** A **timeline** merges events from logs, memory, disk (super-timeline via plaso), network flow, and SIEM into a single ordered sequence: initial access → execution → persistence → privilege escalation → lateral movement → objective (exfil/impact). It requires **synchronized clocks** (NTP; normalize timezones to UTC) or events won't line up. The timeline is the backbone of both understanding scope and the post-incident report. **Assume good intent / blameless** — during and after the incident, treat mistakes (the engineer who clicked the phish, the admin who left a port open) as *system* failures to learn from, not individuals to punish. This is essential because a blame culture makes people hide information, which is exactly what you can't afford mid-incident; psychological safety gets you the full, honest facts fast.

**Follow-up trap:** *"Blameless means nobody's accountable?"* No — blameless ≠ consequence-free for gross negligence, and it doesn't mean skipping accountability for *fixing* the systemic issue. It means the *default* is learning over punishment so people surface problems. The goal is honest, complete information and durable fixes, not a scapegoat.

## Compare the PICERL and Google IMAG incident models.

**Headline:** PICERL (SANS) is the classic six-phase lifecycle — Preparation, Identification, Containment, Eradication, Recovery, Lessons learned; Google's IMAG emphasizes coordinated roles and delegated command for scaling large incidents.

{% include explorer.html id="picerl" %}

**Depth:** **PICERL** (SANS): **P**reparation (tooling, playbooks, training *before* anything happens — the phase that determines how well you handle the rest), **I**dentification (detect & confirm it's a real incident and scope it), **C**ontainment (short-term isolate, long-term stabilize while preserving evidence), **E**radication (remove the attacker and root cause), **R**ecovery (restore to normal, monitor for re-compromise), **L**essons learned (blameless post-mortem, feed fixes back into Preparation — the loop closes). **Google IMAG** (Incident Management At Google, derived from the incident-command system used by emergency services) focuses on *organization*: a clear **Incident Commander** with delegated leads (Operations/Ops lead, Communications lead, Planning), recursive delegation as incidents grow, living documentation, clear handoffs across shifts, and separation of the *response coordination* from the *technical work*. PICERL tells you *what phases* to go through; IMAG tells you *how to organize humans* to execute at scale.

**Follow-up trap:** *"Which is better?"* They're not competitors — they answer different questions and are used together. PICERL is the process lifecycle; IMAG (an ICS derivative) is the command-and-control structure layered on top for large/long incidents. Saying one "replaces" the other misunderstands that one is *what to do* and the other is *how to run the people doing it*.
