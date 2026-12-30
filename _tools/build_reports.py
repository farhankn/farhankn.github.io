#!/usr/bin/env python3
"""Rebuild assets/data/reports.json, the index behind /reports/.

    git clone --bare --depth 1 https://github.com/bugbountywithmarco/bugbounty-disclosed-reports /tmp/reports.git
    python3 _tools/build_reports.py /tmp/reports.git

Reads the reports straight from git objects, because some file names are too
long to check out on Linux. Only facts about each report are kept, not its text.
"""
import collections
import json
import pathlib
import re
import subprocess
import sys

OUT = pathlib.Path(__file__).resolve().parent.parent / "assets/data/reports.json"
SEVERITIES = ["critical", "high", "medium", "low", "none", ""]

# Handles that do not say whose programme it is.
HANDLES = {"security": "hackerone"}

# The source has no vulnerability type, so it is worked out from the title.
# The first match wins: specific names come before general ones.
TYPES = [
    ("Subdomain takeover", r"(sub-?)?domain\W+take-?\s?over|take-?over of .*(domain|\.com)|dangling (dns|cname)"),
    ("CSRF", r"csrf|xsrf|(cross|cros)[- ]site[- ]request"),
    ("SSRF", r"ssrf|server[- ]side request"),
    ("XXE", r"\bxxe\b|xml external"),
    ("XSS", r"xss|cross[- ]site[- ]script|script injection|javascript injection"),
    ("SQL injection", r"sqli\b|sql[- ]?injection|nosql|\bsql\b.*inject|inject.*\bsql\b"),
    ("Request smuggling", r"smuggling|desync"),
    ("CRLF or header injection", r"crlf|(header|response) (injection|splitting)|host header"),
    ("Prototype pollution", r"prototype pollution"),
    ("Code or command execution", r"\brce\b|remote code|code execution|command (injection|execution)|code injection|arbitrary (code|command)|deseriali|template injection|\bssti\b"),
    ("Path traversal or file read", r"traversal|\blfi\b|\brfi\b|file (inclusion|read|disclosure)|(read|download)\w* (arbitrary|any|local) file"),
    ("Open redirect", r"redirect"),
    ("Clickjacking", r"click-?\s?jack|ui redress|x-frame"),
    ("CORS", r"\bcors\b|cross[- ]origin resource"),
    ("Race condition", r"race condition|\brace\b|toctou"),
    ("Cache poisoning or deception", r"cache (poison|decept)|web cache"),
    ("Access control", r"idor|insecure direct object|access control|authorization|unauthori[sz]ed|privilege|permission|bola\b"),
    ("Denial of service", r"\b(re)?dos\b|\bddos\b|denial[- ]of[- ]service|crash|resource (exhaustion|consumption)"),
    ("Rate limiting", r"rate[- ]?limit|brute[- ]?force|no limit"),
    ("Authentication and sessions", r"account take-?\s?over|\bato\b|authenticat|\b2fa\b|\bmfa\b|two[- ]factor|password|session|log[- ]?in\b|log[- ]?out|oauth|\bsaml\b|\bsso\b|\botp\b|captcha"),
    ("Memory corruption", r"overflow|use[- ]after[- ]free|\buaf\b|out[- ]of[- ]bounds?|\boob\b|memory (corruption|leak|safety)|null (pointer|ptr)|segfault|double[- ]free|type confusion|heap|uninitiali[sz]ed"),
    ("Information disclosure", r"disclos|leak|expos|enumerat|sensitive|reveal"),
    ("Injection, other", r"inject"),
    ("Email and DNS configuration", r"\bspf\b|dmarc|dkim|email spoof|dnssec|zone transfer"),
    ("Cryptography and TLS", r"\bssl\b|\btls\b|crypto|cipher|certificate|\bhsts\b|heartbleed|poodle"),
    ("File upload", r"upload"),
]
TYPES = [(name, re.compile(pattern, re.I)) for name, pattern in TYPES]


def git(repo, *args, stdin=None):
    return subprocess.run(["git", "-C", repo, *args], input=stdin, capture_output=True, check=True).stdout


def blobs(repo):
    entries = git(repo, "ls-tree", "-r", "-z", "HEAD", "reports").decode().split("\0")[:-1]
    ids = [e.split("\t")[0].split()[2] for e in entries]
    data = git(repo, "cat-file", "--batch", stdin="\n".join(ids).encode())
    at = 0
    for _ in ids:
        end = data.index(b"\n", at)
        size = int(data[at:end].split()[2])
        yield data[end + 1:end + 1 + size].decode("utf-8", "replace")
        at = end + size + 2


def parse(text):
    head = text.split("\n## Vulnerability Information", 1)[0]

    def field(name):
        m = re.search(rf"^- \*\*{name}\*\*: *(.*?) *$", head, re.M)
        return "" if not m or m[1] in ("N/A", "None", "null") else m[1]

    title = re.match(r"# *(.*)", head)
    if not title or not field("Report ID").isdigit():
        return None
    title = " ".join(title[1].split())
    severity = field("Severity").lower()
    return {
        "id": int(field("Report ID")), "title": title,
        "severity": severity if severity in SEVERITIES else "",
        "type": next((name for name, rx in TYPES if rx.search(title)), "Other"),
        "team": HANDLES.get(field("Handle"), field("Handle")), "reporter": field("Username"),
        "submitted": field("Submitted")[:10], "disclosed": field("Disclosed")[:10],
    }


def main():
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    repo = sys.argv[1]
    reports, skipped = {}, 0
    for text in blobs(repo):
        r = parse(text)
        if r:
            reports[r["id"]] = r
        else:
            skipped += 1
    rows = sorted(reports.values(), key=lambda r: (r["disclosed"], r["id"]), reverse=True)
    if not rows:
        sys.exit("No reports found; the source layout may have changed. Index left as it was.")

    types = [name for name, _ in TYPES] + ["Other"]
    teams = sorted({r["team"] for r in rows}, key=str.lower)
    meta = {
        "updated": git(repo, "log", "-1", "--format=%cs").decode().strip(),
        "severities": SEVERITIES, "types": types, "teams": teams,
        "columns": ["id", "title", "severity", "type", "team", "reporter", "submitted", "disclosed"],
    }
    dump = lambda v: json.dumps(v, ensure_ascii=False, separators=(",", ":"))
    lines = [dump([r["id"], r["title"], SEVERITIES.index(r["severity"]), types.index(r["type"]),
                   teams.index(r["team"]), r["reporter"], r["submitted"], r["disclosed"]]) for r in rows]
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(dump(meta)[:-1] + ',"reports":[\n' + ",\n".join(lines) + "\n]}\n", encoding="utf-8")
    print(f"{len(rows)} reports, {len(teams)} programmes, {skipped} skipped, {OUT.stat().st_size // 1024} KB")
    for key in ("severity", "type"):
        print(collections.Counter(r[key] for r in rows).most_common())


if __name__ == "__main__":
    main()
