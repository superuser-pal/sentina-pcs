# Changing the Notion design

For whoever develops the product, in this repo. The structure of the Notion space is designed in [notion-space-design.md](notion-space-design.md) and built from the prompts in [notion/](../notion/) (decisions [0019](../decisions/0019-notion-space-built-with-notion-ai-prompts.md), [0022](../decisions/0022-architecture-changes-repo-first.md)). It is never edited in Notion first: the design changes, a migration is written for just that change, the user runs it, and the check compares the result. What a user adds to their own space is theirs and needs none of this.

1. **Understand the change and its consequences.** For a new or renamed property, select option or relation, find everything that names it:
   - docs/notion-space-design.md §3 (the tables), §4 (templates) and §5 (views);
   - notion/prompts/ (the build prompt that creates it) and notion/views-guide.md;
   - spec/cli.md §5.14 (sync plan's ownership table, sync render's rendered properties, value conversion), spec/schema.md §14 (Notion property mapping), and `brain.json` defaults (templates/brain/brain.json, spec/schemas/brain.schema.json);
   - skills that read or write it.

   A property the brain reads or writes is a CLI change too: say so, and add a CLI task for it (decision 0044). A change that clears the decision gate (it changes what the brain stores, or who owns a field) gets a decision record in decisions/.
2. **Change the design and the build prompts** in the same branch, so a new user building from scratch gets the new structure (0022).
3. **Write a migration**, `notion/migrations/<NNNN>-<slug>.md` (next number; format in [notion/migrations/README.md](../notion/migrations/README.md)), for spaces that already exist. It holds:
   - a prompt that changes **only** this, and keeps everything else as it is;
   - the by-hand steps when no agent can do it reliably (select options, see below);
   - a **Verify** list.
4. **Open a PR.** The user merges it, then runs the migration in their space.
5. **Check** the space ("check my Notion space"), limited to what the migration touched.

**Select options: add, never delete-and-recreate.** Options added by Notion's own AI can share an internal id with an existing option. Deleting one of them then deletes both. That happened with Add Link and Supersede in the Kind of the Review database (retired in 0.16.0). Migrations that add an option say: add it by hand (property → Edit property → Add an option), then run the check to confirm every option has its own id.

