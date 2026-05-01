import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  freeloRequest,
  freeloMutate,
  getMyProjects,
  getAllProjects,
  getInvitedProjects,
  getProjectDetail,
  getMyUserInfo,
  createTask,
  updateTask,
  addComment,
  logTime,
  validateCredentials,
  FreeloCredentialsError,
  FreeloApiError,
} from "./freelo-api.js";

// Mock fetch globally
const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

function jsonResponse(data: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: status === 200 ? "OK" : "Error",
    json: () => Promise.resolve(data),
    headers: new Headers(),
    redirected: false,
    type: "basic",
    url: "",
    clone: () => ({} as Response),
    body: null,
    bodyUsed: false,
    arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)),
    blob: () => Promise.resolve(new Blob()),
    formData: () => Promise.resolve(new FormData()),
    text: () => Promise.resolve(""),
    bytes: () => Promise.resolve(new Uint8Array()),
  } as Response;
}

describe("validateCredentials", () => {
  it("returns credentials when both are provided", () => {
    const creds = validateCredentials("test@example.com", "key123");
    expect(creds).toEqual({ email: "test@example.com", apiKey: "key123" });
  });

  it("throws FreeloCredentialsError when email is empty", () => {
    expect(() => validateCredentials("", "key123")).toThrow(FreeloCredentialsError);
  });

  it("throws FreeloCredentialsError when apiKey is empty", () => {
    expect(() => validateCredentials("test@example.com", "")).toThrow(FreeloCredentialsError);
  });

  it("throws FreeloCredentialsError when both are empty", () => {
    expect(() => validateCredentials("", "")).toThrow(FreeloCredentialsError);
  });
});

describe("freeloRequest", () => {
  beforeEach(() => {
    mockFetch.mockReset();
  });

  it("sends correct auth header (Basic base64)", async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse([]));

    await freeloRequest("/projects", "user@test.com", "mykey");

    expect(mockFetch).toHaveBeenCalledOnce();
    const [url, options] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.freelo.io/v1/projects");
    expect(options.method).toBe("GET");

    const expectedAuth = `Basic ${Buffer.from("user@test.com:mykey").toString("base64")}`;
    expect((options.headers as Record<string, string>).Authorization).toBe(expectedAuth);
  });

  it("returns parsed JSON on success", async () => {
    const mockData = [{ id: 1, name: "Test Project" }];
    mockFetch.mockResolvedValueOnce(jsonResponse(mockData));

    const result = await freeloRequest("/projects", "u@t.com", "k");
    expect(result).toEqual(mockData);
  });

  it("throws FreeloApiError on HTTP 401", async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse({}, 401));

    await expect(freeloRequest("/projects", "u@t.com", "k")).rejects.toThrow(FreeloApiError);
  });

  it("throws FreeloApiError on HTTP 500", async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse({}, 500));

    await expect(freeloRequest("/projects", "u@t.com", "k")).rejects.toThrow(FreeloApiError);
  });

  it("constructs correct URLs for different endpoints", async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse({}));
    await freeloRequest("/project/123", "u@t.com", "k");

    const [url] = mockFetch.mock.calls[0] as [string];
    expect(url).toBe("https://api.freelo.io/v1/project/123");
  });
});

describe("freeloMutate", () => {
  beforeEach(() => {
    mockFetch.mockReset();
  });

  it("sends POST with JSON body", async () => {
    const taskData = { id: 1, name: "New Task" };
    mockFetch.mockResolvedValueOnce(jsonResponse(taskData));

    await freeloMutate("/tasklist/5/tasks", "POST", "u@t.com", "k", { name: "New Task" });

    const [, options] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(options.method).toBe("POST");
    expect(options.body).toBe(JSON.stringify({ name: "New Task" }));
  });

  it("sends PUT without body when none provided", async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse({}));
    await freeloMutate("/task/1", "PUT", "u@t.com", "k");

    const [, options] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(options.method).toBe("PUT");
    expect(options.body).toBeUndefined();
  });

  it("handles 204 No Content (DELETE)", async () => {
    mockFetch.mockResolvedValueOnce({
      ...jsonResponse(null, 204),
      ok: true,
      status: 204,
    } as Response);

    const result = await freeloMutate("/task/1", "DELETE", "u@t.com", "k");
    expect(result).toBeUndefined();
  });
});

describe("API convenience functions", () => {
  beforeEach(() => {
    mockFetch.mockReset();
  });

  it("getMyProjects returns project array", async () => {
    const projects = [{ id: 1, name: "P1" }, { id: 2, name: "P2" }];
    mockFetch.mockResolvedValueOnce(jsonResponse(projects));

    const result = await getMyProjects("u@t.com", "k");
    expect(result).toEqual(projects);
  });

  it("getAllProjects returns list response", async () => {
    const listData = { total: 1, count: 1, page: 0, per_page: 100, data: { projects: [] } };
    mockFetch.mockResolvedValueOnce(jsonResponse(listData));

    const result = await getAllProjects("u@t.com", "k");
    expect(result.total).toBe(1);
  });

  it("getProjectDetail calls correct endpoint", async () => {
    const detail = { id: 42, name: "Detail", state: { id: 1, state: "active" }, owner: { id: 1 }, tasklists: [] };
    mockFetch.mockResolvedValueOnce(jsonResponse(detail));

    await getProjectDetail(42, "u@t.com", "k");
    const [url] = mockFetch.mock.calls[0] as [string];
    expect(url).toContain("/project/42");
  });

  it("createTask sends POST to tasklist endpoint", async () => {
    const task = { id: 10, name: "New" };
    mockFetch.mockResolvedValueOnce(jsonResponse(task));

    await createTask(5, { name: "New" }, "u@t.com", "k");
    const [url, options] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("/tasklist/5/tasks");
    expect(options.method).toBe("POST");
  });

  it("addComment sends POST with content", async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse({ id: 1, content: "Hello" }));

    await addComment(10, "Hello", "u@t.com", "k");
    const [, options] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(options.body as string)).toEqual({ content: "Hello" });
  });

  it("logTime sends POST with minutes and date", async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse({ id: 1 }));

    await logTime(10, 60, "2026-05-01", "Test note", "u@t.com", "k");
    const [, options] = mockFetch.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(options.body as string);
    expect(body.minutes).toBe(60);
    expect(body.date).toBe("2026-05-01");
    expect(body.note).toBe("Test note");
  });

  it("logTime omits note when undefined", async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse({ id: 1 }));

    await logTime(10, 30, "2026-05-01", undefined, "u@t.com", "k");
    const [, options] = mockFetch.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(options.body as string);
    expect(body.note).toBeUndefined();
  });
});
