import assert from "node:assert/strict";
import { test } from "node:test";
import { classifyRoleFamily } from "../src/roleFamily.js";

const cases = [
  ["QA Automation Engineer", "TESTER"],
  ["Senior Automation Test Engineer", "TESTER"],
  ["Senior Java Fullstack Engineer", "DEVELOPER"],
  ["Lead Java Backend Developer", "DEVELOPER"],
  ["Project Technical Lead", "DEVELOPER"],
  ["AI Solution Architect", "DEVELOPER"],
  ["SAP ABAP Consultant (US hrs)", "DEVELOPER"],
  ["Data Engineer", "DEVELOPER"],
  ["IP Engineer", "DEVELOPER"],
  ["UX/UI Designer", "DEVELOPER"],
  ["Cloud Project Manager", "IT_MIDDLE_MANAGER"],
  ["Engineering Manager - Digital Banking", "IT_MIDDLE_MANAGER"],
  ["IT Manager", "IT_MIDDLE_MANAGER"],
  ["Product Owner", "IT_MIDDLE_MANAGER"],
  ["Senior Business Analyst (PO)", "IT_MIDDLE_MANAGER"],
  ["TRƯỞNG PHÒNG CÔNG NGHỆ & QUẢN LÝ DỰ ÁN CHUYỂN ĐỔI SỐ", "IT_MIDDLE_MANAGER"],
  ["AI Solution Specialist", "IT_MIDDLE_MANAGER"],
  ["AI Computing Solution Sales", "IT_MIDDLE_MANAGER"],
  ["CTO", "IT_MIDDLE_MANAGER"],
  ["Scrum Master", "IT_MIDDLE_MANAGER"],
  ["Delivery Manager", "IT_MIDDLE_MANAGER"],
  ["Technical Director", "IT_MIDDLE_MANAGER"],
  ["Data Analyst", "DEVELOPER"],
  ["IT Security Specialist", "DEVELOPER"],
  ["Product Designer", "DEVELOPER", ["Product Management"], ["Figma"]],
  ["AI Product Coordinator", "IT_MIDDLE_MANAGER", ["Product Management"], ["Figma"]],
  ["Tech Specialist", "DEVELOPER", ["Software Development"], ["Python", "AWS"]],
];

for (const [title, expected, roles, skills] of cases) {
  test(`classifies "${title}" as ${expected}`, () => {
    assert.equal(classifyRoleFamily({ title, roles, skills }), expected);
  });
}

for (const title of [
  "Middle Electrical Engineer",
  "Hull Structural Basic Design Engineer",
  "RF Engineer",
  "4G/5G RAN Engineer",
  "DWDM Engineer",
  "Site Quality and Solutions Engineer",
  "Client Success Manager",
  "Full Cycle Account Executive (USA)",
  "Product Specialist",
]) {
  test(`leaves "${title}" unclassified`, () => {
    assert.equal(classifyRoleFamily({ title }), null);
  });
}
