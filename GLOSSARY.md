# SQLwak

A SQL practice game set at Lion City Bank: the player answers business questions by writing queries against the bank's data, level by level.

## Play

**Level**:
One business question with a single correct report the player's query must reproduce.
_Avoid_: challenge, task, puzzle

**Run**:
Executing a query to look at its output, with no grading and no consequence.
_Avoid_: execute, preview, test

**Attempt**:
A query submitted for grading against the current **Level**'s expected report.
_Avoid_: submission, try, guess

**Solve**:
An **Attempt** whose output matches the expected report.
_Avoid_: pass, win, success

**Replay**:
A **Solve** of a **Level** the player has already completed. Earns no XP and adds no **Ship**.
_Avoid_: redo, retry

**Solve streak**:
The number of **Solves** in a row since the player's last failed **Attempt**, counting only Levels not yet completed; **Replays** neither extend nor break it.
_Avoid_: streak (alone), combo

## Harbour

**Ship**:
The harbour's mark of one completed **Level**; its kind reflects that Level's difficulty tier.
_Avoid_: boid, bird, vessel (a table in the bank's data)

**Fleet**:
All of the player's **Ships**: exactly one per completed **Level**.
_Avoid_: flock, flockSize

**Harbour**:
The scene behind the editor where the latest ten **Ships** of the **Fleet** sail.
_Avoid_: canvas, background
