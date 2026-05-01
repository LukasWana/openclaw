import { Type } from "@sinclair/typebox";
import { definePluginEntry } from "openclaw/plugin-sdk/plugin-entry";
import {
  getAllProjects,
  getInvitedProjects,
  getMyProjects,
  getProjectDetail,
  getMyUserInfo,
  type FreeloProject,
  type FreeloProjectDetail,
} from "./src/freelo-api.js";

const MAX_PROJECTS = 50;
const MAX_TASKS = 100;

export default definePluginEntry({
  id: "freelo",
  name: "Freelo Project Management",
  description: "Integrace s Freelo API pro správu projektů, úkolů a time trackingu",
  register(api) {
    // Get credentials from environment
    const getEmail = () => process.env.FREELO_EMAIL || "";
    const getApiKey = () => process.env.FREELO_API_KEY || "";

    // Tool 1: List my projects (owned)
    api.registerTool({
      name: "freelo_list_my_projects",
      label: "Freelo - Moje projekty",
      description:
        "Zobrazí seznam projektů, které vlastním (owner). " +
        "Vrátí seznam mých projektů s tasklisty a základními informacemi.",
      parameters: Type.Object({
        limit: Type.Optional(
          Type.Number({
            description: "Maximální počet projektů k zobrazení (default: 50)",
          })
        ),
      }),
      async execute(_toolCallId, params) {
        const email = getEmail();
        const apiKey = getApiKey();

        if (!email || !apiKey) {
          return {
            content: [
              {
                type: "text" as const,
                text: JSON.stringify({
                  error: "Freelo credentials nejsou nastaveny",
                  hint: "Nastavte FREELO_EMAIL a FREELO_API_KEY v .env souboru",
                }),
              },
            ],
          };
        }

        try {
          const projects = await getMyProjects(email, apiKey);
          const limit = params.limit ?? MAX_PROJECTS;
          const limitedProjects = projects.slice(0, limit);

          return {
            content: [
              {
                type: "text" as const,
                text: JSON.stringify(
                  {
                    total: projects.length,
                    shown: limitedProjects.length,
                    projects: limitedProjects.map((p: FreeloProject) => ({
                      id: p.id,
                      name: p.name,
                      tasklists: p.tasklists?.length || 0,
                      date_edited: p.date_edited_at,
                    })),
                  },
                  null,
                  2
                ),
              },
            ],
          };
        } catch (error) {
          return {
            content: [
              {
                type: "text" as const,
                text: JSON.stringify({
                  error: "Chyba při získávání projektů",
                  details: error instanceof Error ? error.message : String(error),
                }),
              },
            ],
          };
        }
      },
    });

    // Tool 2: List all projects (paginated)
    api.registerTool({
      name: "freelo_list_all_projects",
      label: "Freelo - Všechny projekty",
      description:
        "Zobrazí seznam všech projektů (vlastní + invited). " +
        "Vrátí paginovaný seznam všech projektů, ke kterým mám přístup.",
      parameters: Type.Object({
        page: Type.Optional(
          Type.Number({
            description: "Číslo stránky (default: 0)",
          })
        ),
        per_page: Type.Optional(
          Type.Number({
            description: "Počet projektů na stránku (default: 100)",
          })
        ),
      }),
      async execute(_toolCallId, params) {
        const email = getEmail();
        const apiKey = getApiKey();

        if (!email || !apiKey) {
          return {
            content: [
              {
                type: "text" as const,
                text: JSON.stringify({
                  error: "Freelo credentials nejsou nastaveny",
                  hint: "Nastavte FREELO_EMAIL a FREELO_API_KEY v .env souboru",
                }),
              },
            ],
          };
        }

        try {
          const page = params.page ?? 0;
          const per_page = params.per_page ?? 100;

          const result = await getAllProjects(email, apiKey);

          return {
            content: [
              {
                type: "text" as const,
                text: JSON.stringify(
                  {
                    total: result.total,
                    count: result.count,
                    page: result.page,
                    per_page: result.per_page,
                    projects: result.data.projects?.slice(0, MAX_PROJECTS).map((p: FreeloProject) => ({
                      id: p.id,
                      name: p.name,
                      owner: p.owner?.fullname || "Unknown",
                      state: p.state?.state || "unknown",
                      date_edited: p.date_edited_at,
                    })),
                  },
                  null,
                  2
                ),
              },
            ],
          };
        } catch (error) {
          return {
            content: [
              {
                type: "text" as const,
                text: JSON.stringify({
                  error: "Chyba při získávání všech projektů",
                  details: error instanceof Error ? error.message : String(error),
                }),
              },
            ],
          };
        }
      },
    });

    // Tool 3: List invited projects (where I'm worker)
    api.registerTool({
      name: "freelo_list_invited_projects",
      label: "Freelo - Projekty jako worker",
      description:
        "Zobrazí seznam projektů, kde jsem worker (pozvaný). " +
        "Vrátí projekty, kde nejsem owner, ale mám přiřazené úkoly.",
      parameters: Type.Object({
        page: Type.Optional(
          Type.Number({
            description: "Číslo stránky (default: 0)",
          })
        ),
        limit: Type.Optional(
          Type.Number({
            description: "Maximální počet projektů k zobrazení (default: 50)",
          })
        ),
      }),
      async execute(_toolCallId, params) {
        const email = getEmail();
        const apiKey = getApiKey();

        if (!email || !apiKey) {
          return {
            content: [
              {
                type: "text" as const,
                text: JSON.stringify({
                  error: "Freelo credentials nejsou nastaveny",
                  hint: "Nastavte FREELO_EMAIL a FREELO_API_KEY v .env souboru",
                }),
              },
            ],
          };
        }

        try {
          const page = params.page ?? 0;
          const limit = params.limit ?? MAX_PROJECTS;

          const result = await getInvitedProjects(email, apiKey);

          return {
            content: [
              {
                type: "text" as const,
                text: JSON.stringify(
                  {
                    total: result.total,
                    count: result.count,
                    page: result.page,
                    shown: Math.min(limit, result.count),
                    projects: result.data.invited_projects
                      ?.slice(0, limit)
                      .map((p: FreeloProject) => ({
                        id: p.id,
                        name: p.name,
                        minutes: p.minutes || 0,
                        cost: p.cost,
                        tasklists_count: p.tasklists?.length || 0,
                        date_edited: p.date_edited_at,
                      })),
                  },
                  null,
                  2
                ),
              },
            ],
          };
        } catch (error) {
          return {
            content: [
              {
                type: "text" as const,
                text: JSON.stringify({
                  error: "Chyba při získávání invited projektů",
                  details: error instanceof Error ? error.message : String(error),
                }),
              },
            ],
          };
        }
      },
    });

    // Tool 4: Get project detail with tasks
    api.registerTool({
      name: "freelo_get_project",
      label: "Freelo - Detail projektu",
      description:
        "Zobrazí detail projektu včetně všech tasklistů a úkolů. " +
        "Vrátí kompletní informace o projektu, seznam tasklistů, úkolů a workerů.",
      parameters: Type.Object({
        project_id: Type.Number({
          description: "ID projektu (např. 130402 pro BrandBoost)",
        }),
        include_tasks: Type.Optional(
          Type.Boolean({
            description: "Zahrnout úkoly do výstupu (default: true)",
          })
        ),
      }),
      async execute(_toolCallId, params) {
        const email = getEmail();
        const apiKey = getApiKey();

        if (!email || !apiKey) {
          return {
            content: [
              {
                type: "text" as const,
                text: JSON.stringify({
                  error: "Freelo credentials nejsou nastaveny",
                  hint: "Nastavte FREELO_EMAIL a FREELO_API_KEY v .env souboru",
                }),
              },
            ],
          };
        }

        try {
          const project = await getProjectDetail(params.project_id, email, apiKey);
          const includeTasks = params.include_tasks !== false;

          const response: any = {
            id: project.id,
            name: project.name,
            state: project.state.state,
            owner: project.owner,
            workers_count: project.workers?.length || 0,
            tasklists_count: project.tasklists?.length || 0,
            date_edited: project.date_edited_at,
            budget: project.budget,
            minutes_budget: project.minutes_budget,
          };

          if (includeTasks && project.tasklists) {
            response.tasklists = project.tasklists.map((tl) => ({
              id: tl.id,
              name: tl.name,
              tasks_count: tl.tasks?.length || 0,
              minutes: tl.minutes,
              cost: tl.cost,
              tasks: tl.tasks?.slice(0, MAX_TASKS).map((t) => ({
                id: t.id,
                name: t.name,
                worker: t.worker?.fullname || "Unassigned",
                due_date: t.due_date,
              })),
            }));
          } else {
            response.tasklists = project.tasklists?.map((tl) => ({
              id: tl.id,
              name: tl.name,
              tasks_count: tl.tasks?.length || 0,
              minutes: tl.minutes,
              cost: tl.cost,
            }));
          }

          return {
            content: [
              {
                type: "text" as const,
                text: JSON.stringify(response, null, 2),
              },
            ],
          };
        } catch (error) {
          return {
            content: [
              {
                type: "text" as const,
                text: JSON.stringify({
                  error: "Chyba při získávání detailu projektu",
                  details: error instanceof Error ? error.message : String(error),
                }),
              },
            ],
          };
        }
      },
    });

    // Tool 5: Get my user info
    api.registerTool({
      name: "freelo_my_info",
      label: "Freelo - Mé informace",
      description: "Zobrazí mé uživatelské informace z Freela (user ID, atd.).",
      parameters: Type.Object({}),
      async execute(_toolCallId, _params) {
        const email = getEmail();
        const apiKey = getApiKey();

        if (!email || !apiKey) {
          return {
            content: [
              {
                type: "text" as const,
                text: JSON.stringify({
                  error: "Freelo credentials nejsou nastaveny",
                  hint: "Nastavte FREELO_EMAIL a FREELO_API_KEY v .env souboru",
                }),
              },
            ],
          };
        }

        try {
          const userInfo = await getMyUserInfo(email, apiKey);

          return {
            content: [
              {
                type: "text" as const,
                text: JSON.stringify(
                  {
                    email,
                    user_id: userInfo.user.id,
                    result: userInfo.result,
                  },
                  null,
                  2
                ),
              },
            ],
          };
        } catch (error) {
          return {
            content: [
              {
                type: "text" as const,
                text: JSON.stringify({
                  error: "Chyba při získávání uživatelských informací",
                  details: error instanceof Error ? error.message : String(error),
                }),
              },
            ],
          };
        }
      },
    });
  },
});
