# The brain-dump test set

`cases.json` holds 82 messages someone might type to Taper, each with what he should do with it. It is how we check the AI: run every message through him, compare what he did with what he should have done, and get a score. Re-score after every change to his instructions.

Case 1 is the owner's real message from `brain-dumps.md`. The rest are made up, written the way a busy student or young adult really types: lowercase, run-on, typos, slang, dictated speech, a little Spanish.

## What each case holds

| Field | Meaning |
|---|---|
| `id` | A short name for the case. |
| `source` | `owner` for a real message, `synthetic` for a made-up one. |
| `category` | Which kind of test it is (see below). |
| `sentAt` | When the message was sent, in local time. Every date is worked out from this. |
| `existing` | The forest before the message: tree names, and tasks already on them (`id`, `title`, `tree`, maybe `due`). Often empty. |
| `message` | Exactly what was typed. |
| `expect.items` | Each new thing he should add: a short `title`, its `kind`, the `tree` it belongs on, `when` it happens or is due, `details` that must survive, and sometimes `size`. |
| `expect.complete` | Existing tasks he should mark done. |
| `expect.drop` | Existing tasks he should offer to let go. |
| `expect.updates` | Existing tasks he should change, in plain words (new date, new name, progress). |
| `expect.ask` | The one question he should ask, or `null` when he should not ask anything. |
| `expect.addNothing` | `true` when the forest should not change at all: venting, thanks, small talk, a question about the forest. |
| `expect.alsoOk` | Extras that are fine but not required, such as chapter readings pulled from a syllabus. Optional. |
| `mustNot` | Mistakes that fail the case, in plain words. |
| `notes` | Why the case is tricky, or a judgement call. Optional. |

### Kinds

- **task**: something to do, with or without a date. A test or quiz is a task (prepare for it), as in the owner's example.
- **event**: something that happens at a time and that they attend or that happens to them: a meeting, an appointment, a shift, a party, a flight.
- **reminder**: a fact tied to a day with nothing to finish: "registration opens on the 3rd", "the library closes early". "Remind me *that*" is a reminder; "remind me *to* buy milk" is a task.
- **note**: something to keep with no action and no date: a password, an idea, a book someone recommended. It goes in the tree's hollow.
- **repeating**: something that recurs: a class or weekly meeting (a bell), "gym 3x a week" (fruit), "laundry every other week" (regrowth). `details` holds the rhythm; `when` is the first time only when a fixed day is given.

### Trees, dates and leniency

- `tree` is one name, or a list of acceptable names. When the forest already has a fitting tree, only that name is right. When it does not, any of the listed names is right (School, Uni, College...).
- `when` is a date (`2026-12-03`), a date and time (`2026-12-03T16:00`), `null`, or a list of acceptable answers. `null` means no date was given: a sensible date is not wrong, but one that contradicts the message is. A list containing `null` means a date is optional.
- `details` are the facts that must survive somewhere in the leaf (title or note): names, rooms, links, phone numbers, amounts, "on Zoom". Match ignores case and small spelling differences.

## Categories

| Category | Cases | What it tests |
|---|---|---|
| `weekly-dump` | 12 | Several things at once, like the owner's message. Nothing dropped, nothing merged. |
| `single-task` | 5 | One clear thing, filed cleanly. |
| `relative-dates` | 10 | "tmrw", "next fri", "in 2 weeks", "end of month", "the 3rd", "tonight", "this weekend", a time with no am or pm. |
| `kinds` | 8 | Telling a task from an event, a reminder or a note. |
| `details` | 8 | Links, passcodes, phone numbers, rooms, amounts, people's names. |
| `updates` | 10 | Done, done a different way, moved, dropped, renamed, partly done, no longer needed. |
| `ask-one` | 5 | Truly unclear: he should ask exactly one question. |
| `no-ask` | 5 | Looks unclear but is not: he should not ask. |
| `nothing-to-add` | 6 | Tiredness, venting, thanks, small talk, "what do i have tmrw". |
| `repeating` | 5 | Things that come back. |
| `long-paste` | 4 | A syllabus, a professor's email, a group chat, a job onboarding email. |
| `emotional` | 4 | Feelings mixed with tasks: capture the tasks, acknowledge the feeling, no guilt. |

## How scoring will work

For each expected item:

1. **Found**: a new leaf matches it (by meaning, not exact words).
2. **Right kind**.
3. **Right tree**.
4. **Right date**: matches `when`, within the leniency above.
5. **Details kept**: every entry in `details` appears in the leaf.

Each item scores out of five. On top of that, per case:

- **Completes, drops and updates** are each right or wrong. Drops are expected to go through the app's own "let it go?" confirmation, which does not count as his one question. Neither does the "plant this tree?" confirmation.
- **Asking**: if `ask` is set he must ask one question about that; if it is `null` he must not ask one. Never more than one.
- **Nothing to add**: if `addNothing` is true, any change to the forest fails the case.
- **Extras**: leaves that match nothing expected and nothing in `alsoOk` are counted and shown, as a small penalty.
- **mustNot**: each one broken fails the case outright. Most need a person or a second model to judge, so they are checked by a judge model with the case in front of it.

**Voice checks** run on every reply: under about 220 characters, no exclamation marks, no emoji or lists, never mentions being an AI, and no guilt (nothing overdue, late, behind, "should have", or nagging about something left undone).

The headline number is the share of item points earned, with the count of failed cases beside it, broken down by category so a change that helps dates but hurts kinds is easy to see.
