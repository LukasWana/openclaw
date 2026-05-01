// Freelo API client
const FREELO_BASE_URL = "https://api.freelo.io/v1";

export interface FreeloProject {
  id: number;
  name: string;
  date_add: string;
  date_edited_at: string;
  minutes_budget?: number | null;
  budget?: { amount: string; currency: string } | null;
  real_minutes_spent?: number | null;
  real_cost?: { amount: number; currency: string } | null;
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
  owner: { id: number };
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

export async function freeloRequest(
  endpoint: string,
  email: string,
  apiKey: string
): Promise<any> {
  const url = `${FREELO_BASE_URL}${endpoint}`;
  const auth = Buffer.from(`${email}:${apiKey}`).toString("base64");

  const response = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: `Basic ${auth}`,
      "Content-Type": "application/json",
    },
  });

  if (!response.ok) {
    throw new Error(`Freelo API error: ${response.status} ${response.statusText}`);
  }

  return response.json();
}

export async function getMyProjects(
  email: string,
  apiKey: string
): Promise<FreeloProject[]> {
  const result = await freeloRequest("/projects", email, apiKey);
  return result as FreeloProject[];
}

export async function getAllProjects(
  email: string,
  apiKey: string
): Promise<FreeloListResponse> {
  return await freeloRequest("/all-projects", email, apiKey);
}

export async function getInvitedProjects(
  email: string,
  apiKey: string
): Promise<FreeloListResponse> {
  return await freeloRequest("/invited-projects", email, apiKey);
}

export async function getProjectDetail(
  projectId: number,
  email: string,
  apiKey: string
): Promise<FreeloProjectDetail> {
  return await freeloRequest(`/project/${projectId}`, email, apiKey);
}

export async function getMyUserInfo(
  email: string,
  apiKey: string
): Promise<{ result: string; user: { id: number } }> {
  return await freeloRequest("/users/me", email, apiKey);
}
