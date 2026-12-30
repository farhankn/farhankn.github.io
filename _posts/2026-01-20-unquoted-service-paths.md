---
layout: post
title:  "Unquoted service paths and weak service permissions"
description: "Why Windows runs the wrong executable when a service path has spaces and no quotes, how to find it, and the related weak-permissions case."
date:   2026-01-20 09:00:00 +0000
categories: tutorials
tags: [privilege escalation, windows, oscp]
---

The unquoted service path is the first Windows privilege escalation most people learn, because the bug is almost comic: Windows is handed an ambiguous file path, guesses, and guesses in a way an attacker can predict. It is less common than it was, but it still turns up in third-party software, and the related "weak service permissions" case is everywhere. Only on systems you are authorised to test.

## Why Windows runs the wrong file

A Windows service stores the command used to launch it. When that path contains **spaces** and is **not wrapped in quotes**, Windows has to decide where the executable name ends. Its rule is to try each possibility in turn, inserting `.exe` at every space:

```
Configured path:  C:\Program Files\Vuln App\service.exe

Windows tries, in order:
  C:\Program.exe
  C:\Program Files\Vuln.exe
  C:\Program Files\Vuln App\service.exe   <-- the intended one
```

Services run as **LocalSystem**, so whichever of those Windows finds first is executed *as SYSTEM*. If you can write `C:\Program.exe`, or `C:\Program Files\Vuln.exe`, your binary runs with the highest privileges on the box. The intended target is only reached if the earlier guesses do not exist — so you simply make an earlier one exist.

## Find one

List services whose path has a space and no quotes, skipping the Windows directory (its services are fine):

```
C:\> wmic service get name,displayname,pathname,startmode | findstr /i /v "C:\Windows\\"
VulnApp   Vulnerable App   C:\Program Files\Vuln App\service.exe   Auto
```

`sc qc VulnApp` confirms the `BINARY_PATH_NAME` is unquoted and shows the account it runs under. PowerShell does the same search:

```
C:\> Get-CimInstance Win32_Service | ? { $_.PathName -notlike '"*' -and $_.PathName -like '* *' -and $_.PathName -notlike 'C:\Windows\*' }
```

An unquoted path with spaces is necessary but not sufficient — you also need to be able to **write** to one of the earlier directories, and to **restart** the service.

## Check you can write, and exploit

Check the permissions on each candidate directory with `icacls`. You are looking for your user, `Users`, `Everyone` or `Authenticated Users` holding write (`W`), modify (`M`) or full (`F`):

```
C:\> icacls "C:\Program Files\Vuln App"
C:\Program Files\Vuln App  BUILTIN\Users:(OI)(CI)(M)      <-- Users can Modify: writable
```

`Users:(M)` there means any user can drop a file in that directory. Place your payload at the hijack name — for `C:\Program Files\Vuln App\service.exe` the writable-directory hijack is `C:\Program Files\Vuln App\Vuln.exe` (or `C:\Program.exe` if `C:\` is writable, which it usually is not):

```
C:\> copy C:\Temp\payload.exe "C:\Program Files\Vuln App\Vuln.exe"
```

A quick payload is an `msfvenom` service executable, or one that adds you to the administrators group. Then restart the service so Windows re-resolves the path and runs your file as SYSTEM:

```
C:\> sc stop VulnApp & sc start VulnApp
```

If you cannot restart it directly, check whether its start mode is `Auto` and a reboot is plausible, or whether you have the `SERVICE_START`/`SERVICE_STOP` rights (next section). Note that a payload launched this way must behave like a service or Windows will kill it after ~30 seconds — do your work (spawn a shell, add a user) immediately on start.

## The sibling bug: weak service permissions

Even with a perfectly quoted path, a service can be misconfigured so that **you can reconfigure the service itself**. If your user holds `SERVICE_CHANGE_CONFIG` over a service that runs as SYSTEM, you do not need any path trick — you just point the service at your binary. Check with `accesschk` (Sysinternals):

```
C:\> accesschk.exe -uwcqv "Authenticated Users" *
RW VulnApp2
    SERVICE_CHANGE_CONFIG       <-- we can rewrite its binpath
```

Then rewrite the binary path and restart:

```
C:\> sc config VulnApp2 binpath= "C:\Temp\payload.exe"
C:\> sc stop VulnApp2 & sc start VulnApp2
```

Mind the exact syntax: `binpath=` with a space *after* the equals sign is a `sc` quirk, and getting it wrong is the usual reason "it didn't work". Related weak-permission variants worth checking: write access to the service's *executable file* itself (overwrite it directly), and write access to the registry key under `HKLM\SYSTEM\CurrentControlSet\Services\<name>` (edit `ImagePath`).

## Why the fix is trivial

Quote the path. That is the entire fix for the first bug:

```
"C:\Program Files\Vuln App\service.exe"
```

With quotes, Windows treats the whole string as one path and never guesses, so no earlier filename is ever consulted. For the permissions bug, the fix is least privilege on the service: no non-admin should hold `SERVICE_CHANGE_CONFIG`, write access to the service binary, or write access to any directory on its path. Both are things to *audit for* — `winPEAS` flags unquoted paths and weak service ACLs automatically, which is how they are usually found in practice.

## What defenders see

A service binary changing on disk, `sc config` altering a `binpath`, and a service executable spawning `cmd.exe` or `powershell.exe` as SYSTEM are the signals. Baselining service configurations and alerting on changes catches the reconfiguration case; application allow-listing stops the planted binary from running even when the path resolves to it. Reviewing third-party installers for unquoted paths before deployment removes the first bug before it ships.
