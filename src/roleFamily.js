// AreTalents only has three role families, so anything outside software is left
// unclassified rather than mislabelled: jobs cannot be deleted once pushed.
const NOT_SOFTWARE = /marine|hull|electrical|\brf\b|\bran\b|dwdm|site quality|account executive|client success|presales/i;
const IT_MANAGER = /\b(project|product|program|engineering|delivery|tech(?:nical)?|it)\s+manager\b|\b(cto|cio|ciso|vp of engineering)\b|technical director|scrum master|agile coach|product owner|business analyst|solution (specialist|sales)|head of|\bleader\b|trưởng phòng/i;
const TESTER = /\b(qa|qc|tester|test|sdet|quality assurance)\b/i;
const DEVELOPER = /engineer|developer|scientist|architect|devops|consultant|\bsap\b|\bleads?\b|\b(ui\s*\/?\s*ux|ux\s*\/?\s*ui|product designer|sre|sysadmin|dba)\b|\b(data|bi|system|systems|security|cyber|network|it|cloud|erp)\s+(analyst|specialist|administrator|admin)\b/i;

const IT_ROLE_HINTS = /\b(software development|developer|devops|data science|qa|qc|tester|ui\s*\/?\s*ux|product management|business analyst|cloud|cybersecurity|ai)\b/i;
const IT_SKILL_HINTS = /\b(python|java|javascript|typescript|golang|c\+\+|\.net|php|ruby|rust|react|angular|vue|node\.?js|sql|aws|azure|gcp|docker|kubernetes|figma|ui\s*\/?\s*ux|ai\/artificial intelligence|machine learning|llm|erp|sap)\b/i;

/**
 * @param {{ title: string, roles?: string[], skills?: string[] }} job
 * @returns {"DEVELOPER" | "TESTER" | "IT_MIDDLE_MANAGER" | null} null when no family fits
 */
export function classifyRoleFamily({ title, roles = [], skills = [] }) {
  if (NOT_SOFTWARE.test(title)) return null;
  if (IT_MANAGER.test(title)) return "IT_MIDDLE_MANAGER";
  if (TESTER.test(title)) return "TESTER";
  if (DEVELOPER.test(title)) return "DEVELOPER";

  // Fallback for IT jobs with non-standard titles when AniDay roles/skills clearly indicate software/IT.
  const roleText = roles.join(" ");
  const skillText = skills.join(" ");
  if (IT_ROLE_HINTS.test(roleText) || IT_SKILL_HINTS.test(skillText)) {
    if (/\b(product management|business analyst|project management)\b/i.test(roleText)) {
      return "IT_MIDDLE_MANAGER";
    }
    return "DEVELOPER";
  }
  return null;
}
