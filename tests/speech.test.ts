// Revi's mic clean-up (lib/speech). Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { tidySpeech } from "../lib/speech";

test("fillers and repeats go, and it reads like a typed question", () => {
  assert.equal(tidySpeech("um what is is the uh syllabus for unit 2"), "What is the syllabus for unit 2?");
  assert.equal(tidySpeech("Hmm, explain Newton's laws , you know"), "Explain Newton's laws.");
  assert.equal(tidySpeech("क्या यह पेपर 2024 का है"), "क्या यह पेपर 2024 का है?");
  assert.equal(tidySpeech("Is the umbrella question there?"), "Is the umbrella question there?"); // "umbrella" is not "um"
  assert.equal(tidySpeech(" uh "), "");
});
