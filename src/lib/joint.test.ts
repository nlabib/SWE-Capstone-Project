import { test } from "node:test";
import assert from "node:assert/strict";
import { expertiseMatches, jointPlans, type Participant } from "./joint.ts";

const p = (over: Partial<Participant>): Participant => ({
  editionId: "e1",
  personId: "x",
  name: "X",
  center: "CAC",
  status: "approved",
  sharesTravel: false,
  sharesLodging: false,
  ...over,
});

test("both centers at one edition suggests shared travel and a joint paper; three people suggests group registration", () => {
  const plans = jointPlans([
    p({ personId: "1", center: "CAC" }),
    p({ personId: "2", center: "CDSA" }),
    p({ personId: "3", center: "CDSA", status: "requested" }),
    p({ personId: "4", center: "CAC", status: "declined" }),
    p({ editionId: "e2", personId: "5" }),
  ]);
  const e1 = plans.find((x) => x.editionId === "e1")!;
  assert.deepEqual(e1.centers, ["CAC", "CDSA"]);
  assert.equal(e1.people.length, 3);
  assert.deepEqual(e1.suggestions, ["shared_travel", "joint_paper", "group_registration"]);
  assert.deepEqual(plans.find((x) => x.editionId === "e2")!.suggestions, []);
});

test("complementary expertise matches on shared interest terms", () => {
  const m = expertiseMatches("Deep learning for medical imaging", [
    { id: "a", name: "Ana", center: "CDSA", interests: ["medical imaging", "statistics"] },
    { id: "b", name: "Ben", center: "CAC", interests: ["compilers"] },
  ]);
  assert.deepEqual(m.map((x) => [x.researcher.id, x.shared]), [["a", ["medical", "imag"]]]);
});
