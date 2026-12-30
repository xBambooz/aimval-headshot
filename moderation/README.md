# Moderator command SDK reference

The `aimval:core@0.1.0` WIT guest API does not grant moderation authority. Built-in moderator commands use the ordinary authenticated AimVal match or global chat path. To execute them, sign in as an authorized staff account on an active registered host and use game chat. The lobby verifies the actual account, room/session, server scope, and staff role; the native host confirms supported match actions. No guest, custom command, local debug console, or unsigned metadata can authorize those actions.

`!help` or `!commands` is the definitive permission-aware list for your current match. Actions can fail when a host is outdated, a map is missing, the phase changes, or the target leaves. Replies/errors remain server authoritative; a formatted command is not a completed action. Legacy hosts without a reported capability mask should be updated.

## Commands

| Command | Behavior |
| --- | --- |
| `!help`, `!commands` | List actions currently offered for the verified match. |
| `!maps` | List available map choices. |
| `!map <map>` | Request a map change where supported. |
| `!restart`, `!rr` | Request round restart where supported. |
| `!nextmap`, `!skip` | Request next scene/map where supported. |
| `!swap` | Request duel side swap where supported. |
| `!mode` | Report the verified match mode. |
| `!players` | List current players and session IDs. |
| `!status` | Report verified server/room information; unavailable fields are not guessed. |
| `!rotation` | Report current map, timer and queued candidate on Arena/duel pools/Deathmatch when actually known. A queued candidate is not a guaranteed next map. |
| `!tp <player> <target>` | Request staff-only safe placement near a live target in a supported Practice room; `me` may name either side. |
| `!kick <player> [reason]` | Request a kick in the current match, subject to target rank protections. |
| `!warn <player> <message>` | Queue a private warning for the verified target. |
| `!mute <player> [10m] [reason]` | Apply a command-issued account mute on this server, default 10 minutes; 1 minute to 24 hours. Suffixes `s`, `m`, and `h` are accepted. |
| `!unmute <player>` | Remove only an eligible active command-issued mute on this server; other sanctions remain intact. |

Use `#session` as displayed by `!players`, or quote a unique player name containing spaces. Ambiguous names, stale sessions, self-targeting/protected targets, and insufficient staff scope are rejected. A mute requires a verified signed account rather than an IP-wide punishment. It affects the current server's chat and shared-global send while active in that server; it is not a global ban. Warnings and mute notices go privately to the target.

Teleport is limited to live, current-protocol noncompetitive Practice rooms with native safe placement; not ranked, Duel, Deathmatch, arena, PvP, mod, bot or spectator play. Use match chat. No arbitrary coordinates.

Noclip is not implemented by the authoritative host; do not use a custom plugin to imitate official moderator noclip.

## Optional SDK helpers (Node.js, no dependencies)

The language-neutral `moderator-commands.json` catalog contains command aliases, argument formats, mode constraints, and native capability bits. The dependency-free `moderator-commands.mjs` helper builds chat text and describes capability metadata only:

```js
import { formatModeratorCommand, describeModeratorCommands, isReservedModeratorChatAlias } from './moderator-commands.mjs';

formatModeratorCommand('warn', { player: 'Test Player', message: 'Please stop' });
// !warn "Test Player" Please stop
formatModeratorCommand('mute', { player: '#123', duration: '10m', reason: 'Disruptive chat' });
// !mute #123 10m Disruptive chat

describeModeratorCommands({ commandMask: 31, mode: 'practice', matchChat: true });
// Native capability-shaped subset; no permission inference or signature validation.
isReservedModeratorChatAlias('!map'); // true; migrate custom registration
isReservedModeratorChatAlias('!custom_map'); // false
```

Mask bits: map=1, next=2, restart=4, swap=8, tp=16 (supported Practice match chat only). Only use a mask from a trusted authenticated host report; the helper cannot verify the report. Missing, malformed, or unknown masks omit native capability-dependent commands rather than promising support. `maskKnown` indicates only a recognized numeric mask, never authenticated identity. The actual server's `!commands` response is authoritative for staff, mode, host and phase.

The formatter does not send commands, open a connection, access credentials, grant permission, or expose a privileged WIT function. Use the normal game chat UI and never share bearer tokens, lobby keys or host secrets with guest modules.

## Custom command registration

`commands.register` and `commands.permitted` in WIT operate on guest-owned mod commands and host-configured mod permissions. Authoritative built-in `!` aliases in the catalog are reserved on updated hosts: attempting to register one returns `fault.conflict` during loading. Rename those aliases (for example `!custom_map`) before updating the mod. This does not reserve unrelated prefixes, the mod console `av_*` namespace, or `/` aliases. Never present a custom command as granting official staff privileges.

Run the portable catalog/format tests with Node.js 24:

```sh
node --test moderator-commands.test.mjs
```
