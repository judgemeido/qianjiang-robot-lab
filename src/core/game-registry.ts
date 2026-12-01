import type { GameId, GameModule } from './game-interface';
import { qiantangParkourGame } from '../games/01-qiantang-parkour';
import { wulinKungfuGame } from '../games/02-wulin-kungfu';
import { huanglongSoccerGame } from '../games/03-huanglong-soccer';
import { yunqiArenaGame } from '../games/04-yunqi-arena';
import { lotusBeatGame } from '../games/05-lotus-beat';
import { feilaiClimbGame } from '../games/06-feilai-climb';
import { yunhePingpongGame } from '../games/07-yunhe-pingpong';
import { xianghuGaitGame } from '../games/08-xianghu-gait';

export const GAME_MODULES: GameModule[] = [
  qiantangParkourGame,
  wulinKungfuGame,
  huanglongSoccerGame,
  yunqiArenaGame,
  lotusBeatGame,
  feilaiClimbGame,
  yunhePingpongGame,
  xianghuGaitGame,
];

export function getGameModule(id: GameId): GameModule {
  const found = GAME_MODULES.find((m) => m.meta.id === id);
  if (!found) {
    throw new Error(`Unknown game module: ${id}`);
  }
  return found;
}
