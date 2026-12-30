---
title: "Coding challenges"
lead: "Data structures, Big-O and regular expressions, then eight security challenges solved in Python."
order: 8
level: 3
---

## Coding & Algorithms Concepts

### 1. Control flow

**Headline:** Control flow is how a program decides *which* statements run and in *what order* — branches (`if/elif/else`), loops, function calls, exceptions, and short-circuit boolean evaluation.

**Depth:** The important interview nuance is *short-circuiting*: in `if user and user.is_admin`, Python never evaluates `user.is_admin` if `user` is falsy — this is both an idiom (safe attribute access) and a security-relevant behavior (avoids `NoneType` crashes, and can leak timing information). Exceptions are control flow too: Python prefers EAFP ("easier to ask forgiveness than permission") over LBYL ("look before you leap"), e.g. `try: d[k] except KeyError` rather than `if k in d`. `try/finally` guarantees cleanup (closing sockets, releasing locks) even on exception — critical for resource safety.

**Follow-up trap:** *"What's the difference between `==` and `is`?"* — `==` calls `__eq__` (value equality); `is` compares object identity (same memory address). `if x is None` is correct; `if x == None` is a code smell. A classic gotcha: small ints (-5..256) and interned strings are cached, so `is` may *accidentally* work and mislead you.

### 2. Loops

**Headline:** `for` iterates over an iterable; `while` repeats until a condition is false. Prefer `for` + iterators over manual index management.

**Depth:** Python `for` loops call `iter()` then `next()` under the hood until `StopIteration`. Know `break` (exit), `continue` (skip to next), and the underused `for/else` — the `else` runs only if the loop completed *without* `break` (useful for search-not-found logic). Avoid mutating a list while iterating it (skips elements or raises); iterate a copy (`for x in list(items)`) or build a new list. `enumerate()` gives index+value; `zip()` iterates parallel sequences and stops at the shortest.

**Follow-up trap:** *"What's the time cost of `for x in my_list: if x in other_list`?"* — O(n·m) because `in` on a list is O(m) linear scan. Convert `other_list` to a `set` first → O(n) overall. This nested-membership trap is the single most common performance bug in interviews.

### 3. Dictionaries / Hash tables

**Headline:** A dict is a hash table: keys are hashed to an index in an underlying array of buckets, giving **amortized O(1)** insert/lookup/delete.

**Depth (internal structure):** The dict computes `hash(key)`, maps it (mask/modulo) to a slot in a contiguous array. Collisions — two keys landing in the same slot — are resolved either by **chaining** (each bucket holds a linked list / small list of entries) or **open addressing / probing** (CPython uses open addressing with perturbation probing). When the table gets ~2/3 full it **resizes** (allocates a bigger array and rehashes everything) — that single insert is O(n), but amortized over many inserts it's still O(1). Worst case is O(n) if all keys collide (adversarial hash collisions → *hash-flooding DoS*, mitigated by SipHash randomization of `str`/`bytes` hashing, seeded per-process; `PYTHONHASHSEED`). Keys must be **hashable** (immutable + consistent `__hash__`/`__eq__`): `tuple` yes, `list` no. Since Python 3.7, dicts preserve **insertion order** as a language guarantee.

**Follow-up trap:** *"Why can't a list be a dict key but a tuple can?"* — Mutability. If a key's hash could change after insertion, the table could never find it again. Tuples are immutable (as long as their contents are hashable). Also: *"O(1) — really?"* — say **amortized** O(1) average; worst case O(n) under collisions or during resize.

### 4. Arrays (and Python lists)

**Headline:** An array is a contiguous block of memory with O(1) index access; Python's `list` is a *dynamic array* of pointers.

**Depth:** True arrays (C, `numpy`, Python's `array` module) store homogeneous fixed-width elements contiguously → cache-friendly, O(1) random access, O(n) insert/delete in the middle (shifting). Python `list` over-allocates capacity so `append` is **amortized O(1)** (occasional O(n) growth/copy). `insert(0, x)` and `pop(0)` are O(n) because everything shifts — use `collections.deque` for O(1) ends. Indexing is O(1); `x in list` is O(n).

**Follow-up trap:** *"append vs insert(0) cost?"* → append amortized O(1), insert(0) O(n). *"List vs array module vs numpy?"* → list = flexible/heterogeneous/pointers; `array` = compact homogeneous; numpy = vectorized C-backed math.

### 5. Stacks (and queues)

**Headline:** A stack is LIFO (last-in-first-out); a queue is FIFO. Both are O(1) push/pop at the correct end.

**Depth:** Use a Python `list` as a stack (`append`/`pop` at the end, both amortized O(1)). For a queue use `collections.deque` (`append`/`popleft`, both O(1)) — never `list.pop(0)` (O(n)). Stacks power DFS, expression parsing/balanced-bracket checks, undo, and the **call stack** itself (each function call pushes a frame). Queues power BFS and producer/consumer pipelines (`queue.Queue` is thread-safe).

**Follow-up trap:** *"How do you detect balanced parentheses?"* — push opens, pop+match on closes, stack must be empty at end. *"Stack overflow?"* — unbounded recursion exhausts the call stack (Python raises `RecursionError` at ~1000 frames, `sys.setrecursionlimit`).

### 6. SQL / relational tables

**Headline:** A relational table is rows (records) × typed columns, with a primary key for identity and indexes (usually B-trees) for fast lookup.

**Depth:** Know the shape of a query: `SELECT cols FROM t WHERE pred JOIN … GROUP BY … HAVING … ORDER BY … LIMIT`. An **index** turns an O(n) full-table scan into O(log n) — but write cost and storage go up. Normalization removes redundancy (avoids update anomalies); denormalization trades storage for read speed. ACID transactions give atomicity/consistency/isolation/durability. **Security angle you must raise unprompted:** *never* build SQL by string concatenation — use **parameterized queries / prepared statements** (`cursor.execute("… WHERE u=?", (name,))`). String interpolation → SQL injection.

**Follow-up trap:** *"INNER vs LEFT JOIN?"* — inner keeps only matching rows; left keeps all left rows, NULL-filling non-matches. *"How does an index speed WHERE?"* — B-tree ordered structure → range + equality in O(log n).

### 7. Bigtable / wide-column & NoSQL

**Headline:** Bigtable is Google's distributed, sparse, sorted **wide-column** store: a map indexed by (row key, column family:qualifier, timestamp) → cell value, partitioned into row-key-ordered *tablets* across many machines.

**Depth:** Contrast with SQL: no joins, no multi-row ACID (single-row atomicity), schema-flexible (sparse — absent columns cost nothing), and it scales horizontally to petabytes. Data is **sorted by row key**, so range scans are efficient and *row-key design determines hotspotting* — sequential keys (e.g. timestamps) create a hot tablet; you salt/hash the prefix to spread writes. It's the ancestor of HBase; DynamoDB/Cassandra are cousins (partition key + sort key). Choose it for massive scale + simple access patterns; choose SQL for rich queries + strong consistency + relationships.

**Follow-up trap:** *"When would you NOT use Bigtable/NoSQL?"* — when you need ad-hoc joins, multi-entity transactions, or complex relational integrity. *"Why does row-key design matter?"* — locality + hotspot avoidance.

### 8. Sorting — quicksort vs merge sort

**Headline:** Both are comparison sorts; merge sort is a stable, guaranteed O(n log n) but O(n) extra space; quicksort is in-place average O(n log n) but O(n²) worst case and not stable.

**Depth:**
- **Merge sort:** divide list in half, recursively sort, merge two sorted halves. Time O(n log n) *always* (best/avg/worst). Space O(n) for the merge buffers. **Stable** (equal elements keep original order). Great for linked lists and external/on-disk sorting.
- **Quicksort:** pick a pivot, partition into <pivot / >pivot, recurse. Average O(n log n), **worst O(n²)** when the pivot is consistently bad (e.g. already-sorted input with first-element pivot). In-place → O(log n) stack space. Not stable. Mitigate worst case with randomized or median-of-three pivots.
- **Python's `sorted`/`.sort()` = Timsort:** hybrid merge+insertion, stable, O(n log n) worst case, adaptive (near-O(n) on partially sorted data).

**Follow-up trap:** *"What is stability and why care?"* — stable = equal keys preserve input order; matters when sorting by a secondary key after a primary (multi-pass sort). *"Quicksort worst case and fix?"* — O(n²) on adversarial/sorted input; randomize pivot. *"Space of merge sort?"* — O(n), which is the reason quicksort is often preferred despite the worse worst case.

### 9. Searching — binary vs linear

**Headline:** Linear search is O(n) and works on anything; binary search is O(log n) but **requires sorted data**.

**Depth:** Binary search halves the range each step (`lo/mid/hi`), so a billion sorted items take ~30 comparisons. The prerequisite (sorted) is the whole trap — sorting first is O(n log n), so a *single* search is not worth sorting; *many* searches are. Off-by-one errors (`mid = lo + (hi-lo)//2` to avoid overflow in other languages; `<=` vs `<` in the loop condition) are the classic bugs. Python's `bisect` module gives correct binary search / insertion-point in the stdlib. Hashing (dict/set) beats both at O(1) average when you don't need ordering/range queries.

**Follow-up trap:** *"When is O(n) linear better than O(log n) binary?"* — small n, unsorted data, or when sorting cost isn't amortized over enough searches; also linked lists (no O(1) random access defeats binary search).

### 10. Big-O — time AND space

**Headline:** Big-O describes how cost grows with input size *asymptotically*, ignoring constants; you must reason about **both time and space (auxiliary memory)**.

**Depth:** Common classes: O(1) < O(log n) < O(n) < O(n log n) < O(n²) < O(2ⁿ) < O(n!). Distinguish **time** (operations) from **space** (extra memory beyond input). Recursion has hidden space cost = call-stack depth (recursive DFS is O(h) space). A hash-based dedup is O(n) time but also O(n) space — the space/time tradeoff is the interview's favorite theme. Mention best/average/worst (quicksort avg O(n log n), worst O(n²)) and *amortized* (dynamic-array append). Big-O drops constants and lower terms: O(2n+100) = O(n), but constants matter in practice.

**Follow-up trap:** *"You made it O(n) time — what did it cost?"* — often O(n) space (a set/dict). *"Difference between O and Θ?"* — O is an upper bound, Θ is a tight bound; interviewers say "O" but usually mean tight.

### 11. Regular expressions (and ReDoS)

**Headline:** A regex describes a pattern; a well-written one matches in O(n) over the input, but a poorly written one can blow up exponentially — **catastrophic backtracking / ReDoS** is a real DoS vulnerability.

{% include lab.html id="redos" %}

**Depth:** Regex engines like Python's `re` are *backtracking* engines (not pure DFAs). Nested/overlapping quantifiers over the same characters — e.g. `(a+)+$`, `(a|a)*`, `(.*)*` — create exponentially many ways to match, so an input like `"aaaaaaaaaX"` forces the engine to try 2ⁿ paths. This is a **security issue**: an attacker sends a crafted string to a validation regex and pins a CPU core (denial of service). Defenses: avoid nested quantifiers, make sub-patterns mutually exclusive, anchor and bound (`{0,64}`), set timeouts / offload, or use a linear-time engine like Google's RE2 (`pyre2`) which forbids backtracking constructs. Precompile with `re.compile`; use raw strings `r"…"`; know `search` vs `match` vs `fullmatch`, groups `()`, non-capturing `(?:)`, char classes, anchors `^$\b`, and greedy `*` vs lazy `*?`.

**Follow-up trap:** *"Show me a regex that's dangerous."* — `^(\w+)*$` against `"aaaa…!"`. *"How do you validate an email safely?"* — a simple bounded pattern + length cap, not a monster RFC-5322 regex; and prefer a library.

### 12. Recursion

**Headline:** Recursion solves a problem by calling itself on a smaller subproblem until a base case; elegant for trees/divide-and-conquer, but each call consumes stack space.

**Depth:** Every recursive call pushes a frame → space is O(depth). Python has **no tail-call optimization** and a default recursion limit (~1000), so deep/linear recursion (e.g. recursing per list element) risks `RecursionError`. Convert to iteration with an explicit stack, or use memoization/DP to collapse exponential recursion (naive Fibonacci is O(2ⁿ); memoized is O(n)). Recursion shines where depth is logarithmic (balanced tree traversal, binary search, merge/quick sort) or where the structure is naturally recursive (JSON, filesystem walk, parsers).

**Follow-up trap:** *"When would you avoid recursion?"* — deep/unbounded depth (risk of stack overflow), hot loops (call overhead), or when an iterative version is clearer. *"Fix slow recursive Fibonacci?"* — `functools.lru_cache` (memoize) or bottom-up iteration.

### 13. Python specifics

**Headline:** Python is dynamically typed, high-level, and expressive; you trade raw speed (interpreted, GIL) for developer velocity, safety (memory-managed), and a huge stdlib.

**Depth — the pieces interviewers probe:**
- **List comprehensions:** `[f(x) for x in xs if cond]` — concise, faster than an equivalent append loop (bytecode-optimized), but eager (builds the whole list in memory).
- **Generators / iterators:** `(f(x) for x in xs)` or a function with `yield` — **lazy**, produce one item at a time, O(1) memory, ideal for streaming huge logs/files. An *iterator* implements `__next__`; a *generator* is the easy way to make one. This laziness is exactly why the log parser below streams line-by-line.
- **Slicing `seq[start:stop:step]`:** half-open `[start, stop)`; negatives count from the end; `step` can reverse (`s[::-1]`) or stride (`s[::2]`). Slicing a list creates a *copy* (O(k) space); slicing bytes/str likewise. `s[:]` shallow-copies.
- **Dynamic typing:** types attach to values not names; enables duck typing but shifts type errors to runtime — mitigate with type hints + `mypy`.
- **Python vs C/Java tradeoffs:** Python = interpreted, garbage-collected, dynamically typed, GIL limits CPU-bound threading (use `multiprocessing` or async I/O). C/Java = compiled/JIT, statically typed, faster, manual/JVM memory, true parallel threads. Choose Python for glue, scripting, security tooling, data, prototyping; drop to C/Rust or numpy for hot paths.

**Follow-up trap:** *"List comp vs generator — when each?"* — comp when you need the materialized list / random access / reuse; generator when you iterate once over something large (memory). *"What does the GIL mean for a port scanner?"* — threads are fine for **I/O-bound** work (sockets block, releasing the GIL); use processes/async for CPU-bound work. *"Does slicing copy?"* — yes for list/str/bytes; numpy slices are *views* (no copy) — a common bug source.

## Security Coding Challenges (worked solutions)

> All code targets Python 3.10+ and prefers the standard library. Each block is self-contained and runnable. Security caveats are called out because *raising them unprompted* is what separates a security engineer from a coder.

### Challenge 1 — Substitution / shift cipher (+ text→emoji cipher)

{% include lab.html id="shift" %}

**Approach:** A Caesar/shift cipher maps each letter to one `k` positions away (mod 26). A general monoalphabetic substitution uses a permutation of the alphabet. The emoji cipher is just a substitution whose target alphabet is a set of emoji.

**Pseudocode:**
```
for each char c:
    if c is a letter: output alphabet[(index(c) + k) mod 26], preserving case
    else: output c unchanged
```

**Complexity:** O(n) time, O(n) output space.

**Security caveats:** These are **toys, not cryptography.** Substitution ciphers fall instantly to frequency analysis; shift ciphers have only 25 keys (brute-forceable by hand). Never use for confidentiality — for real work use vetted AEAD (`cryptography` library: AES-GCM / ChaCha20-Poly1305, or libsodium). "Don't roll your own crypto" is the required soundbite.

```python
import string

def shift_cipher(text: str, k: int, decrypt: bool = False) -> str:
    """Caesar shift by k (mod 26), preserving case and non-letters."""
    if decrypt:
        k = -k
    out = []
    for c in text:
        if c.isalpha():
            base = ord('A') if c.isupper() else ord('a')
            out.append(chr((ord(c) - base + k) % 26 + base))
        else:
            out.append(c)
    return ''.join(out)

def make_substitution(key_alphabet: str):
    """Return (encrypt, decrypt) fns for a monoalphabetic substitution.
    key_alphabet must be a 26-char permutation of a-z."""
    key = key_alphabet.lower()
    assert sorted(key) == sorted(string.ascii_lowercase), "key must be a permutation of a-z"
    enc_map = {p: c for p, c in zip(string.ascii_lowercase, key)}
    dec_map = {c: p for p, c in enc_map.items()}
    def _apply(m, text):
        return ''.join(
            (m[ch.lower()].upper() if ch.isupper() else m[ch.lower()])
            if ch.isalpha() else ch
            for ch in text
        )
    return (lambda t: _apply(enc_map, t), lambda t: _apply(dec_map, t))

# Text -> emoji cipher (reversible substitution over a fixed alphabet).
_EMOJI_TABLE = [
    "🍎","🍌","🍇","🍓","🍒","🍑","🥝","🍍","🥥","🥭","🌰","🥕","🌽","🥦",
    "🍄","🧀","🥨","🍞","🥐","🧁","🍩","🍪","🍫","🍬","🍭","🍯",
]  # 26 distinct emoji, index i <-> letter chr(ord('a')+i)

def text_to_emoji(text: str) -> str:
    out = []
    for c in text:
        if c.isalpha():
            out.append(_EMOJI_TABLE[ord(c.lower()) - ord('a')])
        else:
            out.append(c)
    return ''.join(out)

def emoji_to_text(s: str) -> str:
    rev = {e: chr(ord('a') + i) for i, e in enumerate(_EMOJI_TABLE)}
    # Greedy longest-match not needed since emoji are distinct code-point sequences;
    # iterate grapheme-ish by scanning tokens separated by original non-alpha chars.
    out, i = [], 0
    # simple approach: replace each known emoji
    for token in s:
        out.append(rev.get(token, token))
    return ''.join(out)

if __name__ == "__main__":
    print(shift_cipher("Attack at Dawn!", 3))            # Dwwdfn dw Gdzq!
    print(shift_cipher(shift_cipher("Hello", 5), 5, decrypt=True))  # Hello
    print(text_to_emoji("hi"))                            # two emoji
```

> Note: robust emoji round-tripping needs grapheme-cluster segmentation (some emoji are multi-code-point with ZWJ/variation selectors). The table above uses mostly single-code-point emoji to keep the demo correct.

### Challenge 2 — Log parser: extract domains / executables / timestamps via regex (streaming)

**Approach:** Read the file **line by line** (generator/iterator → O(1) memory regardless of file size), apply precompiled regexes for timestamp, domain, and executable, and yield structured records. Streaming is the security-relevant choice: logs are huge and you must never `.read()` a multi-GB file into RAM.

**Pseudocode:**
```
compile regexes once
for line in file:            # lazy iteration
    ts   = TS_RE.search(line)
    doms = DOMAIN_RE.findall(line)
    exes = EXE_RE.findall(line)
    if any: yield {ts, doms, exes, raw}
```

**Complexity:** O(n) in total input bytes, O(1) working memory (plus per-line). Regexes are anchored/bounded to stay linear.

**Security caveats:** (a) Keep patterns simple/bounded to avoid **ReDoS** on attacker-influenced log content. (b) Treat log lines as **untrusted** — don't `eval`/format them into shells or SQL. (c) Beware log injection (embedded newlines/ANSI) when re-emitting. (d) Domains in logs may be defanged (`hxxp`, `[.]`) — normalize deliberately, and never auto-resolve/GET extracted IOCs from a live analysis box.

```python
import re
from typing import Iterator, Dict, Any

# Bounded, non-catastrophic patterns.
TS_RE = re.compile(
    r"(?P<ts>\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)"
)
# domain: label(.label)+ with a plausible TLD; length-bounded labels prevent blowup.
DOMAIN_RE = re.compile(
    r"\b(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.){1,10}[a-zA-Z]{2,24}\b"
)
# executables: a filename ending in a common executable/script extension.
EXE_RE = re.compile(
    r"\b[\w.\-]{1,120}\.(?:exe|dll|ps1|bat|cmd|sh|py|scr|jar|vbs|msi|elf|bin)\b",
    re.IGNORECASE,
)

def parse_log_stream(path: str) -> Iterator[Dict[str, Any]]:
    with open(path, "r", encoding="utf-8", errors="replace") as fh:
        for lineno, line in enumerate(fh, 1):          # streaming, O(1) memory
            ts = TS_RE.search(line)
            domains = DOMAIN_RE.findall(line)
            exes = EXE_RE.findall(line)
            if ts or domains or exes:
                yield {
                    "line": lineno,
                    "timestamp": ts.group("ts") if ts else None,
                    "domains": sorted(set(domains)),
                    "executables": sorted(set(exes)),
                    "raw": line.rstrip("\n"),
                }

if __name__ == "__main__":
    import sys
    for rec in parse_log_stream(sys.argv[1]):
        print(rec["timestamp"], rec["domains"], rec["executables"])
```

### Challenge 3 — Basic web scraper

**Approach:** Fetch a page over HTTP, parse HTML, extract links/text. Use `urllib`/`requests` + `html.parser` (stdlib) or BeautifulSoup. The interview point is *responsible* scraping.

**Pseudocode:**
```
check robots.txt (urllib.robotparser) -> allowed?
if allowed: GET url with a real User-Agent + timeout
parse HTML, collect <a href> and text
sleep between requests (rate limit)
```

**Complexity:** Network-bound; parsing is O(size of HTML).

**Security / legal / ethics caveats (say these unprompted):** (1) **Respect `robots.txt`** — programmatically check it. (2) **Rate-limit** (delay + concurrency cap) to avoid hammering / accidental DoS. (3) **Legality / ToS:** many sites prohibit scraping in their Terms; scraping PII or copyrighted content, or bypassing auth/paywalls, can be unlawful (CFAA-adjacent concerns). Only scrape data you're authorized to access. (4) Set timeouts, validate/limit response size, and treat fetched HTML as untrusted (no `eval`, sanitize before storing/displaying). (5) Identify yourself honestly in the User-Agent.

```python
import time
import urllib.request
import urllib.robotparser
from html.parser import HTMLParser
from urllib.parse import urljoin, urlparse

class LinkExtractor(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []
    def handle_starttag(self, tag, attrs):
        if tag == "a":
            for k, v in attrs:
                if k == "href" and v:
                    self.links.append(v)

def can_fetch(url: str, ua: str) -> bool:
    parts = urlparse(url)
    robots = f"{parts.scheme}://{parts.netloc}/robots.txt"
    rp = urllib.robotparser.RobotFileParser()
    try:
        rp.set_url(robots)
        rp.read()
    except Exception:
        return False   # fail closed if robots is unreadable
    return rp.can_fetch(ua, url)

def scrape(url: str, ua: str = "ResearchBot/1.0 (+contact@example.com)",
           delay: float = 1.0, max_bytes: int = 2_000_000):
    if not can_fetch(url, ua):
        raise PermissionError(f"robots.txt disallows fetching {url}")
    req = urllib.request.Request(url, headers={"User-Agent": ua})
    with urllib.request.urlopen(req, timeout=10) as resp:
        html = resp.read(max_bytes).decode("utf-8", errors="replace")
    time.sleep(delay)                        # be polite / rate-limit
    p = LinkExtractor()
    p.feed(html)
    return [urljoin(url, href) for href in p.links]

if __name__ == "__main__":
    for link in scrape("https://example.com/"):
        print(link)
```

### Challenge 4 — Concurrent TCP port scanner + port-scan detector

**Approach (scanner):** Attempt a TCP connect to each target port; open ports complete the handshake. Ports are **I/O-bound**, so a thread pool gives real concurrency in Python despite the GIL (blocking `connect` releases it). Bound concurrency and set timeouts.

**Approach (detector):** From the *defender's* side, port scanning shows up as many distinct destination ports (or hosts) from one source in a short window, often with lots of failed/RST connections. Detect with a sliding-window count of unique ports per source IP over threshold.

**Complexity:** Scanner: O(#ports / concurrency) wall-clock; O(1) memory per task. Detector: O(events) time, O(unique sources × window) memory.

**Security caveats (critical):** **Only scan hosts you own or are explicitly authorized to test** (written scope). Unauthorized scanning may violate the CFAA / Computer Misuse Act and provider ToS, and *will* trip IDS. `localhost`/lab ranges only for demos. A full SYN/stealth scan needs raw sockets/root and is what nmap does — the connect-scan below is the benign, portable version.

```python
# --- Scanner (authorized targets only!) ---
import socket
from concurrent.futures import ThreadPoolExecutor, as_completed

def probe(host: str, port: int, timeout: float = 0.5):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.settimeout(timeout)
        return port if s.connect_ex((host, port)) == 0 else None  # 0 == open

def scan(host: str, ports, workers: int = 100):
    open_ports = []
    with ThreadPoolExecutor(max_workers=workers) as ex:
        futs = {ex.submit(probe, host, p): p for p in ports}
        for f in as_completed(futs):
            r = f.result()
            if r is not None:
                open_ports.append(r)
    return sorted(open_ports)

# --- Detector (blue-team side) ---
import time
from collections import defaultdict, deque

class PortScanDetector:
    """Flags a source IP that touches > threshold distinct dst ports within window secs."""
    def __init__(self, threshold: int = 20, window: float = 10.0):
        self.threshold = threshold
        self.window = window
        self.events = defaultdict(deque)   # src_ip -> deque[(ts, dport)]

    def observe(self, src_ip: str, dport: int, ts: float | None = None) -> bool:
        ts = ts if ts is not None else time.time()
        dq = self.events[src_ip]
        dq.append((ts, dport))
        cutoff = ts - self.window
        while dq and dq[0][0] < cutoff:
            dq.popleft()
        distinct = {p for _, p in dq}
        return len(distinct) > self.threshold   # True => likely scan

if __name__ == "__main__":
    print("open on localhost:", scan("127.0.0.1", range(1, 1025)))
    d = PortScanDetector(threshold=5, window=5)
    alert = any(d.observe("10.0.0.9", p) for p in range(20, 40))
    print("scan detected:", alert)
```

### Challenge 5 — SSH "botnet" framework — conceptual, framed DEFENSIVELY

> **No weaponized code.** Below is how such a framework works and, more importantly, **how to detect and defend** against it. Credential-spraying / C2 tooling is deliberately omitted.

**How an SSH-based botnet works (conceptually):**
- **Initial access:** compromised SSH accounts via credential stuffing / password spraying against exposed `:22`, reused/weak passwords, or stolen keys.
- **Command & control (C2):** each bot beacons to a controller (could itself be SSH, or HTTP/DNS/IRC) to receive tasks; SSH tunnels/`-R` reverse forwards are abused to pivot and exfiltrate.
- **Propagation:** worms harvest `known_hosts`, agent-forwarded keys, and `~/.ssh` configs to hop laterally to trusted hosts.
- **Persistence:** authorized_keys implants, cron jobs, modified `sshd` configs.
- **Actions:** the controller fans out jobs (DDoS, mining, further scanning) to the fleet.

**Detection (blue team):**
- **Auth telemetry:** spikes in `Failed password` / `Invalid user` in `/var/log/auth.log` (spraying), many sources → one host or one source → many hosts (see detector pattern in Challenge 4). Alert on successful login *after* a burst of failures.
- **Behavioral:** logins from unusual geos/ASNs/times; new `authorized_keys` entries; `sshd` config changes (file-integrity monitoring); unexpected reverse tunnels (`-R`) and long-lived outbound connections (beaconing at regular intervals — low jitter is a tell).
- **Network:** egress to known-bad IPs/domains, periodic beacon cadence, DNS anomalies.

**Defenses:**
- **Kill passwords:** SSH **key-based auth only** (`PasswordAuthentication no`), plus MFA for interactive access.
- **Reduce exposure:** don't expose `:22` to the internet — put it behind a bastion/VPN/Zero-Trust; allowlist source IPs; change nothing security-by-obscurity-wise but do use `AllowUsers`/`AllowGroups`.
- **Rate-limit & lockout:** `fail2ban`/`sshguard`, `MaxAuthTries`, `MaxStartups`, PAM `faillock`.
- **Least privilege:** no shared accounts, `PermitRootLogin no`, per-host CA-signed short-lived certs (SSH certificates) instead of static keys.
- **Detect implants:** FIM on `~/.ssh/authorized_keys` and `sshd_config`; centralized logging + SIEM correlation; EDR for beaconing.
- **Contain:** network segmentation so a compromised host can't SSH freely; disable agent forwarding unless needed.

**Detector sketch (log-driven, defensive):**
```python
import re
from collections import defaultdict, deque
import time

FAIL_RE = re.compile(r"Failed password for (?:invalid user )?(?P<user>\S+) from (?P<ip>\d+\.\d+\.\d+\.\d+)")
OK_RE   = re.compile(r"Accepted \S+ for (?P<user>\S+) from (?P<ip>\d+\.\d+\.\d+\.\d+)")

def detect_spray(auth_log_path: str, fail_threshold: int = 10, window: float = 60.0):
    """Yield alerts when an IP exceeds fail_threshold failures in window, esp. if followed by success."""
    fails = defaultdict(deque)   # ip -> deque[ts]
    with open(auth_log_path, errors="replace") as fh:
        for line in fh:                       # streaming
            ts = time.time()                  # real parser would read the syslog ts
            m = FAIL_RE.search(line)
            if m:
                ip = m.group("ip")
                dq = fails[ip]; dq.append(ts)
                while dq and dq[0] < ts - window:
                    dq.popleft()
                if len(dq) >= fail_threshold:
                    yield ("BRUTEFORCE_SUSPECTED", ip, len(dq))
                continue
            s = OK_RE.search(line)
            if s and len(fails.get(s.group("ip"), ())) >= fail_threshold:
                yield ("SUCCESS_AFTER_FAILURES", s.group("ip"), s.group("user"))
```

### Challenge 6 — Password brute-force — DEFENSIVE demo against a *local hash you control*

> Demonstrated **only** against a hash we generate ourselves, to teach why weak passwords + fast hashes are dangerous. Never run against systems/accounts you don't own.

**Approach:** Generate a salted hash locally, then show a dictionary attack recovering a weak password — illustrating (a) why fast hashes (MD5/SHA-1/unsalted) are catastrophic and (b) why you must use slow, salted KDFs and account lockout.

**Complexity:** O(#candidates × cost-per-hash). The *entire defense* is making cost-per-hash high (KDF work factor) and bounding #candidates (lockout/rate-limit).

**Security caveats:**
- **Storage:** never store plaintext or fast hashes. Use a **slow, salted, memory-hard KDF**: Argon2id (preferred), scrypt, or bcrypt; PBKDF2-HMAC-SHA256 (stdlib `hashlib`) with high iterations if nothing else. Per-user random salt defeats rainbow tables; pepper (secret key) adds defense-in-depth.
- **Account defenses:** rate limiting, exponential backoff, **account lockout / faillock** after N failures, CAPTCHA, MFA, credential-stuffing detection, breached-password checks (k-anonymity HIBP API).
- **Ethics:** offline cracking is legal only on hashes you're authorized to test (your own, or in a sanctioned pentest/CTF).

```python
import hashlib, os, hmac

def hash_password(password: str, salt: bytes | None = None, iterations: int = 200_000):
    """Slow, salted PBKDF2-HMAC-SHA256. (Argon2id via `argon2-cffi` is better in prod.)"""
    salt = salt or os.urandom(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, iterations)
    return salt, dk

def verify(password: str, salt: bytes, expected: bytes, iterations: int = 200_000) -> bool:
    _, dk = hash_password(password, salt, iterations)
    return hmac.compare_digest(dk, expected)   # constant-time compare

def dictionary_attack(salt: bytes, target: bytes, wordlist, iterations: int = 200_000):
    """Defensive demo: recover a weak password from a hash WE created."""
    for i, word in enumerate(wordlist, 1):
        if verify(word, salt, target, iterations):
            return word, i        # found + how many tries
    return None, len(list(wordlist))

if __name__ == "__main__":
    # We control this secret purely to demonstrate.
    salt, target = hash_password("password123")
    guesses = ["letmein", "admin", "qwerty", "password123", "hunter2"]
    found, tries = dictionary_attack(salt, target, guesses)
    print(f"recovered={found!r} after {tries} guesses")
    print("Lesson: a weak password fell to a tiny wordlist. "
          "Defenses: Argon2id/bcrypt, per-user salt, lockout, rate-limit, MFA.")
```

### Challenge 7 — PDF metadata extractor (mini forensics tool, `pypdf`)

**Approach:** PDFs carry a `/Info` dictionary (Author, Producer, Creator, CreationDate, ModDate) and often XMP metadata — valuable in forensics/IR for authorship, tooling fingerprints, and timeline. Read metadata *without* rendering/executing anything.

**Complexity:** O(size of PDF trailer/metadata); doesn't parse full content streams.

**Security caveats:** Treat sample PDFs as **potentially malicious** — analyze in an isolated VM/sandbox, never open in a normal viewer. PDFs can embed JavaScript, launch actions, and exploits; a metadata reader that only parses the info/XMP dict is far safer than a renderer, but still handle parser exceptions and untrusted input defensively. PDF dates are the quirky `D:YYYYMMDDHHmmSS±HH'mm'` format — parse carefully. Metadata can be forged, so corroborate.

```python
# pip install pypdf
from pypdf import PdfReader

def extract_pdf_metadata(path: str) -> dict:
    reader = PdfReader(path)
    info = reader.metadata or {}
    meta = {
        "num_pages": len(reader.pages),
        "encrypted": reader.is_encrypted,
        "title": info.get("/Title"),
        "author": info.get("/Author"),
        "creator": info.get("/Creator"),       # app that authored the source
        "producer": info.get("/Producer"),     # library that wrote the PDF (tool fingerprint)
        "created": _pdf_date(info.get("/CreationDate")),
        "modified": _pdf_date(info.get("/ModDate")),
    }
    try:
        xmp = reader.xmp_metadata
        if xmp is not None:
            meta["xmp_creator_tool"] = getattr(xmp, "xmp_creatorTool", None)
    except Exception:
        pass
    return meta

def _pdf_date(raw):
    """Parse 'D:YYYYMMDDHHmmSS+HH'mm'' -> ISO-ish string; tolerate junk."""
    if not raw:
        return None
    s = str(raw)
    if s.startswith("D:"):
        s = s[2:]
    core = s[:14]  # YYYYMMDDHHMMSS
    if len(core) >= 8:
        y, mo, d = core[0:4], core[4:6], core[6:8]
        hms = core[8:14].ljust(6, "0")
        return f"{y}-{mo}-{d} {hms[0:2]}:{hms[2:4]}:{hms[4:6]}"
    return s

if __name__ == "__main__":
    import sys, json
    print(json.dumps(extract_pdf_metadata(sys.argv[1]), indent=2, default=str))
```

### Challenge 8 — YARA-style signature scanner (byte/string pattern matching)

**Approach:** A minimal YARA-like engine: define rules as sets of **string** and **hex/byte** patterns with a match condition (`any`/`all`/count), then scan files by reading in **chunks with overlap** (so a pattern straddling a chunk boundary isn't missed) and report which rules fire and at what offset. Real YARA compiles patterns into an Aho–Corasick automaton for multi-pattern O(n) scanning; this demo uses `bytes.find`/`re` for clarity.

**Pseudocode:**
```
for each file:
    data = read (or stream in overlapping chunks)
    for rule in rules:
        hits = [offset for pattern in rule if pattern found in data]
        if condition(hits): report(file, rule, offsets)
```

**Complexity:** Naive substring search is O(n·m) per pattern; Aho–Corasick (real YARA) is O(n + total_pattern_len + #matches). Streaming keeps memory O(chunk).

**Security caveats:** Signatures catch **known** patterns only — trivially evaded by packing/encryption/polymorphism, so treat as one layer (pair with behavioral/heuristic detection). Scan samples in an isolated environment; a scanner that only *reads* bytes doesn't execute malware, but still cap file sizes, handle binary safely (`errors` on decode), and never auto-detonate. Keep regex patterns bounded (ReDoS) and version-control your rules.

```python
import re
from dataclasses import dataclass, field
from typing import List, Callable, Dict

@dataclass
class Rule:
    name: str
    strings: List[bytes] = field(default_factory=list)   # literal byte patterns
    regexes: List[bytes] = field(default_factory=list)    # raw regex (bytes)
    condition: str = "any"                                 # "any" or "all"
    def compiled(self):
        return [re.compile(p) for p in self.regexes]

def scan_file(path: str, rules: List[Rule], chunk: int = 1 << 20) -> Dict[str, list]:
    with open(path, "rb") as fh:
        data = fh.read()                    # for very large files, use overlapping chunks
    results = {}
    for rule in rules:
        hits, matched = [], set()           # matched: which patterns hit at least once
        for pat in rule.strings:
            start = 0
            while (idx := data.find(pat, start)) != -1:
                hits.append((pat, idx)); matched.add(pat); start = idx + 1
        for rx in rule.compiled():
            for m in rx.finditer(data):
                hits.append((rx.pattern, m.start())); matched.add(rx.pattern)
        patterns = set(rule.strings) | set(rule.regexes)
        fired = bool(matched) if rule.condition == "any" else matched == patterns
        if fired:
            results[rule.name] = [(str(p), off) for p, off in hits]
    return results

# Overlapping-chunk streaming variant (bounded memory for huge files):
def scan_stream(path: str, pattern: bytes, chunk: int = 1 << 20):
    overlap = len(pattern) - 1
    offsets, base, tail = [], 0, b""
    with open(path, "rb") as fh:
        while (buf := fh.read(chunk)):
            window = tail + buf
            start = 0
            while (idx := window.find(pattern, start)) != -1:
                offsets.append(base - len(tail) + idx); start = idx + 1
            tail = window[-overlap:] if overlap > 0 else b""
            base += len(buf)
    return offsets

if __name__ == "__main__":
    rules = [
        Rule("eicar_test", strings=[b"EICAR-STANDARD-ANTIVIRUS-TEST-FILE"]),
        Rule("suspicious_powershell",
             regexes=[rb"(?i)FromBase64String", rb"(?i)-enc(?:odedcommand)?\b"],
             condition="any"),
        Rule("mz_pe_header", strings=[b"MZ"]),   # PE executables start with 'MZ'
    ]
    import sys
    print(scan_file(sys.argv[1], rules))
```

## Rapid-fire interview cheat sheet

| Question | Crisp answer |
|---|---|
| dict lookup complexity | amortized O(1) avg; O(n) worst (collisions/resize) |
| why tuple key not list | immutability → stable hash |
| quicksort worst case | O(n²) on bad pivots; randomize pivot; O(log n) stack |
| merge sort space | O(n); stable; guaranteed O(n log n) |
| binary search prereq | sorted input; O(log n) |
| append vs insert(0) | amortized O(1) vs O(n) |
| generator vs list comp | lazy/O(1) mem vs eager/materialized |
| ReDoS | nested quantifiers → exponential backtracking → DoS; use RE2/bound patterns |
| password storage | Argon2id/bcrypt/scrypt, per-user salt, slow KDF, MFA, lockout |
| SQL injection fix | parameterized queries, never string-concat |
| recursion risk | stack depth O(depth); Python ~1000 limit; no TCO |
| scan authorization | only your own / written-scope hosts; unauthorized scanning is illegal & noisy |
