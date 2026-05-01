import { Type } from "@sinclair/typebox";
import { definePluginEntry } from "openclaw/plugin-sdk/plugin-entry";
import {
  getAllProjects,
  getInvitedProjects,
  getMyProjects,
  getProjectDetail,
  getMyUserInfo,
  createTask,
  updateTask,
  addComment,
  logTime,
  validateCredentials,
  FreeloCredentialsError,
  type FreeloProject,
  type FreeloProjectResponse,
  type FreeloTasklistSummary,
  type FreeloTaskSummary,
  type FreeloCredentials,
} from "./src/freelo-api.js";

const MAX_PROJECTS = 50;
const MAX_TASKS = 100;

/**
 * Build a tool error response from a credentials error or generic error.
 */
function errorResponse(error: unknown): { content: { type: "text"; text: string }[] } {
  if (error instanceof FreeloCredentialsError) {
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
  return {
    content: [
      {
        type: "text" as const,
        text: JSON.stringify({
          error: "Chyba při komunikaci s Freelo API",
          details: error instanceof Error ? error.message : String(error),
        }),
      },
    ],
  };
}

/**
 * Resolve and validate Freelo credentials from environment.
 */
function getCredentials(): FreeloCredentials {
  return validateCredentials(
    process.env.FREELO_EMAIL || "",
    process.env.FREELO_API_KEY || "",
  );
}

function textContent(data: unknown): { content: { type: "text"; text: string }[] } {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }],
  };
}

export default definePluginEntry({
  id: "freelo",
  name: "Freelo Project Management",
  description: "Integrace s Freelo API pro správu projektů, úkolů a time trackingu",
  register(api) {
    // ═══ READ TOOLS ═══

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
          }),
        ),
      }),
      async execute(_toolCallId, params) {
        try {
          const { email, apiKey } = getCredentials();
          const projects = await getMyProjects(email, apiKey);
          const limit = params.limit ?? MAX_PROJECTS;
          const limitedProjects = projects.slice(0, limit);

          return textContent({
            total: projects.length,
            shown: limitedProjects.length,
            projects: limitedProjects.map((p: FreeloProject) => ({
              id: p.id,
              name: p.name,
              tasklists: p.tasklists?.length || 0,
              date_edited: p.date_edited_at,
            })),
          });
        } catch (error) {
          return errorResponse(error);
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
          Type.Number({ description: "Číslo stránky (default: 0)" }),
        ),
        per_page: Type.Optional(
          Type.Number({ description: "Počet projektů na stránku (default: 100)" }),
        ),
      }),
      async execute(_toolCallId, _params) {
        try {
          const { email, apiKey } = getCredentials();
          const result = await getAllProjects(email, apiKey);

          return textContent({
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
          });
        } catch (error) {
          return errorResponse(error);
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
          Type.Number({ description: "Číslo stránky (default: 0)" }),
        ),
        limit: Type.Optional(
          Type.Number({ description: "Maximální počet projektů k zobrazení (default: 50)" }),
        ),
      }),
      async execute(_toolCallId, params) {
        try {
          const { email, apiKey } = getCredentials();
          const limit = params.limit ?? MAX_PROJECTS;
          const result = await getInvitedProjects(email, apiKey);

          return textContent({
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
          });
        } catch (error) {
          return errorResponse(error);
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
          Type.Boolean({ description: "Zahrnout úkoly do výstupu (default: true)" }),
        ),
      }),
      async execute(_toolCallId, params) {
        try {
          const { email, apiKey } = getCredentials();
          const project = await getProjectDetail(params.project_id, email, apiKey);
          const includeTasks = params.include_tasks !== false;

          const response: FreeloProjectResponse = {
            id: project.id,
            name: project.name,
            state: project.state.state,
            owner: project.owner,
            workers_count: project.workers?.length || 0,
            tasklists_count: project.tasklists?.length || 0,
            date_edited: project.date_edited_at,
            budget: project.budget,
            minutes_budget: project.minutes_budget,
            tasklists: project.tasklists?.map((tl): FreeloTasklistSummary => {
              const summary: FreeloTasklistSummary = {
                id: tl.id,
                name: tl.name,
                tasks_count: tl.tasks?.length || 0,
                minutes: tl.minutes,
                cost: tl.cost,
              };
              if (includeTasks && tl.tasks) {
                summary.tasks = tl.tasks.slice(0, MAX_TASKS).map((t): FreeloTaskSummary => ({
                  id: t.id,
                  name: t.name,
                  worker: t.worker?.fullname || "Unassigned",
                  due_date: t.due_date,
                }));
              }
              return summary;
            }) || [],
          };

          return textContent(response);
        } catch (error) {
          return errorResponse(error);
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
        try {
          const { email, apiKey } = getCredentials();
          const userInfo = await getMyUserInfo(email, apiKey);

          return textContent({
            email,
            user_id: userInfo.user.id,
            result: userInfo.result,
          });
        } catch (error) {
          return errorResponse(error);
        }
      },
    });

    // ═══ WRITE TOOLS ═══

    // Tool 6: Create task
    api.registerTool({
      name: "freelo_create_task",
      label: "Freelo - Vytvořit úkol",
      description:
        "Vytvoří nový úkol v zadaném tasklistu. " +
        "Vrátí detail vytvořeného úkolu.",
      parameters: Type.Object({
        tasklist_id: Type.Number({
          description: "ID tasklistu, do kterého se úkol přidá",
        }),
        name: Type.String({
          description: "Název úkolu",
        }),
        worker_id: Type.Optional(
          Type.Number({ description: "ID workera (přiřazená osoba)" }),
        ),
        due_date: Type.Optional(
          Type.String({ description: "Termín splnění (YYYY-MM-DD)" }),
        ),
        description: Type.Optional(
          Type.String({ description: "Popis úkolu" }),
        ),
      }),
      async execute(_toolCallId, params) {
        try {
          const { email, apiKey } = getCredentials();
          const task = await createTask(
            params.tasklist_id,
            {
              name: params.name,
              worker_id: params.worker_id,
              due_date: params.due_date,
              description: params.description,
            },
            email,
            apiKey,
          );

          return textContent({
            success: true,
            task: {
              id: task.id,
              name: task.name,
              worker: task.worker?.fullname || "Unassigned",
              due_date: task.due_date,
            },
          });
        } catch (error) {
          return errorResponse(error);
        }
      },
    });

    // Tool 7: Update task
    api.registerTool({
      name: "freelo_update_task",
      label: "Freelo - Upravit úkol",
      description:
        "Upraví existující úkol (název, přiřazení, termín, popis).",
      parameters: Type.Object({
        task_id: Type.Number({
          description: "ID úkolu k úpravě",
        }),
        name: Type.Optional(
          Type.String({ description: "Nový název úkolu" }),
        ),
        worker_id: Type.Optional(
          Type.Number({ description: "Nové ID workera" }),
        ),
        due_date: Type.Optional(
          Type.String({ description: "Nový termín (YYYY-MM-DD)" }),
        ),
        description: Type.Optional(
          Type.String({ description: "Nový popis" }),
        ),
      }),
      async execute(_toolCallId, params) {
        try {
          const { email, apiKey } = getCredentials();
          const task = await updateTask(
            params.task_id,
            {
              name: params.name,
              worker_id: params.worker_id,
              due_date: params.due_date,
              description: params.description,
            },
            email,
            apiKey,
          );

          return textContent({
            success: true,
            task: {
              id: task.id,
              name: task.name,
              worker: task.worker?.fullname || "Unassigned",
              due_date: task.due_date,
            },
          });
        } catch (error) {
          return errorResponse(error);
        }
      },
    });

    // Tool 8: Add comment
    api.registerTool({
      name: "freelo_add_comment",
      label: "Freelo - Přidat komentář",
      description: "Přidá komentář k úkolu.",
      parameters: Type.Object({
        task_id: Type.Number({
          description: "ID úkolu",
        }),
        content: Type.String({
          description: "Text komentáře",
        }),
      }),
      async execute(_toolCallId, params) {
        try {
          const { email, apiKey } = getCredentials();
          const comment = await addComment(params.task_id, params.content, email, apiKey);

          return textContent({
            success: true,
            comment: {
              id: comment.id,
              content: comment.content,
              date: comment.date_add,
            },
          });
        } catch (error) {
          return errorResponse(error);
        }
      },
    });

    // Tool 9: Log time
    api.registerTool({
      name: "freelo_log_time",
      label: "Freelo - Zalogovat čas",
      description: "Zaloguje odpracovaný čas k úkolu.",
      parameters: Type.Object({
        task_id: Type.Number({
          description: "ID úkolu",
        }),
        minutes: Type.Number({
          description: "Počet minut",
        }),
        date: Type.String({
          description: "Datum (YYYY-MM-DD)",
        }),
        note: Type.Optional(
          Type.String({ description: "Poznámka k záznamu" }),
        ),
      }),
      async execute(_toolCallId, params) {
        try {
          const { email, apiKey } = getCredentials();
          const result = await logTime(
            params.task_id,
            params.minutes,
            params.date,
            params.note,
            email,
            apiKey,
          );

          return textContent({
            success: true,
            timelog_id: result.id,
            minutes: params.minutes,
            date: params.date,
          });
        } catch (error) {
          return errorResponse(error);
        }
      },
    });
  },
});
