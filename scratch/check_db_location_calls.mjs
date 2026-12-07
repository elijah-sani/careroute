import { createClient } from "@supabase/supabase-js";
import { fileURLToPath } from "url";
import { dirname, resolve } from "path";
import fs from "fs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const envPath = 'c:/Users/GODGIVE COMPUTER LTD/Desktop/Careroute/careroute/.env.local';

if (fs.existsSync(envPath)) {
  const content = fs.readFileSync(envPath, "utf-8");
  const lines = content.split("\n");
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const idx = trimmed.indexOf("=");
    if (idx !== -1) {
      const key = trimmed.slice(0, idx).trim();
      const val = trimmed.slice(idx + 1).trim();
      process.env[key] = val;
    }
  }
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error("Missing Supabase configuration in .env.local");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

// Exactly matching the buildHistory implementation in route.ts
function buildHistory(messages) {
  const rawHistory = messages.map((m) => {
    if (m.role === "user") {
      const parts = [];
      if (m.content) {
        parts.push({ text: m.content });
      }
      return { role: "user", parts };
    }
    if (m.role === "tool") {
      let toolName = "unknown";
      if (m.tool_call_id) {
        const matchingCall = messages.find((msg) => {
          return (
            msg.tool_calls &&
            Array.isArray(msg.tool_calls) &&
            msg.tool_calls.some((tc) => tc.id === m.tool_call_id)
          );
        });
        if (matchingCall && Array.isArray(matchingCall.tool_calls)) {
          const tc = matchingCall.tool_calls.find((tc) => tc.id === m.tool_call_id);
          if (tc) {
            toolName = tc.name;
          }
        }
      }

      let responseObj = { result: m.content };
      try {
        responseObj = JSON.parse(m.content);
      } catch (err) {}

      return {
        role: "tool",
        parts: [
          {
            functionResponse: {
              id: m.tool_call_id ?? "unknown",
              name: toolName,
              response: responseObj,
            },
          },
        ],
      };
    }
    // assistant
    const parts = [];
    if (m.tool_calls && m.tool_calls.length > 0) {
      for (const tc of m.tool_calls) {
        parts.push({
          functionCall: { id: tc.id, name: tc.name, args: tc.arguments ?? {} },
        });
      }
    }
    if (m.content) {
      parts.push({ text: m.content });
    }
    return { role: "model", parts };
  });

  const sanitized = [];
  for (const turn of rawHistory) {
    if (sanitized.length === 0) {
      sanitized.push(turn);
      continue;
    }
    const last = sanitized[sanitized.length - 1];
    if (turn.role === last.role) {
      last.parts = [...(last.parts || []), ...(turn.parts || [])];
    } else {
      sanitized.push(turn);
    }
  }

  return sanitized;
}

async function run() {
  console.log("Fetching the latest session...");
  const { data: sessions, error: sErr } = await supabase
    .from("chat_sessions")
    .select("id, created_at")
    .order("created_at", { ascending: false })
    .limit(1);

  if (sErr || !sessions || sessions.length === 0) {
    console.error("No sessions found:", sErr);
    process.exit(1);
  }

  const latestSessionId = sessions[0].id;
  console.log(`Latest Session ID: ${latestSessionId}`);

  const { data: messages, error: mErr } = await supabase
    .from("chat_messages")
    .select("id, role, content, tool_calls, tool_call_id, parent_message_id, session_id, created_at")
    .eq("session_id", latestSessionId)
    .order("created_at", { ascending: true });

  if (mErr || !messages) {
    console.error("No messages found for latest session:", mErr);
    process.exit(1);
  }

  console.log(`\nFound ${messages.length} raw message rows in database:`);
  for (const m of messages) {
    console.log(`- ID: ${m.id}, parent: ${m.parent_message_id}, role: ${m.role}, content: "${m.content.slice(0, 50)}", tool_calls: ${JSON.stringify(m.tool_calls)}, tool_call_id: ${m.tool_call_id}`);
  }

  // Trace the parent_message_id path starting from the last tool result message
  const toolResultMsg = messages.find(m => m.role === 'tool');
  if (!toolResultMsg) {
    console.log("\nNo tool response message found in the session database.");
    process.exit(0);
  }

  const messageMap = new Map(messages.map((m) => [m.id, m]));
  const path = [];
  let currentId = toolResultMsg.id;
  while (currentId) {
    const msg = messageMap.get(currentId);
    if (!msg) break;
    path.push(msg);
    currentId = msg.parent_message_id;
  }
  path.reverse();

  console.log(`\nTraced Path (${path.length} messages):`);
  for (const m of path) {
    console.log(`  * ID: ${m.id}, parent: ${m.parent_message_id}, role: ${m.role}`);
  }

  const history = buildHistory(path);
  console.log(`\n==========================================`);
  console.log("MAPPED HISTORY FOR GEMINI API:");
  console.log(`==========================================`);
  console.log(JSON.stringify(history, null, 2));
}

run().catch(console.error);
