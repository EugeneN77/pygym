from _dsl import L, E, Q

MODULE = dict(
    title="Defensive Security with Python",
    level="Intermediate",
    description="Protect your programs and data: hashing, safe passwords, secrets, encryption basics, input validation and spotting attacks in logs.",
)

LESSONS = [
    L("The Security Mindset", "Think like a defender: what are you protecting, and from what?", """
        Security is about protecting **things that matter** — data, accounts, money, privacy — from accidents and from people who want to misuse them. As a programmer, most security bugs you'll ever prevent are ordinary coding mistakes.

        ## The CIA triad
        Defenders think about three goals:
        - **Confidentiality** — only the right people can read the data (encryption, access control).
        - **Integrity** — data isn't changed without detection (hashes, signatures).
        - **Availability** — the system keeps working (limits, backups, error handling).

        ## Core principles
        - **Never trust input.** Anything from users, files, networks or URLs may be malformed or malicious.
        - **Least privilege.** Give code and people only the access they need.
        - **Defense in depth.** Use several layers, so one failure isn't fatal.
        - **Fail safely.** When something goes wrong, deny access rather than allow it.
        - **Don't invent your own crypto.** Use well-reviewed standard libraries.

        ## Ethics
        Only test systems you own or have written permission to test. Everything in this module is about protecting your own programs and data.
        """,
        [E("Fail safely: deny by default", """
            ROLES = {"ada": "admin", "bob": "viewer"}
            PERMISSIONS = {"admin": {"read", "write", "delete"}, "viewer": {"read"}}

            def can(user, action):
                role = ROLES.get(user)                       # unknown user -> None
                return action in PERMISSIONS.get(role, set())  # unknown role -> no permissions

            print(can("ada", "delete"))
            print(can("bob", "write"))
            print(can("mallory", "read"))
            """)],
        [Q("Which goal of the CIA triad is about detecting unauthorised changes to data?", ["Integrity", "Confidentiality", "Availability", "Authentication"], 0),
         Q("What does 'least privilege' mean?", ["Grant only the access that's needed", "Give admins every permission", "Use the fewest lines of code", "Run as root for simplicity"], 0),
         Q("When an access check hits an unexpected situation, a secure program should…", ["Deny access", "Allow access", "Crash silently", "Retry forever"], 0)]),

    L("Hashing and Data Integrity", "Fingerprint data with hashlib to detect changes.", """
        A **cryptographic hash function** turns any data into a fixed-size "fingerprint":

        ```
        import hashlib
        hashlib.sha256(b"hello").hexdigest()
        ```

        Good hash functions are:
        - **Deterministic** — same input, same hash.
        - **One-way** — you can't recover the input from the hash.
        - **Collision-resistant** — it's infeasible to find two inputs with the same hash.
        - **Avalanche effect** — a tiny change produces a completely different hash.

        ## Uses
        - Verifying downloads: compare a file's SHA-256 with the published value.
        - Detecting tampering or corruption.
        - Deduplicating files.

        ## Which algorithm?
        Use **SHA-256** (or SHA-3, BLAKE2). **MD5 and SHA-1 are broken** for security purposes — fine only for non-security checksums.

        Hashes work on **bytes**: encode text with `.encode("utf-8")`. For big files, feed data in chunks with `update()`.
        """,
        [E("Fingerprints and the avalanche effect", """
            import hashlib
            print(hashlib.sha256(b"Transfer $100 to Alice").hexdigest())
            print(hashlib.sha256(b"Transfer $900 to Alice").hexdigest())
            print(len(hashlib.sha256(b"x" * 1_000_000).hexdigest()), "hex chars, whatever the input size")
            """),
         E("Verifying a file's integrity", """
            import hashlib
            from pathlib import Path

            def sha256_file(path, chunk=65536):
                h = hashlib.sha256()
                with open(path, "rb") as f:
                    while block := f.read(chunk):
                        h.update(block)
                return h.hexdigest()

            p = Path("installer.bin")
            p.write_bytes(b"\\x00official build\\x01" * 1000)
            published = sha256_file(p)          # pretend this came from the vendor's website

            print("verified:", sha256_file(p) == published)
            p.write_bytes(p.read_bytes() + b"!")  # one byte changed
            print("verified:", sha256_file(p) == published)
            """)],
        [Q("Can you recover the original data from a SHA-256 hash?", ["No — hashes are one-way", "Yes, with hashlib.unhash", "Only for short strings", "Only with the key"], 0),
         Q("Which hash should NOT be used for security today?", ["MD5", "SHA-256", "SHA3-256", "BLAKE2b"], 0),
         Q("What does this print?", ["64", "32", "256", "16"], 0, "SHA-256 is 32 bytes = 64 hex characters.",
           code='import hashlib\nprint(len(hashlib.sha256(b"hi").hexdigest()))')]),

    L("Storing Passwords Safely", "Salted, slow hashing with pbkdf2 and scrypt.", """
        Never store passwords as plain text — and never with a plain fast hash like `sha256(password)` either. If the database leaks, attackers can test billions of guesses per second against fast hashes, and identical passwords produce identical hashes.

        ## The right recipe
        - A unique random **salt** per password, so equal passwords get different hashes.
        - A deliberately **slow key-derivation function**: `hashlib.scrypt`, `hashlib.pbkdf2_hmac` (with many iterations), or the `argon2`/`bcrypt` libraries.
        - Store the salt and parameters alongside the hash.
        - Compare with **`hmac.compare_digest`**, which takes the same time whether or not the values match, avoiding timing leaks.

        ```
        salt = os.urandom(16)
        key = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, 600_000)
        ```

        In web frameworks, use the built-in password helpers (Django's `make_password`, Werkzeug's `generate_password_hash`) — they do all of this for you.
        """,
        [E("Hash and verify passwords", """
            import hashlib, hmac, os

            ITERATIONS = 600_000

            def hash_password(password: str) -> str:
                salt = os.urandom(16)
                key = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, ITERATIONS)
                return f"pbkdf2_sha256${ITERATIONS}${salt.hex()}${key.hex()}"

            def verify_password(password: str, stored: str) -> bool:
                _, iterations, salt_hex, key_hex = stored.split("$")
                key = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt_hex), int(iterations))
                return hmac.compare_digest(key.hex(), key_hex)

            a = hash_password("correct horse")
            b = hash_password("correct horse")
            print("same password, different hashes:", a != b)
            print(verify_password("correct horse", a))
            print(verify_password("wrong guess", a))
            """)],
        [Q("Why add a random salt to each password before hashing?", ["So identical passwords get different hashes", "To make hashing faster", "To encrypt the password", "To shorten the hash"], 0),
         Q("Why use a deliberately slow function like scrypt or PBKDF2?", ["To make guessing attacks expensive", "To save memory", "Because fast hashes are inaccurate", "To support Unicode"], 0),
         Q("Which function compares secrets in constant time?", ["`hmac.compare_digest`", "`==`", "`str.__eq__`", "`hashlib.compare`"], 0)]),

    L("Checking Password Strength", "Estimate password strength and give helpful feedback.", """
        Password rules like "one uppercase, one digit, one symbol" produce predictable passwords like `Password1!`. Modern guidance (e.g. NIST) recommends instead:

        - **Length first**: at least 12–15 characters; long passphrases are great.
        - **Block known-bad passwords**: common passwords, previously leaked ones, the user's name or the site name.
        - **No forced composition rules or regular forced changes.**
        - Allow all characters, including spaces, and paste (for password managers).

        ## Estimating entropy
        A rough strength estimate for a *random* password is `length × log2(alphabet size)` bits. Human-chosen passwords are much weaker than that formula suggests, which is why checking against common patterns matters. Real projects use libraries like **zxcvbn**.

        The checker below combines length, character variety, a small block list and repetition checks.
        """,
        [E("A simple strength checker", """
            import math, string

            COMMON = {"password", "123456", "qwerty", "letmein", "iloveyou", "admin", "welcome"}

            def strength(pw: str) -> tuple[int, list[str]]:
                tips = []
                base = pw.lower().rstrip(string.digits + string.punctuation)
                if base in COMMON or pw.lower() in COMMON:
                    return 0, ["This is a very common password."]
                pool = sum(size for chars, size in [
                    (string.ascii_lowercase, 26), (string.ascii_uppercase, 26),
                    (string.digits, 10), (string.punctuation + " ", 33)] if any(c in chars for c in pw))
                bits = len(pw) * math.log2(pool) if pool else 0
                if len(set(pw)) <= len(pw) // 3:
                    bits /= 2
                    tips.append("Avoid repeated characters.")
                if len(pw) < 12:
                    tips.append("Use at least 12 characters - a passphrase works well.")
                return round(bits), tips

            for pw in ["Password1!", "aaaaaaaaaaaa", "Tr0ub4dor&3", "correct horse battery staple"]:
                bits, tips = strength(pw)
                print(f"{pw:<30} ~{bits:>3} bits  {' '.join(tips)}")
            """)],
        [Q("According to modern guidance, what matters most for password strength?", ["Length", "Having exactly one symbol", "Changing it monthly", "Starting with a capital letter"], 0),
         Q("Why is `Password1!` weak despite meeting composition rules?", ["It's a common, predictable pattern", "It's too long", "Symbols are insecure", "It has a digit"], 0),
         Q("What does this print?", ["40", "26", "4", "52"], 0, "8 characters × log2(32) = 8 × 5.",
           code="import math\nprint(round(8 * math.log2(32)))")]),

    L("Generating Secrets Safely", "Use the secrets module for tokens, keys and passwords.", """
        Security tokens — password reset links, API keys, session IDs — must be **unpredictable**. The `random` module is designed for simulations and is **predictable**: its output can be reconstructed from enough samples.

        Use the `secrets` module, which draws from the operating system's cryptographically secure generator:

        - `secrets.token_hex(32)` — 32 random bytes as 64 hex characters
        - `secrets.token_urlsafe(32)` — URL-safe text, great for links
        - `secrets.token_bytes(32)` — raw bytes for keys
        - `secrets.choice(seq)` — pick securely (e.g. for passwords)
        - `secrets.randbelow(n)` — a secure random integer

        ## How long?
        32 bytes (256 bits) is a comfortable default for tokens and keys.

        ## Passphrases
        Picking 5–6 words at random from a large word list gives memorable, strong passphrases. With a 7,776-word list (like the EFF list), each word adds about 12.9 bits.
        """,
        [E("Tokens, passwords and passphrases", """
            import secrets, string

            token = secrets.token_urlsafe(32)
            print("reset link token length:", len(token))

            alphabet = string.ascii_letters + string.digits + "-_!@#"
            password = "".join(secrets.choice(alphabet) for _ in range(20))
            print("password length:", len(password), "| all from alphabet:", all(c in alphabet for c in password))

            words = ["orbit", "maple", "violin", "cactus", "harbor", "pixel", "tundra", "falcon", "velvet", "quartz"]
            phrase = "-".join(secrets.choice(words) for _ in range(5))
            print("passphrase words:", len(phrase.split("-")))
            print("two tokens equal?", secrets.token_hex(16) == secrets.token_hex(16))
            """)],
        [Q("Which module should generate password-reset tokens?", ["secrets", "random", "math", "uuid1"], 0),
         Q("Why is `random` unsuitable for security tokens?", ["Its output is predictable", "It's too slow", "It only makes integers", "It needs a network"], 0),
         Q("What does this print?", ["64", "32", "16", "128"], 0, "Each byte becomes two hex characters.",
           code="import secrets\nprint(len(secrets.token_hex(32)))")]),

    L("Verifying Messages with HMAC", "Prove a message came from someone who knows the secret key.", """
        A hash detects accidental changes, but an attacker who modifies a message can simply recompute its hash. An **HMAC** (hash-based message authentication code) mixes in a **secret key**, so only someone with the key can produce a valid tag.

        ```
        import hmac, hashlib
        tag = hmac.new(key, message, hashlib.sha256).hexdigest()
        ```

        ## Where you'll see it
        - **Webhooks**: services like GitHub and Stripe sign each request; your server recomputes the HMAC and rejects mismatches.
        - Signed cookies and download links.
        - API request signing.

        ## Verify correctly
        - Recompute the tag on the **exact bytes** received.
        - Compare with `hmac.compare_digest`.
        - Include a **timestamp** in what you sign and reject old messages, to stop replay attacks.
        - Keep the key secret (environment variable or secrets manager).
        """,
        [E("Signing and verifying a webhook", """
            import hmac, hashlib, json, time

            SECRET = b"whsec_demo_only_keep_real_keys_out_of_code"

            def sign(body: bytes, timestamp: int) -> str:
                return hmac.new(SECRET, f"{timestamp}.".encode() + body, hashlib.sha256).hexdigest()

            def verify(body: bytes, timestamp: int, signature: str, now: int, max_age=300) -> bool:
                if abs(now - timestamp) > max_age:
                    return False                      # too old: possible replay
                return hmac.compare_digest(sign(body, timestamp), signature)

            now = int(time.time())
            body = json.dumps({"event": "payment", "amount": 100}).encode()
            sig = sign(body, now)

            print("genuine:", verify(body, now, sig, now))
            tampered = body.replace(b"100", b"999")
            print("tampered:", verify(tampered, now, sig, now))
            print("replayed an hour later:", verify(body, now, sig, now + 3600))
            """)],
        [Q("What does HMAC add compared to a plain hash?", ["A secret key, so only key holders can create valid tags", "Encryption of the message", "Compression", "A longer output"], 0),
         Q("Why include a timestamp in a signed webhook?", ["To reject replayed old messages", "To make the hash shorter", "For logging only", "To encrypt the body"], 0),
         Q("What does this print?", ["True", "False", "Error", "None"], 0,
           code='import hmac, hashlib\nk = b"key"\nt = hmac.new(k, b"msg", hashlib.sha256).hexdigest()\nprint(hmac.compare_digest(t, hmac.new(k, b"msg", hashlib.sha256).hexdigest()))')]),

    L("Classical Ciphers and Why They Fail", "Build a Caesar cipher, then see why it's insecure.", """
        A **cipher** transforms readable **plaintext** into unreadable **ciphertext** using a **key**. The Caesar cipher shifts every letter by a fixed amount: with shift 3, `A→D`, `B→E`...

        ## Why it fails
        - **Tiny key space**: only 25 possible shifts — trying them all takes microseconds.
        - **Patterns survive**: letter frequencies are preserved. In English, `E` is the most common letter, so the most common ciphertext letter probably maps to `E`.

        This is **frequency analysis**, used for over 1,000 years. The lesson is the core principle of modern cryptography: a cipher must stay secure even when the attacker knows exactly how it works — only the **key** is secret (Kerckhoffs's principle) — and the key space must be enormous.

        Classical ciphers are great for learning, but never for protecting real data.
        """,
        [E("Caesar cipher and automatic recovery of the shift", """
            from collections import Counter
            import string

            def caesar(text, shift):
                out = []
                for ch in text:
                    if ch.isalpha():
                        base = ord("A") if ch.isupper() else ord("a")
                        out.append(chr((ord(ch) - base + shift) % 26 + base))
                    else:
                        out.append(ch)
                return "".join(out)

            secret = caesar("Meet me at the old bridge at seven in the evening", 11)
            print("ciphertext:", secret)

            # Frequency analysis: assume the most common letter is 'e'
            letters = [c for c in secret.lower() if c.isalpha()]
            top = Counter(letters).most_common(1)[0][0]
            guess = (ord(top) - ord("e")) % 26
            print("guessed shift:", guess)
            print("recovered:", caesar(secret, -guess))
            """)],
        [Q("How many meaningful keys does a Caesar cipher have?", ["25", "26!", "2^128", "1000"], 0),
         Q("What does Kerckhoffs's principle say?", ["A cipher should be secure even if everything but the key is public", "Keep the algorithm secret", "Use longer messages", "Change ciphers daily"], 0),
         Q("What does this print?", ["Khoor", "Hello", "Ifmmp", "Ebiil"], 0, "Shifting each letter of 'Hello' by 3.",
           code='print("".join(chr((ord(c) - 65 + 3) % 26 + 65) if c.isupper() else chr((ord(c) - 97 + 3) % 26 + 97) for c in "Hello"))')]),

    L("XOR and the One-Time Pad", "The perfect cipher — and how key reuse destroys it.", """
        **XOR** (`^`) combines bits: the result is 1 when the bits differ. It has a magical property:

        ```
        (data ^ key) ^ key == data
        ```

        So XOR with a key **encrypts**, and XOR with the same key **decrypts**.

        ## The one-time pad
        If the key is truly random, as long as the message, kept secret and **used only once**, XOR encryption is mathematically unbreakable.

        ## Why it isn't used everywhere
        - Keys as long as all your data are impractical to share.
        - **Reusing a key is catastrophic**: `c1 ^ c2 == m1 ^ m2` — the key cancels out, and anyone who knows or guesses one message learns the other.

        Modern stream ciphers (like ChaCha20) generate a long keystream from a short key plus a unique **nonce** — and reusing a nonce causes exactly this failure. Never reuse a key/nonce pair.
        """,
        [E("XOR encryption and the key-reuse disaster", """
            import secrets

            def xor(data: bytes, key: bytes) -> bytes:
                return bytes(d ^ k for d, k in zip(data, key))

            m1 = b"PAY ALICE $100"
            m2 = b"PAY BOB   $999"
            key = secrets.token_bytes(len(m1))

            c1 = xor(m1, key)
            print("decrypts:", xor(c1, key) == m1)

            c2 = xor(m2, key)                 # MISTAKE: key reused
            # Someone who sees c1, c2 and knows m1 recovers m2 without the key:
            print("recovered:", xor(xor(c1, c2), m1).decode())
            """)],
        [Q("What does this print?", ["5", "6", "3", "0"], 0, "0b110 ^ 0b011 = 0b101.", code="print(6 ^ 3)"),
         Q("What does this print?", ["42", "0", "17", "59"], 0, "XOR with the same key twice restores the value.", code="print((42 ^ 17) ^ 17)"),
         Q("What breaks the security of a one-time pad?", ["Reusing the key", "Using a long key", "Random keys", "Short messages"], 0)]),

    L("Modern Encryption: Use Proven Libraries", "Encrypt data correctly with authenticated encryption.", """
        Real encryption must provide both **confidentiality** and **integrity** — this is called **authenticated encryption** (e.g. AES-GCM, ChaCha20-Poly1305). It detects any tampering with the ciphertext.

        Python's standard library doesn't include encryption algorithms. The standard choice is the **`cryptography`** package (`pip install cryptography`). Its **Fernet** recipe is designed to be hard to misuse:

        ```
        from cryptography.fernet import Fernet
        key = Fernet.generate_key()
        f = Fernet(key)
        token = f.encrypt(b"secret data")
        f.decrypt(token)
        ```

        Fernet handles the random IV, encryption, HMAC and timestamps for you.

        ## Rules of thumb
        - **Never implement crypto algorithms yourself** for real use.
        - Encryption ≠ hashing: encrypt data you need back; hash passwords you only verify.
        - Protect keys more carefully than the data — store them in a secrets manager, never in source code.
        - Use **TLS (HTTPS)** for data in transit; don't disable certificate verification.

        This example needs the `cryptography` package, so it shows a sample run.
        """,
        [E("Encrypting with Fernet", """
            from cryptography.fernet import Fernet, InvalidToken

            key = Fernet.generate_key()        # store this securely!
            f = Fernet(key)

            token = f.encrypt(b"Patient record #4471: allergic to penicillin")
            print(token[:20], "...")
            print(f.decrypt(token).decode())

            tampered = token[:-5] + b"AAAAA"
            try:
                f.decrypt(tampered)
            except InvalidToken:
                print("Tampering detected - decryption refused")
            """, output="b'gAAAAABpQ2Rk3vX1Tz9q' ...\nPatient record #4471: allergic to penicillin\nTampering detected - decryption refused")],
        [Q("What does authenticated encryption add beyond secrecy?", ["Detection of tampering", "Compression", "Faster decryption", "Shorter keys"], 0),
         Q("Should you hash or encrypt user passwords?", ["Hash (with a slow, salted function)", "Encrypt with Fernet", "Store as plain text", "Base64-encode"], 0),
         Q("What's the safest approach to encryption in an application?", ["Use a well-reviewed library like `cryptography`", "Write your own algorithm", "Use XOR with a fixed key", "Use Base64"], 0)]),

    L("Validating Input", "Accept only what you expect with allow-lists.", """
        Most vulnerabilities start with **untrusted input** being used in a dangerous place. The first defense is validation: check data **as it enters** your program.

        ## Prefer allow-lists
        - **Allow-list**: accept only known-good values or formats (`^[a-z0-9_]{3,20}$`).
        - **Deny-list**: try to block known-bad values — attackers find what you forgot.

        ## Techniques
        - Use `re.fullmatch` (not `search`) so the **whole** value must match.
        - Convert types and check ranges: `0 < quantity <= 100`.
        - Limit lengths to prevent resource abuse.
        - Normalise first (strip, lowercase, Unicode normalisation) and validate the normalised value.
        - Reject with a clear error rather than "fixing" input silently.

        Libraries like **Pydantic** turn these rules into declarative models.

        Validation reduces risk, but it doesn't replace safe handling at the point of use — you still need parameterised SQL, escaping in HTML, and so on.
        """,
        [E("An allow-list validator", """
            import re

            USERNAME = re.compile(r"[a-z0-9_]{3,20}")
            COUNTRIES = {"DE", "FR", "JP", "US"}

            def validate_signup(form: dict) -> dict:
                errors = {}
                name = form.get("username", "").strip().lower()
                if not USERNAME.fullmatch(name):
                    errors["username"] = "3-20 letters, digits or _"
                try:
                    age = int(form.get("age", ""))
                    if not 13 <= age <= 120:
                        errors["age"] = "must be between 13 and 120"
                except ValueError:
                    errors["age"] = "must be a whole number"
                if form.get("country") not in COUNTRIES:
                    errors["country"] = "unsupported country"
                return errors

            print(validate_signup({"username": "Ada_L", "age": "36", "country": "DE"}))
            print(validate_signup({"username": "ada<script>", "age": "-5", "country": "XX"}))
            print(validate_signup({"username": "bob", "age": "forty"}))
            """)],
        [Q("Why prefer allow-lists over deny-lists?", ["Attackers find inputs a deny-list forgot", "They're shorter", "They run faster", "Deny-lists need regex"], 0),
         Q("What does this print?", ["None", "<re.Match object>", "True", "Error"], 0, "`fullmatch` requires the whole string to match; the space fails it.",
           code='import re\nprint(re.fullmatch(r"[a-z]+", "abc def"))'),
         Q("Does input validation remove the need for parameterised SQL queries?", ["No — use both layers", "Yes", "Only for numbers", "Only in Python 3.12+"], 0)]),

    L("Preventing SQL Injection", "Keep data and code separate with parameterised queries.", """
        **SQL** is the language databases understand. Python ships with `sqlite3`, a small database you can open in memory: `con = sqlite3.connect(":memory:")`, then `con.execute("SELECT ...")` runs a query and `.fetchall()` returns the matching rows as tuples. (Databases get a full lesson in the Professional Python module.)

        **SQL injection** happens when user input is pasted into SQL text. The input can then change the **meaning** of the query.

        ```
        # VULNERABLE
        query = f"SELECT * FROM users WHERE name = '{name}'"
        ```

        If `name` is `' OR '1'='1`, the condition becomes always true and the query returns every user.

        ## The fix: parameters
        Pass values separately with placeholders. The database treats them strictly as **data**, never as SQL:

        ```
        con.execute("SELECT * FROM users WHERE name = ?", (name,))
        ```

        ## More layers
        - Use an ORM (SQLAlchemy, Django) — it parameterises for you.
        - Give the app's database account **least privilege** (no DROP permissions).
        - Placeholders can't be used for table or column names — pick those from an allow-list.

        The example demonstrates the bug on a throwaway in-memory database you own, then fixes it.
        """,
        [E("The bug and the fix", """
            import sqlite3
            con = sqlite3.connect(":memory:")
            con.execute("CREATE TABLE users (name TEXT, email TEXT)")
            con.executemany("INSERT INTO users VALUES (?, ?)",
                            [("ada", "ada@example.com"), ("bob", "bob@example.com")])

            def find_unsafe(name):
                return con.execute(f"SELECT name FROM users WHERE name = '{name}'").fetchall()

            def find_safe(name):
                return con.execute("SELECT name FROM users WHERE name = ?", (name,)).fetchall()

            crafted = "' OR '1'='1"
            print("unsafe, normal input:  ", find_unsafe("ada"))
            print("unsafe, crafted input: ", find_unsafe(crafted), "<- leaks every row")
            print("safe, crafted input:   ", find_safe(crafted))

            SORTABLE = {"name", "email"}
            column = "email"
            if column in SORTABLE:        # identifiers come from an allow-list
                print(con.execute(f"SELECT name FROM users ORDER BY {column} DESC").fetchall())
            """)],
        [Q("What causes SQL injection?", ["Inserting untrusted input into SQL text", "Using SQLite", "Using too many tables", "Parameterised queries"], 0),
         Q("Which is safe?", ["`execute(\"... WHERE id = ?\", (uid,))`", "`execute(f\"... WHERE id = {uid}\")`", "`execute(\"... WHERE id = \" + uid)`", "`execute(\"... WHERE id = %s\" % uid)`"], 0),
         Q("How should you handle a user-chosen column name for ORDER BY?", ["Check it against an allow-list", "Use a ? placeholder", "Escape quotes", "It can't be done"], 0)]),

    L("Safe File Paths", "Stop path traversal when users name files.", """
        If users can choose file names — downloads, uploads, templates — an input like `../../etc/passwd` can escape the intended folder. This is **path traversal**.

        ## Defend by resolving and checking
        ```
        base = Path("uploads").resolve()
        target = (base / user_name).resolve()
        if not target.is_relative_to(base):
            raise PermissionError("outside upload folder")
        ```

        `resolve()` collapses `..` and follows symlinks, so the check sees the **real** location. Then `is_relative_to` confirms it's still inside the base folder.

        ## More good practice
        - Generate your own stored file names (e.g. `secrets.token_hex(16)`), keeping the original name only as metadata.
        - Allow-list file extensions, and check sizes.
        - Never pass file names to a shell.
        - Store uploads outside the folder that serves code or web pages.
        """,
        [E("Blocking path traversal", """
            from pathlib import Path
            import tempfile

            BASE = (Path(tempfile.mkdtemp()) / "uploads")
            BASE.mkdir()
            (BASE / "report.txt").write_text("quarterly numbers")

            def safe_open(user_path: str) -> str:
                target = (BASE / user_path).resolve()
                if not target.is_relative_to(BASE.resolve()):
                    raise PermissionError(f"blocked: {user_path!r}")
                return target.read_text()

            for request in ["report.txt", "../../etc/passwd", "sub/../../secret.txt"]:
                try:
                    print("OK:", safe_open(request))
                except PermissionError as e:
                    print(e)
            """)],
        [Q("What is path traversal?", ["Using `..` and similar to reach files outside an allowed folder", "Listing a directory", "Renaming files", "Following a URL"], 0),
         Q("Why call `.resolve()` before checking a path?", ["It collapses `..` and symlinks to the real location", "It creates the file", "It makes the path shorter", "It encrypts the path"], 0),
         Q("What does this print?", ["False", "True", "Error", "None"], 0,
           code='from pathlib import Path\nbase = Path("/srv/uploads")\nprint(Path("/srv/uploads/../secret").resolve().is_relative_to(base))')]),

    L("Dangerous Functions and Safer Alternatives", "Avoid eval, unsafe pickle and shell injection.", """
        Some Python features run **code**, not just data. Feeding them untrusted input hands control of your program to whoever wrote that input.

        ## eval and exec
        `eval(user_text)` executes arbitrary Python. To parse literals (numbers, lists, dicts), use **`ast.literal_eval`**, which only accepts data. For data exchange, use `json`.

        ## pickle
        Loading a pickle can execute code. **Never unpickle data from untrusted sources** — use JSON for anything that crosses a trust boundary.

        ## subprocess and the shell
        `subprocess.run(f"ping {host}", shell=True)` lets input like `x; rm -rf ~` run extra commands. Instead:
        - pass a **list** of arguments with `shell=False` (the default),
        - validate the input too.

        ## YAML
        Use `yaml.safe_load`, never plain `yaml.load` on untrusted files.

        Linters like **Bandit** (`bandit -r src/`) flag these patterns automatically.
        """,
        [E("literal_eval instead of eval", """
            import ast, json

            print(ast.literal_eval("[1, 2, {'a': 3}]"))
            try:
                ast.literal_eval("__import__('os').getcwd()")
            except ValueError as e:
                print("rejected code:", type(e).__name__)
            print(json.loads('{"theme": "dark", "size": 12}'))
            """),
         E("Running commands without a shell", """
            import subprocess, sys, re

            def count_name_parts(filename: str) -> str:
                if not re.fullmatch(r"[\\w.-]+", filename):
                    raise ValueError("invalid file name")
                # Argument list, no shell: the filename can never become a second command
                result = subprocess.run([sys.executable, "-c",
                                         "import sys; print(len(sys.argv[1].split('.')))", filename],
                                        capture_output=True, text=True, check=True)
                return result.stdout.strip()

            print(count_name_parts("notes.v2.txt"))
            try:
                count_name_parts("notes.txt; rm -rf ~")
            except ValueError as e:
                print("rejected:", e)
            """)],
        [Q("Which function safely parses a string like \"[1, 2, 3]\" from a user?", ["`ast.literal_eval`", "`eval`", "`exec`", "`pickle.loads`"], 0),
         Q("Why is `pickle.loads` dangerous on untrusted data?", ["Unpickling can execute arbitrary code", "It's slow", "It only supports lists", "It corrupts files"], 0),
         Q("What's the safer way to call an external program with user input?", ["Pass an argument list with shell=False", "Use shell=True with quotes", "Use os.system", "Use eval"], 0)]),

    L("Spotting Attacks in Logs", "Analyse logs to detect brute-force logins.", """
        Defenders watch **logs** for signs of attack. A classic pattern is a **brute-force** or **password-spraying** attempt: many failed logins from one address, or against many accounts.

        With Python you can quickly:
        - **Parse** log lines with regular expressions.
        - **Count** failures per IP and per user with `Counter`.
        - **Window** events by time to find bursts.
        - Flag addresses that exceed a threshold, and successes that follow many failures (a possible compromised account).

        ## Responses
        Typical defensive measures include rate limiting, temporary lockouts, CAPTCHAs, **multi-factor authentication** and alerting.

        Real deployments use tools like **fail2ban** or a SIEM, but the logic is the same as the script below.

        Always handle logs carefully: they can contain personal data, and you should never log passwords or tokens.
        """,
        [E("Detecting brute-force attempts", """
            import re
            from collections import Counter, defaultdict
            from datetime import datetime

            LOG = '''
            2026-03-14T10:00:01 FAIL user=admin ip=203.0.113.9
            2026-03-14T10:00:02 FAIL user=admin ip=203.0.113.9
            2026-03-14T10:00:03 FAIL user=root ip=203.0.113.9
            2026-03-14T10:00:04 FAIL user=admin ip=203.0.113.9
            2026-03-14T10:00:05 FAIL user=ada ip=203.0.113.9
            2026-03-14T10:00:06 OK user=ada ip=203.0.113.9
            2026-03-14T10:02:00 FAIL user=bob ip=198.51.100.4
            2026-03-14T10:02:30 OK user=bob ip=198.51.100.4
            '''
            pattern = re.compile(r"(\\S+) (FAIL|OK) user=(\\w+) ip=([\\d.]+)")
            events = [(datetime.fromisoformat(t), s, u, ip) for t, s, u, ip in pattern.findall(LOG)]

            fails = Counter(ip for _, s, _, ip in events if s == "FAIL")
            THRESHOLD = 4
            for ip, n in fails.items():
                if n >= THRESHOLD:
                    targets = sorted({u for _, s, u, i in events if i == ip and s == "FAIL"})
                    print(f"ALERT {ip}: {n} failures against {targets}")

            streak = defaultdict(int)
            for t, s, u, ip in events:
                if s == "FAIL":
                    streak[ip] += 1
                elif streak[ip] >= THRESHOLD:
                    print(f"WARNING success for {u!r} from {ip} after {streak[ip]} failures at {t:%H:%M:%S}")
                else:
                    streak[ip] = 0
            """)],
        [Q("What pattern suggests a brute-force attack in login logs?", ["Many failed logins from one source in a short time", "One successful login per day", "Logins from a known office", "A password change"], 0),
         Q("Which defense directly limits password guessing?", ["Rate limiting and lockouts", "Longer log files", "Disabling HTTPS", "Larger fonts"], 0),
         Q("What should never be written to logs?", ["Passwords and tokens", "Timestamps", "Error types", "Request paths"], 0)]),

    L("Secrets Management and a Secure Coding Checklist", "Keep credentials out of code, and build a file integrity monitor.", """
        ## Keep secrets out of source code
        API keys and passwords committed to git are one of the most common real-world leaks — and git history keeps them even after you delete the line.
        - Read secrets from **environment variables** (`os.environ`) or a **secrets manager**.
        - For local development, use a `.env` file **listed in `.gitignore`**.
        - If a secret leaks, **rotate** (replace) it immediately.
        - Scanners like `gitleaks` or GitHub secret scanning catch mistakes.

        ## Keep dependencies healthy
        - Pin versions and update regularly.
        - Audit with `pip-audit` for known vulnerabilities.

        ## Checklist
        - Validate input; parameterise queries; avoid `eval`/`pickle`/`shell=True` on untrusted data
        - Hash passwords with a slow, salted function
        - Use `secrets` for tokens and proven libraries for encryption
        - Least privilege everywhere; fail safely
        - Log security events, never secrets
        - Run Bandit, pip-audit and tests in CI

        The example combines several lessons: a tiny **file integrity monitor** that detects added, removed and modified files.
        """,
        [E("Reading secrets from the environment", """
            import os

            def get_api_key() -> str:
                key = os.environ.get("WEATHER_API_KEY")
                if not key:
                    raise RuntimeError("WEATHER_API_KEY is not set - see README for setup")
                return key

            os.environ["WEATHER_API_KEY"] = "demo-key-123"   # in real life: set outside the program
            key = get_api_key()
            print("loaded key ending in", key[-3:])           # never print the whole secret
            """),
         E("A file integrity monitor", """
            import hashlib, json, tempfile
            from pathlib import Path

            def snapshot(folder: Path) -> dict[str, str]:
                return {str(p.relative_to(folder)): hashlib.sha256(p.read_bytes()).hexdigest()
                        for p in sorted(folder.rglob("*")) if p.is_file()}

            def compare(old: dict, new: dict) -> None:
                for name in sorted(old.keys() | new.keys()):
                    if name not in new:
                        print("REMOVED ", name)
                    elif name not in old:
                        print("ADDED   ", name)
                    elif old[name] != new[name]:
                        print("MODIFIED", name)

            site = Path(tempfile.mkdtemp())
            (site / "index.html").write_text("<h1>Welcome</h1>")
            (site / "app.py").write_text("print('hi')")
            (site / "config.json").write_text('{"debug": false}')
            baseline = json.loads(json.dumps(snapshot(site)))   # saved somewhere safe

            (site / "config.json").write_text('{"debug": true}')
            (site / "app.py").unlink()
            (site / "extra.php").write_text("unexpected file")
            compare(baseline, snapshot(site))
            """)],
        [Q("Where should an application read its API keys from?", ["Environment variables or a secrets manager", "Hard-coded constants", "Comments in the code", "The README"], 0),
         Q("A secret was committed to git and then deleted in the next commit. What should you do?", ["Rotate the secret — it's still in history", "Nothing, it's deleted", "Rename the file", "Make the repo private and continue"], 0),
         Q("Which tool checks installed packages for known vulnerabilities?", ["pip-audit", "black", "timeit", "venv"], 0)]),
]
