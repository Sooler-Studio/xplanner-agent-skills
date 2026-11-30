import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function read(path) {
  return readFileSync(resolve(repoRoot, path), "utf8");
}

const skill = read("skills/xplanner/SKILL.md");
const toolContract = read("skills/xplanner/references/tool-contract.md");
const workflows = read("skills/xplanner/references/workflows.md");
const openai = read("skills/xplanner/agents/openai.yaml");
const readme = read("README.md");

const expectedTools = [
  "xplanner_archive_idea",
  "xplanner_cancel_post",
  "xplanner_convert_idea_to_post",
  "xplanner_create_folder",
  "xplanner_create_idea",
  "xplanner_create_media_upload_url",
  "xplanner_create_post",
  "xplanner_delete_folder",
  "xplanner_delete_idea",
  "xplanner_delete_media_asset",
  "xplanner_delete_post",
  "xplanner_get_folder",
  "xplanner_get_idea",
  "xplanner_get_media_download_url",
  "xplanner_get_platform_capabilities",
  "xplanner_get_post",
  "xplanner_get_posting_schedule",
  "xplanner_get_usage",
  "xplanner_import_instagram_media",
  "xplanner_import_media_from_url",
  "xplanner_list_accounts",
  "xplanner_list_folders",
  "xplanner_list_ideas",
  "xplanner_list_media_assets",
  "xplanner_list_posts",
  "xplanner_list_social_sets",
  "xplanner_list_workspaces",
  "xplanner_open_app",
  "xplanner_publish_post",
  "xplanner_reconcile_post_target",
  "xplanner_register_media_asset",
  "xplanner_set_post_target_winner",
  "xplanner_unarchive_idea",
  "xplanner_update_folder",
  "xplanner_update_idea",
  "xplanner_update_post",
].sort();

const documentedTools = Array.from(
  new Set(
    Array.from(
      toolContract.matchAll(/`(xplanner_[a-z_]+)`/g),
      (match) => match[1],
    ),
  ),
).sort();

assert.deepEqual(documentedTools, expectedTools);
assert.ok(skill.startsWith("---\nname: xplanner\n"));
assert.ok(skill.includes("references/tool-contract.md"));
assert.ok(skill.includes("references/workflows.md"));
assert.ok(openai.includes("$xplanner"));
assert.ok(openai.includes('url: "https://mcp.xplanner.co/mcp"'));
assert.ok(
  readme.includes(
    "npx skills add Sooler-Studio/xplanner-agent-skills --skill xplanner",
  ),
);

for (const invariant of [
  "Create a draft first",
  "not a separate calendar resource",
  "Report partial success accurately",
  "outcome metadata, not a post lifecycle status",
  "There is no atomic Content Run tool",
  "Scheduling is not authorization for immediate publishing.",
  "upload → register → attach",
  "Fit media to each target platform before uploading when you can process files",
  "upload one file per platform",
  "as a last resort",
  "The original asset is never modified.",
  "Always read the live numbers from `xplanner_get_platform_capabilities`",
  "`upload.xplanner.co`",
  "Settings → Capabilities → Code execution → Additional allowed domains",
  "do not stop with an error",
  "`networkHelp`",
]) {
  assert.ok(
    `${skill}\n${toolContract}\n${workflows}`.includes(invariant),
    `Missing invariant: ${invariant}`,
  );
}

assert.ok(
  toolContract.includes(
    `Verified against the ${expectedTools.length}-tool remote MCP surface on 29 November 2026.`,
  ),
  "The tool contract must state the verified tool count and date",
);
assert.ok(
  readme.includes(`current ${expectedTools.length}-tool contract`),
  "README must state the current tool count",
);

// Platform media limits verified live on 29 November 2026.
for (const limit of [
  "Upload ceilings per file: images 30 MiB, GIFs 15 MiB, videos 256 MiB, PDF documents 20 MiB.",
  "These are XPlanner's upload limits, not the platforms' limits",
  "| X feed             | 0–20           | 20     | 20     | yes, incl. GIFs",
  "| Instagram carousel | 2–20 ",
  "| Facebook carousel  | 2–20 ",
  "| Threads carousel   | 2–20 ",
  "| LinkedIn carousel  | 2–20 ",
  "X accepts up to 20 media items per post in any image/GIF/video mix",
]) {
  assert.ok(toolContract.includes(limit), `Missing platform limit: ${limit}`);
}

const allSkillText = `${skill}\n${toolContract}\n${workflows}\n${readme}`;
for (const [pattern, message] of [
  [/up to (?:4|four) (?:images|media)/i, "Stale X four-media limit"],
  [/2[–-]10 (?:images|items)/i, "Stale ten-item carousel limit"],
  [/at most three entries/i, "Stale three-target limit"],
  [/legacy `accountId`/i, "Idea/folder/media tools no longer take accountId"],
]) {
  assert.equal(pattern.test(allSkillText), false, message);
}
assert.equal(
  /videos? (uploads? )?(up to )?100 MiB/i.test(allSkillText),
  false,
  "Video uploads are 256 MiB on every platform; 100 MiB is no longer an upload ceiling",
);
assert.equal(
  /`xplanner_[a-z_]*tiktok[a-z_]*`|xplanner_get_[a-z_]*publishing_readiness|xplanner_app_/.test(allSkillText),
  false,
  "Review-host TikTok tools and app-only UI tools are not part of the public contract",
);

assert.equal(
  /xplanner-content-manager|xplanner login|xplanner ideas|xplanner posts/.test(
    `${skill}\n${openai}\n${readme}`,
  ),
  false,
  "The public skill must use the canonical name and must not reintroduce a standalone XPlanner CLI",
);

assert.equal(
  /`xplanner_(?:routine|analytics|facebook|instagram)[a-z_]*`/i.test(
    toolContract,
  ),
  false,
  "The public skill must not invent unsupported remote MCP tools",
);

console.log(
  `XPlanner public agent skill verification passed (${expectedTools.length} tools, MCP-first, no standalone CLI).`,
);
