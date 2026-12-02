import { assertHttps, AreTalentsError } from "./areTalentsClient.js";

const REQUEST_TIMEOUT_MS = 30000;

const MIME_BY_EXT = {
  ".pdf": "application/pdf",
  ".txt": "text/plain",
  ".md": "text/markdown",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

/**
 * Client for candidate management, CV intake, and pipeline tracking.
 * @param {{ baseUrl: string, apiKey: string, fetchImpl?: typeof fetch }} options
 */
export function createCandidateClient({ baseUrl, apiKey, fetchImpl = fetch }) {
  assertHttps(baseUrl);

  const request = async (path, init = {}) => {
    const response = await fetchImpl(`${baseUrl}${path}`, {
      ...init,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      headers: {
        Authorization: `Bearer ${apiKey}`,
        ...init.headers,
      },
    });

    const isJson = response.headers.get("content-type")?.includes("application/json");
    const body = isJson ? await response.json().catch(() => null) : null;

    if (!response.ok) {
      const { code = "UNKNOWN", message = "" } = body?.error ?? {};
      throw new AreTalentsError(
        `AreTalents HTTP ${response.status} ${code}: ${message} (request ${body?.request_id ?? "n/a"})`,
        response.status,
        code,
      );
    }
    return body?.data;
  };

  /**
   * List candidates with optional filters (job_id, role_family, skill, email, name, limit, cursor).
   * @param {Record<string, string | number>} [query]
   */
  const listCandidates = async (query = {}) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== null && v !== "") {
        params.append(k, String(v));
      }
    }
    const q = params.toString() ? `?${params.toString()}` : "";
    return request(`/api/v1/candidates${q}`);
  };

  /**
   * Get single candidate details by UUID.
   * @param {string} id
   */
  const getCandidate = (id) => request(`/api/v1/candidates/${id}`);

  /**
   * Create candidate record (intake).
   * @param {{
   *   full_name: string,
   *   email?: string,
   *   phone?: string,
   *   job_id?: string,
   *   role_family?: "DEVELOPER" | "TESTER" | "IT_MIDDLE_MANAGER",
   *   skills?: string[],
   *   source_kind?: string,
   *   source_reference?: string,
   *   sharing_status?: string,
   *   contact_status?: string,
   *   pipeline_stage?: string,
   * }} payload
   */
  const createCandidate = (payload) =>
    request("/api/v1/candidates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

  /**
   * Patch candidate details or stage (requires expected_version).
   * @param {string} id
   * @param {Record<string, unknown> & { expected_version: number }} payload
   */
  const patchCandidate = (id, payload) =>
    request(`/api/v1/candidates/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

  /**
   * Upload CV file to candidate record.
   * @param {string} id Candidate UUID
   * @param {Uint8Array | Blob} fileData Raw bytes of the document
   * @param {string} filename Original filename with extension (.pdf, .docx, .doc, .txt, .md)
   * @param {string} [contentType] Optional MIME type override
   */
  const uploadDocument = async (id, fileData, filename, contentType) => {
    const ext = filename.slice(filename.lastIndexOf(".")).toLowerCase();
    const resolvedType = contentType || MIME_BY_EXT[ext] || "application/octet-stream";
    const formData = new FormData();
    const blob = fileData instanceof Blob ? fileData : new Blob([fileData], { type: resolvedType });
    formData.append("file", blob, filename);

    return request(`/api/v1/candidates/${id}/documents`, {
      method: "POST",
      body: formData,
    });
  };

  /**
   * Download a candidate's CV document.
   * @param {string} candidateId
   * @param {string} documentId
   */
  const downloadDocument = async (candidateId, documentId) => {
    const response = await fetchImpl(`${baseUrl}/api/v1/candidates/${candidateId}/documents/${documentId}/download`, {
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    if (!response.ok) {
      throw new AreTalentsError(`Download failed: HTTP ${response.status}`, response.status, "DOWNLOAD_FAILED");
    }
    return response.arrayBuffer();
  };

  return {
    listCandidates,
    getCandidate,
    createCandidate,
    patchCandidate,
    uploadDocument,
    downloadDocument,
  };
}
