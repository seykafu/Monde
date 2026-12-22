import { SAVE_SCHEMA_VERSION, SaveGame } from '@monde/shared';
import type { Clock } from '../sim/clock';
import { serialize } from '../town/townEngine';
import type { TownState } from '../town/pillars';
export interface GameState {
  scuffles?: SaveGame['scuffles'];
  inventory?: SaveGame['inventory'];
  coins?: SaveGame['coins'];
  economy?: SaveGame['economy'];
  clock: Clock;
  town: TownState;
  player: SaveGame['player'];
  weather: SaveGame['weather'];
  story_flags: SaveGame['story_flags'];
  quiet: SaveGame['quiet'];
  /** The ClientEvent log (M-06; mind/events.ts): what's still to send, what the server refused, the flags revision. */
  client_events: SaveGame['client_events'];
  player_name: string;
  playtime: number;
  /** The Fellowship application and look (W-07); profile null before the form is signed. */
  fellow: SaveGame['fellow'];
  skills: SaveGame['skills'];
  /** G-13 friendship (scenes/friendship.ts); absent means nothing known yet. */
  puzzles?: SaveGame['puzzles'];
  riddles?: SaveGame['riddles'];
  friendship?: SaveGame['friendship'];
  /** G-03 Projects (projects/runtime.ts); absent means none begun. */
  projects?: SaveGame['projects'];
  morning?: SaveGame['morning'];
  finds?: SaveGame['finds'];
  /** G-11 the Spring finale (finale/state.ts); absent means the fair hasn't happened. */
  finale?: SaveGame['finale'];
  /** The Journal's Quests (quests/state.ts): the dreams the player knows; absent means none yet. */
  quests?: SaveGame['quests'];
}
export function collect(state: GameState, kind: SaveGame['kind'], label: string, savedAt = new Date().toISOString()): SaveGame {
  return SaveGame.parse({ schema_version: SAVE_SCHEMA_VERSION, saved_at: savedAt, kind, label,
    summary: { day: state.clock.day, weekday: state.clock.time.weekday, time: state.clock.minute,
      zone: state.player.zone, player_name: state.player_name, playtime: state.playtime },
    mind: { world_id: null, branch_id: null, snapshot_id: null }, clock: state.clock.time,
    town: serialize(state.town), player: state.player, weather: state.weather,
    story_flags: state.story_flags, quiet: state.quiet, client_events: state.client_events,
    fellow: state.fellow, inventory: state.inventory, coins: state.coins, economy: state.economy, skills: state.skills, friendship: state.friendship, riddles: state.riddles, puzzles: state.puzzles, projects: state.projects, scuffles: state.scuffles, morning: state.morning, finds: state.finds, finale: state.finale, quests: state.quests
  });
}
