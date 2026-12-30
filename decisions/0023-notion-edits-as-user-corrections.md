# 0023 — Your edits to brain-owned values in Notion are applied as your corrections

**Status:** Accepted
**Date:** 2026-10-11
**Resolves:** open item in 0021
**Amended by:** [0101](0101-where-notion-ai-and-the-brain-each-write.md) (2026-11-16; 0.16.0): sync no longer applies the edit; it is asked in the next session with the other corrections from Notion, and applied as yours on your yes (§4)
**Amended by:** [0191](0191-your-edits-in-notion-count-with-an-undo.md) (2026-12-30; 0.26.0): an edit is taken in within a session, listed with an undo, where 0101 §4 had it asked about first

## Decision
When you change a **brain-owned** property value directly in Notion (e.g. a person's Role, a project's Key Facts), the next `brain sync` detects the difference and applies it to the Markdown note as **your correction**:
- recorded in the note's `timeline:` (0010) with `source: notion-edit` and the date;
- the previous value is kept as history (assessment `superseded`);
- no Review row, since you are the approver;
- committed to Git like any other change.

Structural changes in Notion (new properties, options, databases) are not content and follow 0022 instead.
