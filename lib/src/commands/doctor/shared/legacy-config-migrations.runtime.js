"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LEGACY_CONFIG_MIGRATIONS_RUNTIME = void 0;
const legacy_config_migrations_runtime_agents_js_1 = require("./legacy-config-migrations.runtime.agents.js");
const legacy_config_migrations_runtime_gateway_js_1 = require("./legacy-config-migrations.runtime.gateway.js");
const legacy_config_migrations_runtime_providers_js_1 = require("./legacy-config-migrations.runtime.providers.js");
const legacy_config_migrations_runtime_tts_js_1 = require("./legacy-config-migrations.runtime.tts.js");
exports.LEGACY_CONFIG_MIGRATIONS_RUNTIME = [
    ...legacy_config_migrations_runtime_agents_js_1.LEGACY_CONFIG_MIGRATIONS_RUNTIME_AGENTS,
    ...legacy_config_migrations_runtime_gateway_js_1.LEGACY_CONFIG_MIGRATIONS_RUNTIME_GATEWAY,
    ...legacy_config_migrations_runtime_providers_js_1.LEGACY_CONFIG_MIGRATIONS_RUNTIME_PROVIDERS,
    ...legacy_config_migrations_runtime_tts_js_1.LEGACY_CONFIG_MIGRATIONS_RUNTIME_TTS,
];
