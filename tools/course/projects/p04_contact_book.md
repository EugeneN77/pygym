# Project: Contact Book
id: contact-book
summary: A command-driven contact manager with add, search, update and delete, saved to a JSON file.
level: Beginner
after: b1u10

## Step: Contacts in a Dictionary
Store contacts in a dict keyed by lowercase name for fast lookup, with each value a dict of details.

```py
contacts = {}

def add_contact(name, phone, email=""):
    key = name.lower()
    if key in contacts:
        raise ValueError(f"{name} already exists")
    contacts[key] = {"name": name, "phone": phone, "email": email}

def search(text):
    text = text.lower()
    return [c for k, c in contacts.items() if text in k or text in c["email"].lower()]

add_contact("Ada Lovelace", "555-0101", "ada@example.com")
add_contact("Alan Turing", "555-0102")
add_contact("Grace Hopper", "555-0103", "grace@navy.example")
print([c["name"] for c in search("a")])
print(search("navy"))
try:
    add_contact("ada lovelace", "000")
except ValueError as e:
    print("Error:", e)
```
```out
['Ada Lovelace', 'Alan Turing', 'Grace Hopper']
[{'name': 'Grace Hopper', 'phone': '555-0103', 'email': 'grace@navy.example'}]
Error: ada lovelace already exists
```

## Step: Update, Delete and Save
Add the remaining operations and persist everything to JSON so contacts survive restarts.

```py
import json
from pathlib import Path

DB = Path("contacts.json")

def load():
    return json.loads(DB.read_text(encoding="utf-8")) if DB.exists() else {}

def save(contacts):
    DB.write_text(json.dumps(contacts, indent=2, sort_keys=True), encoding="utf-8")

def update(contacts, name, **fields):
    contact = contacts.get(name.lower())
    if contact is None:
        raise KeyError(name)
    contact.update({k: v for k, v in fields.items() if v})

def delete(contacts, name):
    return contacts.pop(name.lower(), None) is not None

contacts = {"ada": {"name": "Ada", "phone": "555-0101", "email": ""}}
update(contacts, "Ada", email="ada@example.com")
save(contacts)
reloaded = load()
print(reloaded["ada"]["email"])
print(delete(reloaded, "ada"), delete(reloaded, "ada"))
print(reloaded)
```
```out
ada@example.com
True False
{}
```

### Try it
Write `format_contact(c)` that returns `"Name <email> phone"` and omits the `<email>` part when the email is empty. Print it for `{"name": "Alan", "phone": "555", "email": ""}`.
```solution
def format_contact(c):
    email = f" <{c['email']}>" if c["email"] else ""
    return f"{c['name']}{email} {c['phone']}"

print(format_contact({"name": "Alan", "phone": "555", "email": ""}))
```
```expect
Alan 555
```

## Step: The Command Loop
A small command interpreter ties it together. Run it in the Code tab: try `add`, `list`, `find ada` and `quit`.

```py noverify
import json
from pathlib import Path

DB = Path("contacts.json")
contacts = json.loads(DB.read_text()) if DB.exists() else {}

def save():
    DB.write_text(json.dumps(contacts, indent=2))

HELP = "Commands: add, list, find <text>, delete <name>, quit"
print(HELP)
while True:
    cmd, _, arg = input("> ").strip().partition(" ")
    if cmd == "quit":
        break
    elif cmd == "add":
        name = input("  name: ").strip()
        phone = input("  phone: ").strip()
        email = input("  email (optional): ").strip()
        if not name or name.lower() in contacts:
            print("  invalid or duplicate name")
            continue
        contacts[name.lower()] = {"name": name, "phone": phone, "email": email}
        save()
        print("  saved.")
    elif cmd == "list":
        for c in sorted(contacts.values(), key=lambda c: c["name"]):
            print(f"  {c['name']:<20} {c['phone']:<12} {c['email']}")
        if not contacts:
            print("  (empty)")
    elif cmd == "find":
        hits = [c for k, c in contacts.items() if arg.lower() in k]
        for c in hits:
            print(f"  {c['name']}: {c['phone']}")
        print(f"  {len(hits)} found")
    elif cmd == "delete":
        print("  deleted" if contacts.pop(arg.lower(), None) else "  not found")
        save()
    else:
        print(HELP)
```

### Quiz
? Why key contacts by lowercase name?
+ Case-insensitive lookups and duplicate detection
- JSON requires lowercase
= Normalise keys.
? What does str.partition(" ") return for "find ada"?
+ ('find', ' ', 'ada')
- ['find', 'ada']
= Always a 3-tuple, even without a separator.
