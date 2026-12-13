from _dsl import L, E, Q

MODULE = dict(
    title="Object-Oriented Programming",
    level="Intermediate",
    description="Model the world with classes, objects, inheritance, properties and special methods.",
)

LESSONS = [
    L("Classes and Objects", "Define your own types with class.", """
        A **class** is a blueprint for creating objects. An **object** (or **instance**) is a concrete thing built from that blueprint.

        ```
        class Dog:
            pass

        rex = Dog()      # create an instance
        ```

        Objects bundle **data** (attributes) and **behaviour** (methods). You've used objects all along: every string, list and dict is an instance of a class (`str`, `list`, `dict`).

        ## Attributes
        You can attach attributes to an object with dot notation:

        ```
        rex.name = "Rex"
        print(rex.name)
        ```

        In practice, attributes are set up in a special method called `__init__` — the next lesson.

        Class names use `PascalCase` by convention. Each call to `Dog()` creates a **separate** object.
        """,
        [E("Your first class", """
            class Dog:
                pass

            a = Dog()
            b = Dog()
            a.name = "Rex"
            b.name = "Fido"
            print(a.name, b.name)
            print(type(a).__name__, isinstance(a, Dog), a is b)
            """)],
        [Q("What is an instance?", ["An object created from a class", "A class definition", "A method", "A module"], 0),
         Q("What does this print?", ["False", "True", "Error", "None"], 0, "Each call creates a new, separate object.",
           code="class A: pass\nprint(A() is A())"),
         Q("By convention, class names are written in…", ["PascalCase", "snake_case", "UPPER_CASE", "kebab-case"], 0)]),

    L("The __init__ Method and self", "Initialise new objects with their data.", """
        `__init__` is called automatically when you create an instance. It sets up the object's initial **attributes**:

        ```
        class Dog:
            def __init__(self, name, age):
                self.name = name
                self.age = age

        rex = Dog("Rex", 3)
        ```

        ## What is self?
        `self` is the instance being created or used. When you call `Dog("Rex", 3)`, Python creates a new object and passes it as `self`, followed by your arguments.

        `self.name = name` stores the argument on the object, so it's available later as `rex.name`.

        `self` is just a convention — but always use it. Forgetting `self` as the first parameter is a very common error.

        `__init__` should not return anything (it must return `None`).
        """,
        [E("Initialising attributes", """
            class BankAccount:
                def __init__(self, owner, balance=0):
                    self.owner = owner
                    self.balance = balance
                    self.history = []

            acct = BankAccount("Ada", 100)
            other = BankAccount("Alan")
            print(acct.owner, acct.balance)
            print(other.owner, other.balance, other.history)
            """)],
        [Q("When is `__init__` called?", ["Automatically when an instance is created", "When the class is defined", "When the program ends", "Only when called explicitly"], 0),
         Q("What does this print?", ["Bo 5", "Bo", "5", "Error"], 0,
           code='class P:\n    def __init__(self, n, a):\n        self.n = n\n        self.a = a\np = P("Bo", 5)\nprint(p.n, p.a)'),
         Q("What does `self` refer to inside a method?", ["The instance the method was called on", "The class", "The module", "The parent class"], 0)]),

    L("Instance Methods", "Give objects behaviour with methods.", """
        A **method** is a function defined inside a class. Instance methods take `self` as their first parameter, so they can read and change the object's data:

        ```
        class Counter:
            def __init__(self):
                self.value = 0

            def increment(self, step=1):
                self.value += step
                return self.value
        ```

        Call methods with dot notation: `c.increment()`. Python automatically passes `c` as `self` — `c.increment()` is equivalent to `Counter.increment(c)`.

        ## Methods calling methods
        Inside a class, call other methods through `self`: `self.validate()`.

        ## Returning self
        Methods that return `self` allow **method chaining**: `builder.add(1).add(2).build()`.
        """,
        [E("A bank account with methods", """
            class BankAccount:
                def __init__(self, owner, balance=0):
                    self.owner = owner
                    self.balance = balance

                def deposit(self, amount):
                    self.balance += amount
                    return self

                def withdraw(self, amount):
                    if amount > self.balance:
                        raise ValueError("Insufficient funds")
                    self.balance -= amount
                    return self

                def summary(self):
                    return f"{self.owner}: ${self.balance}"

            acct = BankAccount("Ada")
            acct.deposit(100).withdraw(30).deposit(5)
            print(acct.summary())
            print(BankAccount.summary(acct))
            """)],
        [Q("What does this print?", ["2", "1", "0", "Error"], 0,
           code="class C:\n    def __init__(self):\n        self.v = 0\n    def inc(self):\n        self.v += 1\nc = C()\nc.inc()\nc.inc()\nprint(c.v)"),
         Q("`obj.method()` is equivalent to…", ["`Class.method(obj)`", "`method(Class)`", "`obj.method(Class)`", "`Class.method()`"], 0),
         Q("What enables method chaining like `a.x().y()`?", ["Methods returning `self`", "Static methods", "Properties", "Inheritance"], 0)]),

    L("Class vs Instance Attributes", "Share data across all instances with class attributes.", """
        **Instance attributes** belong to one object (set via `self.x = ...`). **Class attributes** are defined in the class body and **shared by all instances**:

        ```
        class Dog:
            species = "Canis familiaris"      # class attribute
            def __init__(self, name):
                self.name = name              # instance attribute
        ```

        ## Lookup order
        When you access `rex.species`, Python looks on the instance first, then on the class. Assigning `rex.species = "wolf"` creates an **instance** attribute that shadows the class one — it doesn't change the class.

        ## Uses
        - Constants shared by all instances
        - Counters that track how many instances exist (`Dog.count += 1`)
        - Default values

        ## Danger: mutable class attributes
        A list defined as a class attribute is **shared** — appending through one instance affects all of them. Create per-instance lists in `__init__`.
        """,
        [E("Shared vs per-instance", """
            class Dog:
                species = "Canis familiaris"
                count = 0

                def __init__(self, name):
                    self.name = name
                    Dog.count += 1

            a, b = Dog("Rex"), Dog("Fido")
            print(a.species, b.species, Dog.count)
            a.species = "wolf"          # shadows on 'a' only
            print(a.species, b.species, Dog.species)
            """),
         E("The shared-list bug", """
            class Team:
                members = []                 # shared by every Team!
                def add(self, name):
                    self.members.append(name)

            t1, t2 = Team(), Team()
            t1.add("ana")
            print(t2.members)
            """)],
        [Q("What does this print?", ["2", "1", "0", "Error"], 0,
           code="class A:\n    n = 0\n    def __init__(self):\n        A.n += 1\nA(); A()\nprint(A.n)"),
         Q("What does this print?", ["1 2", "2 2", "1 1", "Error"], 0, "Assigning on an instance creates an instance attribute that shadows the class one.",
           code="class A:\n    x = 1\na, b = A(), A()\nb.x = 2\nprint(a.x, b.x)"),
         Q("Where should a per-instance list be created?", ["In `__init__` as `self.items = []`", "As a class attribute", "As a global", "In a static method"], 0)]),

    L("Inheritance", "Build new classes from existing ones.", """
        **Inheritance** lets a class (the **child** or subclass) reuse and extend another class (the **parent** or base class):

        ```
        class Animal:
            def __init__(self, name):
                self.name = name
            def speak(self):
                return "..."

        class Dog(Animal):
            def speak(self):
                return "Woof"
        ```

        `Dog` automatically gets everything from `Animal` (`__init__`, `name`) and can **add** new methods or **override** existing ones.

        ## "is-a" relationships
        Use inheritance when the child truly *is a* kind of the parent: a `Dog` is an `Animal`. For "has-a" relationships (a `Car` has an `Engine`), use **composition** — store the other object as an attribute.

        `isinstance(rex, Animal)` is `True` for a `Dog`. `issubclass(Dog, Animal)` checks classes. Every class ultimately inherits from `object`.
        """,
        [E("Parent and child classes", """
            class Animal:
                def __init__(self, name):
                    self.name = name

                def speak(self):
                    return "..."

                def introduce(self):
                    return f"I'm {self.name} and I say {self.speak()}"

            class Dog(Animal):
                def speak(self):
                    return "Woof!"

            class Cat(Animal):
                def speak(self):
                    return "Meow!"

            for pet in [Dog("Rex"), Cat("Tom"), Animal("Generic")]:
                print(pet.introduce())
            print(isinstance(Dog("x"), Animal), issubclass(Cat, Dog))
            """)],
        [Q("What does this print?", ["B", "A", "AB", "Error"], 0,
           code='class A:\n    def f(self):\n        return "A"\nclass B(A):\n    def f(self):\n        return "B"\nprint(B().f())'),
         Q("What does this print?", ["True", "False", "Error", "None"], 0, code="class A: pass\nclass B(A): pass\nprint(isinstance(B(), A))"),
         Q("A Car *has an* Engine. Which design fits best?", ["Composition: Car stores an Engine attribute", "Car inherits from Engine", "Engine inherits from Car", "Multiple inheritance"], 0)]),

    L("super() and Extending Methods", "Call the parent's implementation from a child.", """
        When you override a method, you often want to **extend** the parent's behaviour rather than replace it. `super()` gives access to the parent class:

        ```
        class Employee:
            def __init__(self, name, salary):
                self.name = name
                self.salary = salary

        class Manager(Employee):
            def __init__(self, name, salary, reports):
                super().__init__(name, salary)   # parent sets name & salary
                self.reports = reports
        ```

        ## Why super()?
        - Avoids duplicating the parent's code.
        - If the parent changes, children automatically benefit.
        - Works correctly with **multiple inheritance**, following the Method Resolution Order (MRO).

        A very common bug: overriding `__init__` in a child and forgetting to call `super().__init__()`, so the parent's attributes never get set.
        """,
        [E("Extending __init__ and methods", """
            class Employee:
                def __init__(self, name, salary):
                    self.name = name
                    self.salary = salary

                def describe(self):
                    return f"{self.name} earns {self.salary}"

            class Manager(Employee):
                def __init__(self, name, salary, reports):
                    super().__init__(name, salary)
                    self.reports = reports

                def describe(self):
                    base = super().describe()
                    return f"{base} and manages {len(self.reports)} people"

            m = Manager("Grace", 9000, ["ann", "bob"])
            print(m.describe())
            """)],
        [Q("What does this print?", ["AB", "B", "A", "BA"], 0,
           code='class A:\n    def f(self):\n        return "A"\nclass B(A):\n    def f(self):\n        return super().f() + "B"\nprint(B().f())'),
         Q("What happens if a child's `__init__` doesn't call `super().__init__()`?", ["The parent's initialisation doesn't run", "Python calls it anyway", "SyntaxError", "The class can't be instantiated"], 0),
         Q("What does this print?", ["x", "AttributeError", "None", "y"], 0,
           code='class A:\n    def __init__(self):\n        self.v = "x"\nclass B(A):\n    def __init__(self):\n        super().__init__()\nprint(B().v)')]),

    L("Polymorphism and Duck Typing", "Write code that works with many types.", """
        **Polymorphism** means "many forms": different classes can be used through the same interface. If `Dog` and `Cat` both have a `speak()` method, code can call `animal.speak()` without caring which one it has.

        ## Duck typing
        Python takes this further with **duck typing**: "If it walks like a duck and quacks like a duck, it's a duck." Python doesn't check an object's type — only whether it has the methods you use.

        ```
        def make_noise(thing):
            print(thing.speak())     # any object with speak() works
        ```

        Built-in examples: `len()` works on anything with `__len__`; `for` works on anything iterable; functions that accept "a file" usually accept any object with a `read()` method.

        ## EAFP
        Python style favours **EAFP** — "Easier to Ask Forgiveness than Permission": just try the operation and catch exceptions, rather than checking types first.
        """,
        [E("Duck typing in action", """
            class Duck:
                def speak(self):
                    return "Quack"

            class Robot:
                def speak(self):
                    return "Beep boop"

            class Person:
                def __init__(self, name):
                    self.name = name
                def speak(self):
                    return f"Hello, I'm {self.name}"

            for thing in [Duck(), Robot(), Person("Ada")]:
                print(thing.speak())
            """),
         E("Built-in polymorphism", """
            for obj in ["hello", [1, 2, 3], {"a": 1}, range(10)]:
                print(type(obj).__name__, len(obj))
            print(3 * 2, "ab" * 2, [0] * 2)
            """)],
        [Q("What is duck typing?", ["Using objects based on the methods they have, not their type", "Strict type checking", "A kind of inheritance", "Converting types automatically"], 0),
         Q("What does EAFP stand for?", ["Easier to Ask Forgiveness than Permission", "Every Attribute Faces Polymorphism", "Exceptions Are For Programmers", "Easy And Fast Python"], 0),
         Q("What does this print?", ["3 3", "3 Error", "Error", "1 1"], 0, "`len` works with any object that supports it.",
           code='print(len("abc"), len([1, 2, 3]))')]),

    L("Encapsulation and Naming Conventions", "Signal private details with underscores.", """
        **Encapsulation** means hiding an object's internal details and exposing a clean interface.

        Python has **no truly private attributes**. Instead it uses naming conventions:

        - `name` — public: part of the interface.
        - `_name` — **internal**: "please don't touch from outside". Nothing stops access, but it's a clear signal.
        - `__name` — **name mangling**: Python renames it to `_ClassName__name`, which avoids accidental clashes in subclasses. It's not security.

        ```
        class Account:
            def __init__(self):
                self._balance = 0          # internal
        ```

        ## The Python philosophy
        "We're all consenting adults here." Conventions communicate intent; developers respect them.

        Expose behaviour through methods and **properties** (next lesson) instead of letting callers poke at internals.
        """,
        [E("Underscores and name mangling", """
            class Account:
                def __init__(self, balance):
                    self._balance = balance      # internal by convention
                    self.__pin = "1234"          # name-mangled

                def balance(self):
                    return self._balance

            a = Account(50)
            print(a.balance(), a._balance)       # _balance is still reachable
            try:
                print(a.__pin)
            except AttributeError as e:
                print("AttributeError:", e)
            print(a._Account__pin)               # the mangled name
            """)],
        [Q("What does a single leading underscore (`_x`) mean?", ["Internal use by convention", "Truly private, inaccessible", "A constant", "A class attribute"], 0),
         Q("What does Python do with `self.__secret` inside class `Vault`?", ["Renames it to `_Vault__secret`", "Encrypts it", "Makes it read-only", "Deletes it"], 0),
         Q("Does Python have truly private attributes?", ["No — privacy is by convention", "Yes, with __", "Yes, with the private keyword", "Only in classes"], 0)]),

    L("Properties", "Add logic to attribute access with @property.", """
        A **property** looks like an attribute but runs a method behind the scenes. This lets you add validation or computed values without changing how callers use your class.

        ```
        class Circle:
            def __init__(self, radius):
                self.radius = radius

            @property
            def area(self):
                return 3.14159 * self.radius ** 2
        ```

        `c.area` — no parentheses — calls the method.

        ## Setters with validation
        ```
        @property
        def radius(self):
            return self._radius

        @radius.setter
        def radius(self, value):
            if value < 0:
                raise ValueError("radius must be >= 0")
            self._radius = value
        ```

        Start with plain public attributes. If you later need validation, switch to a property — callers' code doesn't change. That's why Python doesn't need Java-style `get_x()`/`set_x()` methods.
        """,
        [E("Computed and validated attributes", """
            class Temperature:
                def __init__(self, celsius):
                    self.celsius = celsius        # goes through the setter

                @property
                def celsius(self):
                    return self._celsius

                @celsius.setter
                def celsius(self, value):
                    if value < -273.15:
                        raise ValueError("Below absolute zero!")
                    self._celsius = value

                @property
                def fahrenheit(self):
                    return self._celsius * 9 / 5 + 32

            t = Temperature(25)
            print(t.celsius, t.fahrenheit)
            t.celsius = 100
            print(t.fahrenheit)
            try:
                t.celsius = -300
            except ValueError as e:
                print("ValueError:", e)
            """)],
        [Q("How do you access a property named `area`?", ["`obj.area`", "`obj.area()`", "`obj.get_area()`", "`obj[area]`"], 0),
         Q("What does this print?", ["12", "<bound method>", "Error", "None"], 0,
           code="class R:\n    def __init__(self, w, h):\n        self.w, self.h = w, h\n    @property\n    def area(self):\n        return self.w * self.h\nprint(R(3, 4).area)"),
         Q("Which decorator defines a property's setter for `x`?", ["`@x.setter`", "`@property.setter`", "`@setter`", "`@x.set`"], 0)]),

    L("Class Methods and Static Methods", "Methods that work on the class, or need no instance.", """
        Besides instance methods, classes can have two other kinds:

        ## @classmethod
        Receives the **class** (conventionally `cls`) instead of an instance. Most often used for **alternative constructors**:

        ```
        class Date:
            @classmethod
            def from_string(cls, s):
                y, m, d = map(int, s.split("-"))
                return cls(y, m, d)
        ```

        Using `cls` (not the hard-coded class name) means subclasses get instances of the subclass.

        ## @staticmethod
        Receives **neither** the instance nor the class — it's a plain function that lives in the class namespace because it's logically related:

        ```
        @staticmethod
        def is_leap(year):
            return year % 4 == 0 and (year % 100 != 0 or year % 400 == 0)
        ```

        Both can be called on the class (`Date.is_leap(2024)`) or on an instance.
        """,
        [E("Alternative constructors and helpers", """
            class Pizza:
                def __init__(self, toppings):
                    self.toppings = toppings

                @classmethod
                def margherita(cls):
                    return cls(["mozzarella", "tomato", "basil"])

                @classmethod
                def from_csv(cls, text):
                    return cls([t.strip() for t in text.split(",")])

                @staticmethod
                def price_for(n_toppings):
                    return 8 + 1.5 * n_toppings

                def __repr__(self):
                    return f"Pizza({self.toppings})"

            print(Pizza.margherita())
            p = Pizza.from_csv("ham, pineapple")
            print(p, Pizza.price_for(len(p.toppings)))
            """)],
        [Q("What's the first parameter of a @classmethod?", ["The class (`cls`)", "The instance (`self`)", "Nothing", "The parent class"], 0),
         Q("What is a classic use of @classmethod?", ["Alternative constructors", "Private attributes", "Operator overloading", "Iteration"], 0),
         Q("What does this print?", ["True", "False", "Error", "None"], 0,
           code="class M:\n    @staticmethod\n    def even(n):\n        return n % 2 == 0\nprint(M.even(4))")]),

    L("__str__ and __repr__", "Control how objects print.", """
        By default, printing an object shows something unhelpful like `<__main__.Point object at 0x7f...>`. Two special ("dunder") methods fix this:

        - `__str__` — a **friendly**, readable string for end users. Used by `print()` and `str()`.
        - `__repr__` — an **unambiguous** string for developers, ideally valid Python that recreates the object. Used by `repr()`, the REPL, debuggers and when the object is inside a container.

        ```
        def __repr__(self):
            return f"Point({self.x}, {self.y})"
        ```

        If only `__repr__` is defined, `str()` falls back to it. So **always define `__repr__`**; add `__str__` when you want a different user-facing format.

        Tip: in f-strings, `{obj!r}` uses repr.
        """,
        [E("Readable objects", """
            class Point:
                def __init__(self, x, y):
                    self.x, self.y = x, y

                def __repr__(self):
                    return f"Point({self.x}, {self.y})"

                def __str__(self):
                    return f"({self.x}, {self.y})"

            p = Point(3, 4)
            print(p)
            print(repr(p))
            print([p, Point(0, 0)])     # containers use repr
            print(f"{p} vs {p!r}")
            """)],
        [Q("Which method does `print(obj)` use first?", ["`__str__`", "`__repr__`", "`__print__`", "`__format__` only"], 0),
         Q("What does this print?", ["[P]", "[<P object>]", "P", "Error"], 0, "Lists show their items' repr.",
           code='class X:\n    def __repr__(self):\n        return "P"\nprint([X()])'),
         Q("If only `__repr__` is defined, what does `str(obj)` use?", ["`__repr__`", "The default `<object at ...>`", "An error", "An empty string"], 0)]),

    L("Operator Overloading", "Make objects work with +, -, *, len and more.", """
        Special methods let your objects work with Python's operators and built-ins:

        - `__add__(self, other)` → `a + b`
        - `__sub__`, `__mul__`, `__truediv__` → `-`, `*`, `/`
        - `__neg__` → `-a`
        - `__lt__`, `__le__`, `__gt__`... → comparisons
        - `__len__` → `len(a)`
        - `__bool__` → truthiness
        - `__contains__` → `x in a`

        ```
        class Vector:
            def __add__(self, other):
                return Vector(self.x + other.x, self.y + other.y)
        ```

        ## Reflected operators
        For `3 * v`, Python first tries `int.__mul__`, which doesn't know about vectors, then calls `v.__rmul__(3)`.

        Return `NotImplemented` (not raise) when you don't support the other operand's type — Python will then try the other side.

        Overload operators only when the meaning is obvious. `+` for adding vectors: great. `+` for sending an email: confusing.
        """,
        [E("A 2D vector class", """
            class Vector:
                def __init__(self, x, y):
                    self.x, self.y = x, y

                def __add__(self, other):
                    return Vector(self.x + other.x, self.y + other.y)

                def __mul__(self, k):
                    if not isinstance(k, (int, float)):
                        return NotImplemented
                    return Vector(self.x * k, self.y * k)

                __rmul__ = __mul__

                def __abs__(self):
                    return (self.x ** 2 + self.y ** 2) ** 0.5

                def __bool__(self):
                    return bool(self.x or self.y)

                def __repr__(self):
                    return f"Vector({self.x}, {self.y})"

            a, b = Vector(1, 2), Vector(3, 4)
            print(a + b, a * 3, 2 * b)
            print(abs(b), bool(Vector(0, 0)))
            """)],
        [Q("Which method implements `a + b`?", ["`__add__`", "`__plus__`", "`__sum__`", "`__iadd__` only"], 0),
         Q("What does this print?", ["3", "Error", "0", "None"], 0,
           code="class Bag:\n    def __init__(self):\n        self.items = [1, 2, 3]\n    def __len__(self):\n        return len(self.items)\nprint(len(Bag()))"),
         Q("For `3 * obj`, which method on `obj` is tried after `int` gives up?", ["`__rmul__`", "`__mul__`", "`__lmul__`", "`__imul__`"], 0)]),

    L("Equality and Hashing", "Define == and make objects usable in sets and dicts.", """
        By default, `==` on custom objects compares **identity** — two separate objects are never equal, even with the same data. Define `__eq__` to compare by value:

        ```
        def __eq__(self, other):
            if not isinstance(other, Point):
                return NotImplemented
            return (self.x, self.y) == (other.x, other.y)
        ```

        ## Hashing
        Sets and dict keys rely on `__hash__`. The rule: **objects that are equal must have equal hashes**.

        When you define `__eq__`, Python sets `__hash__` to `None`, making instances **unhashable** — a safe default for mutable objects. For immutable value objects, define it:

        ```
        def __hash__(self):
            return hash((self.x, self.y))
        ```

        Only hash objects whose hashed fields never change; otherwise they get "lost" inside sets and dicts.

        `functools.total_ordering` can fill in `<=`, `>`, `>=` from `__eq__` and `__lt__`.
        """,
        [E("Value equality and hashing", """
            class Point:
                def __init__(self, x, y):
                    self.x, self.y = x, y

                def __eq__(self, other):
                    if not isinstance(other, Point):
                        return NotImplemented
                    return (self.x, self.y) == (other.x, other.y)

                def __hash__(self):
                    return hash((self.x, self.y))

                def __repr__(self):
                    return f"Point({self.x}, {self.y})"

            print(Point(1, 2) == Point(1, 2), Point(1, 2) is Point(1, 2))
            print({Point(1, 2), Point(1, 2), Point(3, 4)})
            """),
         E("Defining __eq__ removes hashing", """
            class Tag:
                def __init__(self, name):
                    self.name = name
                def __eq__(self, other):
                    return self.name == other.name

            try:
                {Tag("x")}
            except TypeError as e:
                print("TypeError:", e)
            """)],
        [Q("Without `__eq__`, what does `==` compare for custom objects?", ["Identity", "All attributes", "Their repr", "Their hash"], 0),
         Q("What does this print?", ["False", "True", "Error", "None"], 0,
           code="class A:\n    def __init__(self, v):\n        self.v = v\nprint(A(1) == A(1))"),
         Q("What's the rule linking `__eq__` and `__hash__`?", ["Equal objects must have equal hashes", "Equal hashes mean equal objects", "They must be identical methods", "There is no rule"], 0)]),

    L("Abstract Base Classes", "Define interfaces that subclasses must implement.", """
        An **abstract base class** (ABC) defines methods that subclasses **must** implement. You can't instantiate the ABC itself.

        ```
        from abc import ABC, abstractmethod

        class Shape(ABC):
            @abstractmethod
            def area(self):
                ...
        ```

        - `Shape()` raises `TypeError`.
        - A subclass that doesn't implement `area` also can't be instantiated.

        ## Why use ABCs?
        - Make the required interface **explicit**.
        - Catch missing methods **early**, at instantiation time, rather than later when the method is called.
        - Share common code (concrete methods) among implementations.

        The standard library defines many ABCs in `collections.abc` (`Iterable`, `Mapping`, `Sequence`...), handy for `isinstance` checks and type hints.

        For structural, duck-typed interfaces without inheritance, see `typing.Protocol` (Advanced module).
        """,
        [E("An abstract Shape", """
            from abc import ABC, abstractmethod
            import math

            class Shape(ABC):
                @abstractmethod
                def area(self): ...

                def describe(self):
                    return f"{type(self).__name__} with area {self.area():.2f}"

            class Circle(Shape):
                def __init__(self, r):
                    self.r = r
                def area(self):
                    return math.pi * self.r ** 2

            class Square(Shape):
                def __init__(self, s):
                    self.s = s
                def area(self):
                    return self.s ** 2

            for s in [Circle(1), Square(3)]:
                print(s.describe())
            try:
                Shape()
            except TypeError as e:
                print("TypeError:", e)
            """)],
        [Q("What happens when you instantiate a class with unimplemented abstract methods?", ["TypeError", "It works but methods return None", "SyntaxError", "NotImplementedError when created"], 0),
         Q("Which module provides `ABC` and `abstractmethod`?", ["abc", "typing", "abstract", "collections"], 0),
         Q("Can an ABC contain regular (concrete) methods?", ["Yes", "No", "Only static ones", "Only properties"], 0)]),

    L("Composition and Multiple Inheritance", "Combine behaviour with mixins, MRO and composition.", """
        Python supports **multiple inheritance**: a class can have several parents.

        ```
        class JSONMixin:
            def to_json(self):
                import json
                return json.dumps(self.__dict__)

        class User(JSONMixin, Base): ...
        ```

        ## Method Resolution Order (MRO)
        When several parents define the same method, Python searches classes in the **MRO** — roughly left to right, depth first, with each class appearing once (C3 linearization). See it with `ClassName.__mro__`.

        ## Mixins
        A **mixin** is a small class that adds one focused capability (serialisation, comparison, logging) and is meant to be combined with others.

        ## Prefer composition
        Deep or tangled inheritance hierarchies are hard to understand. "**Favour composition over inheritance**": build objects that *contain* other objects and delegate to them. It's more flexible and easier to test.
        """,
        [E("Mixins and MRO", """
            import json

            class JSONMixin:
                def to_json(self):
                    return json.dumps(self.__dict__)

            class ReprMixin:
                def __repr__(self):
                    fields = ", ".join(f"{k}={v!r}" for k, v in self.__dict__.items())
                    return f"{type(self).__name__}({fields})"

            class User(JSONMixin, ReprMixin):
                def __init__(self, name, age):
                    self.name, self.age = name, age

            u = User("ada", 36)
            print(u)
            print(u.to_json())
            print([c.__name__ for c in User.__mro__])
            """),
         E("Composition: has-a", """
            class Engine:
                def start(self):
                    return "vroom"

            class Car:
                def __init__(self):
                    self.engine = Engine()     # Car HAS an Engine
                def drive(self):
                    return f"{self.engine.start()} - driving!"

            print(Car().drive())
            """)],
        [Q("What determines which parent's method is used in multiple inheritance?", ["The Method Resolution Order (MRO)", "Alphabetical order", "The last parent listed", "Random choice"], 0),
         Q("What does this print?", ["A", "B", "AB", "Error"], 0, "Python searches parents left to right.",
           code='class A:\n    def f(self):\n        return "A"\nclass B:\n    def f(self):\n        return "B"\nclass C(A, B): pass\nprint(C().f())'),
         Q("What does 'favour composition over inheritance' suggest?", ["Build objects that contain and delegate to other objects", "Never use classes", "Always use multiple inheritance", "Use only abstract classes"], 0)]),
]
