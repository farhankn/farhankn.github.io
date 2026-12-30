---
title: "Cryptography"
lead: "Encryption, hashing, signing, key exchange, block modes and forward secrecy."
order: 4
level: 2
---

## What is the difference between Encryption, Encoding, Hashing, Obfuscation, and Signing?

**Headline:** These five operations are constantly confused because they all "transform" data, but they exist for entirely different reasons — confidentiality, transport-safety, integrity fingerprinting, deterrence, and authenticity/non-repudiation respectively.

{% include lab.html id="transform" %}

**Depth (first-principles):** Ask two questions of any transform: (1) Is it *reversible*, and (2) does it depend on a *secret key*? The answers separate all five.

| Operation | Purpose | Reversible? | Key required? | Reverse mechanism |
|---|---|---|---|---|
| **Encryption** | Confidentiality — hide meaning from anyone without the key | Yes (by design) | **Yes** (secret) | Decrypt with the key |
| **Encoding** | Transport/representation safety — make data survive a channel (e.g. binary → text) | Yes | **No** | Publicly known decode algorithm |
| **Hashing** | Integrity / fingerprinting — fixed-size digest of arbitrary input | **No** (one-way) | No (unkeyed) | Impossible; only brute-force/compare |
| **Obfuscation** | Deterrence — raise cost/effort to understand, not prevent it | Yes (with effort) | No (relies on secrecy of method) | Reverse-engineering |
| **Signing** | Authenticity + integrity + non-repudiation — prove *who* produced data and that it's untampered | N/A (you don't "unsign" to recover data) | **Yes** (private to sign, public to verify) | Verify signature with public key |

The single most important intuition: **encryption uses a key and protects secrecy; encoding uses no key and protects nothing.** Anyone can decode Base64. If your "security" depends on the transform being secret rather than a key being secret, it's obfuscation, not cryptography (Kerckhoffs's principle: the system must be secure even if everything except the key is public).

**Follow-up trap:** *"Is hashing a form of encryption?"* No — this is the classic disqualifier. Encryption is reversible with a key; hashing is deliberately one-way and keyless. There is no "dehash" function. Saying "I encrypted the passwords with SHA-256" is a red flag: SHA-256 is a hash, and passwords need a *slow, salted* hash (KDF), not encryption at all.

## Symmetric vs asymmetric cryptography — and why do real protocols hybridize the two?

**Headline:** Symmetric crypto uses one shared secret key for both encrypt and decrypt (fast, but you must first share the key); asymmetric uses a mathematically-linked keypair (public + private) so no prior shared secret is needed — and every serious protocol combines them because each solves the other's fatal weakness.

**Depth (first-principles):**
- **Symmetric** (AES, ChaCha20): the same key encrypts and decrypts. Extremely fast (hardware AES-NI does gigabytes/sec), based on confusion/diffusion over bits. Fatal flaw: **key distribution** — how do two parties who've never met agree on a secret key over a hostile network? If you send the key, an eavesdropper grabs it.
- **Asymmetric** (RSA, ECC): a keypair where the private key is secret and the public key is shareable. What one key locks, only the other unlocks. This solves distribution — you publish your public key freely. Fatal flaw: it's **slow** (RSA is orders of magnitude slower than AES) and limited in the data size it can directly operate on.

The primitives:
- **RSA** — based on the hardness of factoring the product of two large primes. Can do both encryption and signing. Needs large keys (2048–4096 bits) for security.
- **ECC (Elliptic Curve Cryptography)** — based on the elliptic-curve discrete-log problem. Delivers equivalent security to RSA with *far* smaller keys (a 256-bit ECC key ≈ 3072-bit RSA), so it's faster and cheaper. **EdDSA / Ed25519** is a modern signature scheme on a specific curve — deterministic, fast, and resistant to the nonce-reuse footguns that plague ECDSA.
- **AES** — the symmetric block-cipher workhorse (128/192/256-bit keys), a substitution-permutation network.
- **ChaCha20 / Salsa20** — a symmetric *stream* cipher family (ARX: add-rotate-xor). Constant-time in software, so it's the go-to when there's no AES hardware (mobile, embedded); paired with Poly1305 for authentication in TLS.

**Why hybridize:** Use slow asymmetric crypto *once*, only to exchange (or agree on) a fresh random symmetric key; then encrypt the actual bulk data with fast symmetric crypto. TLS, PGP, SSH, Signal — all do this. You get asymmetric's key-distribution superpower and symmetric's speed. Example: TLS uses (EC)DHE to agree a session key, then AES-GCM or ChaCha20-Poly1305 for the traffic.

**Follow-up trap:** *"So we encrypt the symmetric key with RSA — that's what TLS does?"* Older TLS (RSA key transport) did exactly that: the client encrypted a secret to the server's public key. **Modern TLS 1.3 does NOT** — it uses ephemeral Diffie-Hellman instead, precisely so that stealing the server's long-term key later can't decrypt recorded past sessions (forward secrecy). Key *transport* and key *agreement* are different; only agreement gives forward secrecy.

## What is encoding (Base64, URL, ASCII) and what is the "encoding is not encryption" trap?

**Headline:** Encoding is a reversible, keyless, publicly-documented remapping of data into a representation safe for a given channel — it provides zero confidentiality, and treating it as security is one of the most common and dangerous beginner mistakes.

**Depth (first-principles):**
- **ASCII** maps characters to 7-bit integers — a text representation standard.
- **Base64** maps arbitrary *binary* into a 64-character text-safe alphabet (A–Z, a–z, 0–9, +, /) so binary survives text-only channels like email bodies, JSON, or HTTP headers. It expands data by ~33% (3 bytes → 4 chars). It's a *representation*, not a lock.
- **URL/percent-encoding** escapes characters that have special meaning in a URL (space → `%20`, `&`, `?`) so they're transmitted literally rather than parsed as syntax.

Every one of these is fully reversible by anyone, with a standard algorithm, and needs no key. `dGhlIHBhc3N3b3JkIGlz` is trivially decodable in one shell command.

**The trap:** Because Base64 output *looks* scrambled and unreadable to a human, people assume it hides the data. It does not. Storing a "Base64-encoded password" or shipping a JWT and thinking the payload is confidential (JWT payloads are Base64URL — readable by anyone) are real, frequent vulnerabilities. Encoding answers "will this data survive the pipe?" — never "is this data secret?" If you need secrecy, encrypt; if you need integrity, sign/MAC; encoding is orthogonal to both.

**Follow-up trap:** *"A JWT is signed, so isn't it secure?"* Signing gives *integrity and authenticity* (you can't tamper with it undetected), but the payload is only Base64URL-encoded, so it's **readable**. Never put secrets in a JWT payload. If you also need confidentiality, use JWE (encrypted), not JWS (signed).

## How does hashing work, and why do MD5/SHA-1 collisions matter? How is hashing used for malware fingerprinting?

**Headline:** A cryptographic hash is a deterministic one-way function mapping arbitrary input to a fixed-size digest with three required properties — preimage resistance, second-preimage resistance, and collision resistance — and when collision resistance breaks (MD5, SHA-1), any security claim built on "these digests are unique" collapses.

**Depth (first-principles):** Properties a cryptographic hash must have:
1. **Deterministic** — same input always yields same digest.
2. **Preimage resistance** — given a digest, you can't feasibly find *an* input that produced it (one-wayness).
3. **Second-preimage resistance** — given input A, you can't find a different B with the same digest.
4. **Collision resistance** — you can't find *any* two distinct inputs with the same digest.
5. **Avalanche effect** — flipping one input bit changes ~half the output bits.

- **MD5** (128-bit) — collisions are trivially producible today (seconds on a laptop). Broken for any security use.
- **SHA-1** (160-bit) — practically broken (Google's SHAttered produced two PDFs with the same SHA-1). Deprecated for signatures/certs.
- **SHA-256** (SHA-2 family, 256-bit) — currently secure; the general-purpose default. **SHA-3** (Keccak) is a structurally different backup.

**Malware fingerprinting:** Antivirus/threat-intel systems compute a hash (often SHA-256) of a file and check it against databases of known-bad hashes (e.g. VirusTotal). The hash is a compact, unique identifier — share "this SHA-256 is malicious" without shipping the malware. Why collision resistance matters here: if an attacker can craft a benign-looking file with the *same* hash as a known-good file, allowlist-by-hash defenses fail. (This is also why *fuzzy/import hashing* — ssdeep, imphash — exists: exact hashes change with a single byte, so malware authors mutate files trivially to dodge exact-match detection.)

**Follow-up trap:** *"MD5 is broken, so we should never use it for anything?"* For *security* (signatures, certs, dedup-that-must-resist-adversaries), never. But for *non-adversarial* checksums — detecting accidental corruption, hash-table bucketing, cache keys where no attacker is trying to force a collision — MD5's speed is fine. The distinction is whether an *adversary* benefits from a collision.

## Why does password hashing need salt, slow/memory-hard KDFs, and pepper — instead of a plain SHA-256?

**Headline:** Passwords are low-entropy and reused, so a fast general-purpose hash lets attackers brute-force billions of guesses per second and reuse precomputed tables across users — salt kills precomputation/rainbow tables, a slow memory-hard KDF kills throughput, and a pepper adds a server-side secret the DB dump alone can't reveal.

**Depth (first-principles):**
- **Plain SHA-256 is the wrong tool:** it's designed to be *fast*. GPUs compute billions of SHA-256/sec, so a stolen hash of a human-chosen password falls to a dictionary/brute-force attack quickly.
- **Salt** — a unique random value per password, stored alongside the hash. It ensures identical passwords produce *different* hashes, which (a) defeats **rainbow tables** (precomputed hash→password lookups — the salt makes precomputation infeasible because the attacker would need a table per salt) and (b) forces the attacker to crack each user individually rather than all at once. Salt is not secret; its job is uniqueness.
- **Slow / memory-hard KDFs** — deliberately expensive functions with a tunable *cost/work factor*:
  - **bcrypt** — adaptive, cost-parameterized; decades-proven.
  - **scrypt** — *memory-hard*, so it resists GPU/ASIC parallelism (attackers can't just throw thousands of cheap cores at it because each guess needs lots of RAM).
  - **Argon2** (Argon2id recommended) — modern PHC winner; tunable across time, memory, and parallelism. Current best default.
  The goal: make a single guess take, say, ~100–250ms — negligible for one login, catastrophic for an attacker doing billions.
- **Pepper** — a secret value (a) *not* stored in the database, but in application config/HSM, mixed into the hash. If only the DB is dumped (the common breach), the attacker still lacks the pepper, so offline cracking is blocked entirely. Salt defends per-user; pepper defends system-wide with a secret the DB alone doesn't contain.

**Follow-up trap:** *"Just SHA-256 the password 1000 times — same thing as bcrypt, right?"* Iterated SHA-256 (like weak PBKDF configs) adds *time* cost but is **not memory-hard**, so GPUs/ASICs still parallelize it cheaply. bcrypt/scrypt/Argon2 raise the *memory* floor, which is what actually neutralizes specialized cracking hardware. Also, hand-rolling "hash-in-a-loop" invites subtle bugs — use a vetted KDF.

## What is obfuscation and when is it (and isn't it) appropriate?

**Headline:** Obfuscation raises the *effort* required to understand or reverse something without providing any mathematical guarantee — it's a speed-bump, not a wall, and its security relies on secrecy of method rather than a key, so it must never be relied upon for confidentiality.

**Depth (first-principles):** Examples: minifying/mangling JavaScript, renaming variables to gibberish, packing binaries, string encryption in an app. It deters casual inspection and raises reverse-engineering cost. But given enough time and a debugger, it's always defeatable — there's no hardness assumption backing it. It violates Kerckhoffs's principle because its protection *is* the secrecy of the transform. Legitimate uses: anti-tamper deterrence, protecting IP against casual copying, slowing down mass automated abuse. Illegitimate reliance: hiding API keys in a mobile app (extractable), "protecting" data in transit, or substituting it for encryption.

**Follow-up trap:** *"We obfuscated the client, so the embedded secret is safe."* No — anything shipped to a device the attacker controls is extractable. Client-side secrets are not secret. The correct pattern is to keep secrets server-side and have the client authenticate to retrieve scoped, revocable tokens.

## How does digital signing work, and what property (beyond integrity) does it uniquely give?

**Headline:** You sign by hashing the message and encrypting that hash with your *private* key; anyone verifies by decrypting the signature with your *public* key and comparing to their own hash of the message — giving integrity, authenticity, and uniquely **non-repudiation**.

**Depth (first-principles):** Steps:
1. Signer computes `h = Hash(message)` (you sign the digest, not the whole message — efficiency, and signature schemes operate on fixed-size input).
2. Signer transforms `h` with their **private key** → the signature. (Conceptually "encrypt with private key"; for RSA that's literal, for ECDSA/EdDSA it's a curve operation — the point is only the private-key holder can produce it.)
3. Signature travels with the message.
4. Verifier hashes the received message themselves → `h'`, and uses the signer's **public key** to recover/verify `h` from the signature, checking `h == h'`.

What it delivers:
- **Integrity** — any tampering changes the hash, breaking verification.
- **Authenticity** — only the private-key holder could have produced it.
- **Non-repudiation** — because *only* the signer holds the private key, they cannot later credibly deny signing. This is the unique property a shared-secret MAC cannot provide.

**Follow-up trap:** *"Signing encrypts the message, so it's also confidential?"* No. Signing protects integrity/authenticity, but the message itself typically travels in cleartext (the signature is separate). If you need both secrecy and authenticity, you encrypt *and* sign (or use authenticated encryption). Also note the order matters — see the encrypt-then-MAC discussion below.

## What are the standard cryptographic attack models (chosen-plaintext, etc.)?

**Headline:** Attack models formalize *what the adversary can do*, and a cipher's strength is only meaningful relative to a model — modern ciphers must resist chosen-plaintext and chosen-ciphertext attacks, not merely ciphertext-only ones.

**Depth (first-principles):** Escalating adversary capability:
- **Ciphertext-only (COA):** attacker sees only ciphertexts. Weakest adversary; any cipher failing this is worthless.
- **Known-plaintext (KPA):** attacker has some plaintext/ciphertext pairs.
- **Chosen-plaintext (CPA):** attacker can get *ciphertexts for plaintexts they choose*. This is why encryption must be **randomized/nonce-based** — deterministic encryption fails CPA because the attacker detects when the same plaintext recurs. "IND-CPA" (indistinguishability under CPA) is the baseline goal for confidentiality.
- **Chosen-ciphertext (CCA):** attacker can get *decryptions of ciphertexts they choose* (e.g. via a padding oracle). "IND-CCA2" is the gold standard; authenticated encryption (AES-GCM) achieves it by rejecting tampered ciphertext before decryption leaks anything.
- **Side-channel attacks:** don't attack the math — attack the *implementation*: timing, power draw, cache behavior, EM emissions. Countermeasure: constant-time code (why Ed25519/ChaCha20 are prized).

**Follow-up trap:** *"Our cipher survived ciphertext-only analysis, so it's secure."* That's the *weakest* bar. Real systems face CPA/CCA adversaries (attackers who can trigger encryptions/decryptions via your API). Padding-oracle attacks (Lucky13, POODLE) are CCA-class breaks against schemes that were "fine" under weaker models. Design to IND-CCA2.

## What is PKI, and how do certificate chains establish trust?

**Headline:** Public Key Infrastructure solves "is this public key really Bob's?" by having trusted **Certificate Authorities** vouch for key→identity bindings via signed certificates, forming a chain of trust that terminates at a small set of pre-installed root CAs your system implicitly trusts.

{% include diagram.html id="chain" %}

**Depth (first-principles):** The core problem asymmetric crypto *doesn't* solve on its own: a public key is just bytes — how do you know the key you got for `bank.com` isn't an attacker's (man-in-the-middle)? PKI's answer:
- A **certificate** binds an identity (domain name) to a public key, and is **signed by a CA**.
- **Root CAs** — their certificates ship pre-trusted in your OS/browser trust store. Their private keys are guarded fiercely (offline, HSMs).
- **Intermediate CAs** — roots sign intermediates (so the precious root key stays offline); intermediates sign end-entity (leaf) certs.
- **Cert chain / chain of trust:** leaf → intermediate → root. To validate a server's cert, the client verifies each signature up the chain until it reaches a root it already trusts. It also checks validity dates, that the domain matches (SAN), that the cert isn't revoked (CRL/OCSP), and key usage constraints.
- **Revocation:** compromised certs are revoked via CRLs or OCSP (often OCSP stapling for performance).

**Follow-up trap:** *"The cert is signed and not expired, so the connection is trustworthy?"* Not sufficient — you must also verify the **hostname matches** the cert (a valid cert for `evil.com` presented for `bank.com` must be rejected), check revocation status, and ensure no untrusted CA is in the chain. Historically, breaches like DigiNotar (a compromised CA issuing rogue certs) show trust is only as strong as the *weakest* CA your store trusts — which motivated Certificate Transparency logs and pinning.

## How does Diffie-Hellman key exchange work, and what does ECDH add?

**Headline:** Diffie-Hellman lets two parties who share only a public channel derive a common secret that an eavesdropper cannot compute — using the discrete-logarithm hard problem — and ECDH does the same over elliptic curves for equivalent security with much smaller, faster keys.

{% include lab.html id="dh" %}

**Depth (first-principles):** Classic DH intuition (the "mixing paints" analogy):
- Public parameters: a large prime `p` and generator `g`.
- Alice picks secret `a`, sends `g^a mod p`. Bob picks secret `b`, sends `g^b mod p`.
- Alice computes `(g^b)^a = g^{ab}`; Bob computes `(g^a)^b = g^{ab}`. **Both arrive at `g^{ab}`** — the shared secret.
- An eavesdropper sees `g`, `p`, `g^a`, `g^b` but computing `g^{ab}` requires solving the **discrete log** (recover `a` from `g^a`), which is infeasible for large `p`.
- Crucially, **the shared secret is never transmitted** — it's derived independently on each side.

**ECDH** replaces modular exponentiation with elliptic-curve point multiplication. The hard problem becomes the elliptic-curve discrete log, which is harder per bit — so a 256-bit curve (e.g. Curve25519, giving X25519) matches ~3072-bit classic DH. Result: smaller keys, less computation, less bandwidth. X25519 is the modern default in TLS 1.3 and Signal.

**Follow-up trap:** *"DH gives authentication too, right?"* No — **plain DH is unauthenticated and vulnerable to man-in-the-middle**: an attacker can do a separate DH with each party and sit in the middle. DH must be *authenticated* (signed by a certificate, as in TLS, or by prior identity keys, as in Signal) to bind the exchange to a real identity. DH gives you a shared secret; it doesn't tell you *who* you shared it with.

## What is forward secrecy, and how do ephemeral keys / the Double Ratchet achieve it?

**Headline:** Forward secrecy guarantees that compromise of long-term keys *in the future* cannot decrypt traffic recorded *in the past*, achieved by negotiating fresh **ephemeral** keys per session (and, in messaging, per message) that are discarded and never derivable from the long-term key.

**Depth (first-principles):**
- **The threat:** an adversary records your encrypted traffic today and steals your server's private key next year (subpoena, breach, "harvest now, decrypt later"). Without forward secrecy (e.g. old RSA key-transport TLS), that stolen key decrypts *all* recorded past sessions.
- **The mechanism — ephemeral DH (DHE/ECDHE):** each session runs a *fresh* Diffie-Hellman with random per-session secrets. The long-term key (cert private key) is used only to *authenticate* the exchange (sign it), **not** to derive the session key. Once the session ends, the ephemeral secrets are wiped. Stealing the long-term key later lets you *impersonate* going forward but not *decrypt* the past — the ephemeral secrets are gone and can't be reconstructed from the long-term key. The "E" in ECDHE/DHE means ephemeral; this is why TLS 1.3 *mandates* it.
- **Double Ratchet (Signal):** takes forward secrecy to *per-message* granularity, and adds **post-compromise security** (self-healing). It combines:
  - A **symmetric-key ratchet**: each message derives a new message key via a KDF chain, then deletes the previous key — so compromising one key doesn't reveal earlier (or, forward, later) messages.
  - A **Diffie-Hellman ratchet**: parties periodically inject fresh ECDH outputs (as new messages flow), so even if an attacker compromises the current state, once a new DH ratchet step happens they're locked out again (self-healing / post-compromise security).
  - **Per-message keys** mean a single leaked key exposes at most one message.

**Follow-up trap:** *"If we use TLS, we automatically have forward secrecy?"* Only if the negotiated suite uses *ephemeral* key exchange (ECDHE/DHE). Old TLS with static-RSA key transport (or misconfigured suites) has **no** forward secrecy. TLS 1.3 removed non-forward-secret key exchange entirely — but on 1.2 you must explicitly prefer ECDHE suites.

## Block vs stream ciphers, and what are block cipher modes of operation (ECB, CBC, CTR)?

**Headline:** A block cipher encrypts fixed-size blocks (AES: 128 bits) and needs a *mode* to safely handle messages longer than one block; a stream cipher generates a keystream XORed with data byte-by-byte. Mode choice is where most real-world crypto failures happen — ECB is famously, visibly broken.

{% include lab.html id="modes" %}

**Depth (first-principles):**
- **Block cipher** (AES, 3DES): a keyed permutation on a fixed block size. On its own it can encrypt exactly one block; you need a **mode of operation** to chain blocks.
- **Stream cipher** (ChaCha20, RC4[broken]): produces a pseudorandom keystream from key+nonce, XORed with plaintext. No padding needed; encrypts arbitrary lengths. Fatal rule: **never reuse a (key, nonce) pair** — reusing the keystream lets an attacker XOR two ciphertexts to cancel the keystream and recover plaintext relationships.

Block cipher modes:
- **ECB (Electronic Codebook):** each block encrypted independently with the same key. **Broken:** identical plaintext blocks → identical ciphertext blocks, so structure/patterns leak. The **"ECB penguin"** is the canonical demo — encrypting a bitmap of Tux in ECB still shows the penguin's outline, because repeated pixel blocks map to repeated ciphertext. Never use ECB.
- **CBC (Cipher Block Chaining):** each plaintext block is XORed with the *previous ciphertext block* before encryption, seeded by a random **IV**. Identical plaintext blocks now produce different ciphertext. Weaknesses: sequential (can't parallelize encryption), needs padding (→ padding-oracle attacks like POODLE if unauthenticated), and requires a random, unpredictable IV.
- **CTR (Counter):** turns a block cipher into a *stream* cipher by encrypting a counter (nonce‖counter) to produce a keystream, XORed with plaintext. Parallelizable, no padding, random access. Requires a **never-repeated nonce** per key.

**Follow-up trap:** *"CBC hides patterns, so it's secure?"* CBC provides *confidentiality* but **no integrity** — an attacker can flip ciphertext bits and cause predictable plaintext changes (bit-flipping), and unauthenticated CBC enables padding-oracle decryption. You need authentication on top (a MAC, encrypt-then-MAC) or, better, an authenticated mode like GCM.

## What is AES-GCM and why is authenticated encryption (AEAD) important?

**Headline:** AES-GCM combines CTR-mode confidentiality with a built-in authentication tag (GMAC), giving **authenticated encryption** — you get secrecy *and* tamper-detection in one primitive, eliminating the whole class of bugs from bolting a MAC on incorrectly.

**Depth (first-principles):**
- Encryption alone (CTR, CBC) protects confidentiality but not integrity — an attacker can modify ciphertext undetected. Historically people added a separate MAC, but *composing* them wrong (encrypt-and-MAC, MAC-then-encrypt) caused real breaks.
- **AEAD (Authenticated Encryption with Associated Data)** solves this as a single, hard-to-misuse primitive:
  - **AES-GCM** = AES in CTR mode + a Galois-field MAC (GMAC) producing an **authentication tag**. On decryption, the tag is verified *first*; if it fails, decryption is rejected outright (no plaintext leaks — this is what defeats CCA/padding-oracle attacks).
  - **"Associated Data"** = data authenticated but not encrypted (e.g. packet headers, which must be readable but tamper-evident).
  - **ChaCha20-Poly1305** is the stream-cipher AEAD alternative, preferred where AES hardware is absent.
- **Nonce discipline:** GCM's Achilles' heel is nonce reuse — reusing a (key, nonce) in GCM is catastrophic (it can leak the authentication key and break both confidentiality and integrity). Nonces must be unique per key.

**Follow-up trap:** *"We encrypt with AES-GCM and also add an HMAC — belt and suspenders?"* Redundant and risky — GCM already authenticates. Adding a second, hand-composed MAC introduces new failure modes (ordering, key separation) and no benefit. Use one vetted AEAD correctly (unique nonces) rather than stacking primitives.

## What are the integrity/authenticity primitives — hash, MAC, HMAC — and how does a MAC differ from a signature?

**Headline:** A bare hash gives integrity only against accidental corruption; a **MAC** adds a secret key so only key-holders can produce/verify a valid tag (integrity + authenticity between parties sharing the key); **HMAC** is the standard, provably-sound construction of a MAC from a hash. A MAC uses a *shared* secret (symmetric) while a signature uses a *keypair* (asymmetric) — which determines who can forge and who can verify.

**Depth (first-principles):**
- **Hash (unkeyed):** anyone can recompute it, so it detects *accidental* change but not *malicious* change — an attacker who alters the message just recomputes the hash. Integrity only, no authenticity.
- **MAC (Message Authentication Code):** a keyed tag. `tag = MAC(key, message)`. Only holders of the shared secret key can produce or verify it, so a valid tag proves both integrity *and* that it came from someone with the key.
- **HMAC:** a specific, secure way to build a MAC from a hash function: `HMAC(K, m) = H((K ⊕ opad) ‖ H((K ⊕ ipad) ‖ m))`. The nested construction defends against **length-extension attacks** that afflict naive `H(key ‖ message)` with Merkle–Damgård hashes (MD5/SHA-1/SHA-256). Always use HMAC, never `hash(key ‖ message)`.

**MAC vs signature (the key contrast):**

| | MAC / HMAC | Digital signature |
|---|---|---|
| Key type | **Shared symmetric** secret | **Asymmetric** keypair |
| Who can *create* a valid tag | Anyone with the shared key (both parties) | Only the private-key holder |
| Who can *verify* | Anyone with the shared key | Anyone with the public key |
| Non-repudiation | **No** — either party could have made it, so neither can prove the *other* did | **Yes** — only the signer has the private key |
| Speed | Very fast | Slower |

**Follow-up trap:** *"A MAC proves who sent the message, like a signature?"* Only weakly — it proves *someone who holds the shared key* made it, but since **both** parties hold that key, a MAC can't prove *which* party, so it gives **no non-repudiation**. In a dispute, Bob can't prove Alice sent it because Bob could have forged the same tag. Signatures (asymmetric) are what you need when a third party must be convinced of origin.

## What is entropy in cryptography — PRNG vs CSPRNG, entropy draining, and seeding?

**Headline:** Cryptographic keys/nonces/IVs must be *unpredictable*, which requires genuine entropy; a plain PRNG is predictable and must never generate secrets, while a **CSPRNG** produces output computationally indistinguishable from random even to an attacker who sees prior outputs — and it needs proper seeding from a real entropy source.

**Depth (first-principles):**
- **Entropy** = true unpredictability, measured in bits. A 128-bit key is only as strong as the entropy behind it — a "random" key seeded from the current time has maybe ~20 bits of real entropy and is brute-forceable regardless of its length.
- **PRNG** (e.g. `rand()`, Mersenne Twister): deterministic, fast, statistically uniform — but *predictable*. Observe a few outputs and you can recover state and predict all future (and past) outputs. **Never** use for keys, tokens, nonces, IVs, salts.
- **CSPRNG** (Cryptographically Secure PRNG): adds **next-bit unpredictability** (can't predict the next output even given all prior outputs) and **backtracking resistance** (compromising current state doesn't reveal past outputs). Examples: `/dev/urandom`, `getrandom()`, `CryptGenRandom`, Fortuna, HMAC-DRBG/CTR-DRBG. This is what you must call for anything secret.
- **Seeding:** a CSPRNG must be seeded with real entropy from physical/hardware sources — hardware RNG (RDRAND), interrupt timing, mouse/disk jitter, etc. The OS collects these into an **entropy pool**.
- **Entropy buffer draining / blocking:** historically, `/dev/random` on Linux *blocked* when the estimated entropy pool ran low (e.g. on freshly-booted VMs or headless servers with few interrupt sources), stalling key generation. Modern practice: once the CSPRNG is *initially* seeded with enough entropy, it can produce effectively unlimited secure output (you don't "run out"), so `getrandom()`/`/dev/urandom` is the correct choice; the old "draining" fear applies mainly to the *initial* seeding on low-entropy boots (a real risk for embedded devices and VMs that generate keys immediately at first boot).

**Follow-up trap:** *"We used a random number generator, so our tokens are secure."* Which one? If it's `Math.random()`/`rand()`/language default PRNG, the tokens are **predictable** — a devastating and common bug (guessable session tokens, password-reset links, IVs). Always use the platform CSPRNG (`secrets` in Python, `crypto.randomBytes` in Node, `SecureRandom` in Java, `getrandom`/`/dev/urandom`). Also beware nonce/IV generation reusing a weak source — nonce reuse breaks GCM and stream ciphers outright.

## Walk through the TLS 1.3 handshake, and contrast it with TLS 1.2.

**Headline:** TLS 1.3 establishes an authenticated, forward-secret encrypted channel in **one round trip (1-RTT)** by having the client speculatively send its (EC)DHE key share in the very first message; TLS 1.2 needed **two round trips**, permitted non-forward-secret and legacy-weak options, and sent more of the handshake in cleartext.

{% include diagram.html id="tls" %}

**Depth (first-principles):**

**TLS 1.3 handshake (1-RTT):**
1. **ClientHello:** client sends supported cipher suites, a random nonce, the list of key-exchange groups, and — crucially — its **(EC)DHE key share(s)** immediately (guessing the group the server will pick). It also sends supported signature algorithms and SNI.
2. **ServerHello:** server picks the cipher suite and group, sends its **own (EC)DHE key share** and a random nonce. **At this point both sides can compute the shared secret** (via ECDHE) and derive handshake keys — so *everything after ServerHello is already encrypted*, including the certificate.
3. Server (now encrypted) sends: **EncryptedExtensions**, its **Certificate**, a **CertificateVerify** (a signature over the handshake transcript with its cert private key — this *authenticates* the server and binds it to the ephemeral exchange), and **Finished** (a MAC over the transcript proving integrity).
4. **Client** verifies the cert chain and CertificateVerify signature, sends its own **Finished**, and can send application data. Total: **one round trip** before the client sends data.
5. **0-RTT (optional):** on resumption with a pre-shared key (PSK) from a prior session, the client can send application data in its *very first* flight — zero round trips — at the cost of that early data lacking forward secrecy and being **replayable** (must be used only for idempotent requests).

Key derivation uses **HKDF** to expand the ECDHE secret into distinct handshake and application traffic keys.

**Contrast with TLS 1.2:**

| | TLS 1.2 | TLS 1.3 |
|---|---|---|
| Round trips (full handshake) | **2-RTT** | **1-RTT** (0-RTT on resume) |
| Key exchange | RSA key transport *or* (EC)DHE — FS optional | **(EC)DHE only — forward secrecy mandatory** |
| Cipher suites | Large menu, many weak/legacy (RC4, CBC, static RSA, non-AEAD) | **AEAD only** (AES-GCM, ChaCha20-Poly1305); tiny curated list |
| Certificate transmission | **Cleartext** | **Encrypted** (after ServerHello) |
| Negotiation | Verbose; downgrade-attack surface | Simplified; downgrade protection baked into the transcript/Finished |
| Legacy crypto (SHA-1 sigs, RSA-PKCS#1v1.5 key transport, custom DH groups) | Allowed | **Removed** |

Why the changes: TLS 1.2's flexibility was a liability — negotiation of weak options enabled downgrade attacks (FREAK, Logjam), and static-RSA broke forward secrecy. TLS 1.3 removed the footguns: forced FS, forced AEAD, encrypted more of the handshake, and cut a round trip for lower latency.

**Follow-up trap:** *"0-RTT is strictly better because it's faster — always enable it?"* No — 0-RTT early data is **replayable** (an attacker can capture and resend it) and lacks forward secrecy for that early flight. It's safe only for **idempotent** operations (e.g. a GET), never for state-changing requests (a "transfer money" POST). Many deployments disable 0-RTT or restrict it precisely for this reason.
