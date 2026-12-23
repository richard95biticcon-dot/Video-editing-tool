---
id: "conversion-optimization/form-labels-inline-validation-error-messages"
title: "Forms People Finish: Labels, Inline Validation and Error Messages That Help Instead of Scold"
track: "conversion-optimization"
module: 4
order: 2
level: "intermediate"
summary: "Find the one field that causes the most retries or exits, then fix its label, validation and error message with a three-part template and the right mobile keyboard and autofill."
objectives:
  - "Use field-level tracking to find the single field responsible for the most retries or abandonment"
  - "Rewrite any error message so it says what went wrong, how to fix it, and keeps the visitor's input"
  - "Set keyboard types and autofill hints so a form is quick to complete on a phone"
builds_on:
  - "Luke Wroblewski — Web Form Design: Filling in the Blanks: label placement and feedback beside the field"
  - "Luke Wroblewski — published work on inline validation: checking input as the visitor goes"
tags: ["forms", "inline-validation", "error-messages", "mobile-forms", "usability"]
updated: "2026-12"
---

## The Core Idea

Someone who is halfway through your form has already decided to convert. If they leave now, it is usually because the form rejected something they typed and did not tell them how to put it right. Most of that loss sits in one or two fields, so the efficient fix is to find those fields and repair them, not to redesign the whole form.

## The Baseline

Luke Wroblewski's *Web Form Design* and his later writing on inline validation set out the standards most good forms follow:

- **Labels above their fields.** Wroblewski treats label placement as a trade-off, with top-aligned labels the choice when quick completion matters. A label directly over its input keeps the question and the answer in one line of sight and still fits on a narrow screen. Placeholder text inside the field is not a substitute, because it vanishes the moment someone starts typing.
- **Inline validation.** Check each answer as the visitor goes and confirm or correct it there, instead of saving every complaint for after they press submit.
- **Feedback next to the field it concerns.** A red banner at the top of the page, with nothing marking the field itself, forces people to hunt for the problem.
- **Timing matters.** Validate when the visitor has finished a field and moved on, not on the first keystroke; telling someone their email is invalid after one letter is an interruption, not help.

## The Upgrade

The baseline tells you what a good form looks like. It does not tell you where your form is failing, what to write when it does, or how any of this plays out on a phone. The three parts below fill those gaps.

### 1. Measure first: find the one field

Set up field-level tracking with a form analytics tool or with events in your own analytics. For each field, record:

| Signal | What it suggests |
| --- | --- |
| **Last field touched before exit** | Where people give up |
| **Error count per field** | Which rule rejects the most input |
| **Refills** (field edited again after leaving it) | A confusing label or an over-strict format |
| **Unusually long time in a field** | The visitor has to think or look something up |

Rank fields by exits and errors. Work on the top one only, then measure again. Do not capture the contents of fields, only the events; what people type is personal data.

### 2. The three-part error message

Every error message must pass three checks:

```
1. WHAT WENT WRONG  - name the field and the problem in plain words
2. HOW TO FIX IT    - give the rule or an example of a valid answer
3. INPUT PRESERVED  - what they typed is still there, here and in every other field
```

| Scolding | Helping |
| --- | --- |
| "Invalid input." | "This phone number looks too short. Enter all the digits, including the area code." |
| "Error: date format." | "Enter the date of birth as day, month, year, for example 14 03 2019." |
| "Password does not meet requirements." | "Add at least one number. Your password needs 10 or more characters and one number." |

Better still, remove the reason for the error. If spaces, dashes or brackets in a phone number break your validation, accept them and tidy the value yourself. A rule that exists only for the convenience of your database should not be the visitor's problem.

The message should also not rely on colour alone; pair red with an icon and text so it reads for everyone.

### 3. The mobile details that postdate the book

- **Keyboard type.** Set each field's input type or input mode so a phone shows the right keyboard: the numeric pad for phone and card numbers, the email keyboard with the at-sign for email.
- **Autofill.** Give fields standard autocomplete hints (name, email, telephone, address parts, card details) and conventional names, so the browser can fill them. Test that autofill actually lands in the right boxes; split fields such as three separate boxes for a phone number often break it.
- **Do not fight the keyboard.** Switch off auto-capitalisation and autocorrect on email and code fields, and make sure the error message is not hidden behind the on-screen keyboard.

## How to Apply It

1. **Instrument the form** for the four signals above and collect at least two full weeks of data.
2. **Pick the worst field** by combined exits and errors.
3. **Trigger its error yourself** on a real phone. Screenshot the message and note whether your input survived.
4. **Diagnose the cause:** unclear label, over-strict rule, wrong keyboard, broken autofill, or message that does not explain.
5. **Fix in this order:** loosen the rule, clarify the label (add a short hint under it if a format is required), correct the keyboard and autofill, then rewrite the message with the template.
6. **Check submit-time errors too.** If the server rejects the form, the page must return with every field still filled and the problem field in view.
7. **Compare the field's error rate and the form's completion rate** over the next matched weeks, then move to the next field.

## Worked Example

*Hypothetical business; numbers are illustrative.* Otterbank Swim School takes children's lesson enrolments through a twelve-field web form. Of parents who start the form, 58% finish.

Field tracking over three weeks shows one outlier. "Child's date of birth" produces errors for 31% of the people who reach it, and it is the last field touched in more exits than any other. The next worst field has a 6% error rate.

Testing on a phone explains it. The field is a single text box with the placeholder "DD/MM/YYYY", which disappears on tap. The phone shows a full letter keyboard. Typing "4/3/2019" is rejected because the rule demands leading zeros, and the message reads "Invalid date." Worse, pressing submit with the error reloads the page and empties the medical-notes box.

The fixes, all on one field:

- A label above the box, "Child's date of birth", with three short inputs labelled Day, Month and Year, each calling the numeric keypad.
- Validation that accepts "4" as well as "04".
- A message beside the field: "That date is in the future. Check the year, for example 2019."
- A server-side fix so a failed submit returns with every answer intact.

Four weeks later the field's error rate is 5% and form completion is 66%. No other field was touched, which makes this one the likeliest cause, though a before-and-after comparison cannot prove it.

## Common Mistakes

- **Using placeholder text as the label.** It disappears when needed most. Put a visible label above the field and keep placeholders for examples, if you use them at all.
- **Validating on every keystroke.** Wait until the visitor leaves the field, then clear the error as soon as the input becomes valid.
- **Blaming the visitor.** Words like "invalid", "illegal" and "failed" scold. Describe the problem and the fix.
- **Clearing the form after an error.** Nothing ends a session faster. Preserve everything except, where security requires it, card security codes.
- **Redesigning the whole form at once.** You lose the ability to see which change mattered. One field, then re-measure.

## Action Step

On your phone, open your main form and deliberately get three fields wrong: an email without the at-sign, a phone number with spaces, and one required field left blank. Screenshot each error message and mark it against the three template checks. Rewrite the worst one.

## Quiz

### Q1. Field tracking shows your postcode field has four times the error rate of any other field. What should you do first?
- [ ] Rewrite the error messages across the whole form for consistency
- [x] Trigger the postcode error yourself and check whether the rule rejects reasonable input such as spaces or lowercase letters
- [ ] Remove the postcode field
- [ ] Move all labels to the left of their fields

**Why:** One field is causing the damage, so diagnose that field. Over-strict format rules are a frequent cause and can be removed entirely rather than explained.

### Q2. Which error message meets the three-part template?
- [ ] "Please correct the errors highlighted below."
- [ ] "Invalid email address." shown in red beside the field
- [x] "This email is missing an @ sign. It should look like name@example.com." shown beside the field with the typed text still in place
- [ ] "Oops! Something went wrong. Please try again."

**Why:** It names what went wrong, shows how to fix it with an example, and keeps the visitor's input.

### Q3. On mobile, a card-number field shows the full letter keyboard and the browser does not offer the saved card. What is the most likely fix?
- [ ] Add placeholder text showing sixteen digits grouped in fours as an example
- [ ] Validate the field on every keystroke
- [ ] Split the card number into four separate boxes
- [x] Set a numeric input mode and the card-number autocomplete hint

**Why:** Keyboard type and autofill are controlled by the field's input mode and autocomplete hints. Splitting the field tends to break autofill further.
