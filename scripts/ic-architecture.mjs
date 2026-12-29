// Writes <dist-dir>/.well-known/ic-architecture. The build of the frontend runs it (icp.yaml).
//   AGORA_FRONTEND_ID=<id> AGORA_BACKEND_ID=<id> node scripts/ic-architecture.mjs <dist-dir>
// The file lets an assistant find the canisters of this install through ICP MCP. If you publish it,
// you accept the ICP MCP App Operator Terms, so it is an opt-in: with no ids, no file is written.
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2];
const frontend = process.env.AGORA_FRONTEND_ID;
const backend = process.env.AGORA_BACKEND_ID;
if (!dir) {
  console.error("usage: [AGORA_FRONTEND_ID=… AGORA_BACKEND_ID=…] node scripts/ic-architecture.mjs <dist-dir>");
  process.exit(1);
}

const file = join(dir, ".well-known", "ic-architecture");
if (!frontend && !backend) {
  rmSync(file, { force: true });
  console.log("ic-architecture: no canister ids are set, so there is no manifest");
  process.exit(0);
}
const id = /^[a-z2-7]{5}(-[a-z2-7]{5}){3}-cai$/;
for (const [name, value] of Object.entries({ AGORA_FRONTEND_ID: frontend, AGORA_BACKEND_ID: backend })) {
  if (!id.test(value ?? "")) {
    console.error(`ic-architecture: ${name} is not a canister id`);
    process.exit(1);
  }
}

const manifest = {
  version: "1.0.0",
  canisters: [
    { id: frontend, name: "frontend", role: "the frontend", description: "Agora admin UI (Internet Identity sign-in)" },
    {
      id: backend,
      name: "backend",
      role: "the backend",
      description: "Feedback back-office API: projects, API keys, feedback triage and replies. Call getApiDoc() first; admin methods need an admin principal.",
    },
  ],
};

mkdirSync(join(dir, ".well-known"), { recursive: true });
writeFileSync(file, JSON.stringify(manifest, null, 2) + "\n");
console.log(`ic-architecture: frontend=${frontend} backend=${backend}`);
