# Project: Text Adventure
id: text-adventure
summary: Build a small explorable world as a graph of rooms, with an inventory, locked doors and a win condition.
level: Beginner
after: b1u09

## Step: Rooms as a Graph
Each room has a description and exits that map directions to other rooms. The world is just a dict!

```py
WORLD = {
    "hall":    {"desc": "A dusty hall.", "exits": {"north": "library", "east": "kitchen"}, "items": []},
    "library": {"desc": "Shelves of old books.", "exits": {"south": "hall"}, "items": ["key"]},
    "kitchen": {"desc": "It smells of bread.", "exits": {"west": "hall", "down": "vault"}, "items": ["bread"]},
    "vault":   {"desc": "Gold everywhere! You win!", "exits": {}, "items": [], "locked": True},
}

def describe(room):
    r = WORLD[room]
    print(f"== {room.upper()} == {r['desc']}")
    if r["items"]:
        print("You see:", ", ".join(r["items"]))
    print("Exits:", ", ".join(r["exits"]) or "none")

describe("hall")
describe("kitchen")
```
```out
== HALL == A dusty hall.
Exits: north, east
== KITCHEN == It smells of bread.
You see: bread
Exits: west, down
```

## Step: Commands and the Game State
Process commands such as `go north` and `take key`. The vault is locked unless you carry the key. We feed in a scripted list of commands to test a full playthrough.

```py
WORLD = {
    "hall":    {"desc": "A dusty hall.", "exits": {"north": "library", "east": "kitchen"}, "items": []},
    "library": {"desc": "Shelves of old books.", "exits": {"south": "hall"}, "items": ["key"]},
    "kitchen": {"desc": "It smells of bread.", "exits": {"west": "hall", "down": "vault"}, "items": ["bread"]},
    "vault":   {"desc": "Gold everywhere! You win!", "exits": {}, "items": [], "locked": True},
}

def step(state, command):
    verb, _, noun = command.partition(" ")
    room = WORLD[state["room"]]
    if verb == "go":
        target = room["exits"].get(noun)
        if target is None:
            return "You can't go that way."
        if WORLD[target].get("locked") and "key" not in state["inventory"]:
            return "The way is locked."
        state["room"] = target
        return WORLD[target]["desc"]
    if verb == "take":
        if noun in room["items"]:
            room["items"].remove(noun)
            state["inventory"].append(noun)
            return f"Taken: {noun}"
        return "Nothing like that here."
    if verb == "inv":
        return "Carrying: " + (", ".join(state["inventory"]) or "nothing")
    return "I don't understand."

state = {"room": "hall", "inventory": []}
for cmd in ["go east", "go down", "go west", "go north", "take key", "go south", "go east", "go down"]:
    print(f"> {cmd}\n  {step(state, cmd)}")
print("won!" if state["room"] == "vault" else "keep exploring")
```
```out
> go east
  It smells of bread.
> go down
  The way is locked.
> go west
  A dusty hall.
> go north
  Shelves of old books.
> take key
  Taken: key
> go south
  A dusty hall.
> go east
  It smells of bread.
> go down
  Gold everywhere! You win!
won!
```

### Try it
What does `step` return for the command `"dance"`? Print the literal answer string.
```solution
print("I don't understand.")
```
```expect
I don't understand.
```

## Step: Play the Game
The interactive version reuses `step`. Extend the world with your own rooms and puzzles!

```py noverify
WORLD = {
    "hall":    {"desc": "A dusty hall.", "exits": {"north": "library", "east": "kitchen"}, "items": []},
    "library": {"desc": "Shelves of old books.", "exits": {"south": "hall"}, "items": ["key"]},
    "kitchen": {"desc": "It smells of bread.", "exits": {"west": "hall", "down": "vault"}, "items": ["bread"]},
    "vault":   {"desc": "Gold everywhere! You win!", "exits": {}, "items": [], "locked": True},
}

def step(state, command):
    verb, _, noun = command.partition(" ")
    room = WORLD[state["room"]]
    if verb == "go":
        target = room["exits"].get(noun)
        if target is None:
            return "You can't go that way."
        if WORLD[target].get("locked") and "key" not in state["inventory"]:
            return "The way is locked."
        state["room"] = target
        r = WORLD[target]
        return r["desc"] + ("\nYou see: " + ", ".join(r["items"]) if r["items"] else "") + "\nExits: " + ", ".join(r["exits"])
    if verb == "take" and noun in room["items"]:
        room["items"].remove(noun)
        state["inventory"].append(noun)
        return f"Taken: {noun}"
    if verb == "inv":
        return "Carrying: " + (", ".join(state["inventory"]) or "nothing")
    return "Try: go <direction>, take <item>, inv, quit"

state = {"room": "hall", "inventory": []}
print("You wake up in a dusty hall. Exits: north, east")
while state["room"] != "vault":
    cmd = input("> ").strip().lower()
    if cmd == "quit":
        break
    print(step(state, cmd))
```

### Quiz
? Why model the world as a dict of rooms?
+ New rooms and exits are just data
- Dicts are required for games
= Data-driven worlds are easy to extend.
? What does the `state` dict hold?
+ Everything that changes during play: room and inventory
- The room descriptions
= Separate static world data from changing state.
