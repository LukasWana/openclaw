// Freelo API client
const FREELO_BASE_URL = "https://api.freelo.io/v1";
const REQUEST_TIMEOUT_MS = 15_000;

export interface FreeloProject {
  id: number;
  name: string;
  date_add: string;
  date_edited_at: string;
  minutes_budget?: number | null;
  budget?: { amount: string; currency: string } | null;
  real_minutes_spent?: number | null;
  real_cost?: { amount: number; currency: string } | null;
  minutes?: number;
  cost?: { amount: number | string; currency: string };
  tasklists?: FreeloTasklist[];
  owner?: { id: number; fullname: string };
  state?: { id: number; state: string };
}

export interface FreeloTasklist {
  id: number;
  name: string;
  minutes?: number;
  cost?: { amount: number | string; currency: string };
  tasks?: FreeloTask[];
  date_add?: string;
}

export interface FreeloTask {
  id: number;
  name: string;
  due_date?: string | null;
  due_date_end?: string | null;
  worker?: { id: number; fullname: string } | null;
  parent_task_id?: number | null;
  status?: { id: number; name: string };
  description?: string;
}

export interface FreeloUser {
  id: number;
  fullname: string;
  hour_rate?: { amount: number; currency: string; is_fixed: boolean } | null;
}

export interface FreeloProjectDetail extends FreeloProject {
  workers?: FreeloUser[];
  tasklists: FreeloTasklist[];
  state: { id: number; state: string };
  owner: { id: number; fullname: string };
  date_edited_at: string;
}

export interface FreeloListResponse {
  total: number;
  count: number;
  page: number;
  per_page: number;
  data: {
    projects?: FreeloProject[];
    invited_projects?: FreeloProject[];
  };
}

export interface FreeloProjectResponse {
  id: number;
  name: string;
  state: string;
  owner: { id: number; fullname: string };
  workers_count: number;
  tasklists_count: number;
  date_edited: string;
  budget: { amount: string; currency: string } | null | undefined;
  minutes_budget: number | null | undefined;
  tasklists: FreeloTasklistSummary[];
}

export interface FreeloTasklistSummary {
  id: number;
  name: string;
  tasks_count: number;
  minutes?: number;
  cost?: { amount: number | string; currency: string };
  tasks?: FreeloTaskSummary[];
}

export interface FreeloTaskSummary {
  id: number;
  name: string;
  worker: string;
  due_date?: string | null;
}

export interface CreateTaskPayload {
  name: string;
  worker_id?: number;
  due_date?: string;
  description?: string;
}

export interface UpdateTaskPayload {
  name?: string;
  worker_id?: number;
  due_date?: string;
  description?: string;
}

export interface FreeloComment {
  id: number;
  content: string;
  date_add: string;
  author?: { id: number; fullname: string };
}

export interface FreeloCredentials {
  email: string;
  apiKey: string;
}

/**
 * Validates Freelo credentials are present and non-empty.
 * Returns the credentials or throws a descriptive error.
 */
export function validateCredentials(email: string, apiKey: string): FreeloCredentials {
  if (!email || !apiKey) {
    throw new FreeloCredentialsError(
      "Freelo credentials nejsou nastaveny. Nastavte FREELO_EMAIL a FREELO_API_KEY v .env souboru."
    );
  }
  return { email, apiKey };
}

export class FreeloCredentialsError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FreeloCredentialsError";
  }
}

export class FreeloApiError extends Error {
  status: number;
  statusText: string;

  constructor(status: number, statusText: string, endpoint: string) {
    super(`Freelo API error: ${status} ${statusText} (${endpoint})`);
    this.name = "FreeloApiError";
    this.status = status;
    this.statusText = statusText;
  }
}

function buildAuthHeader(email: string, apiKey: string): string {
  return `Basic ${Buffer.from(`${email}:${apiKey}`).toString("base64")}`;
}

/**
 * Perform a GET request against the Freelo API.
 */
export async function freeloRequest<T>(
  endpoint: string,
  email: string,
  apiKey: string,
): Promise<T> {
  const url = `${FREELO_BASE_URL}${endpoint}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method: "GET",
      headers: {
        Authorization: buildAuthHeader(email, apiKey),
        "Content-Type": "application/json",
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new FreeloApiError(response.status, response.statusText, endpoint);
    }

    return (await response.json()) as T;
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Perform a mutating (POST/PUT/DELETE) request against the Freelo API.
 */
export async function freeloMutate<T>(
  endpoint: string,
  method: "POST" | "PUT" | "DELETE",
  email: string,
  apiKey: string,
  body?: unknown,
): Promise<T> {
  const url = `${FREELO_BASE_URL}${endpoint}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method,
      headers: {
        Authorization: buildAuthHeader(email, apiKey),
        "Content-Type": "application/json",
      },
      signal: controller.signal,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });

    if (!response.ok) {
      throw new FreeloApiError(response.status, response.statusText, endpoint);
    }

    // DELETE may return 204 No Content
    if (response.status === 204) {
      return undefined as T;
    }

    return (await response.json()) as T;
  } finally {
    clearTimeout(timeout);
  }
}

// ═══ Read operations ═══

export async function getMyProjects(
  email: string,
  apiKey: string,
): Promise<FreeloProject[]> {
  return freeloRequest<FreeloProject[]>("/projects", email, apiKey);
}

export async function getAllProjects(
  email: string,
  apiKey: string,
): Promise<FreeloListResponse> {
  return freeloRequest<FreeloListResponse>("/all-projects", email, apiKey);
}

export async function getInvitedProjects(
  email: string,
  apiKey: string,
): Promise<FreeloListResponse> {
  return freeloRequest<FreeloListResponse>("/invited-projects", email, apiKey);
}

export async function getProjectDetail(
  projectId: number,
  email: string,
  apiKey: string,
): Promise<FreeloProjectDetail> {
  return freeloRequest<FreeloProjectDetail>(`/project/${projectId}`, email, apiKey);
}

export async function getMyUserInfo(
  email: string,
  apiKey: string,
): Promise<{ result: string; user: { id: number } }> {
  return freeloRequest<{ result: string; user: { id: number } }>("/users/me", email, apiKey);
}

// ═══ Write operations ═══

export async function createTask(
  tasklistId: number,
  payload: CreateTaskPayload,
  email: string,
  apiKey: string,
): Promise<FreeloTask> {
  return freeloMutate<FreeloTask>(
    `/tasklist/${tasklistId}/tasks`,
    "POST",
    email,
    apiKey,
    payload,
  );
}

export async function updateTask(
  taskId: number,
  payload: UpdateTaskPayload,
  email: string,
  apiKey: string,
): Promise<FreeloTask> {
  return freeloMutate<FreeloTask>(
    `/task/${taskId}`,
    "PUT",
    email,
    apiKey,
    payload,
  );
}

export async function addComment(
  taskId: number,
  content: string,
  email: string,
  apiKey: string,
): Promise<FreeloComment> {
  return freeloMutate<FreeloComment>(
    `/task/${taskId}/comments`,
    "POST",
    email,
    apiKey,
    { content },
  );
}

export async function logTime(
  taskId: number,
  minutes: number,
  date: string,
  note: string | undefined,
  email: string,
  apiKey: string,
): Promise<{ id: number }> {
  return freeloMutate<{ id: number }>(
    `/task/${taskId}/timelogs`,
    "POST",
    email,
    apiKey,
    { minutes, date, ...(note ? { note } : {}) },
  );
}
