import { createClient } from "@supabase/supabase-js";
import { fileURLToPath } from "url";
import { dirname, resolve } from "path";
import fs from "fs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const envPath = resolve(__dirname, ".env.local");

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

async function run() {
  const { data, error } = await supabase.rpc("exec_sql", { query: `
    ALTER TABLE public.chat_messages 
      ADD COLUMN IF NOT EXISTS safety_category text CHECK (safety_category IN ('none', 'medical_emergency', 'mental_health_crisis')) DEFAULT 'none',
      ADD COLUMN IF NOT EXISTS patient_safety_message text;
  ` });
 
  if (error) {
    console.error("exec_sql RPC not available or failed:", error);
    process.exit(1);
  }
 
  console.log("Successfully ran ALTER TABLE query via RPC!", data);
}

run();
