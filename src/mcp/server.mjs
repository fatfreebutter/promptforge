import readline from "node:readline";
import { pathToFileURL } from "node:url";
import {
  optimizePrompt,
  analyzePrompt,
  listPersonas,
  TARGETS,
} from "../core/index.mjs";

const PROTOCOL_VERSION = "2024-11-05";
const SERVER_INFO = {
  name: "promptforge",
  version: "1.0.0",
};

const DEFAULT_TARGETS = [
  "universal",
  "claude",
  "codex",
  "antigravity",
  "cursor",
];

function getTargetEnum() {
  if (Array.isArray(TARGETS) && TARGETS.length > 0) {
    return TARGETS;
  }
  if (TARGETS && typeof TARGETS === "object") {
    const keys = Object.keys(TARGETS);
    if (keys.length > 0) return keys;
  }
  return DEFAULT_TARGETS;
}

function getToolsDefinition() {
  return [
    {
      name: "optimize_prompt",
      description:
        "Transform a messy, ambiguous, or bloated prompt into a high-signal, expert-framed, token-saving prompt tailored for a specific coding agent.",
      inputSchema: {
        type: "object",
        properties: {
          prompt: {
            type: "string",
            description: "The raw user prompt to analyze and optimize.",
          },
          target: {
            type: "string",
            enum: getTargetEnum(),
            description:
              "Target agent format for the optimized prompt (default: universal).",
          },
          persona: {
            type: "string",
            description:
              "Optional expert persona ID or role override (see list_personas).",
          },
          compression: {
            type: "string",
            enum: ["compact", "balanced", "detailed"],
            description:
              "Token compression level for the output prompt (default: balanced).",
          },
        },
        required: ["prompt"],
      },
    },
    {
      name: "analyze_prompt",
      description:
        "Analyze a raw prompt for intent, ambiguity, bloat, token estimate, and recommended expert persona without rewriting it.",
      inputSchema: {
        type: "object",
        properties: {
          prompt: {
            type: "string",
            description: "The raw prompt to analyze.",
          },
        },
        required: ["prompt"],
      },
    },
    {
      name: "list_personas",
      description:
        "List available expert personas and their specialties for prompt framing.",
      inputSchema: {
        type: "object",
        properties: {},
      },
    },
  ];
}

function sendMessage(payload) {
  process.stdout.write(`${JSON.stringify(payload)}\n`);
}

function sendResult(id, result) {
  sendMessage({
    jsonrpc: "2.0",
    id,
    result,
  });
}

function sendError(id, code, message, data) {
  const error = { code, message };
  if (data !== undefined) {
    error.data = data;
  }
  sendMessage({
    jsonrpc: "2.0",
    id: id ?? null,
    error,
  });
}

async function handleToolCall(params) {
  const name = params?.name;
  const args = params?.arguments ?? {};

  if (!name || typeof name !== "string") {
    return { errorCode: -32602, errorMessage: "Missing tool name" };
  }

  try {
    let result;
    switch (name) {
      case "optimize_prompt": {
        if (typeof args.prompt !== "string" || !args.prompt.trim()) {
          return {
            result: {
              content: [
                {
                  type: "text",
                  text: "Error: 'prompt' must be a non-empty string.",
                },
              ],
              isError: true,
            },
          };
        }
        result = await optimizePrompt(args.prompt, {
          target: args.target,
          persona: args.persona,
          compression: args.compression,
        });
        break;
      }

      case "analyze_prompt": {
        if (typeof args.prompt !== "string" || !args.prompt.trim()) {
          return {
            result: {
              content: [
                {
                  type: "text",
                  text: "Error: 'prompt' must be a non-empty string.",
                },
              ],
              isError: true,
            },
          };
        }
        result = await analyzePrompt(args.prompt);
        break;
      }

      case "list_personas": {
        result = await listPersonas();
        break;
      }

      default:
        return {
          errorCode: -32602,
          errorMessage: `Unknown tool: ${name}`,
        };
    }

    return {
      result: {
        content: [
          {
            type: "text",
            text: JSON.stringify(result, null, 2),
          },
        ],
      },
    };
  } catch (err) {
    return {
      result: {
        content: [
          {
            type: "text",
            text: `Error executing ${name}: ${err?.message || String(err)}`,
          },
        ],
        isError: true,
      },
    };
  }
}

async function handleRequest(message) {
  if (!message || typeof message !== "object" || message.jsonrpc !== "2.0") {
    sendError(message?.id ?? null, -32600, "Invalid Request");
    return;
  }

  const { id, method, params } = message;
  const isNotification = id === undefined || id === null;

  if (typeof method !== "string") {
    if (!isNotification) {
      sendError(id, -32600, "Invalid Request: missing method");
    }
    return;
  }

  // Notifications require no response
  if (method === "notifications/initialized" || method.startsWith("notifications/")) {
    return;
  }

  switch (method) {
    case "initialize": {
      sendResult(id, {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: {
          tools: {},
        },
        serverInfo: SERVER_INFO,
      });
      return;
    }

    case "ping": {
      sendResult(id, {});
      return;
    }

    case "tools/list": {
      sendResult(id, {
        tools: getToolsDefinition(),
      });
      return;
    }

    case "tools/call": {
      const outcome = await handleToolCall(params);
      if (outcome.errorCode !== undefined) {
        sendError(id, outcome.errorCode, outcome.errorMessage);
      } else {
        sendResult(id, outcome.result);
      }
      return;
    }

    default: {
      if (!isNotification) {
        sendError(id, -32601, `Method not found: ${method}`);
      }
    }
  }
}

export function startMcpServer() {
  const rl = readline.createInterface({
    input: process.stdin,
    crlfDelay: Infinity,
  });

  rl.on("line", (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;

    let parsed;
    try {
      parsed = JSON.parse(trimmed);
    } catch (err) {
      sendError(null, -32700, "Parse error", err?.message);
      return;
    }

    handleRequest(parsed).catch((err) => {
      sendError(
        parsed?.id ?? null,
        -32603,
        "Internal error",
        err?.message || String(err)
      );
    });
  });

  rl.on("close", () => {
    process.exit(0);
  });

  return rl;
}

const isMain =
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  startMcpServer();
}
