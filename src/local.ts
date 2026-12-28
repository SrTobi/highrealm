import { Game, type GameView } from "./game.ts";
import { assignPersonalities, playBots } from "./opponents.ts";
import type { Personality } from "./strategy.ts";
import { sorted } from "./cards.ts";

export type Room = {
  lan?: string;
  code: string;
  me: number;
  set: string[];
  players: {
    id?: string;
    name: string;
    host: boolean;
    avatar: number;
    bot: boolean;
    personality?: Personality;
    online: boolean;
  }[];
  game?: GameView;
};

export type Entry =
  { create: true; bots: number; set: string[] } | { code: string };

// A Pages-only solo game uses the same engine, legal moves and AI as the server.
export class LocalTable {
  private match = 0;
  private continuation?: ReturnType<typeof setTimeout>;
  private game?: Game;
  private room?: Room;
  update?: (room?: Room) => void;

  start(name: string, avatar: number, entry: Entry) {
    if (!("create" in entry) || !entry.bots) return;
    const players = [
      name,
      ...["Aldric", "Rowan", "Elara"].slice(0, entry.bots),
    ].map((name, i) => ({
      name,
      avatar: i === 0 ? avatar : -i,
      host: i === 0,
      bot: i !== 0,
      online: i === 0,
    }));
    this.room = { code: "", me: 0, players, set: sorted(entry.set) };
    this.deal();
  }
  private deal() {
    if (!this.room) return;
    this.room.players = this.room.players.map((p) => ({
      ...p,
      personality: undefined,
    }));
    assignPersonalities(this.room.players, this.room.set);
    this.room.code = "SOLO-" + ++this.match;
    this.game = new Game(
      this.room.players.map((p) => p.name),
      this.room.set,
    );
    this.publish();
  }
  command(command: string, value?: unknown, revision?: number) {
    if (command === "leave") {
      clearTimeout(this.continuation);
      this.game = undefined;
      this.room = undefined;
      this.update?.();
    } else if (command === "lobby" && this.game?.winners.length) {
      this.deal();
    } else if (
      command === "move" &&
      typeof value === "string" &&
      revision !== undefined &&
      this.game?.move(0, revision, value)
    ) {
      this.publish();
    }
  }
  private publish() {
    const game = this.game,
      room = this.room;
    if (!game || !room) return;
    if (playBots(game, room.players)) {
      this.continuation = setTimeout(() => {
        if (game === this.game) this.publish();
      });
    }
    // Keep renders independent of mutations from the next move.
    this.update?.({ ...room, game: structuredClone(game.view(0)) });
  }
}
