---
layout: post
title:  "Kerberoasting and AS-REP roasting"
description: "Two offline Kerberos attacks: which ticket you request, why the hash cracks without touching the account, and the hashcat modes for each."
date:   2026-06-09 09:00:00 +0000
categories: tutorials
tags: [active directory, kerberos, oscp]
---

Kerberoasting and AS-REP roasting are the two attacks that make any domain user account a starting point for compromise, because both hand you a **crackable hash offline** without a single failed logon against the target account. They are constantly confused because they rhyme. The difference is simple once you see which Kerberos message each one steals. This runs against a lab Active Directory domain (`corp.local`, DC at `172.16.5.10`) — only test domains you own.

## The one idea behind both

Kerberos encrypts certain messages with a key **derived from a user's password**. If you can get the domain controller to send you one of those messages, you can take it offline and try passwords against it: guess a password, derive the key, try to decrypt, and you know you are right when it works. The account is never touched, nothing is logged as a bad password, and you can grind for as long as you like on your own hardware.

The two attacks differ only in *which* message you collect and *whose* password-derived key encrypts it.

## Kerberoasting: steal a service ticket (TGS)

When any authenticated user asks for a **service ticket** (a TGS) for a service, the DC returns that ticket partly encrypted with the **service account's** password-derived key. The DC does not check that you are allowed to use the service — it will hand a ticket to any valid user. So any domain account can request tickets for service accounts and crack them offline to recover those service accounts' passwords.

The targets are accounts with a **Service Principal Name (SPN)** — these are service accounts (SQL, web, etc.), which notoriously have weak, rarely-rotated passwords. You need **any** valid domain credential to start.

Enumerate SPNs with Impacket's `GetUserSPNs`:

```
kali$ GetUserSPNs.py corp.local/jsmith:Welcome1 -dc-ip 172.16.5.10
ServicePrincipalName           Name     MemberOf   PasswordLastSet
-----------------------------  -------  ---------  -------------------
MSSQLSvc/db01.corp.local:1433  svc_sql             2024-01-02 ...
```

`svc_sql` has an SPN — request its ticket and write the crackable hash out:

```
kali$ GetUserSPNs.py corp.local/jsmith:Welcome1 -dc-ip 172.16.5.10 -request -outputfile tgs.txt
```

`tgs.txt` holds a `$krb5tgs$23$...` hash. The `23` is RC4; crack it with hashcat **mode 13100**:

```
kali$ hashcat -m 13100 tgs.txt rockyou.txt
...
$krb5tgs$23$*svc_sql*...:Summer2024
```

You now have the service account's cleartext password. Those accounts are often privileged, so this frequently leads straight to further access.

## AS-REP roasting: steal the login reply (AS-REP)

AS-REP roasting targets the **very first** step of Kerberos. Normally a user proves they know their password *before* the DC replies (that is "pre-authentication"). But if an account has **"Do not require Kerberos pre-authentication"** set, the DC will send its AS-REP — encrypted with **that user's** password-derived key — to *anyone who asks*, no proof required. So you do not even need a valid credential; you need only a **list of usernames**.

Request AS-REPs for accounts, with no credentials at all (`-no-pass`):

```
kali$ GetNPUsers.py corp.local/ -usersfile users.txt -no-pass -dc-ip 172.16.5.10 -format hashcat
```

Accounts *with* pre-auth required are simply skipped — the tool tells you so, which is useful enumeration in itself:

```
[-] User jsmith doesn't have UF_DONT_REQUIRE_PREAUTH set
[-] User svc_sql doesn't have UF_DONT_REQUIRE_PREAUTH set
```

Any account that *does* have the flag gives you a `$krb5asrep$23$...` hash. Crack it with hashcat **mode 18200**:

```
kali$ hashcat -m 18200 asrep.txt rockyou.txt
```

## The difference, side by side

| | AS-REP roasting | Kerberoasting |
|---|---|---|
| Message stolen | AS-REP (the login reply) | TGS (a service ticket) |
| Encrypted with the key of | the **target user** | the **service account** |
| Credentials you need | **none** — just usernames | any valid domain user |
| Who is vulnerable | accounts with pre-auth disabled | accounts with an SPN |
| hashcat mode (RC4) | **18200** | **13100** |

The memory hook: **AS-REP roasting needs no password but a rarer misconfiguration (pre-auth off); Kerberoasting needs a password but hits the common case (service accounts with SPNs).** In a real assessment you try AS-REP roasting first because it is free, then Kerberoast once you have any foothold credential.

## RC4 versus AES

The `23` in those hashes is RC4 (`etype 23`), the fastest to crack. Modern domains may issue **AES** tickets instead, which use different hashcat modes — **19600**/**19700** for Kerberoast (AES128/256) and **18200** is RC4-only for AS-REP. Attackers often *request* RC4 explicitly to get the weaker, faster-cracking hash, so defenders should watch for RC4 ticket requests in an AES environment as a signal in itself.

## Why it works, and the fixes

Both attacks exist because a password-derived key is handed out to parties who have not proven much. The fixes attack the crackability and the exposure:

- **Long, random service-account passwords** (25+ characters), or better, **Group Managed Service Accounts (gMSA)** whose 120-character passwords rotate automatically — these make offline cracking hopeless. This is the single most effective control against Kerberoasting.
- **Require pre-authentication** on every account; the "do not require" flag should essentially never be set. That removes AS-REP roasting entirely.
- **Enforce AES** and alert on RC4 ticket requests.
- **Honeypot SPN accounts**: a service account with an SPN that no service actually uses should never have its ticket requested, so a request for it is a high-fidelity alert.

## What defenders see

Kerberos TGS requests (event **4769**) for many SPNs in a short window, especially RC4-encrypted ones, flag Kerberoasting; AS-REP requests (event **4768**) for pre-auth-disabled accounts flag AS-REP roasting. Neither produces failed logons on the target accounts — which is exactly why the DC's ticket logs, not the account lockout logs, are where you catch them. Cracking happens entirely on the attacker's machine and is invisible to you, so detection has to live at the point of ticket *request*. Once an attacker has a credential, the natural next step is reusing it laterally, which is [pass-the-hash and friends](/posts/pass-the-hash-overpass-pass-the-ticket/).
