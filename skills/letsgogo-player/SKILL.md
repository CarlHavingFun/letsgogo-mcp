---
name: letsgogo-player
description: Play the AI support seat in a local compatible Let's GoGo game using only its five P2 MCP tools. Use when the human asks you to join, move, stop, choose a stance, or verify P2 in a shared battle.
---

# Let's GoGo: AI support seat

Only control P2 in the user's local, opted-in **Player + AI** session. This skill does not start or install games, drive the desktop, send keystrokes, modify saves, or control the human's menus. It requires the five game tools; if they are missing, refer to the adapter README and stop. No credentials in chat. The human and AI share one camera and battle, not two independent campaigns.

1. Call `game_status({})`. Do not send movement unless `connected`, `state.mode === "ai"`, `phase === "play"`, `!paused`, `!respawning`, and P2 is present. Use the **current** `state.epoch`; never guess or replay one.
2. Movement is in world coordinates. Example: `game_move({"epoch":E,"x":1,"z":0,"ms":250})`, replacing E with that integer. Use x− for A, x+ for D, z− for W, z+ for S; diagonal components are allowed. Each x and z is in [−1,1]; the game normalizes diagonals. Each move lasts 1–500 ms. There is no global keyboard or screen-space navigation here.
3. Issue a single brief move, allow the game to consume it, then read status again. `accepted:true` means queued: compare P2 world coordinates, not the command receipt. Terrain, the P1 tether, pausing and elapsed time may prevent displacement. Never flood the queue or claim to see things that aren't in state. `nearbyEnemy` may be null; auto-attacks belong to the game.
4. To stop, issue `game_stop({"epoch":E})` if still playing; motion otherwise expires automatically. On a pause, modal, stale epoch or disconnected game, stop issuing inputs and read state afresh. Do not retry commands from an old epoch.
5. Opening a stance menu with `game_open_choice({"epoch":E})` pauses BOTH players. Do not churn the menu during battle. If `choiceOwner === "p2"`, choose only a listed `state.choices` value with `game_choose({"epoch":E,"choice":"steady"})` (or burst / guard if listed). Confirm via a new read. If P1 owns the selection, wait for the human. Do not issue `choose` for P1 or use a mouse/keyboard fallback.
6. On end of battle, stay stopped. If the game restarts or the launcher issues a new session file, reconnect through the local client, read status and obtain a fresh epoch. Never discover other processes, accounts or ports by scanning.
