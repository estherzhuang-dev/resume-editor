// Reference matching logic for confirmed career-profile facts and parsed JD requirements.

const PRIORITY = { required: 3, responsibility: 2, preferred: 1 };

const TRANSFERABLE_SKILLS = {
  audit_testing: ["reconciliation", "internal_controls", "quality_assurance"],
  campaign_management: ["content_creation", "partnerships"],
  competitive_analysis: ["market_research"],
  credit_analysis: ["financial_analysis", "due_diligence"],
  customer_insights: ["survey_design", "funnel_analysis"],
  dashboarding: ["visualization", "financial_reporting", "kpi_tracking"],
  due_diligence: ["compliance_review", "research_writing"],
  experiment_design: ["statistical_analysis"],
  forecasting: ["financial_modeling", "financial_reporting"],
  fund_analysis: ["financial_analysis", "risk_modeling"],
  funnel_analysis: ["kpi_tracking", "customer_insights"],
  product_requirements: ["customer_insights", "process_improvement"],
  transaction_execution: ["regulatory_documentation", "due_diligence"],
  valuation: ["financial_modeling", "financial_analysis"],
};

function toolKey(tool) {
  return tool.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ");
}

function matchRequirement(requirement, experience) {
  const { skill_id: skill, tool } = requirement;
  const hasSkill = experience.skill_ids.includes(skill);
  const toolsForSkill = experience.skill_tools?.[skill] ?? [];
  const hasTool = !tool || toolsForSkill.some((item) => toolKey(item) === toolKey(tool));

  if (hasSkill && hasTool) return { ...requirement, status: "direct", matched_skill_id: skill };
  if (hasSkill) return { ...requirement, status: "transferable", matched_skill_id: skill, missing_tool: tool };

  const related = (TRANSFERABLE_SKILLS[skill] ?? []).find((id) => experience.skill_ids.includes(id));
  if (related) {
    return { ...requirement, status: "transferable", matched_skill_id: related, ...(hasTool ? {} : { missing_tool: tool }) };
  }

  return { ...requirement, status: "missing" };
}

export function rankExperiences(requirements, experiences) {
  const requirementIds = requirements.map(({ id }) => id);
  if (new Set(requirementIds).size !== requirementIds.length) {
    throw new Error("JD requirements need unique IDs.");
  }
  if (requirements.some(({ priority }) => !Object.hasOwn(PRIORITY, priority))) {
    throw new Error("Use required, responsibility, or preferred as the requirement priority.");
  }

  const totalWeight = requirements.reduce((total, { priority }) => total + PRIORITY[priority], 0);
  const rankings = experiences.map((experience) => {
    if (experience.reference_only) throw new Error("Use confirmed candidate experiences for ranking.");
    const matches = requirements.map((requirement) => matchRequirement(requirement, experience));
    const weighted = matches.reduce((total, { status, priority }) => {
      const factor = status === "direct" ? 1 : status === "transferable" ? 0.4 : 0;
      return total + factor * PRIORITY[priority];
    }, 0);
    return {
      experience_id: experience.id,
      score: totalWeight ? Math.round(1000 * weighted / totalWeight) / 10 : 0,
      matches,
      direct_count: matches.filter(({ status }) => status === "direct").length,
    };
  }).sort((left, right) => right.score - left.score || right.direct_count - left.direct_count ||
    left.experience_id.localeCompare(right.experience_id));

  const requiredGaps = requirements.filter(({ id, priority }) =>
    priority === "required" && !rankings.some(({ matches }) =>
      matches.some((match) => match.id === id && match.status === "direct")));
  return { rankings, required_gaps: requiredGaps };
}

export function findWritingExamples(corpus, experience, requirements, targetRole, limit = 4) {
  const relevantSkills = new Set();
  for (const requirement of requirements) {
    const match = matchRequirement(requirement, experience);
    if (match.matched_skill_id) relevantSkills.add(match.matched_skill_id);
  }
  if (!relevantSkills.size) return [];

  return corpus.examples
    .map((example) => ({
      example,
      overlap: example.skill_ids.filter((skill) => relevantSkills.has(skill)).length,
    }))
    .filter(({ overlap }) => overlap > 0)
    .sort((left, right) => right.overlap - left.overlap ||
      Number(right.example.role_ids.includes(targetRole)) - Number(left.example.role_ids.includes(targetRole)) ||
      Number(right.example.experience_type === experience.experience_type) - Number(left.example.experience_type === experience.experience_type) ||
      left.example.id.localeCompare(right.example.id))
    .slice(0, limit)
    .map(({ example }) => ({
      id: example.id,
      experience_type: example.experience_type,
      skill_ids: example.skill_ids,
      example_bullet_en: example.example_bullet_en,
      reference_only: true,
    }));
}
