# XPlanner Content Workflows

Read only the workflow that matches the user's requested outcome.

## Capture an Idea

1. Resolve the intended Workspace and Social Set with `xplanner_list_workspaces` and `xplanner_list_social_sets`.
2. If the user named a folder, locate it with `xplanner_list_folders`; create it only when requested or clearly necessary for the stated organization outcome.
3. Create the idea with `xplanner_create_idea` and the exact `workspaceId`, `socialSetId`, and folder context.
4. Read the created idea and report its title, folder, and saved state.

Do not create a post when the user asked only to capture an idea.

## Tidy Up Ideas

1. List the relevant ideas with filters (`folderId`, `completion`, `query`, `isPinned`) and paginate.
2. To move ideas out of the active list without losing them, use `xplanner_archive_idea`; restore with `xplanner_unarchive_idea`.
3. Use `xplanner_delete_idea` only when the user explicitly asked for permanent deletion of the exact ideas.

## Turn a Saved Idea into Platform Drafts

1. List Workspaces and the selected Workspace's Social Sets.
2. Retrieve the exact source idea in its Workspace/Social Set context.
3. Read live platform capabilities and choose only enabled platforms and publication kinds.
4. Convert the idea with `xplanner_convert_idea_to_post` once to preserve provenance (it targets only the primary account).
5. Update the returned post with the full `publishTargets` list — one target per requested account — and distinct `textOverride` values. Pass `expectedRevision` from the last read.
6. Keep it as a draft unless scheduling was requested.
7. Retrieve the post and report one post record plus the number of platform texts.

Example outcome: one source idea → one post record → three platform texts.

## Plan a Week Against the Posting Schedule

1. Resolve the Social Set and call `xplanner_get_posting_schedule` for the window (`from`, `days` 1–31).
2. If `configured=false`, base suggestions on general best times and suggest setting up the Planlama tab in the app.
3. Place proposed posts into `upcomingSlots[]` entries with `available=true`; cross-check `xplanner_list_posts` when needed.
4. When scheduling, use the chosen slot's `startsAt` exactly as `scheduledAt`.
5. Report the dates in the zone the user expects and say which timezone was used.

## Run a Multi-Brand Content Plan

There is no atomic batch tool.

1. Resolve each Workspace and Social Set independently.
2. Read each Social Set's posting schedule and scheduled posts, and derive open slots per brand.
3. Gather the relevant source ideas and existing posts per brand.
4. Present or internally establish a bounded plan: source count, post-record count, platforms, and dates.
5. Execute mutations sequentially with stable source/target mappings. Do not mix identifiers between brands.
6. After each mutation, verify the written resource before continuing when a duplicate would be costly.
7. Summarize succeeded, failed, and not-attempted items separately. Never report the run as atomic or rolled back.

## Create and Schedule a New Post

1. Resolve Workspace, Social Set, and Social Account targets.
2. Read platform capabilities.
3. Prepare common copy plus per-platform overrides, and list every intended account in `publishTargets`.
4. Create a draft first.
5. If scheduling was requested, update the verified draft with an ISO 8601 `scheduledAt` value carrying `Z` or a UTC offset and the appropriate scheduled status.
6. Retrieve the final post and report the localized date, timezone, targets, and state.

When the date is vague and a wrong day or timezone would matter, ask before mutating.

## Reschedule or Remove from the Calendar

1. Retrieve the exact post.
2. For rescheduling, update `scheduledAt` with an explicit offset (or `null` to unschedule) and verify the final state.
3. To remove a planned post from the calendar, use `xplanner_cancel_post` only when the user's request clearly covers that post.
4. Report whether the post remains a draft, is scheduled, or was canceled.

## Publish Now

1. Require an explicit current-turn instruction to publish the exact post now.
2. Retrieve the post and verify its Workspace, Social Set, platform targets, copy, and media.
3. If the user asked to create and publish new content, create it as a draft first; do not use `mode: "publish_now"` as the shortcut.
4. Use `xplanner_publish_post` once for the verified post; it publishes every pending target.
5. If the result is `processing=true`, do not publish again — poll `xplanner_get_post` and read each target's `deliveryStatus`. On `409`, re-read the post.
6. Report queued, processing, published, or failed state exactly. Do not blindly retry an uncertain result.

Scheduling is not authorization for immediate publishing.

## Resolve an Uncertain Publish Result

1. Re-read the post and show the user which target is uncertain.
2. Ask the user to check the provider themselves.
3. Only after their explicit confirmation, call `xplanner_reconcile_post_target` with the target, `expectedRevision`, the decision, and — for `published` — the provider post ID and permalink.
4. Never create a new post or republish to “fix” an uncertain result.

## Delete Content

1. Require an explicit request that identifies the exact idea, folder, post, or media asset.
2. Retrieve or list the resource to disambiguate the target.
3. Explain if deletion is permanent or could affect related content. Media still linked to content returns `409 media_in_use` and is not deleted.
4. Invoke the matching delete tool only for the resolved target.
5. Verify absence or the returned deletion state before reporting success.

Never turn “clean this up” into a broad permanent deletion without clarification.

## Attach Media

Media always follows upload → register → attach.

1. Resolve the Workspace and Social Set, and inspect existing assets with `xplanner_list_media_assets` (pass `socialSetId`; without it only workspace-general media returns).
2. Read platform capabilities for the selected targets: allowed item counts, image/video mixing, video length, and formats.
3. Bring a new file into XPlanner with the original bytes:
   - Public HTTPS file URL or a user-attached chat file: `xplanner_import_media_from_url`.
   - Public Instagram post: `xplanner_import_instagram_media` with the Meta CDN file URL.
   - Client that can send HTTP requests: `xplanner_create_media_upload_url` (with `mimeType` and `sizeBytes`), `PUT` the file to `signedUrl` with the returned `uploadHeaders`, then `xplanner_register_media_asset` only after the upload succeeds.
   - Upload blocked by the sandbox network: follow `networkHelp`; ask the user to allow `upload.xplanner.co` in their AI client's current network or domain settings (no fixed menu path; Claude, ChatGPT/Codex, Grok and others change them) and retry, or fall back to `xplanner_import_media_from_url`. Never stop with only the network error.
4. Attach the returned `ref` values to each target's `publishTargets[].mediaRefs` (full replacement list on update, with `expectedRevision`).
5. Verify the post after the media update.

Fit media to each target platform before uploading when you can process files (code execution with ffmpeg or image tools): read `maxImageBytes`, `maxVideoBytes`, formats and durations from `xplanner_get_platform_capabilities`, then encode just under that limit while keeping quality and resolution as high as the limit allows. When targets have different limits, upload one file per platform and attach each through that target's `publishTargets[].mediaRefs` instead of shrinking a single file to the lowest limit. If you cannot process files, upload the original within the upload ceilings; XPlanner then prepares platform copies as a last resort, which takes longer. If a target still rejects the media, report the server's message.

If the environment can neither import by URL nor upload the binary, stop after explaining the missing capability; do not claim the asset was registered.
