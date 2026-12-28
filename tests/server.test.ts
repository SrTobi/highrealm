import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { after, before, test, type TestContext } from "node:test";
import { io, type Socket } from "socket.io-client";
import { presets } from "../src/cards.ts";
import type { Room } from "../src/local.ts";

const server = spawn(process.execPath, ["server.ts"], {
  env: { ...process.env, HOST: "127.0.0.1", PORT: "0" },
  stdio: ["ignore", "pipe", "inherit"],
});
after(() => {
  server.kill();
});
let url: string;
before(async () => {
  const [output] = await once(server.stdout, "data", {
    signal: AbortSignal.timeout(5000),
  });
  const port = String(output).match(/listening on port (\d+)/)?.[1];
  assert.ok(port);
  url = "http://127.0.0.1:" + port;
});

function client(t: TestContext) {
  const socket = io(url, { transports: ["websocket"], reconnection: false });
  t.after(() => {
    socket.disconnect();
  });
  return socket;
}

function next<T>(socket: Socket, event: string) {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(Error("Missing event: " + event)),
      2500,
    );
    socket.once(event, (data) => {
      clearTimeout(timer);
      resolve(data);
    });
  });
}

const create = { name: "Ada", create: true, set: presets["First Settlement"] };

test("resuming a connected seat preserves the host and expires the old connection", async (t) => {
  const host = client(t),
    guest = client(t),
    replacement = client(t);
  const session = next<{ code: string; resume: string }>(host, "session");
  host.emit("enter", create);
  const seat = await session;
  guest.emit("enter", { code: seat.code, name: "Ben" });
  await next(guest, "room");
  const expired = next(host, "expired");
  const update = next<Room>(guest, "room");
  replacement.emit("enter", seat);
  const room = await next<Room>(replacement, "room");
  await expired;
  assert.equal(room.me, 0);
  assert.ok(room.players[0].host);
  assert.deepEqual((await update).players, room.players);
});

test("removing a guest publishes the updated seats without an interim offline player", async (t) => {
  const host = client(t),
    guest = client(t);
  host.emit("enter", create);
  const { code } = await next<Room>(host, "room");
  guest.emit("enter", { code, name: "Ben" });
  const lobby = await next<Room>(host, "room");
  const expired = next(guest, "expired");
  host.emit("command", "remove", lobby.players[1].id);
  const room = await next<Room>(host, "room");
  await expired;
  assert.deepEqual(
    room.players.map((p) => p.name),
    ["Ada"],
  );
});

test("repeating a removal cannot evict the next player in the lobby", async (t) => {
  const host = client(t);
  host.emit("enter", create);
  await next(host, "room");
  host.emit("command", "bot");
  await next(host, "room");
  host.emit("command", "bot");
  const lobby = await next<Room>(host, "room");
  const target = lobby.players[1].id;
  host.emit("command", "remove", target);
  await next(host, "room");
  host.emit("command", "remove", target);
  host.emit("command", "start");
  const room = await next<Room>(host, "room");
  assert.deepEqual(room.players, [lobby.players[0], lobby.players[2]]);
  assert.ok(room.game);
});

test("a corrected room code works immediately after a failed join", async (t) => {
  const host = client(t),
    guest = client(t);
  host.emit("enter", create);
  const { code } = await next<Room>(host, "room");
  const problem = next<string>(guest, "problem");
  const joined = next<Room>(guest, "room");
  guest.emit("enter", { code: "00000", name: "Ben" });
  guest.emit("enter", { code, name: "Ben" });
  assert.match(await problem, /Room not found/);
  assert.equal((await joined).me, 1);
});

test("repeated failed joins get explicit retry feedback", async (t) => {
  const guest = client(t);
  const messages: string[] = [];
  guest.on("problem", (message) => messages.push(message));
  for (let i = 0; i < 5; i++)
    guest.emit("enter", { code: "00000", name: "Ben" });
  while (messages.length < 5) await next(guest, "problem");
  assert.match(messages[4], /wait a second/);
});

test("a real disconnect still hands host controls to the remaining guest", async (t) => {
  const host = client(t),
    guest = client(t);
  host.emit("enter", create);
  const { code } = await next<Room>(host, "room");
  guest.emit("enter", { code, name: "Ben" });
  await next(guest, "room");
  host.disconnect();
  const room = await next<Room>(guest, "room");
  assert.equal(room.players[0].online, false);
  assert.ok(room.players[1].host);
});

test("the first room update after a buy includes all three bots and the next human prompt", async (t) => {
  const host = client(t);
  host.emit("enter", { ...create, bots: 3 });
  const initial = await next<Room>(host, "room");
  const first = initial.game!;
  const opponents = initial.players.slice(1).map((p) => p.personality);
  assert.ok(opponents.every(Boolean));
  assert.equal(new Set(opponents).size, 3);
  assert.equal(first.prompt?.seat, 0);
  host.emit("command", "move", "Estate", first.revision);
  const updated = await next<Room>(host, "room");
  const nextTurn = updated.game!;
  assert.deepEqual(
    updated.players.slice(1).map((p) => p.personality),
    opponents,
  );
  assert.equal(nextTurn.prompt?.seat, 0);
  assert.deepEqual(
    nextTurn.recaps.slice(0, 3).map((t) => t.seat),
    [3, 2, 1],
  );
  assert.equal(nextTurn.recaps.length, first.recaps.length + 3);
});
