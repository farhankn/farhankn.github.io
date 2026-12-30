---
layout: post
title:  "Pass the hash, overpass the hash and pass the ticket"
description: "Three ways to authenticate with stolen material instead of a password: what each one needs, where it works, and the Kerberos gotchas that trip people up."
date:   2026-09-15 09:00:00 +0000
categories: tutorials
tags: [active directory, kerberos, oscp]
---

Once you have *something* belonging to an account — an NT hash, a Kerberos ticket — you rarely need the plaintext password to use it. Three techniques cover the ground: **pass the hash**, **overpass the hash**, and **pass the ticket**. They are easy to mix up because they all mean "log in without typing a password". The distinction is *what material you hold* and *which protocol it feeds*. This runs against a lab domain (`corp.local`, DC at `172.16.5.10`); test only domains you own.

## The material, and the two protocols

Windows authenticates two ways, and your stolen material fits one or the other:

- **NTLM** accepts an **NT hash** directly. The protocol proves you know the hash, never the password behind it — so the hash *is* the credential.
- **Kerberos** works with **tickets** (a TGT to get service tickets, or a service ticket itself), and with keys derived from the password.

That is the whole map. Pass-the-hash feeds NTLM; pass-the-ticket feeds Kerberos; overpass-the-hash is the bridge that turns a hash into a Kerberos ticket.

## Pass the hash: the NT hash is the password

Because NTLM authenticates with the hash itself, a stolen NT hash is as good as the password — you never crack it. You dump hashes from LSASS (mimikatz), from the local SAM, or from a domain `secretsdump`, then present one directly.

With Impacket, `-hashes :<NThash>` replaces the password. Here, `helpdesk` is a Domain Admin whose hash we recovered — list the DC's shares as them:

```
kali$ smbclient.py -hashes :cef6af7e78bf44a893ce42472017c7a0 corp.local/helpdesk@172.16.5.10
# shares
ADMIN$
C$
NETLOGON
SYSVOL
```

Full shares including `C$` and `ADMIN$` — administrative access with no password. The same `-hashes` flag drives `wmiexec.py`, `psexec.py` and `smbexec.py` for command execution:

```
kali$ wmiexec.py -hashes :cef6af7e78bf44a893ce42472017c7a0 corp.local/helpdesk@172.16.5.10
C:\> whoami
corp\helpdesk
```

Pass-the-hash works wherever **NTLM** is accepted. Its limitation is exactly that: environments that disable NTLM, or tools that insist on Kerberos, won't take a bare hash — which is where the next technique comes in.

## Overpass the hash: turn the hash into a ticket

"Overpass the hash" (a.k.a. pass-the-key) uses the NT hash to request a **real Kerberos TGT**, so from then on you authenticate with legitimate Kerberos and blend in. You trade an NTLM artefact for a Kerberos one.

Request a TGT from the hash and save it to a ticket cache:

```
kali$ getTGT.py -hashes :cef6af7e78bf44a893ce42472017c7a0 corp.local/helpdesk -dc-ip 172.16.5.10
[*] Saving ticket in helpdesk.ccache
```

Point Kerberos tools at that cache with the `KRB5CCNAME` environment variable, then authenticate with `-k -no-pass` (use Kerberos, no password):

```
kali$ export KRB5CCNAME=helpdesk.ccache
kali$ smbclient.py -k -no-pass corp.local/helpdesk@dc01.corp.local -dc-ip 172.16.5.10
```

You are now using Kerberos end to end, which works where NTLM is turned off and looks far more normal in the logs.

## Pass the ticket: use a ticket you already have

If you already hold a **ticket** — stolen from a compromised host's memory, or forged — you inject it and use it directly, no hash involved. A stolen TGT gives you everything that account can reach; a stolen service ticket gives you that one service. On Windows, mimikatz injects a `.kirbi` into the session (`kerberos::ptt ticket.kirbi`); from Linux you set `KRB5CCNAME` to the `.ccache` exactly as above and run with `-k -no-pass`. The forged "golden" (TGT, signed with the `krbtgt` key) and "silver" (service ticket, signed with a service account key) tickets are pass-the-ticket taken to its extreme.

## The two gotchas that waste an afternoon

Kerberos is fussy in two ways that NTLM is not, and both produce confusing errors:

**Use the hostname, never the IP.** Kerberos tickets are bound to a service *name* (the SPN, e.g. `cifs/dc01.corp.local`), which is derived from the hostname you connect to. Connect by IP and there is no SPN to match, so authentication fails even though the ticket is perfectly valid. Always target `dc01.corp.local`, not `172.16.5.10`, and make sure your `/etc/hosts` or DNS resolves it:

```
kali$ cat /etc/hosts
172.16.5.10  dc01.corp.local corp.local dc01
```

**Fix your clock.** Kerberos rejects tickets if your clock differs from the DC by more than five minutes, to stop replay. The error is unmistakable once you have seen it:

```
Kerberos SessionError: KRB_AP_ERR_SKEW(Clock skew too great)
```

Sync to the DC before you start (`sudo ntpdate 172.16.5.10`, or `rdate`, or `faketime` to offset a single command) and it goes away. These two — hostname and time — account for the large majority of "my ticket doesn't work" moments.

## Which to use

| You hold | Technique | Feeds | Needs |
|----------|-----------|-------|-------|
| NT hash | Pass the hash | NTLM | NTLM enabled on target |
| NT hash | Overpass the hash | Kerberos | hostname + synced clock |
| A ticket (TGT/TGS) | Pass the ticket | Kerberos | hostname + synced clock |

Decision in practice: **got a hash and NTLM works? Pass the hash — it is the simplest.** NTLM disabled, or you want to look legitimate? Overpass it to a ticket. Already looted a ticket from memory? Pass it directly. All three let one compromised credential move laterally, which — combined with [Kerberoasting](/posts/kerberoasting-asrep-roasting/) to *get* that credential — is the core loop of an Active Directory assessment.

## Why it works, and the fixes

NTLM's design — proving knowledge of the hash, not the password — is what makes pass-the-hash unfixable within NTLM itself; the defences limit *reuse and exposure* instead:

- **Credential Guard** isolates secrets in LSASS so they cannot be dumped in the first place.
- **No shared local admin passwords** (deploy LAPS) so a single stolen local hash does not unlock the whole estate — this breaks lateral movement more than anything else.
- **Tiered administration**: keep privileged accounts off ordinary workstations, so high-value hashes and tickets never sit in reachable memory.
- **Disable NTLM** where you can, and **shorten ticket lifetimes**; **rotate `krbtgt` twice** to invalidate golden tickets after a compromise.

## What defenders see

NTLM authentications from unusual hosts, Kerberos tickets used from an IP that never requested them, and TGTs with abnormal lifetimes are the signals. Pass-the-hash shows up as logons (event **4624**) with NTLM where you would expect Kerberos; forged tickets often carry tell-tale anomalies (odd encryption types, lifetimes, or accounts that do not exist). Because the authentications themselves are "valid", detection relies on *context* — which account, from which host, to what — rather than on failures, which is why good Active Directory monitoring is built around baselining normal logon paths.
