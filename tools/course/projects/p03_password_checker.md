# Project: Password Strength Checker
id: password-checker
summary: Score passwords with string methods and rules, give helpful feedback and generate strong passwords with the secrets module.
level: Beginner
after: b1u09

## Step: Rule-Based Checks
Write one small check per rule, then combine them. Each check returns True or False.

```py
import string

def checks(pw):
    return {
        "at least 12 characters": len(pw) >= 12,
        "a lowercase letter": any(c.islower() for c in pw),
        "an uppercase letter": any(c.isupper() for c in pw),
        "a digit": any(c.isdigit() for c in pw),
        "a symbol": any(c in string.punctuation for c in pw),
    }

for pw in ["hello", "Tr0ub4dor&3", "correct-Horse-battery-9"]:
    results = checks(pw)
    print(f"{pw:<25} {sum(results.values())}/5")
```
```out
hello                     1/5
Tr0ub4dor&3               4/5
correct-Horse-battery-9   5/5
```

## Step: Feedback and Common Passwords
Good tools explain **what's missing** and reject passwords that are well known.

```py
import string

COMMON = {"password", "123456", "qwerty", "letmein", "iloveyou", "password1"}

def checks(pw):
    return {
        "at least 12 characters": len(pw) >= 12,
        "a lowercase letter": any(c.islower() for c in pw),
        "an uppercase letter": any(c.isupper() for c in pw),
        "a digit": any(c.isdigit() for c in pw),
        "a symbol": any(c in string.punctuation for c in pw),
    }

def evaluate(pw):
    if pw.lower() in COMMON:
        return "VERY WEAK", ["this is one of the most common passwords"]
    results = checks(pw)
    missing = [rule for rule, ok in results.items() if not ok]
    score = len(results) - len(missing)
    label = ["VERY WEAK", "VERY WEAK", "WEAK", "OK", "GOOD", "STRONG"][score]
    return label, [f"add {m}" for m in missing]

for pw in ["Password1", "sunshine2024", "My-Cat-Is-9-Years!"]:
    label, tips = evaluate(pw)
    print(pw, "->", label, tips)
```
```out
Password1 -> VERY WEAK ['this is one of the most common passwords']
sunshine2024 -> OK ['add an uppercase letter', 'add a symbol']
My-Cat-Is-9-Years! -> STRONG []
```

### Try it
Add a rule `"no repeated characters 3 in a row"` that fails for passwords like `"aaa1"`. Write `has_triple(pw)` returning True if any character repeats 3 times consecutively and print it for `"heyyy123"`.
```solution
def has_triple(pw):
    return any(pw[i] == pw[i + 1] == pw[i + 2] for i in range(len(pw) - 2))

print(has_triple("heyyy123"))
```
```expect
True
```

## Step: Generate Strong Passwords
Use the `secrets` module (cryptographically secure, unlike `random`) to generate passwords and passphrases.

```py
import secrets
import string

def generate_password(length=16):
    alphabet = string.ascii_letters + string.digits + "!@#$%^&*-_"
    while True:
        pw = "".join(secrets.choice(alphabet) for _ in range(length))
        if (any(c.islower() for c in pw) and any(c.isupper() for c in pw)
                and any(c.isdigit() for c in pw) and any(not c.isalnum() for c in pw)):
            return pw

WORDS = ["river", "piano", "cactus", "orbit", "maple", "falcon", "tunnel", "lemon", "comet", "violet"]

def passphrase(n=4):
    return "-".join(secrets.choice(WORDS) for _ in range(n)) + "-" + str(secrets.randbelow(100))

pw = generate_password()
print(len(pw), any(c.isdigit() for c in pw))
print(passphrase().count("-"))
```
```out
16 True
4
```

> NOTE: The exact passwords differ every run. That's the point! Only properties like the length are printed here.

### Quiz
? Why use secrets instead of random for passwords?
+ secrets is cryptographically secure
- random is slower
= random is predictable and meant for simulations.
? Why loop in generate_password?
+ To retry until every character class is present
- To make it slower for attackers
= Rejection sampling guarantees the rules.
