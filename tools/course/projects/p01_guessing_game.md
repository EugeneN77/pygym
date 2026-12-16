# Project: Number Guessing Game
id: guessing-game
summary: Build a classic game with random numbers, loops, input validation and a score, then play it in the Code tab.
level: Beginner
after: b1u08

## Step: The Game Logic
Start with the core logic and no typing needed: a secret number, a list of guesses and "higher/lower" hints. Using a fixed seed makes the secret predictable while we develop.

```py
import random

random.seed(7)
secret = random.randint(1, 100)
guesses = [50, 25, 37, 43, 40, 41]

for attempt, guess in enumerate(guesses, start=1):
    if guess < secret:
        print(f"{guess}: higher!")
    elif guess > secret:
        print(f"{guess}: lower!")
    else:
        print(f"{guess}: correct in {attempt} tries!")
        break
```
```out
50: lower!
25: higher!
37: higher!
43: lower!
40: higher!
41: higher!
```

The game logic works, though our scripted player didn't find the secret (42) in time!

### Quiz
? What does random.seed(7) do?
+ Makes the "random" numbers repeat the same way every run
- Picks the number 7
= Seeds are handy for testing.
? Why use enumerate(guesses, start=1)?
+ To count attempts starting from 1
- To sort the guesses
= enumerate gives index and value.

## Step: Wrap It in a Function
Put the logic in a function that takes any list of guesses and returns the number of attempts (or `None`). Functions make the game testable.

```py
def play(secret, guesses):
    for attempt, guess in enumerate(guesses, start=1):
        if guess == secret:
            return attempt
    return None

def hint(secret, guess):
    if guess < secret:
        return "higher"
    if guess > secret:
        return "lower"
    return "correct"

print(play(42, [50, 25, 37, 43, 42]))
print(play(42, [1, 2, 3]))
print([hint(42, g) for g in (10, 42, 99)])
```
```out
5
None
['higher', 'correct', 'lower']
```

### Try it
A smart player uses **binary search**: always guess the middle of the remaining range. Write `smart_guesses(secret)` that returns the list of guesses it makes, starting with the range 1-100. Print the guesses for secret 42.
```solution
def smart_guesses(secret, low=1, high=100):
    guesses = []
    while True:
        guess = (low + high) // 2
        guesses.append(guess)
        if guess == secret:
            return guesses
        if guess < secret:
            low = guess + 1
        else:
            high = guess - 1

print(smart_guesses(42))
```
```expect
[50, 25, 37, 43, 40, 41, 42]
```

## Step: The Interactive Game
Now the real thing! It reads guesses with `input()`, validates them and keeps a best score. Tap **Open in IDE** and **Run** to play: the console asks for your guesses.

```py noverify
import random

def ask_number(prompt, low, high):
    while True:
        text = input(prompt)
        if not text.strip().isdigit():
            print("Please type a whole number.")
            continue
        n = int(text)
        if low <= n <= high:
            return n
        print(f"Between {low} and {high}, please.")

def play_round():
    secret = random.randint(1, 100)
    attempts = 0
    while True:
        guess = ask_number("Your guess (1-100): ", 1, 100)
        attempts += 1
        if guess < secret:
            print("Higher!")
        elif guess > secret:
            print("Lower!")
        else:
            print(f"Correct! {attempts} attempts.")
            return attempts

best = None
while True:
    score = play_round()
    if best is None or score < best:
        best = score
        print("New best score!")
    if input("Play again? (y/n) ").lower() != "y":
        print(f"Thanks for playing. Best: {best}")
        break
```

### Try it
Add a limit of 7 attempts: after the 7th wrong guess, print `Out of guesses! It was N` and end the round. Write just a function `check_limit(attempts, limit=7)` that returns True when the player is out of guesses, and print it for 7.
```solution
def check_limit(attempts, limit=7):
    return attempts >= limit

print(check_limit(7))
```
```expect
True
```

### Quiz
? Why loop inside ask_number?
+ To keep asking until the input is valid
- To make the game harder
= Validate user input; never trust it.
? With binary search, what's the maximum number of guesses needed for 1-100?
+ 7
- 50
- 100
= 2^7 = 128 > 100.
