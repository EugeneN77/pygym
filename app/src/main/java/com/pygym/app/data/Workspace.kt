package com.pygym.app.data

import java.io.File

/**
 * The IDE's files, stored in app-private storage:
 *   workspace/            "My files" (any text file the learner creates or their programs write)
 *   workspace/challenges/ one file per "Try it" challenge, created from the starter code
 *   workspace/examples/   copies of lesson examples opened with "Edit in IDE"
 * Paths handed around the UI are relative to the workspace root, e.g. "main.py" or "examples/b1u01-x_1.py".
 */
class Workspace(val root: File) {
    init {
        root.mkdirs()
        if (root.listFiles()?.none { it.isFile } != false) {
            write(DEFAULT_FILE, SAMPLES.first().code)
        }
    }

    enum class Group(val label: String, val dir: String) {
        MINE("My files", ""), CHALLENGES("Challenges", "challenges"), EXAMPLES("Examples", "examples")
    }

    fun list(group: Group): List<String> {
        val dir = if (group.dir.isEmpty()) root else File(root, group.dir)
        val files = dir.listFiles()?.filter { it.isFile && !it.name.startsWith(".") && it.length() < MAX_EDITABLE } ?: emptyList()
        return files.sortedWith(compareBy({ !it.name.endsWith(".py") }, { it.name.lowercase() }))
            .map { if (group.dir.isEmpty()) it.name else "${group.dir}/${it.name}" }
    }

    fun file(path: String): File = File(root, path).also {
        require(it.canonicalPath.startsWith(root.canonicalPath)) { "path escapes workspace: $path" }
    }

    fun exists(path: String) = file(path).isFile
    fun read(path: String): String = file(path).takeIf { it.isFile }?.readText() ?: ""
    fun write(path: String, text: String) = file(path).apply { parentFile?.mkdirs() }.writeText(text)
    fun delete(path: String) = file(path).delete()

    /** Folder a program runs in (so open("data.txt") lands next to the file). */
    fun workdirFor(path: String): File = file(path).parentFile ?: root

    fun rename(path: String, newName: String): String? {
        val clean = sanitize(newName) ?: return null
        val src = file(path)
        val dest = File(src.parentFile, clean)
        if (dest.exists() || !src.renameTo(dest)) return null
        return dest.relativeTo(root).path
    }

    /** Creates a new empty (or [content]) file in "My files" with a unique name based on [name]. */
    fun create(name: String, content: String = ""): String? {
        val clean = sanitize(name) ?: return null
        var candidate = clean
        var n = 2
        while (File(root, candidate).exists()) {
            candidate = clean.substringBeforeLast('.') + "_$n" + (clean.substringAfterLast('.', "").let { if (it.isEmpty()) "" else ".$it" })
            n++
        }
        write(candidate, content)
        return candidate
    }

    /** Opens (creating if needed) the learner's copy of a challenge. */
    fun challengeFile(id: String, starter: String): String {
        val path = "challenges/${safeId(id)}.py"
        if (!exists(path)) write(path, starter.ifBlank { "# Write your solution here\n" }.ensureNewline())
        return path
    }

    /** Opens (creating if needed) an editable copy of an example. */
    fun exampleFile(id: String, code: String): String {
        val path = "examples/${safeId(id)}.py"
        if (!exists(path)) write(path, code.ensureNewline())
        return path
    }

    companion object {
        const val DEFAULT_FILE = "main.py"
        private const val MAX_EDITABLE = 512 * 1024

        fun sanitize(name: String): String? {
            val n = name.trim().replace(Regex("[^A-Za-z0-9._-]"), "_").trimStart('.')
            if (n.isEmpty() || n.length > 64) return null
            return if ('.' in n) n else "$n.py"
        }

        fun safeId(id: String) = id.replace(Regex("[^A-Za-z0-9_-]"), "_")
        private fun String.ensureNewline() = if (endsWith("\n")) this else this + "\n"
    }
}

data class Sample(val name: String, val title: String, val code: String)

val SAMPLES = listOf(
    Sample("main.py", "Hello, PyGym", """
        # Welcome to the PyGym IDE!
        # Tap ▶ Run to execute this program. Programs can use input() too.

        name = input("What's your name? ")
        print(f"Hello, {name}! Let's learn Python for AI.")

        skills = ["variables", "loops", "functions", "APIs", "RAG"]
        for i, skill in enumerate(skills, start=1):
            print(f"{i}. {skill}")
    """.trimIndent()),
    Sample("fizzbuzz.py", "FizzBuzz", """
        for n in range(1, 31):
            if n % 15 == 0:
                print("FizzBuzz")
            elif n % 3 == 0:
                print("Fizz")
            elif n % 5 == 0:
                print("Buzz")
            else:
                print(n)
    """.trimIndent()),
    Sample("guess.py", "Guess the number", """
        import random

        secret = random.randint(1, 50)
        tries = 0
        print("I'm thinking of a number between 1 and 50.")
        while True:
            text = input("Your guess: ")
            if not text.isdigit():
                print("Please type a number.")
                continue
            tries += 1
            guess = int(text)
            if guess < secret:
                print("Higher!")
            elif guess > secret:
                print("Lower!")
            else:
                print(f"Correct in {tries} tries!")
                break
    """.trimIndent()),
    Sample("primes.py", "Prime sieve", """
        def primes_up_to(limit):
            is_prime = [True] * (limit + 1)
            is_prime[0:2] = [False, False]
            for n in range(2, int(limit ** 0.5) + 1):
                if is_prime[n]:
                    for multiple in range(n * n, limit + 1, n):
                        is_prime[multiple] = False
            return [n for n, p in enumerate(is_prime) if p]

        found = primes_up_to(200)
        print(len(found), "primes below 200:")
        print(found)
    """.trimIndent()),
    Sample("word_stats.py", "Word statistics", """
        from collections import Counter
        import re

        text = '''Python is a great language for AI. Python code is readable,
        and readable code is easy to change. AI engineers love Python.'''

        words = re.findall(r"[a-z']+", text.lower())
        counts = Counter(words)
        print("words:", len(words), "| unique:", len(counts))
        for word, n in counts.most_common(5):
            print(f"{word:<10} {'#' * n} {n}")
    """.trimIndent()),
    Sample("cosine.py", "Cosine similarity", """
        import math

        def cosine(a, b):
            dot = sum(x * y for x, y in zip(a, b))
            return dot / (math.sqrt(sum(x * x for x in a)) * math.sqrt(sum(y * y for y in b)))

        # toy embeddings: [animal, vehicle, food]
        vectors = {
            "cat": [0.9, 0.0, 0.1],
            "dog": [0.95, 0.05, 0.1],
            "car": [0.0, 0.9, 0.0],
            "pizza": [0.0, 0.0, 1.0],
        }
        query = [0.8, 0.1, 0.2]
        for word, vec in sorted(vectors.items(), key=lambda kv: -cosine(query, kv[1])):
            print(f"{word:<6} {cosine(query, vec):.3f}")
    """.trimIndent()),
    Sample("json_demo.py", "JSON round trip", """
        import json
        from pathlib import Path

        notes = {"title": "RAG ideas", "tags": ["ai", "search"], "stars": 5}
        Path("notes.json").write_text(json.dumps(notes, indent=2))
        print(Path("notes.json").read_text())

        loaded = json.loads(Path("notes.json").read_text())
        print("Tags:", ", ".join(loaded["tags"]))
    """.trimIndent()),
    Sample("async_demo.py", "Async in action", """
        import asyncio
        import time

        async def fake_api_call(name, seconds):
            await asyncio.sleep(seconds)
            return f"{name} done after {seconds}s"

        async def main():
            start = time.perf_counter()
            results = await asyncio.gather(
                fake_api_call("summarize", 1.0),
                fake_api_call("classify", 0.5),
                fake_api_call("embed", 0.8),
            )
            for r in results:
                print(r)
            print(f"total: {time.perf_counter() - start:.1f}s (not 2.3s!)")

        asyncio.run(main())
    """.trimIndent()),
    Sample("bank.py", "Classes: bank account", """
        class Account:
            def __init__(self, owner, balance=0):
                self.owner = owner
                self.balance = balance

            def deposit(self, amount):
                if amount <= 0:
                    raise ValueError("amount must be positive")
                self.balance += amount

            def withdraw(self, amount):
                if amount > self.balance:
                    raise ValueError("insufficient funds")
                self.balance -= amount

            def __repr__(self):
                return f"Account({self.owner!r}, {self.balance})"

        acct = Account("Ada", 100)
        acct.deposit(50)
        acct.withdraw(30)
        print(acct)
        try:
            acct.withdraw(1000)
        except ValueError as e:
            print("Error:", e)
    """.trimIndent()),
    Sample("countdown.py", "Countdown (try Stop!)", """
        import time

        for n in range(10, 0, -1):
            print(n, "...")
            time.sleep(1)
        print("Liftoff! 🚀")
    """.trimIndent()),
)
