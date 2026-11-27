import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { rankExperiences, findWritingExamples } from "./resume_match.mjs";

const readJson = async (filename) => JSON.parse(await readFile(new URL(filename, import.meta.url), "utf8"));
const [corpus, fixtures] = await Promise.all([readJson("resume_corpus.json"), readJson("demo_cases.json")]);
const { candidate_experiences: experiences, cases } = fixtures;
const exampleIds = new Set(corpus.examples.map(({ id }) => id));
const factsByExperience = new Map(experiences.map((experience) =>
  [experience.id, new Set(experience.candidate_facts.map(({ id }) => id))]));

for (const item of cases) {
  const { rankings, required_gaps: gaps } = rankExperiences(item.requirements, experiences);
  const top = rankings[0];
  assert.equal(top.experience_id, item.expected_top_experience_id, item.id);
  assert.deepEqual(gaps.map(({ id }) => id), item.expected_required_gap_ids, item.id);
  const experience = experiences.find(({ id }) => id === top.experience_id);
  const refs = findWritingExamples(corpus, experience, item.requirements, item.role_family_id);
  assert.ok(refs.length > 0 && refs.every(({ id, reference_only }) => reference_only && exampleIds.has(id)));
  for (const rewrite of item.example_rewrites) {
    const factIds = factsByExperience.get(rewrite.experience_id);
    assert.ok(rewrite.candidate_fact_ids.every((id) => factIds.has(id)));
  }
  console.log(`${item.jd_title} → ${experience.title} (${top.score})`);
  if (gaps.length) console.log(`  Required gap: ${gaps.map(({ tool, raw_text }) => tool ?? raw_text).join(", ")}`);
  console.log(`  Writing references: ${refs.map(({ id }) => id).join(", ")}`);
  for (const rewrite of item.example_rewrites) console.log(`  ${rewrite.text_en} [${rewrite.candidate_fact_ids.join(", ")}]`);
}

const bi = cases.find(({ id }) => id === "BI");
const biResult = rankExperiences(bi.requirements, experiences);
assert.ok(biResult.rankings[0].matches.some(({ id, status, missing_tool }) =>
  id === "BI2" && status === "transferable" && missing_tool === "Power BI"));
assert.equal(rankExperiences([{ id: "BI-EDGE", skill_id: "dashboarding", priority: "required", tool: "SQL" }],
  experiences).rankings[0].matches[0].status, "transferable");
assert.throws(() => rankExperiences(bi.requirements, corpus.examples), /candidate experiences/);
assert.deepEqual(rankExperiences(bi.requirements, []).required_gaps.map(({ id }) => id), ["BI1", "BI2"]);
assert.equal(rankExperiences([], experiences).rankings.every(({ score }) => score === 0), true);
console.log(`\n${cases.length} demo cases passed.`);
