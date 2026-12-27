# Notion AI: is it worth paying for? (spec/setup.md §19.12)

Everything the brain does works without it. This comes up **only when the user shows one of the three needs below,** in setup or on any later day, or asks. Never ask about their plan, and never raise it "just in case".

1. **Look first:** `brain log find notion-ai --json`. A line there, with any need and any answer: don't raise it. `LOG_UNREADABLE`: don't raise it either. Asked by the user, always answer.
2. **Finish what they came for.** Then one message: what to do and why, what it costs, the free way. One recommendation, never a list of plans.
3. **The price, read now** at https://www.notion.com/pricing: the Business plan, per person and month, with the currency it shows. `<cost>` is "It costs <price> per person a month, by Notion's page today." When you can't read the page: "I couldn't read the price now: it's at https://www.notion.com/pricing." Never give one from memory.
4. **Keep the answer:** `brain log notion-ai - need=<meetings|phone|cloud> advice=<try|wait> answer=<yes|no>`, commit `notion ai: answer`. To advice to wait, anything but wanting to pay is `answer=no`. Then say, once: "I won't bring it up again. Ask me whenever you like."

## Many online meetings

How many in a normal week? Use what they said. When they didn't say: "How many online meetings do you have in a normal week?"

**Three or fewer: wait.**

> I'd wait. With <n> a week, it's little work to bring each one here: paste what was said or drag in the file, and I write the minutes. Notion AI would record them and write the minutes for you, but you'd pay for Notion's Business plan every month. <cost> If your meetings grow, ask me again.

**Four or more: try it.**

> I'd try it for one month. With <n> a week, bringing each one by hand is a lot of work, and Notion AI takes that away: it records the meeting and writes the minutes, and I take in what you choose. It comes with Notion's Business plan. <cost> If you go back to the free plan, Notion limits how much you can add from then on. The free way still works: paste what was said or drag in the file, and I write the minutes. Do you want to try it?

- **Yes:** they change the plan themselves, in Notion: Settings, then Upgrade plan. You never do it. When it's done, [notion.md](notion.md), "The minutes prompt".
- **They use another notetaker,** or have the transcripts already: that is the free way, and they need nothing. Say so.

## From the phone

> I'd wait. Notion's own pages don't agree on whether its AI answers on the phone, so I wouldn't pay for that. It comes with the Business plan. <cost> There is a free way: the Claude or ChatGPT app on your phone, which can look at your brain in Notion. Either one sees only what is in Notion, not all of your brain.

In the same message, the offer of brain-connect-notion's [references/apps.md](../../brain-connect-notion/references/apps.md), "When to offer it", by its own rules.

## With the computer off

> I'd wait. Notion's AI can work while your computer is off, but only with what is in Notion, and nothing goes into your brain until your computer is on again. It comes with the Business plan. <cost> The free way: your brain catches up on its own once your computer is on. Say "schedule my brain" and I set it up.

- **A schedule is installed already:** leave out the last sentence.
- **They need it most days, knowing that,** and say so: it is their yes. Then [notion.md](notion.md), "Notion Brain Assistant".
