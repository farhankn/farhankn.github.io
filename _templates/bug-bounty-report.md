---
title: "Stored XSS in profile name at Example"
description: One sentence on the bug and its impact.
date: 2026-01-01 12:00:00 +0000
categories: writeups
writeup_type: bugbounty
platform: HackerOne
program: Example
severity: High
weakness: Stored XSS
bounty: $500
status: Resolved, disclosed with permission
tags: [xss]
cover: "<svg onload=alert(document.domain)>"
---

<!-- Publish only after the programme allows disclosure. Remove tokens, cookies, emails and other users' data from requests and screenshots. -->

## Summary

## Steps to reproduce

```http
POST /profile HTTP/1.1
Host: example.com
```

## Impact

## Root cause and fix

## Timeline

| Date | Event |
|------|-------|
| 2026-01-01 | Reported |
