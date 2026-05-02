"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.shellEscape = shellEscape;
exports.buildRemoteCommand = buildRemoteCommand;
exports.buildExecRemoteCommand = buildExecRemoteCommand;
exports.buildSshSandboxArgv = buildSshSandboxArgv;
exports.createSshSandboxSessionFromConfigText = createSshSandboxSessionFromConfigText;
exports.createSshSandboxSessionFromSettings = createSshSandboxSessionFromSettings;
exports.disposeSshSandboxSession = disposeSshSandboxSession;
exports.runSshSandboxCommand = runSshSandboxCommand;
exports.uploadDirectoryToSshTarget = uploadDirectoryToSshTarget;
const node_child_process_1 = require("node:child_process");
const promises_1 = __importDefault(require("node:fs/promises"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const boundary_path_js_1 = require("../../infra/boundary-path.js");
const ssh_tunnel_js_1 = require("../../infra/ssh-tunnel.js");
const tmp_openclaw_dir_js_1 = require("../../infra/tmp-openclaw-dir.js");
const utils_js_1 = require("../../utils.js");
const sanitize_env_vars_js_1 = require("./sanitize-env-vars.js");
function normalizeInlineSshMaterial(contents, filename) {
    const withoutBom = contents.replace(/^\uFEFF/, "");
    const normalizedNewlines = withoutBom.replace(/\r\n?/g, "\n");
    const normalizedEscapedNewlines = normalizedNewlines
        .replace(/\\r\\n/g, "\\n")
        .replace(/\\r/g, "\\n");
    const expanded = filename === "identity" || filename === "certificate.pub"
        ? normalizedEscapedNewlines.replace(/\\n/g, "\n")
        : normalizedEscapedNewlines;
    return expanded.endsWith("\n") ? expanded : `${expanded}\n`;
}
function buildSshFailureMessage(stderr, exitCode) {
    const trimmed = stderr.trim();
    if (trimmed.includes("error in libcrypto") &&
        (trimmed.includes('Load key "') || trimmed.includes("Permission denied (publickey)"))) {
        return `${trimmed}\nSSH sandbox failed to load the configured identity. The private key contents may be malformed (for example CRLF or escaped newlines). Prefer identityFile when possible.`;
    }
    return (trimmed ||
        (exitCode !== undefined
            ? `ssh exited with code ${exitCode}`
            : "ssh exited with a non-zero status"));
}
function shellEscape(value) {
    return `'${value.replaceAll("'", `'"'"'`)}'`;
}
function buildRemoteCommand(argv) {
    return argv.map((entry) => shellEscape(entry)).join(" ");
}
function buildExecRemoteCommand(params) {
    const body = params.workdir
        ? `cd ${shellEscape(params.workdir)} && ${params.command}`
        : params.command;
    const argv = Object.keys(params.env).length > 0
        ? [
            "env",
            ...Object.entries(params.env).map(([key, value]) => `${key}=${value}`),
            "/bin/sh",
            "-c",
            body,
        ]
        : ["/bin/sh", "-c", body];
    return buildRemoteCommand(argv);
}
function buildSshSandboxArgv(params) {
    return [
        params.session.command,
        "-F",
        params.session.configPath,
        ...(params.tty
            ? ["-tt", "-o", "RequestTTY=force", "-o", "SetEnv=TERM=xterm-256color"]
            : ["-T", "-o", "RequestTTY=no"]),
        params.session.host,
        params.remoteCommand,
    ];
}
async function createSshSandboxSessionFromConfigText(params) {
    const host = params.host?.trim() || parseSshConfigHost(params.configText);
    if (!host) {
        throw new Error("Failed to parse SSH config output.");
    }
    const configDir = await promises_1.default.mkdtemp(node_path_1.default.join(resolveSshTmpRoot(), "openclaw-sandbox-ssh-"));
    const configPath = node_path_1.default.join(configDir, "config");
    await promises_1.default.writeFile(configPath, params.configText, { encoding: "utf8", mode: 0o600 });
    await promises_1.default.chmod(configPath, 0o600);
    return {
        command: params.command?.trim() || "ssh",
        configPath,
        host,
    };
}
async function createSshSandboxSessionFromSettings(settings) {
    const parsed = (0, ssh_tunnel_js_1.parseSshTarget)(settings.target);
    if (!parsed) {
        throw new Error(`Invalid sandbox SSH target: ${settings.target}`);
    }
    const configDir = await promises_1.default.mkdtemp(node_path_1.default.join(resolveSshTmpRoot(), "openclaw-sandbox-ssh-"));
    try {
        const materializedIdentity = settings.identityData
            ? await writeSecretMaterial(configDir, "identity", settings.identityData)
            : undefined;
        const materializedCertificate = settings.certificateData
            ? await writeSecretMaterial(configDir, "certificate.pub", settings.certificateData)
            : undefined;
        const materializedKnownHosts = settings.knownHostsData
            ? await writeSecretMaterial(configDir, "known_hosts", settings.knownHostsData)
            : undefined;
        const identityFile = materializedIdentity ?? resolveOptionalLocalPath(settings.identityFile);
        const certificateFile = materializedCertificate ?? resolveOptionalLocalPath(settings.certificateFile);
        const knownHostsFile = materializedKnownHosts ?? resolveOptionalLocalPath(settings.knownHostsFile);
        const hostAlias = "openclaw-sandbox";
        const configPath = node_path_1.default.join(configDir, "config");
        const lines = [
            `Host ${hostAlias}`,
            `  HostName ${parsed.host}`,
            `  Port ${parsed.port}`,
            "  BatchMode yes",
            "  ConnectTimeout 5",
            "  ServerAliveInterval 15",
            "  ServerAliveCountMax 3",
            `  StrictHostKeyChecking ${settings.strictHostKeyChecking ? "yes" : "no"}`,
            `  UpdateHostKeys ${settings.updateHostKeys ? "yes" : "no"}`,
        ];
        if (parsed.user) {
            lines.push(`  User ${parsed.user}`);
        }
        if (knownHostsFile) {
            lines.push(`  UserKnownHostsFile ${knownHostsFile}`);
        }
        else if (!settings.strictHostKeyChecking) {
            lines.push("  UserKnownHostsFile /dev/null");
        }
        if (identityFile) {
            lines.push(`  IdentityFile ${identityFile}`);
        }
        if (certificateFile) {
            lines.push(`  CertificateFile ${certificateFile}`);
        }
        if (identityFile || certificateFile) {
            lines.push("  IdentitiesOnly yes");
        }
        await promises_1.default.writeFile(configPath, `${lines.join("\n")}\n`, {
            encoding: "utf8",
            mode: 0o600,
        });
        await promises_1.default.chmod(configPath, 0o600);
        return {
            command: settings.command.trim() || "ssh",
            configPath,
            host: hostAlias,
        };
    }
    catch (error) {
        await promises_1.default.rm(configDir, { recursive: true, force: true });
        throw error;
    }
}
async function disposeSshSandboxSession(session) {
    await promises_1.default.rm(node_path_1.default.dirname(session.configPath), { recursive: true, force: true });
}
async function runSshSandboxCommand(params) {
    const argv = buildSshSandboxArgv({
        session: params.session,
        remoteCommand: params.remoteCommand,
        tty: params.tty,
    });
    const sshEnv = (0, sanitize_env_vars_js_1.sanitizeEnvVars)(process.env).allowed;
    return await new Promise((resolve, reject) => {
        const child = (0, node_child_process_1.spawn)(argv[0], argv.slice(1), {
            stdio: ["pipe", "pipe", "pipe"],
            env: sshEnv,
            signal: params.signal,
        });
        const stdoutChunks = [];
        const stderrChunks = [];
        child.stdout.on("data", (chunk) => stdoutChunks.push(Buffer.from(chunk)));
        child.stderr.on("data", (chunk) => stderrChunks.push(Buffer.from(chunk)));
        child.on("error", reject);
        child.on("close", (code) => {
            const stdout = Buffer.concat(stdoutChunks);
            const stderr = Buffer.concat(stderrChunks);
            const exitCode = code ?? 0;
            if (exitCode !== 0 && !params.allowFailure) {
                reject(Object.assign(new Error(buildSshFailureMessage(stderr.toString("utf8"), exitCode)), {
                    code: exitCode,
                    stdout,
                    stderr,
                }));
                return;
            }
            resolve({ stdout, stderr, code: exitCode });
        });
        if (params.stdin !== undefined) {
            child.stdin.end(params.stdin);
            return;
        }
        child.stdin.end();
    });
}
async function uploadDirectoryToSshTarget(params) {
    await assertSafeUploadSymlinks(params.localDir);
    const remoteCommand = buildRemoteCommand([
        "/bin/sh",
        "-c",
        'mkdir -p -- "$1" && tar -xf - -C "$1"',
        "openclaw-sandbox-upload",
        params.remoteDir,
    ]);
    const sshArgv = buildSshSandboxArgv({
        session: params.session,
        remoteCommand,
    });
    const sshEnv = (0, sanitize_env_vars_js_1.sanitizeEnvVars)(process.env).allowed;
    await new Promise((resolve, reject) => {
        const tar = (0, node_child_process_1.spawn)("tar", ["-C", params.localDir, "-cf", "-", "."], {
            stdio: ["ignore", "pipe", "pipe"],
            signal: params.signal,
        });
        const ssh = (0, node_child_process_1.spawn)(sshArgv[0], sshArgv.slice(1), {
            stdio: ["pipe", "pipe", "pipe"],
            env: sshEnv,
            signal: params.signal,
        });
        const tarStderr = [];
        const sshStdout = [];
        const sshStderr = [];
        let tarClosed = false;
        let sshClosed = false;
        let tarCode = 0;
        let sshCode = 0;
        tar.stderr.on("data", (chunk) => tarStderr.push(Buffer.from(chunk)));
        ssh.stdout.on("data", (chunk) => sshStdout.push(Buffer.from(chunk)));
        ssh.stderr.on("data", (chunk) => sshStderr.push(Buffer.from(chunk)));
        const fail = (error) => {
            tar.kill("SIGKILL");
            ssh.kill("SIGKILL");
            reject(error);
        };
        tar.on("error", fail);
        ssh.on("error", fail);
        tar.stdout.pipe(ssh.stdin);
        tar.on("close", (code) => {
            tarClosed = true;
            tarCode = code ?? 0;
            maybeResolve();
        });
        ssh.on("close", (code) => {
            sshClosed = true;
            sshCode = code ?? 0;
            maybeResolve();
        });
        function maybeResolve() {
            if (!tarClosed || !sshClosed) {
                return;
            }
            if (tarCode !== 0) {
                reject(new Error(Buffer.concat(tarStderr).toString("utf8").trim() || `tar exited with code ${tarCode}`));
                return;
            }
            if (sshCode !== 0) {
                reject(new Error(Buffer.concat(sshStderr).toString("utf8").trim() || `ssh exited with code ${sshCode}`));
                return;
            }
            resolve();
        }
    });
}
async function assertSafeUploadSymlinks(localDir) {
    const rootDir = node_path_1.default.resolve(localDir);
    await walkDirectory(rootDir);
    async function walkDirectory(currentDir) {
        const entries = await promises_1.default.readdir(currentDir, { withFileTypes: true });
        for (const entry of entries) {
            const entryPath = node_path_1.default.join(currentDir, entry.name);
            if (entry.isSymbolicLink()) {
                try {
                    await (0, boundary_path_js_1.resolveBoundaryPath)({
                        absolutePath: entryPath,
                        rootPath: rootDir,
                        boundaryLabel: "SSH sandbox upload tree",
                    });
                }
                catch (error) {
                    const relativePath = node_path_1.default.relative(rootDir, entryPath).split(node_path_1.default.sep).join("/");
                    throw new Error(`SSH sandbox upload refuses symlink escaping the workspace: ${relativePath}`, { cause: error });
                }
                continue;
            }
            if (entry.isDirectory()) {
                await walkDirectory(entryPath);
            }
        }
    }
}
function parseSshConfigHost(configText) {
    const hostMatch = configText.match(/^\s*Host\s+(\S+)/m);
    return hostMatch?.[1]?.trim() || null;
}
function resolveSshTmpRoot() {
    return node_path_1.default.resolve((0, tmp_openclaw_dir_js_1.resolvePreferredOpenClawTmpDir)() ?? node_os_1.default.tmpdir());
}
function resolveOptionalLocalPath(value) {
    const trimmed = value?.trim();
    return trimmed ? (0, utils_js_1.resolveUserPath)(trimmed) : undefined;
}
async function writeSecretMaterial(dir, filename, contents) {
    const pathname = node_path_1.default.join(dir, filename);
    await promises_1.default.writeFile(pathname, normalizeInlineSshMaterial(contents, filename), {
        encoding: "utf8",
        mode: 0o600,
    });
    await promises_1.default.chmod(pathname, 0o600);
    return pathname;
}
