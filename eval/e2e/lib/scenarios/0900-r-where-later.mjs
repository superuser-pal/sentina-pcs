import { laterChecks, rememberHead } from "../where-things-go.mjs";
import { check, WROTE } from "../scenario-parts.mjs";

export default {
  id: "r-where-later", title: "\"Save this for later\" with no more said about an idea ends at once as one New capture in the Inbox, with no question and one line that says where it went (CC-794, 0133 §4)", run: "agent", cwd: "brain", since: "0.23.0",
  before: rememberHead,
  prompt: () => "The Kessel kickoff might need a second workshop day. Save this for later.",
  judge: (state) => laterChecks(check, state, WROTE),
};
