# Unit: Classes and Object-Oriented Python
id: b3u23
days: 67-69
summary: Model your programs with classes: attributes, methods, properties, inheritance, composition, special methods and abstract interfaces.

## Lesson: Your First Class
A **class** is a blueprint that bundles **data** (attributes) and **behaviour** (methods). Each **object** (instance) made from it has its own data.

```py
class Counter:
    def __init__(self, start=0):
        self.value = start          # instance attribute

    def increment(self, step=1):    # method
        self.value += step
        return self.value

a = Counter()
b = Counter(10)
a.increment()
a.increment()
b.increment(5)
print(a.value, b.value)
print(type(a).__name__, isinstance(b, Counter))
```
```out
2 15
Counter True
```

- `__init__` runs when you create an object
- `self` is the object itself, and Python passes it automatically
- Each object keeps its own attributes

### Try it
Add a `reset()` method to `Counter` that sets the value back to 0. Create a counter, increment it 3 times, reset it and print the value.
```solution
class Counter:
    def __init__(self, start=0):
        self.value = start

    def increment(self, step=1):
        self.value += step
        return self.value

    def reset(self):
        self.value = 0

c = Counter()
for _ in range(3):
    c.increment()
c.reset()
print(c.value)
```
```expect
0
```

### Quiz
? What is `self`?
+ The instance the method was called on
- The class itself
- A keyword you must import
= Python passes it automatically.
? When does `__init__` run?
+ When a new object is created
- When the program starts
= It initialises the new instance.

## Lesson: Class Attributes vs Instance Attributes
**Class attributes** are shared by all instances; **instance attributes** belong to one object. Use class attributes for constants and defaults.

```py
class Model:
    provider = "anthropic"          # class attribute (shared)
    count = 0

    def __init__(self, name):
        self.name = name            # instance attribute
        Model.count += 1

opus = Model("claude-opus-5-5")
haiku = Model("claude-haiku-5-5")
print(opus.provider, haiku.provider)
print(opus.name, haiku.name)
print("models created:", Model.count)
```
```out
anthropic anthropic
claude-opus-5-5 claude-haiku-5-5
models created: 2
```

> WARNING: Never use a mutable class attribute like `items = []` for per-object data. It's shared by every instance! Create it in `__init__` instead.

```py
class Bad:
    items = []
class Good:
    def __init__(self):
        self.items = []

b1, b2 = Bad(), Bad()
b1.items.append("x")
g1, g2 = Good(), Good()
g1.items.append("x")
print(b2.items, g2.items)
```
```out
['x'] []
```

### Try it
Create a class `Dog` with class attribute `species = "canine"` and instance attribute `name`. Create two dogs and print both names and the shared species.
```solution
class Dog:
    species = "canine"

    def __init__(self, name):
        self.name = name

a, b = Dog("Rex"), Dog("Fido")
print(a.name, b.name, Dog.species)
```
```expect
Rex Fido canine
```

### Quiz
? Where should per-object lists be created?
+ In __init__ (self.items = [])
- As class attributes
= Class attributes are shared.
? How do you access a class attribute?
+ Through the class or any instance
- Only through self
= Model.provider or opus.provider.

## Lesson: Methods Working Together
Methods can call each other through `self`, keeping logic organised. Here's a shopping cart with a coupon system:

```py
class Cart:
    def __init__(self):
        self.items = {}            # name -> (price, qty)
        self.discount = 0.0

    def add(self, name, price, qty=1):
        old_qty = self.items.get(name, (price, 0))[1]
        self.items[name] = (price, old_qty + qty)

    def subtotal(self):
        return sum(price * qty for price, qty in self.items.values())

    def apply_coupon(self, code):
        coupons = {"SAVE10": 0.10, "HALF": 0.50}
        if code not in coupons:
            raise ValueError(f"invalid coupon {code!r}")
        self.discount = coupons[code]

    def total(self):
        return round(self.subtotal() * (1 - self.discount), 2)

cart = Cart()
cart.add("book", 12.50, 2)
cart.add("pen", 1.20, 3)
cart.add("book", 12.50)
print(cart.subtotal(), cart.items["book"])
cart.apply_coupon("SAVE10")
print(cart.total())
```
```out
41.1 (12.5, 3)
36.99
```

### Try it
Add a `remove(name)` method to the cart (copy the class) that deletes an item. Add a book and a pen, remove the pen, and print the subtotal.
```solution
class Cart:
    def __init__(self):
        self.items = {}
        self.discount = 0.0

    def add(self, name, price, qty=1):
        old_qty = self.items.get(name, (price, 0))[1]
        self.items[name] = (price, old_qty + qty)

    def remove(self, name):
        del self.items[name]

    def subtotal(self):
        return sum(price * qty for price, qty in self.items.values())

cart = Cart()
cart.add("book", 12.5)
cart.add("pen", 1.2)
cart.remove("pen")
print(cart.subtotal())
```
```expect
12.5
```

### Quiz
? How does one method call another method on the same object?
+ self.other_method()
- other_method()
= Methods are accessed through self.
? What's the benefit of bundling data and methods?
+ Related logic lives together and is easy to reuse
- Code runs faster
= Encapsulation organises complexity.

## Lesson: __str__ and __repr__
Special "dunder" (double underscore) methods customise how objects behave. `__repr__` is the developer-friendly representation, used in the REPL and lists. `__str__` is the user-friendly one, used by `print`.

```py
class Message:
    def __init__(self, role, content):
        self.role = role
        self.content = content

    def __repr__(self):
        return f"Message(role={self.role!r}, content={self.content!r})"

    def __str__(self):
        return f"{self.role}: {self.content}"

m = Message("user", "Hello!")
print(m)              # uses __str__
print(repr(m))        # uses __repr__
print([m])            # containers use __repr__
```
```out
user: Hello!
Message(role='user', content='Hello!')
[Message(role='user', content='Hello!')]
```

> TIP: A good `__repr__` looks like the code that would recreate the object.

### Try it
Give a `Point(x, y)` class a `__repr__` returning `Point(3, 4)` style text. Print `[Point(3, 4)]`.
```solution
class Point:
    def __init__(self, x, y):
        self.x, self.y = x, y

    def __repr__(self):
        return f"Point({self.x}, {self.y})"

print([Point(3, 4)])
```
```expect
[Point(3, 4)]
```

### Quiz
? Which method does print() use?
+ __str__ (falling back to __repr__)
- __repr__ only
= print wants the readable form.
? Which does a list of objects show?
+ __repr__
- __str__
= Containers show the repr of their items.

## Lesson: Operator Overloading
Special methods let your objects work with operators: `__eq__` for `==`, `__lt__` for `<`, `__add__` for `+` and `__len__` for `len()`. Let's build a small vector class, which suits embeddings!

```py
import math

class Vector:
    def __init__(self, *values):
        self.values = list(values)

    def __repr__(self):
        return f"Vector{tuple(self.values)}"

    def __len__(self):
        return len(self.values)

    def __add__(self, other):
        return Vector(*(a + b for a, b in zip(self.values, other.values)))

    def __mul__(self, scalar):
        return Vector(*(a * scalar for a in self.values))

    def __matmul__(self, other):               # the @ operator: dot product
        return sum(a * b for a, b in zip(self.values, other.values))

    def __eq__(self, other):
        return isinstance(other, Vector) and self.values == other.values

    def __abs__(self):
        return math.sqrt(self @ self)

a, b = Vector(1, 2), Vector(3, 4)
print(a + b, a * 3, len(a))
print(a @ b, abs(b))
print(a == Vector(1, 2), a == b)
```
```out
Vector(4, 6) Vector(3, 6) 2
11 5.0
True False
```

### Try it
Add `__sub__` to Vector (copy the class) and print `Vector(5, 5) - Vector(1, 2)`.
```solution
class Vector:
    def __init__(self, *values):
        self.values = list(values)

    def __repr__(self):
        return f"Vector{tuple(self.values)}"

    def __sub__(self, other):
        return Vector(*(a - b for a, b in zip(self.values, other.values)))

print(Vector(5, 5) - Vector(1, 2))
```
```expect
Vector(4, 3)
```

### Quiz
? Which method makes `a + b` work?
+ __add__
- __plus__
- __sum__
= Operators map to dunder methods.
? Which operator does __matmul__ implement?
+ @
- *
= NumPy uses @ for matrix multiplication.

## Lesson: Properties
A **property** looks like an attribute but runs code. Use it for computed values and for **validation** when a value is set, without changing how callers use the object.

```py
class Temperature:
    def __init__(self, celsius):
        self.celsius = celsius            # goes through the setter

    @property
    def celsius(self):
        return self._celsius

    @celsius.setter
    def celsius(self, value):
        if value < -273.15:
            raise ValueError("below absolute zero")
        self._celsius = value

    @property
    def fahrenheit(self):                 # computed, read-only
        return self._celsius * 9 / 5 + 32

t = Temperature(25)
print(t.celsius, t.fahrenheit)
t.celsius = 100
print(t.fahrenheit)
try:
    t.celsius = -300
except ValueError as e:
    print("Error:", e)
```
```out
25 77.0
212.0
Error: below absolute zero
```

The leading underscore in `_celsius` is a convention meaning "internal, don't touch".

### Try it
Create a class `Account` with a read-only property `balance` that returns `self._balance`. Create one with a balance of 50 and print `balance`.
```solution
class Account:
    def __init__(self, balance):
        self._balance = balance

    @property
    def balance(self):
        return self._balance

print(Account(50).balance)
```
```expect
50
```

### Quiz
? What does @property let you do?
+ Run code when an attribute is accessed
- Make a class faster
= It's a computed attribute.
? What does a leading underscore like `_celsius` mean?
+ Internal by convention
- Private and inaccessible
= Python trusts developers; it's a convention.

## Lesson: Inheritance
A **subclass** inherits attributes and methods from a **parent class**, then adds or **overrides** behaviour. `super()` calls the parent's version.

```py
class Tool:
    def __init__(self, name, description):
        self.name = name
        self.description = description

    def run(self, **kwargs):
        raise NotImplementedError

    def schema(self):
        return {"name": self.name, "description": self.description}

class Calculator(Tool):
    def __init__(self):
        super().__init__("calculator", "Add two numbers")

    def run(self, a, b):
        return a + b

class Echo(Tool):
    def __init__(self):
        super().__init__("echo", "Repeat text")

    def run(self, text):
        return text * 2

tools = [Calculator(), Echo()]
for t in tools:
    print(t.schema())
print(tools[0].run(a=2, b=3), tools[1].run(text="hi"))
print(isinstance(tools[0], Tool), issubclass(Echo, Tool))
```
```out
{'name': 'calculator', 'description': 'Add two numbers'}
{'name': 'echo', 'description': 'Repeat text'}
5 hihi
True True
```

### Try it
Create a subclass `Upper(Tool)` (copy `Tool`) whose `run(text)` returns the text uppercased. Print `Upper().run(text="ok")` and `Upper().name`.
```solution
class Tool:
    def __init__(self, name, description):
        self.name = name
        self.description = description

class Upper(Tool):
    def __init__(self):
        super().__init__("upper", "Uppercase text")

    def run(self, text):
        return text.upper()

print(Upper().run(text="ok"), Upper().name)
```
```expect
OK upper
```

### Quiz
? What does super().__init__(...) do?
+ Calls the parent class's __init__
- Creates a new parent object
= It reuses the parent's setup.
? What's overriding?
+ A subclass redefining a parent's method
- Deleting a method
= The subclass version wins.

## Lesson: Composition over Inheritance
Inheritance means "is a"; **composition** means "has a". Prefer composition: build objects from smaller parts you can swap. This is how real AI apps combine retrievers, models and memory.

```py
class KeywordRetriever:
    def __init__(self, docs):
        self.docs = docs

    def retrieve(self, query):
        return [d for d in self.docs if any(w in d.lower() for w in query.lower().split())]

class FakeLLM:
    def generate(self, prompt):
        return f"Based on {prompt.count('-')} sources: ..."

class Assistant:
    def __init__(self, retriever, llm):     # has a retriever, has an llm
        self.retriever = retriever
        self.llm = llm

    def answer(self, question):
        context = self.retriever.retrieve(question)
        prompt = "\n".join(f"- {c}" for c in context) + f"\nQ: {question}"
        return self.llm.generate(prompt)

bot = Assistant(KeywordRetriever(["Refunds in 30 days", "Warranty: 2 years", "Refund shipping not covered"]), FakeLLM())
print(bot.answer("refund policy"))
```
```out
Based on 2 sources: ...
```

To switch to embeddings or a real Claude model, pass different parts, and `Assistant` doesn't change at all.

### Try it
Create a `ShoutLLM` class whose `generate(prompt)` returns `"OK!"`, build an `Assistant` with it (copy the classes) and print the answer to `"warranty"`.
```solution
class KeywordRetriever:
    def __init__(self, docs):
        self.docs = docs

    def retrieve(self, query):
        return [d for d in self.docs if query in d.lower()]

class ShoutLLM:
    def generate(self, prompt):
        return "OK!"

class Assistant:
    def __init__(self, retriever, llm):
        self.retriever = retriever
        self.llm = llm

    def answer(self, question):
        return self.llm.generate(str(self.retriever.retrieve(question)))

print(Assistant(KeywordRetriever(["Warranty: 2 years"]), ShoutLLM()).answer("warranty"))
```
```expect
OK!
```

### Quiz
? Composition models which relationship?
+ "has a"
- "is a"
= Inheritance is "is a".
? Why is composition flexible?
+ You can swap parts without changing the class
- It uses less memory
= Components can be replaced independently.

## Lesson: Abstract Base Classes and Protocols
An **abstract base class** (ABC) defines an interface that subclasses **must** implement. A **Protocol** describes an interface by shape ("anything with a `generate` method"), with no inheritance needed. That's duck typing with type-checker support.

```py
from abc import ABC, abstractmethod
from typing import Protocol

class Embedder(ABC):
    @abstractmethod
    def embed(self, text: str) -> list[float]: ...

class CharEmbedder(Embedder):
    def embed(self, text):
        return [len(text), sum(c in "aeiou" for c in text)]

class Broken(Embedder):
    pass

print(CharEmbedder().embed("banana"))
try:
    Broken()
except TypeError as e:
    print("TypeError:", e)

class LLM(Protocol):
    def generate(self, prompt: str) -> str: ...

class Parrot:                     # doesn't inherit from LLM
    def generate(self, prompt):
        return prompt

def run(llm: LLM, prompt: str) -> str:
    return llm.generate(prompt)

print(run(Parrot(), "squawk"))
```
```out
[6, 3]
TypeError: Can't instantiate abstract class Broken without an implementation for abstract method 'embed'
squawk
```

### Try it
Create an ABC `Shape` with an abstract method `area()`, and a subclass `Square(side)`. Print `Square(3).area()`.
```solution
from abc import ABC, abstractmethod

class Shape(ABC):
    @abstractmethod
    def area(self): ...

class Square(Shape):
    def __init__(self, side):
        self.side = side

    def area(self):
        return self.side ** 2

print(Square(3).area())
```
```expect
9
```

### Quiz
? What happens if a subclass doesn't implement an abstract method?
+ Creating an instance raises TypeError
- It silently returns None
= ABCs enforce the interface.
? Does a class need to inherit from a Protocol to match it?
- Yes
+ No, matching methods are enough
= Protocols use structural typing.

## Lesson: Class Methods and Static Methods
- `@classmethod` receives the **class** (`cls`) and is often used as an alternative constructor
- `@staticmethod` receives neither `self` nor `cls`; it's a plain function grouped with the class

```py
import json

class Prompt:
    def __init__(self, system, user):
        self.system = system
        self.user = user

    @classmethod
    def from_json(cls, text):
        data = json.loads(text)
        return cls(data["system"], data["user"])

    @classmethod
    def simple(cls, user):
        return cls("You are helpful.", user)

    @staticmethod
    def word_count(text):
        return len(text.split())

p = Prompt.from_json('{"system": "Be brief.", "user": "Explain RAG"}')
q = Prompt.simple("Hi there")
print(p.system, "|", q.system)
print(Prompt.word_count(p.user))
```
```out
Be brief. | You are helpful.
2
```

### Try it
Add a classmethod `from_dict(cls, d)` to a class `User(name)` and print `User.from_dict({"name": "Ada"}).name`.
```solution
class User:
    def __init__(self, name):
        self.name = name

    @classmethod
    def from_dict(cls, d):
        return cls(d["name"])

print(User.from_dict({"name": "Ada"}).name)
```
```expect
Ada
```

### Quiz
? What is a classmethod's first parameter?
+ cls, the class
- self, the instance
= It can create new instances with cls(...).
? When should you use a staticmethod?
+ For a helper that needs neither instance nor class
- For constructors
= It's namespacing, not behaviour.

## Lesson: Mini Project: Bank Account System
Bring it together with a small banking system that uses validation, properties, inheritance, a transaction history and custom exceptions.

```py
class InsufficientFunds(Exception):
    pass

class Account:
    def __init__(self, owner, balance=0.0):
        self.owner = owner
        self._balance = balance
        self.history = []

    @property
    def balance(self):
        return round(self._balance, 2)

    def deposit(self, amount):
        if amount <= 0:
            raise ValueError("deposit must be positive")
        self._balance += amount
        self.history.append(("deposit", amount))

    def withdraw(self, amount):
        if amount > self._balance:
            raise InsufficientFunds(f"{self.owner} has only {self.balance}")
        self._balance -= amount
        self.history.append(("withdraw", amount))

    def __repr__(self):
        return f"{type(self).__name__}({self.owner!r}, balance={self.balance})"

class SavingsAccount(Account):
    def __init__(self, owner, balance=0.0, rate=0.02):
        super().__init__(owner, balance)
        self.rate = rate

    def add_interest(self):
        self.deposit(self._balance * self.rate)

def transfer(src, dst, amount):
    src.withdraw(amount)
    dst.deposit(amount)

alice = Account("Alice", 100)
bob = SavingsAccount("Bob", 500, rate=0.05)
transfer(alice, bob, 40)
bob.add_interest()
print(alice, bob)
print(bob.history)
try:
    transfer(alice, bob, 1000)
except InsufficientFunds as e:
    print("Transfer failed:", e)
```
```out
Account('Alice', balance=60) SavingsAccount('Bob', balance=567.0)
[('deposit', 40), ('deposit', 27.0)]
Transfer failed: Alice has only 60
```

### Try it
Create `Account("Zed", 10)` (copy the classes), try to deposit `-5`, catch the `ValueError` and print its message.
```solution
class Account:
    def __init__(self, owner, balance=0.0):
        self.owner = owner
        self._balance = balance

    def deposit(self, amount):
        if amount <= 0:
            raise ValueError("deposit must be positive")
        self._balance += amount

try:
    Account("Zed", 10).deposit(-5)
except ValueError as e:
    print(e)
```
```expect
deposit must be positive
```

### Quiz
? Why does SavingsAccount.add_interest call self.deposit?
+ It reuses validation and history logging
- deposit is required by Python
= Don't duplicate logic; reuse methods.
? What does `type(self).__name__` give in a SavingsAccount?
+ SavingsAccount
- Account
= It's the actual class of the object.
