import { networkInterfaces } from "node:os";
import express from "express";
import { createServer } from "node:http";
import { randomBytes, randomInt, randomUUID } from "node:crypto";
import { Server, type Socket } from "socket.io";
import { Game } from "./src/game.ts";
import { kingdom, sorted } from "./src/cards.ts";
import { assignPersonalities, playBots } from "./src/opponents.ts";
import type { Personality } from "./src/strategy.ts";

const app = express();
const http = createServer(app);
const io = new Server(http, {
  maxHttpBufferSize: 8192,
  cors: process.env.CLIENT_ORIGIN
    ? { origin: new URL(process.env.CLIENT_ORIGIN).origin }
    : undefined,
});
if (process.argv.includes("--dev")) {
  const vite = await import("vite");
  app.use(
    (
      await vite.createServer({
        server: { middlewareMode: true, hmr: { server: http } },
        appType: "spa",
      })
    ).middlewares,
  );
} else app.use(express.static("dist"));

type Seat = {
  id: string;
  name: string;
  avatar: number;
  token: string;
  bot: boolean;
  personality?: Personality;
  socket?: Socket;
};
type Room = {
  code: string;
  host: Seat;
  seats: Seat[];
  set: string[];
  game?: Game;
  continuation?: NodeJS.Immediate;
  idle?: number;
};
const localAddress = Object.entries(networkInterfaces())
  .filter(([n]) => !n.startsWith("docker"))
  .flatMap(([, a]) => a ?? [])
  .find(
    (a) =>
      a.family === "IPv4" &&
      !a.internal &&
      /^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.)/.test(a.address),
  )?.address;
const rooms = new Map<string, Room>();
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function code() {
  let value: string;
  do {
    value = Array.from(
      { length: 5 },
      () => alphabet[randomInt(alphabet.length)],
    ).join("");
  } while (rooms.has(value));
  return value;
}
function addBot(r: Room) {
  const index = [0, 1, 2].find(
    (i) => !r.seats.some((s) => s.bot && s.avatar === -1 - i),
  )!;
  r.seats.push({
    id: randomUUID(),
    name: ["Aldric", "Rowan", "Elara"][index],
    avatar: -1 - index,
    bot: true,
    token: "",
  });
}
function expireConnection(seat: Seat) {
  const previous = seat.socket;
  // disconnect() runs the disconnect handler synchronously. Let the caller
  // publish the completed seat change without an interim host election.
  seat.socket = undefined;
  previous?.emit("expired");
  previous?.disconnect();
}
function publish(r: Room) {
  const g = r.game;
  if (!r.seats.some((s) => s.socket)) {
    r.idle ??= Date.now();
    clearImmediate(r.continuation);
    r.continuation = undefined;
    if (r.seats.every((s) => s.bot)) rooms.delete(r.code);
    return;
  }
  r.idle = undefined;
  if (!r.seats.includes(r.host) || !r.host.socket)
    r.host = r.seats.find((s) => s.socket)!;
  assignPersonalities(r.seats, r.set);
  if (g && !r.continuation && playBots(g, r.seats)) {
    r.continuation = setImmediate(() => {
      r.continuation = undefined;
      publish(r);
    });
  }
  const players = r.seats.map((s) => ({
    id: s.id,
    name: s.name,
    avatar: s.avatar,
    bot: s.bot,
    personality: s.personality,
    online: !!s.socket,
    host: s === r.host,
  }));
  r.seats.forEach((s, i) =>
    s.socket?.emit("room", {
      lan: ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(
        s.socket.handshake.address,
      )
        ? localAddress
        : undefined,
      code: r.code,
      me: i,
      players,
      set: r.set,
      game: g?.view(i),
    }),
  );
}
setInterval(() => {
  for (const r of rooms.values())
    if (r.idle && Date.now() - r.idle > 2 * 3600000) rooms.delete(r.code);
}, 60000).unref();
function validSet(x: unknown): x is string[] {
  return (
    Array.isArray(x) &&
    x.length === 10 &&
    new Set(x).size === 10 &&
    x.every((c) => kingdom.includes(c))
  );
}
io.on("connection", (socket) => {
  let room: Room | undefined, seat: Seat | undefined;
  const error = (msg: string) => socket.emit("problem", msg);
  let attempts: number[] = [];
  socket.on("enter", (data) => {
    if (room || !data) return;
    // Allow quick corrections while limiting each connection to four tries per second.
    const now = Date.now();
    attempts = attempts.filter((at) => now - at < 1000);
    if (attempts.length >= 4)
      return error("Please wait a second and try again.");
    attempts.push(now);
    let r = rooms.get(data.code);
    let s: Seat | undefined;
    if (data.resume) {
      s = r?.seats.find((s) => !s.bot && s.token === data.resume);
      if (!s || !r) {
        socket.emit("expired");
        return;
      }
      expireConnection(s);
    } else {
      if (typeof data.name !== "string" || !data.name.trim())
        return error("Choose a player name.");
      s = {
        id: randomUUID(),
        token: randomBytes(24).toString("hex"),
        name: data.name.trim().slice(0, 18),
        bot: false,
        avatar:
          Number.isInteger(data.avatar) && data.avatar >= 0 && data.avatar < 64
            ? data.avatar
            : 7,
      };
      if (data.create) {
        if (!validSet(data.set))
          return error("Pick ten different Kingdom cards.");
        if (rooms.size >= 1000)
          return error("The server is full. Try again later.");
        r = { code: code(), seats: [s], host: s, set: sorted(data.set) };
        rooms.set(r.code, r);
        if ([1, 2, 3].includes(data.bots)) {
          for (let i = 0; i < data.bots; i++) addBot(r);
          r.game = new Game(
            r.seats.map((s) => s.name),
            r.set,
          );
        }
      } else {
        if (!r) return error("Room not found. Check the code.");
        if (r.game) return error("That game has already started.");
        if (r.seats.length >= 4) return error("This room is full.");
        const original = s.name;
        let number = 2;
        while (r.seats.some((other) => other.name === s!.name))
          s.name = original + " " + number++;
        r.seats.push(s);
      }
    }
    room = r;
    seat = s;
    s.socket = socket;
    socket.emit("session", { code: r.code, resume: s.token });
    publish(r);
  });
  socket.on("command", (cmd, value, revision) => {
    const r = room,
      s = seat;
    if (!s || !r || s.socket !== socket) return;
    if (cmd === "leave") {
      if (r.game) {
        s.bot = true;
        s.socket = undefined;
        s.token = "";
      } else r.seats.splice(r.seats.indexOf(s), 1);
      seat = room = undefined;
      socket.emit("left");
    } else if (cmd === "move") {
      if (!r.game?.move(r.seats.indexOf(s), revision, value)) return;
    } else if (s === r.host) {
      if (cmd === "lobby" && r.game?.winners.length) {
        r.game = undefined;
        for (const seat of r.seats) delete seat.personality;
      } else if (cmd === "remove") {
        // Lobby positions can change between rendering and receiving the click.
        if (typeof value !== "string")
          return error(
            "Reload to update your player list before removing a seat.",
          );
        const q = r.seats.find((player) => player.id === value);
        if (!q || q === s) return;
        if (r.game) {
          if (q.socket || q.bot) return;
          q.bot = true;
          q.token = "";
        } else {
          expireConnection(q);
          r.seats.splice(r.seats.indexOf(q), 1);
        }
      } else if (!r.game) {
        if (cmd === "bot" && r.seats.length < 4) addBot(r);
        if (cmd === "set" && validSet(value)) {
          r.set = sorted(value);
          for (const seat of r.seats) delete seat.personality;
        }
        if (
          cmd === "start" &&
          r.seats.length >= 2 &&
          r.seats.every((q) => q.socket || q.bot)
        )
          r.game = new Game(
            r.seats.map((q) => q.name),
            r.set,
          );
      }
    } else return;
    publish(r);
  });
  socket.on("disconnect", () => {
    if (room && seat?.socket === socket) {
      seat.socket = undefined;
      publish(room);
    }
  });
});
const port = Number(process.env.PORT ?? 4317);
http.listen(port, process.env.HOST ?? "0.0.0.0", () => {
  const address = http.address();
  if (address && typeof address !== "string")
    console.log("Highrealm listening on port " + address.port);
});
