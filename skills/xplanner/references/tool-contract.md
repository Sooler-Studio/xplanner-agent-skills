# XPlanner MCP Tool Contract

Verified against the 36-tool remote MCP surface on 29 November 2026.

## Connection

- Server name: `xplanner`
- Remote endpoint: `https://mcp.xplanner.co/mcp`
- Transport: Streamable HTTP
- Authentication: OAuth 2.1 with granular action scopes (broad `*:write` aliases are not accepted)
- Production publish targets: X, LinkedIn, Threads, Facebook Pages, professional Instagram accounts, and YouTube Shorts — each only when `xplanner_get_platform_capabilities` reports it as enabled for the authenticated identity and account

OAuth grants account identity and action scopes. Workspace, Social Set, and Social Account identifiers are supplied in tool calls; OAuth does not create a resource-level allowlist.

Resource model: `workspaceId` owns content and isolates tenants, `socialSetId` is the planning/content context, and `socialAccountId` is only a publishing target inside `publishTargets`. Social Accounts never own ideas, folders, posts, or media.

## Context and Capability Tools

| Tool                                 | Scope                                             | Use                                                                                                                                                        |
| ------------------------------------ | ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `xplanner_list_workspaces`           | `workspaces:read`                                 | Discover Workspaces available to the connected account.                                                                                                    |
| `xplanner_list_social_sets`          | `social-sets:read`                                | Discover Social Sets and their connected platform accounts (including YouTube channel IDs). Filter by `workspaceId` when known.                            |
| `xplanner_get_posting_schedule`      | `social-sets:read` (+ `posts:read` for `postIds`) | Read a Social Set's posting schedule: `timezone`, weekly slots, weekly goal, rhythm, the user's `accountTimezone`, and free/occupied `upcomingSlots[]`.     |
| `xplanner_get_platform_capabilities` | `accounts:read`                                   | Read live per-identity publication kinds, options, and text/media limits before constructing platform targets or choosing media.                          |
| `xplanner_list_accounts`             | `accounts:read`                                   | List connected accounts (no pagination). Prefer `xplanner_list_social_sets` when the Social Set context matters.                                          |
| `xplanner_get_usage`                 | `usage:read`                                      | Read plan limits and usage (monthly/scheduled posts, ideas, folders, notes, Social Sets, media storage) when the user asks about XPlanner usage or limits. |
| `xplanner_open_app`                  | signed-in, no data scope                          | Return a link to an XPlanner screen (home, calendar, posts, ideas, folders, media). Reads and changes no user data.                                       |

Connection health: XPlanner refreshes provider tokens automatically. Judge an account only by `connectionStatus` and `reauthorizationRequired`; suggest reconnecting only when `reauthorizationRequired=true`, and do not warn about token expiry.

## Idea and Folder Tools

| Tool                            | Scope                            |
| ------------------------------- | -------------------------------- |
| `xplanner_list_ideas`           | `ideas:read`                     |
| `xplanner_get_idea`             | `ideas:read`                     |
| `xplanner_create_idea`          | `ideas:create`                   |
| `xplanner_update_idea`          | `ideas:update`                   |
| `xplanner_archive_idea`         | `ideas:update`                   |
| `xplanner_unarchive_idea`       | `ideas:update`                   |
| `xplanner_convert_idea_to_post` | `ideas:convert` + `posts:create` |
| `xplanner_delete_idea`          | `ideas:delete`                   |
| `xplanner_list_folders`         | `folders:read`                   |
| `xplanner_get_folder`           | `folders:read`                   |
| `xplanner_create_folder`        | `folders:create`                 |
| `xplanner_update_folder`        | `folders:update`                 |
| `xplanner_delete_folder`        | `folders:delete`                 |

Important boundaries:

- Ideas and folders are created with `workspaceId` + `socialSetId`. There is no legacy account identifier on these tools.
- `xplanner_list_ideas` filters by `workspaceId`, `socialSetId`, `folderId`, `completion` (`all`, `completed`, `incomplete`), `query`, and `isPinned`, with cursor pagination. It has no “unpublished ideas” filter; use `xplanner_list_posts` with `sourceIdeaId` to see which posts came from an idea.
- Archiving moves an idea out of the active list without deleting it. Prefer `xplanner_archive_idea` when the user wants to tidy up rather than permanently delete.
- `xplanner_convert_idea_to_post` preserves the source relationship and creates a draft that targets only the Social Set's primary active account (not YouTube); add or change targets afterwards with `xplanner_update_post`. It can select up to 10 of the idea's media assets. Every call creates a new post, so never repeat a successful conversion.
- Folder tools work only with regular folders. Smart Folders exist only in the XPlanner app; do not imitate them with a regular folder or saved search — tell the user.
- Idea and folder deletion is permanent and requires an explicit user request for the exact target.

## Post Tools

| Tool                              | Scope                                                                                                                                                   |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `xplanner_list_posts`             | `posts:read`                                                                                                                                            |
| `xplanner_get_post`               | `posts:read`                                                                                                                                            |
| `xplanner_create_post`            | `posts:create`; additionally `posts:schedule` for `mode: "scheduled"` or `scheduledAt`, and `posts:schedule` + `posts:publish` for `mode: "publish_now"` |
| `xplanner_update_post`            | `posts:update`; additionally `posts:schedule` when changing `scheduledAt` or setting a scheduled status                                                |
| `xplanner_set_post_target_winner` | `posts:update`                                                                                                                                          |
| `xplanner_cancel_post`            | `posts:schedule`                                                                                                                                        |
| `xplanner_publish_post`           | `posts:publish`                                                                                                                                         |
| `xplanner_reconcile_post_target`  | `posts:publish`                                                                                                                                         |
| `xplanner_delete_post`            | `posts:delete`                                                                                                                                          |

### Platform-native post model

- Post mutations use `workspaceId`, `socialSetId`, and `publishTargets`.
- Each target includes `socialAccountId`, `platform` (`x`, `linkedin`, `threads`, `facebook`, `instagram`, or `youtube`), and a `publicationKind` from discovery (`feed`, `carousel`, `reel`, `story`, or `short`, per platform). It may carry `textOverride`, `mediaRefs`, `mediaMetadata`, and the closed `providerOptions` defined by the tool schema.
- There is no fixed total target count: target each distinct active, platform-compatible account of the Social Set at most once. Omitting `publishTargets` targets only the Social Set's primary account, not every account — list every intended account explicitly.
- `xplanner_update_post.publishTargets` is a full replacement list. Published targets of a partially published post are read-only; keep them unchanged or the update returns `409 post_published_target_read_only`.
- Pass the last read `collaborationRevision` as `expectedRevision` on updates; a stale write returns `409 post_revision_conflict` without changing content.
- `text` is the common fallback. Use `textOverride` for genuinely platform-native copy. YouTube Shorts take their title, description, privacy, and creator declarations from `providerOptions.youtube`; never infer privacy or declarations.
- `scheduledAt` must be an ISO 8601 datetime with `Z` or a UTC offset; zoneless times are rejected. Interpret user times with `accountTimezone` unless they clearly mean the Social Set `timezone`, and say which zone you used. For a Social Set slot, use `upcomingSlots[].startsAt` exactly.
- Drafts are not validated against platform text/media limits; publishability is checked when scheduling or publishing.
- Scheduled posts respect per-account publishing caps in a rolling 24 hours, set at about 90% of each platform's documented limit: Instagram 90, Threads 225 and X 90 posts per account, Facebook 50 per Page, LinkedIn 135 per member (Pages they manage included), YouTube 5 uploads per channel and 90 per day across XPlanner. A post over a cap stays `scheduled` and waits up to 6 hours past its time; beyond that only that target fails with `<PLATFORM>_PUBLISH_LIMIT_REACHED` while the others publish. When bulk-scheduling for one account, spread posts across days instead of exceeding the caps.
- `xplanner_list_posts` filters by `workspaceId`, `socialSetId`, `status` (`draft_unscheduled`, `draft_scheduled`, `scheduled`, `processing`, `pushed`, `failed`, `canceled`), and `sourceIdeaId`, and returns pagination cursors.
- Mutations accept an optional `idempotencyKey`. Reuse the same key when retrying an uncertain create or update; without it every create call makes a new post.

Default to `mode: "draft"`. Even though `mode: "publish_now"` exists, the skill uses draft → verify → `xplanner_publish_post` for explicit immediate-publish requests so target and content remain observable before the side effect.

`xplanner_publish_post` publishes every pending target of the post. A `409` means approval or state changed — re-read the post. If the result is `processing=true`, never call publish again; poll `xplanner_get_post` and read each target's `deliveryStatus`.

`xplanner_reconcile_post_target` records the outcome of an uncertain publish result only after the user personally checked the provider and explicitly confirmed it (`confirmation: "I_CHECKED_PROVIDER"`, `decision: "published"` with the provider post ID and permalink, or `"not_published"`). A timeout, empty search, or model guess is never evidence. It does not publish or retry.

`xplanner_set_post_target_winner` classifies one published `publishTarget` as a winner or clears that classification. Pass the post ID and exact publish-target ID. Do not use it for draft or scheduled targets, do not infer a winner without an explicit user request, and do not describe it as changing the post's draft/scheduled/published lifecycle status.

## Media Tools

| Tool                               | Scope          | Use                                                                                                                                                |
| ---------------------------------- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `xplanner_list_media_assets`       | `media:read`   | List images, GIFs, videos, and private PDFs. Pass `socialSetId` to see a Social Set's media; without it only workspace-general media returns.       |
| `xplanner_get_media_download_url`  | `media:read`   | Get a 60-second download URL when the user wants the file. Never put it in post text, notes, or logs; posts use `mediaRefs`.                      |
| `xplanner_import_media_from_url`   | `media:write`  | Import one image, video or PDF from a public HTTPS file URL (for example another AI tool's output) or a user-attached chat file. No byte upload needed. A PDF (up to 20 MiB, 100 pages, not encrypted) becomes a private `post-documents` asset for a LinkedIn document post. |
| `xplanner_import_instagram_media`  | `media:write`  | Import the full file behind a public Instagram post from a Meta CDN HTTPS URL. Never send Instagram cookies or tokens.                            |
| `xplanner_create_media_upload_url` | `media:write`  | Create a signed upload URL (valid about 2 hours) for clients that can send HTTP requests.                                                         |
| `xplanner_register_media_asset`    | `media:write`  | Register an object after its upload succeeded, making it usable in posts.                                                                         |
| `xplanner_delete_media_asset`      | `media:delete` | Delete unused media only; linked content or retained revisions return `409 media_in_use`.                                                         |

Media path: upload → register → attach.

1. Get the file into XPlanner: reuse an existing asset, import it (`xplanner_import_media_from_url` or `xplanner_import_instagram_media`), or create an upload URL (send `mimeType` and, when known, `sizeBytes`; a file over the limit is rejected before a URL is issued), `PUT` the original bytes to `signedUrl` with exactly the returned `uploadHeaders`, then register the asset. Do not register a file before the upload succeeds. The server measures size, type, and dimensions from the real file.
2. Attach the returned `ref` values in `publishTargets[].mediaRefs` (and the post-level `mediaRefs` pool). Never paste media URLs into post text.
3. Re-read the post to verify the attachment.

Chat assistants that cannot send file bytes should use `xplanner_import_media_from_url` rather than the signed upload URL. The upload URL is on XPlanner's own host `upload.xplanner.co` (`uploadHost` in the response). If the `PUT` to `signedUrl` is blocked (network error, connection refused, or a 403 from a sandboxed code environment), do not stop with an error. Follow the response's `networkHelp`: ask the user to allow the `uploadHost` (`upload.xplanner.co`) in their AI client's current network or domain settings, then retry the same upload. Do not recite a fixed menu path: Claude, ChatGPT/Codex, Grok and other clients change their settings often; point to the client's current help if unsure. If they cannot allow it, import the file from a public HTTPS URL with `xplanner_import_media_from_url`. A register call for an object that never arrived returns `MEDIA_OBJECT_MISSING`. PDFs (LinkedIn documents, feature-gated) use the `post-documents` bucket with `application/pdf`.

## Platform Media Limits

Always read the live numbers from `xplanner_get_platform_capabilities`; availability and limits are identity-specific and some kinds require extra feature access. The values below were verified on 29 November 2026.

Upload ceilings per file: images 30 MiB, GIFs 15 MiB, videos 256 MiB, PDF documents 20 MiB. These are XPlanner's upload limits, not the platforms' limits — never tell the user a platform accepts 30 MiB images or 256 MiB videos. Platform limits are lower (for example X images 5 MB, Instagram and Threads 8 MB). Import tools enforce the server's canonical limits.

| Platform / kind    | Items per post | Images | Videos | Images + videos mixed | Video length | Platform image size |
| ------------------ | -------------- | ------ | ------ | --------------------- | ------------ | ------------------- |
| X feed             | 0–20           | 20     | 20     | yes, incl. GIFs       | 0.5–140 s    | 5 MB                |
| LinkedIn feed      | 0–20           | 20     | 1      | no                    | 3–1800 s     | 5 MB                |
| LinkedIn carousel  | 2–20           | 20     | 0      | no                    | —            | 5 MB                |
| Threads feed       | 0–20           | 20     | 20     | yes                   | up to 300 s  | 8 MB                |
| Threads carousel   | 2–20           | 20     | 20     | yes                   | up to 300 s  | 8 MB                |
| Facebook Page feed | 0–20           | 20     | 1      | no                    | 3–600 s      | 10 MB               |
| Facebook carousel  | 2–20           | 20     | 0      | no                    | —            | 10 MB               |
| Facebook Reel      | 1              | 0      | 1      | no                    | 3–90 s       | —                   |
| Instagram feed     | 1              | 1      | 0      | no                    | —            | 8 MB                |
| Instagram carousel | 2–20           | 20     | 20     | yes                   | 3–60 s       | 8 MB                |
| Instagram Reel     | 1              | 0      | 1      | no                    | 3–900 s      | —                   |
| YouTube Short      | 1              | 0      | 1      | no                    | 1–180 s      | —                   |

- X accepts up to 20 media items per post in any image/GIF/video mix; each part of an X thread can carry up to 20 mixed items too. X video needs the account's X video publishing access.
- Multi-photo Facebook posts (2–20 photos) need the account's Facebook multi-photo publishing access. Facebook video stays one per post and cannot be mixed with photos.
- Threads carousels take 2–20 mixed images/videos, and each Threads series reply can carry its own media.
- Stories (Instagram Business and Facebook Pages, feature-gated) take exactly one media item.
- Image sources: JPEG, PNG, and WebP.
- Automatic per-platform copies: when a file exceeds a selected platform's limit or uses a format the provider does not accept (for example WebP/PNG for Instagram, or images above 8 MB for Instagram and Threads), XPlanner creates a per-platform copy automatically. The original asset is never modified.
- Fit media to each target platform before uploading when you can process files (code execution with ffmpeg or image tools): read `maxImageBytes`, `maxVideoBytes`, formats and durations from `xplanner_get_platform_capabilities`, then encode just under that limit while keeping quality and resolution as high as the limit allows. When targets have different limits, upload one file per platform and attach each through that target's `publishTargets[].mediaRefs` instead of shrinking a single file to the lowest limit. If you cannot process files, upload the original within the upload ceilings; XPlanner then prepares platform copies as a last resort, which takes longer. If a target still rejects media, report the server's validation message.

## Unsupported or Separate Surfaces

- TikTok publishing is not available on the production remote MCP. Do not build TikTok targets unless `xplanner_get_platform_capabilities` lists TikTok for the account.
- Smart Folders are app-only; Public API/MCP support is not released.
- There is no independent Notes, Library, Routines, analytics, social listening, comments, direct messages, or web-research tool family on this remote MCP surface.
- There is no native XPlanner AI writer in this contract. The connected AI client generates copy and XPlanner tools persist or operate on it.
- The posting schedule is read-only through MCP; changing slots or rhythm happens in the app's Planlama tab.
- There is no atomic Content Run tool. Batch outcomes are coordinated through multiple calls and may partially succeed.
