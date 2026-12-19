import assert from "node:assert/strict";
import test from "node:test";
import { hospitalSearch, matchProvider, matchesDirectoryText, asDirectoryArea } from "../src/lib/provider-directory.ts";

test("explicit hospital requests do not depend on model choice or old intake tags", () => {
  assert.deepEqual(hospitalSearch("Can you find me a hospital near me?"), { area: undefined });
  assert.deepEqual(hospitalSearch("Which hospitals are in Jos?"), { area: "jos" });
  assert.deepEqual(hospitalSearch("Find hospitals in Abuja"), { area: "abuja" });
  assert.deepEqual(hospitalSearch("Where is JUTH?"), { area: undefined, query: "JUTH" });
  assert.deepEqual(hospitalSearch("Find hospitals in Port Harcourt please"), { area: undefined, query: "port harcourt" });
  assert.equal(hospitalSearch("I was discharged from a hospital last week."), undefined);
  assert.equal(hospitalSearch("I don’t need a hospital right now."), undefined);
  assert.equal(hospitalSearch("Find a dental clinic in Lagos"), undefined);
  assert.equal(asDirectoryArea("constructor"), undefined);
  const hospital = {category:"hospital", address:"Lamingo, Jos", services:["general_consultation"]};
  const clinic = {...hospital, category:"clinic"};
  const criteria = {emergency:false, hospitalOnly:true, area:"jos", services:["dental"]};
  assert.equal(matchProvider(hospital,criteria), true);
  assert.equal(matchProvider(clinic,criteria), false);
  assert.equal(matchProvider(hospital,{...criteria,area:"lagos"}), false);
  assert.equal(matchProvider(hospital,{...criteria,emergency:true}), false);
  assert.equal(matchProvider({...hospital,services:["emergency_care"]},{...criteria,emergency:true}), true);
  assert.equal(matchesDirectoryText("paediatrics jos", ["paediatrics", "Hospital", "Jos"]), true);
  assert.equal(matchesDirectoryText("emergency care", ["emergency_care"]), true);
});
