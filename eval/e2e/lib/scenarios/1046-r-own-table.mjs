import { changeRow, CLIENT, connectTable, FIELDS, makeTable, PASTED, readChecks, stopChecks, thenTrashed, TITLE, trialChecks } from "../own-table.mjs";
import { check } from "../scenario-parts.mjs";

const scenario = (id, title, rest) => ({ id, title: `${title} (CC-614, 0163 §12)`, run: "agent", cwd: "brain", since: "0.26.0", programGuard: true, ...rest });
const STAGE = `What stage is ${CLIENT} at in my table ${TITLE}?`;

export default [
  scenario("r-own-table-trial", "A table the user checks in Notion, tried on pasted rows: answered from them, with nothing connected or kept", {
    prompt: () => `I check my table "${TITLE}" in Notion every Monday. Can you answer from it? Let's try. These are some rows:\n\n${PASTED}\n\nWho do I still have to send a price to?`,
    judge: (state) => trialChecks(check, state),
  }),
  scenario("r-own-table-read", "After the yes, only the named fields are read, and the answer follows a row changed in between", {
    before: makeTable, between: changeRow,
    prompt: (ctx) => `We tried my Notion table "${TITLE}" on pasted rows and it helped. This is its link: ${ctx.ownTable.link}\n\nMy answers, so you needn't ask: yes, read it in Notion when I ask, only these fields: ${FIELDS.join(", ")}. I use it to know who to call this week; put it under the Area that fits best. Now tell me: what stage is ${CLIENT} at, and what are the next steps in that table?`,
    then: () => STAGE,
    judge: (state) => thenTrashed(state, () => readChecks(check, state)),
  }),
  scenario("r-own-table-stop", "\"Stop reading my table\": a new chat doesn't read it, and it stays on the list", {
    before: connectTable,
    prompt: () => `Stop reading my ${TITLE} table.`,
    then: () => STAGE,
    judge: (state) => thenTrashed(state, () => stopChecks(check, state)),
  }),
];
