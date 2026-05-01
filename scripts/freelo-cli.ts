#!/usr/bin/env -S node --loader ts-node/esm
/**
 * Simple Freelo CLI - standalone script for Freelo API access
 * Usage: freelo-cli.ts [command] [options]
 */

import { program } from 'commander';

// Types
interface FreeloProject {
  id: number;
  name: string;
  company: { id: number; name: string };
  state: string;
}

interface FreeloTaskList {
  id: number;
  name: string;
  tasks: Array<{
    id: number;
    name: string;
    state: string;
    priority: number;
  }>;
}

interface FreeloProjectDetail {
  id: number;
  name: string;
  company: { id: number; name: string };
  state: string;
  tasklists: FreeloTaskList[];
}

// API Client
class FreeloClient {
  private baseUrl = 'https://app.freelo.io/api/v1';
  private email: string;
  private apiKey: string;

  constructor(email: string, apiKey: string) {
    this.email = email;
    this.apiKey = apiKey;
  }

  private async request(endpoint: string): Promise<any> {
    const url = `${this.baseUrl}${endpoint}`;
    const auth = Buffer.from(`${this.email}:${this.apiKey}`).toString('base64');

    const response = await fetch(url, {
      headers: {
        'Authorization': `Basic ${auth}`,
        'Content-Type': 'application/json'
      }
    });

    if (!response.ok) {
      throw new Error(`API Error ${response.status}: ${response.statusText}`);
    }

    return response.json();
  }

  async getMyProjects(): Promise<{ result: string; projects: FreeloProject[] }> {
    return this.request('/projects/my');
  }

  async getAllProjects(page = 1, limit = 100): Promise<{ result: string; projects: FreeloProject[] }> {
    return this.request(`/projects/all?page=${page}&limit=${limit}`);
  }

  async getInvitedProjects(): Promise<{ result: string; projects: FreeloProject[] }> {
    return this.request('/projects/invited');
  }

  async getProjectDetail(projectId: number): Promise<{ result: string; project: FreeloProjectDetail }> {
    return this.request(`/project/${projectId}`);
  }

  async getMyUserInfo(): Promise<{ result: string; user: { id: number } }> {
    return this.request('/my-info');
  }
}

// CLI Commands
const freeloEmail = process.env.FREELO_EMAIL || '';
const freeloApiKey = process.env.FREELO_API_KEY || '';

if (!freeloEmail || !freeloApiKey) {
  console.error('❌ Chybí prostředí: FREELO_EMAIL a FREELO_API_KEY');
  process.exit(1);
}

const client = new FreeloClient(freeloEmail, freeloApiKey);

program
  .name('freelo-cli')
  .description('Jednoduchý CLI klient pro Freelo API')
  .version('1.0.0');

program
  .command('my-projects')
  .description('Zobrazí mé projekty (které vlastním)')
  .option('-l, --limit <number>', 'Max počet projektů', '10')
  .action(async (options) => {
    try {
      const data = await client.getMyProjects();
      const limit = parseInt(options.limit);
      const projects = data.projects.slice(0, limit);

      console.log(`\n📁 Mé projekty (${projects.length}):\n`);
      projects.forEach(p => {
        console.log(`  [${p.id}] ${p.name}`);
        console.log(`      Firma: ${p.company.name} | Stav: ${p.state}`);
      });
    } catch (error) {
      console.error('❌ Chyba:', error);
    }
  });

program
  .command('all-projects')
  .description('Zobrazí všechny projekty (stránkované)')
  .option('-p, --page <number>', 'Číslo stránky', '1')
  .option('-l, --limit <number>', 'Počet na stránku', '20')
  .action(async (options) => {
    try {
      const data = await client.getAllProjects(parseInt(options.page), parseInt(options.limit));
      const projects = data.projects;

      console.log(`\n📁 Všechny projekty (strana ${options.page}, ${projects.length} položek):\n`);
      projects.forEach(p => {
        console.log(`  [${p.id}] ${p.name}`);
        console.log(`      Firma: ${p.company.name} | Stav: ${p.state}`);
      });
    } catch (error) {
      console.error('❌ Chyba:', error);
    }
  });

program
  .command('invited')
  .description('Zobrazí projekty, kde jsem jako worker')
  .action(async () => {
    try {
      const data = await client.getInvitedProjects();
      const projects = data.projects;

      console.log(`\n📁 Projekty jako worker (${projects.length}):\n`);
      projects.forEach(p => {
        console.log(`  [${p.id}] ${p.name}`);
        console.log(`      Firma: ${p.company.name} | Stav: ${p.state}`);
      });
    } catch (error) {
      console.error('❌ Chyba:', error);
    }
  });

program
  .command('project <id>')
  .description('Zobrazí detail projektu s tasklisty')
  .action(async (id) => {
    try {
      const data = await client.getProjectDetail(parseInt(id));
      const project = data.project;

      console.log(`\n📊 ${project.name} [${project.id}]\n`);
      console.log(`Firma: ${project.company.name}`);
      console.log(`Stav: ${project.state}\n`);

      if (project.tasklists.length === 0) {
        console.log('Žádné tasklisty');
        return;
      }

      console.log(`Tasklisty (${project.tasklists.length}):\n`);
      project.tasklists.forEach(tl => {
        console.log(`  📋 ${tl.name} [${tl.id}]`);
        if (tl.tasks.length > 0) {
          tl.tasks.forEach(t => {
            const status = t.state === 'done' ? '✅' : '⏳';
            const priority = t.priority > 0 ? ` 🔴${t.priority}` : '';
            console.log(`     ${status} [${t.id}] ${t.name}${priority}`);
          });
        } else {
          console.log('     (žádné úkoly)');
        }
        console.log('');
      });
    } catch (error) {
      console.error('❌ Chyba:', error);
    }
  });

program
  .command('my-info')
  .description('Zobrazí informace o mně')
  .action(async () => {
    try {
      const data = await client.getMyUserInfo();
      console.log(`\n👤 Uživatel ID: ${data.user.id}\n`);
    } catch (error) {
      console.error('❌ Chyba:', error);
    }
  });

program.parse();
