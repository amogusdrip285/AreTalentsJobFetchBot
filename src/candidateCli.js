#!/usr/bin/env node
import { existsSync, readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { createCandidateClient } from "./candidateClient.js";
import { assertFlagsArrived, loadEnv, print, runMain } from "./cliSupport.js";

const USAGE = `Usage: node src/candidateCli.js [command] [options]

Candidate and CV management for AreTalents.

Commands & Options:
  --list                      List candidates in your workspace
  --job-id <uuid>             Filter list by Job UUID
  --detail <uuid>             Get full candidate record
  --create                    Create a new candidate profile
    --name <name>             Candidate full name (required for create)
    --email <email>           Candidate email
    --phone <phone>           Candidate phone
    --role <ROLE>             DEVELOPER, TESTER, or IT_MIDDLE_MANAGER
    --skills <s1,s2,...>      Comma-separated list of skills
  --upload-cv <filepath>      Upload a CV file to candidate (needs --id)
  --id <uuid>                 Candidate UUID (for upload or patch)
  --patch-stage <STAGE>       Update pipeline stage (NEW, CONTACTED, SCREENING, INTERVIEWING, OFFERED, PLACED, REJECTED)
  --version <number>          Expected version for optimistic locking (default: 1)
  --help                      Show this help message
`;

const main = async () => {
  const flags = [
    "list", "job-id", "detail", "create", "name", "email", "phone", "role",
    "skills", "upload-cv", "id", "patch-stage", "version", "help"
  ];
  assertFlagsArrived(flags, "src/candidateCli.js");

  const { values } = parseArgs({
    options: {
      list: { type: "boolean", default: false },
      "job-id": { type: "string" },
      detail: { type: "string" },
      create: { type: "boolean", default: false },
      name: { type: "string" },
      email: { type: "string" },
      phone: { type: "string" },
      role: { type: "string" },
      skills: { type: "string" },
      "upload-cv": { type: "string" },
      id: { type: "string" },
      "patch-stage": { type: "string" },
      version: { type: "string", default: "1" },
      help: { type: "boolean", default: false },
    },
  });

  if (values.help) {
    print(USAGE);
    return;
  }

  loadEnv();
  const { ARETALENTS_BASE_URL: baseUrl = "https://www.aretalents.com", ARETALENTS_API_KEY: apiKey } = process.env;
  if (!apiKey) throw new Error("ARETALENTS_API_KEY must be set in .env. Run `npm run setup` first.");

  const client = createCandidateClient({ baseUrl, apiKey });

  if (values.list) {
    const query = {};
    if (values["job-id"]) query.job_id = values["job-id"];
    const result = await client.listCandidates(query);
    const items = result?.candidates || result?.items || result || [];
    print(`Found ${items.length} candidates:`);
    for (const c of items) {
      const skills = Array.isArray(c.skills) ? c.skills.join(", ") : "";
      print(`- [${c.id}] ${c.full_name} <${c.email || "no-email"}> | Role: ${c.role_family || "-"} | Stage: ${c.pipeline_stage || "NEW"} | Skills: ${skills}`);
    }
    return;
  }

  if (values.detail) {
    const candidate = await client.getCandidate(values.detail);
    print(JSON.stringify(candidate, null, 2));
    return;
  }

  if (values.create) {
    if (!values.name) throw new Error("--name is required to create a candidate");
    const payload = {
      full_name: values.name,
      source_kind: "MANUAL",
    };
    if (values.email) payload.email = values.email;
    if (values.phone) payload.phone = values.phone;
    if (values.role) payload.role_family = values.role;
    if (values["job-id"]) payload.job_id = values["job-id"];
    if (values.skills) payload.skills = values.skills.split(",").map((s) => s.trim()).filter(Boolean);

    const created = await client.createCandidate(payload);
    print(`Candidate created successfully: ID=${created.id || created.candidate?.id}`);
    print(JSON.stringify(created, null, 2));
    return;
  }

  if (values["upload-cv"]) {
    const candidateId = values.id;
    if (!candidateId) throw new Error("--id <candidate_uuid> is required when uploading a CV");
    const filePath = values["upload-cv"];
    if (!existsSync(filePath)) throw new Error(`File not found: ${filePath}`);

    const fileBytes = readFileSync(filePath);
    const filename = filePath.split("/").pop();
    const doc = await client.uploadDocument(candidateId, fileBytes, filename);
    print(`CV uploaded successfully for candidate ${candidateId}:`);
    print(JSON.stringify(doc, null, 2));
    return;
  }

  if (values.id && (values["patch-stage"] || values.name || values.email || values.phone || values.role || values.skills)) {
    const candidateId = values.id;
    const expectedVersion = parseInt(values.version, 10);
    const patchPayload = { expected_version: expectedVersion };
    if (values["patch-stage"]) patchPayload.pipeline_stage = values["patch-stage"];
    if (values.name) patchPayload.full_name = values.name;
    if (values.email) patchPayload.email = values.email;
    if (values.phone) patchPayload.phone = values.phone;
    if (values.role) patchPayload.role_family = values.role;
    if (values.skills) patchPayload.skills = values.skills.split(",").map((s) => s.trim()).filter(Boolean);

    const updated = await client.patchCandidate(candidateId, patchPayload);
    print(`Candidate ${candidateId} updated successfully:`);
    print(JSON.stringify(updated, null, 2));
    return;
  }

  print(USAGE);
};

runMain(main);
