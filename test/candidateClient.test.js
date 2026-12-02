import assert from "node:assert/strict";
import { test } from "node:test";
import { createCandidateClient } from "../src/candidateClient.js";

const json = (status, body) => new Response(JSON.stringify(body), {
  status,
  headers: { "Content-Type": "application/json" },
});

const fakeFetch = (responses) => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    return responses.shift()();
  };
  return { calls, fetchImpl };
};

const clientOptions = { baseUrl: "https://at.test", apiKey: "art_testkey" };

test("createCandidate sends bearer key and candidate payload", async () => {
  const { calls, fetchImpl } = fakeFetch([
    () => json(201, { data: { id: "cand-123", full_name: "Nguyen Van A" } }),
  ]);

  const client = createCandidateClient({ ...clientOptions, fetchImpl });
  const result = await client.createCandidate({
    full_name: "Nguyen Van A",
    email: "a@test.com",
    role_family: "DEVELOPER",
    skills: ["Go", "Docker"],
  });

  assert.equal(result.id, "cand-123");
  assert.equal(calls[0].url, "https://at.test/api/v1/candidates");
  assert.equal(calls[0].init.method, "POST");
  assert.equal(calls[0].init.headers.Authorization, "Bearer art_testkey");
  const payload = JSON.parse(calls[0].init.body);
  assert.equal(payload.full_name, "Nguyen Van A");
  assert.deepEqual(payload.skills, ["Go", "Docker"]);
});

test("listCandidates formats query params", async () => {
  const { calls, fetchImpl } = fakeFetch([
    () => json(200, { data: { candidates: [{ id: "c1" }] } }),
  ]);

  const client = createCandidateClient({ ...clientOptions, fetchImpl });
  await client.listCandidates({ job_id: "job-abc", role_family: "TESTER" });

  assert.equal(calls[0].url, "https://at.test/api/v1/candidates?job_id=job-abc&role_family=TESTER");
  assert.equal(calls[0].init.headers.Authorization, "Bearer art_testkey");
});

test("patchCandidate sends expected_version", async () => {
  const { calls, fetchImpl } = fakeFetch([
    () => json(200, { data: { id: "cand-1", pipeline_stage: "SCREENING" } }),
  ]);

  const client = createCandidateClient({ ...clientOptions, fetchImpl });
  await client.patchCandidate("cand-1", {
    pipeline_stage: "SCREENING",
    expected_version: 2,
  });

  assert.equal(calls[0].url, "https://at.test/api/v1/candidates/cand-1");
  assert.equal(calls[0].init.method, "PATCH");
  const body = JSON.parse(calls[0].init.body);
  assert.equal(body.pipeline_stage, "SCREENING");
  assert.equal(body.expected_version, 2);
});

test("getCandidate requests single candidate by id", async () => {
  const { calls, fetchImpl } = fakeFetch([
    () => json(200, { data: { id: "cand-1", full_name: "Nguyen Van A" } }),
  ]);

  const client = createCandidateClient({ ...clientOptions, fetchImpl });
  const result = await client.getCandidate("cand-1");

  assert.equal(result.id, "cand-1");
  assert.equal(calls[0].url, "https://at.test/api/v1/candidates/cand-1");
  assert.equal(calls[0].init.headers.Authorization, "Bearer art_testkey");
});

test("uploadDocument posts multipart form data with file", async () => {
  const { calls, fetchImpl } = fakeFetch([
    () => json(200, { data: { document_id: "doc-1", filename: "cv.pdf" } }),
  ]);

  const client = createCandidateClient({ ...clientOptions, fetchImpl });
  const fakeBytes = new Uint8Array([1, 2, 3, 4]);
  const result = await client.uploadDocument("cand-1", fakeBytes, "cv.pdf");

  assert.equal(result.document_id, "doc-1");
  assert.equal(calls[0].url, "https://at.test/api/v1/candidates/cand-1/documents");
  assert.equal(calls[0].init.method, "POST");
  assert.ok(calls[0].init.body instanceof FormData);
});

test("downloadDocument retrieves raw document bytes", async () => {
  const fakeData = new Uint8Array([5, 6, 7, 8]);
  const { calls, fetchImpl } = fakeFetch([
    () => new Response(fakeData, { status: 200 }),
  ]);

  const client = createCandidateClient({ ...clientOptions, fetchImpl });
  const result = await client.downloadDocument("cand-1", "doc-1");

  assert.equal(calls[0].url, "https://at.test/api/v1/candidates/cand-1/documents/doc-1/download");
  assert.equal(result.byteLength, 4);
});

