# Unit: Lists
id: b1u05
days: 13-15
summary: Ordered, changeable collections. Chat histories, search results and batches are all lists.

## Lesson: Creating Lists
A **list** holds items in order inside `[]`, separated by commas. Items can be any type, even other lists. `len()` gives the number of items.

```py
scores = [0.82, 0.91, 0.47]
names = ["intro.txt", "faq.txt"]
mixed = [1, "two", 3.0, True, None]
empty = []
print(scores)
print(len(names), len(empty))
print(list("abc"))
print(list(range(5)))
```
```out
[0.82, 0.91, 0.47]
2 0
['a', 'b', 'c']
[0, 1, 2, 3, 4]
```

### Try it
Create a list of three model names and print how many there are.
```solution
models = ["opus", "sonnet", "haiku"]
print(len(models))
```
```expect
3
```

### Quiz
? What is `len([[1, 2], [3]])`?
+ 2
- 3
- 1
= The outer list has two items (both lists).
? What does `list("hi")` produce?
+ ['h', 'i']
- ['hi']
- An error
= list() on a string makes a list of its characters.

## Lesson: Indexing Lists
Lists are indexed like strings: `items[0]` is the first item and `items[-1]` the last. An index out of range raises `IndexError`.

```py
history = ["hi", "hello!", "what is RAG?", "retrieval-augmented generation"]
print(history[0])
print(history[-1])
print(history[-2])
print(history[1][0])
```
```out
hi
retrieval-augmented generation
what is RAG?
h
```

`history[1][0]` indexes twice: item 1 is `"hello!"`, and its character 0 is `h`.

### Try it
Print the second-to-last item of `["a", "b", "c", "d"]`.
```solution
items = ["a", "b", "c", "d"]
print(items[-2])
```
```expect
c
```

### Quiz
? For `x = [10, 20, 30]`, what is `x[3]`?
- 30
+ IndexError
- None
= Valid indexes are 0, 1 and 2.
? What is `["ab", "cd"][1][1]`?
+ d
- c
- b
= Item 1 is "cd", and its index 1 is "d".

## Lesson: Slicing Lists
Slices work exactly like string slices and return a **new list**. They're ideal for "first N", "last N" or pagination.

```py
docs = ["d0", "d1", "d2", "d3", "d4", "d5", "d6"]
print(docs[:3])
print(docs[-2:])
print(docs[2:5])
print(docs[::2])
page_size = 3
page = 1
print(docs[page * page_size:(page + 1) * page_size])
```
```out
['d0', 'd1', 'd2']
['d5', 'd6']
['d2', 'd3', 'd4']
['d0', 'd2', 'd4', 'd6']
['d3', 'd4', 'd5']
```

### Try it
Keep only the last 4 messages of the chat history and print them.
```starter
history = ["m1", "m2", "m3", "m4", "m5", "m6"]
```
```solution
history = ["m1", "m2", "m3", "m4", "m5", "m6"]
print(history[-4:])
```
```expect
['m3', 'm4', 'm5', 'm6']
```

### Quiz
? What does `nums[:0]` return?
+ []
- The whole list
- An error
= The slice stops before index 0, so it's empty.
? Does slicing change the original list?
- Yes
+ No, it returns a new list
= Slices are copies.

## Lesson: Changing Items
Unlike strings, lists are **mutable**: you can change items in place by index or replace a whole slice.

```py
temps = [0.2, 0.5, 0.9]
temps[1] = 0.7
print(temps)
temps[-1] = 1.0
print(temps)
temps[0:2] = [0.0, 0.1, 0.15]
print(temps)
```
```out
[0.2, 0.7, 0.9]
[0.2, 0.7, 1.0]
[0.0, 0.1, 0.15, 1.0]
```

### Try it
Change the middle item of `["red", "green", "blue"]` to `"yellow"` and print the list.
```solution
colors = ["red", "green", "blue"]
colors[1] = "yellow"
print(colors)
```
```expect
['red', 'yellow', 'blue']
```

### Quiz
? Which can be changed in place?
+ A list
- A string
= Lists are mutable; strings are not.
? After `a = [1, 2, 3]; a[0] = 9`, what is a?
+ [9, 2, 3]
- [1, 2, 3]
- [9]
= Assigning to an index replaces that item.

## Lesson: Adding Items
- `.append(x)` adds one item to the end (you'll use this for every chat message)
- `.extend(iterable)` adds many items
- `.insert(i, x)` adds at a position
- `+` creates a new combined list

```py
messages = []
messages.append({"role": "user", "content": "Hi"})
messages.append({"role": "assistant", "content": "Hello!"})
print(len(messages))

tags = ["python"]
tags.extend(["ai", "rag"])
tags.insert(0, "beginner")
print(tags)
print(tags + ["new"])
```
```out
2
['beginner', 'python', 'ai', 'rag']
['beginner', 'python', 'ai', 'rag', 'new']
```

> NOTE: `tags.append(["a", "b"])` adds **one** item (a nested list). Use `extend` to add each element.

### Try it
Start with `queue = []`, append `"task1"` and `"task2"`, insert `"urgent"` at the front, and print it.
```solution
queue = []
queue.append("task1")
queue.append("task2")
queue.insert(0, "urgent")
print(queue)
```
```expect
['urgent', 'task1', 'task2']
```

### Quiz
? What is `x` after `x = [1]; x.append([2, 3])`?
+ [1, [2, 3]]
- [1, 2, 3]
= append adds its argument as a single item.
? What does append return?
- The new list
+ None
= List methods that modify in place return None.

## Lesson: Removing Items
- `.pop()` removes and returns the last item; `.pop(i)` removes and returns item i
- `.remove(x)` removes the first matching **value** (ValueError if missing)
- `del items[i]` or `del items[a:b]` delete by position
- `.clear()` empties the list

```py
stack = ["a", "b", "c", "d"]
last = stack.pop()
print(last, stack)
first = stack.pop(0)
print(first, stack)
stack.remove("c")
print(stack)
nums = [0, 1, 2, 3, 4, 5]
del nums[:2]
print(nums)
nums.clear()
print(nums)
```
```out
d ['a', 'b', 'c']
a ['b', 'c']
['b']
[2, 3, 4, 5]
[]
```

### Try it
Remove the value `"spam"` from the list and print the result.
```starter
inbox = ["hello", "spam", "meeting"]
```
```solution
inbox = ["hello", "spam", "meeting"]
inbox.remove("spam")
print(inbox)
```
```expect
['hello', 'meeting']
```

### Quiz
? Which removes by value?
- pop
+ remove
- del
= remove(x) searches for the value x.
? What does `[1, 2, 3].pop()` return?
+ 3
- [1, 2]
- None
= pop returns the item it removed.

## Lesson: Sorting and Reversing
- `.sort()` sorts the list **in place** (returns None)
- `sorted(items)` returns a **new** sorted list
- `reverse=True` gives descending order
- `.reverse()` reverses in place

```py
scores = [0.4, 0.9, 0.1, 0.7]
print(sorted(scores))
print(sorted(scores, reverse=True))
print(scores)
scores.sort()
print(scores)
words = ["banana", "Apple", "cherry"]
print(sorted(words))
print(sorted(words, key=str.lower))
print(sorted(words, key=len))
```
```out
[0.1, 0.4, 0.7, 0.9]
[0.9, 0.7, 0.4, 0.1]
[0.4, 0.9, 0.1, 0.7]
[0.1, 0.4, 0.7, 0.9]
['Apple', 'banana', 'cherry']
['Apple', 'banana', 'cherry']
['Apple', 'banana', 'cherry']
```

`key=` tells sorted what to compare. You'll use this a lot to rank search results.

### Try it
Print the top 2 scores (highest first) from `[55, 90, 72, 88]`.
```solution
print(sorted([55, 90, 72, 88], reverse=True)[:2])
```
```expect
[90, 88]
```

### Quiz
? What does `x = [3, 1]; y = x.sort()` set y to?
+ None
- [1, 3]
= sort() works in place and returns None; use sorted() for a new list.
? How do you sort strings by length?
- sorted(words, len)
+ sorted(words, key=len)
- words.sort(len)
= key takes a function that produces the value to compare.

## Lesson: Searching Lists
- `x in items` tests membership
- `.index(x)` gives the position of the first match (ValueError if absent)
- `.count(x)` counts matches
- `min`, `max` and `sum` work on lists of numbers

```py
labels = ["spam", "ham", "spam", "ham", "spam"]
print("ham" in labels)
print(labels.index("ham"))
print(labels.count("spam"))
latencies = [120, 85, 300]
print(min(latencies), max(latencies), sum(latencies) / len(latencies))
```
```out
True
1
3
85 300 168.33333333333334
```

### Try it
Print the position of the highest value in `[3, 9, 4]` (use `max` and `index`).
```solution
vals = [3, 9, 4]
print(vals.index(max(vals)))
```
```expect
1
```

### Quiz
? What does `[1, 2].index(5)` do?
- Returns -1
+ Raises ValueError
- Returns None
= Unlike str.find, list.index raises if the value is missing.
? What is `[1, 1, 2].count(1)`?
+ 2
- 1
- 3
= There are two 1s.

## Lesson: Nested Lists
Lists can contain lists, which is how you represent tables or matrices. Index twice: `grid[row][col]`. Embedding vectors are often stored as a list of lists of floats.

```py
matrix = [
    [1, 2, 3],
    [4, 5, 6],
]
print(matrix[1])
print(matrix[1][2])
print(len(matrix), len(matrix[0]))

embeddings = [[0.1, 0.9], [0.8, 0.2]]
print(embeddings[0][1])
```
```out
[4, 5, 6]
6
2 3
0.9
```

### Try it
From `table = [["name", "score"], ["ada", 95], ["bob", 82]]`, print bob's score.
```solution
table = [["name", "score"], ["ada", 95], ["bob", 82]]
print(table[2][1])
```
```expect
82
```

### Quiz
? What is `[[1, 2], [3, 4]][0][1]`?
+ 2
- 3
- 1
= Row 0 is [1, 2], and its index 1 is 2.
? How many numbers are in a 3×4 nested list?
- 7
+ 12
- 3
= 3 rows × 4 columns.

## Lesson: Copying and Aliasing
`b = a` does **not** copy a list. Both names point to the same list, so a change through one shows through the other. Copy with `a.copy()`, `list(a)` or `a[:]`.

```py
a = [1, 2, 3]
b = a
b.append(4)
print(a)

c = a.copy()
c.append(5)
print(a, c)

nested = [[1], [2]]
shallow = nested.copy()
shallow[0].append(99)
print(nested)
```
```out
[1, 2, 3, 4]
[1, 2, 3, 4] [1, 2, 3, 4, 5]
[[1, 99], [2]]
```

`.copy()` is **shallow**: inner lists are still shared. Use `copy.deepcopy()` for nested data.

### Try it
Make an independent copy of `original`, append `"x"` to the copy, then print both.
```starter
original = ["a", "b"]
```
```solution
original = ["a", "b"]
copy_ = original.copy()
copy_.append("x")
print(original, copy_)
```
```expect
['a', 'b'] ['a', 'b', 'x']
```

### Quiz
? After `x = [1]; y = x; y.append(2)`, what is x?
+ [1, 2]
- [1]
= y and x are the same list.
? Which makes a deep copy of nested lists?
- a[:]
- a.copy()
+ copy.deepcopy(a)
= Only deepcopy duplicates the inner lists too.

## Lesson: Unpacking Lists
Assign list items to variables in one line. Use `*rest` to collect "everything else".

```py
point = [3, 7]
x, y = point
print(x, y)

first, *middle, last = [1, 2, 3, 4, 5]
print(first, middle, last)

head, *tail = ["system", "user", "assistant"]
print(head, tail)
```
```out
3 7
1 [2, 3, 4] 5
system ['user', 'assistant']
```

The number of names must match the number of items, unless you use a `*name`.

### Try it
Unpack `["ada", 36, "London"]` into `name, age, city` and print `ada lives in London`.
```solution
name, age, city = ["ada", 36, "London"]
print(name, "lives in", city)
```
```expect
ada lives in London
```

### Quiz
? What happens with `a, b = [1, 2, 3]`?
- a=1, b=2
+ ValueError (too many values)
- a=1, b=[2, 3]
= Without *, the counts must match.
? In `a, *b = [1, 2, 3]`, what is b?
+ [2, 3]
- 2
- (2, 3)
= *b collects the remaining items into a list.

## Lesson: Mini Project: To-Do List Manager
Let's manage a to-do list with list operations and a simple command loop. Run it in the IDE and type commands like `add buy milk`, `done 1`, `list` and `quit`.

```py noverify
todos = []
while True:
    cmd = input("> ").strip()
    if cmd == "quit":
        break
    elif cmd.startswith("add "):
        todos.append(cmd[4:])
    elif cmd.startswith("done "):
        index = int(cmd[5:]) - 1
        if 0 <= index < len(todos):
            print("Completed:", todos.pop(index))
    elif cmd == "list":
        for i, item in enumerate(todos, start=1):
            print(i, item)
    else:
        print("Commands: add <task>, done <n>, list, quit")
print("Bye!")
```

The `while True` loop and `enumerate` come in Unit 8. For now, notice how each command maps to a list method.

### Try it
Without input, simulate it: start with `todos = ["write code", "test", "deploy"]`, complete item 2 (pop index 1) and print the remaining list.
```solution
todos = ["write code", "test", "deploy"]
todos.pop(1)
print(todos)
```
```expect
['write code', 'deploy']
```

### Quiz
? Which method completes (removes) a task by its position?
+ pop(index)
- remove(index)
- append(index)
= pop removes by position; remove searches by value.
? Why subtract 1 from the number the user typed?
- Python requires it
+ Humans count from 1, list indexes start at 0
= Converting between 1-based display and 0-based indexes is common.
