import type { GameId, GameModule } from './game-interface';
import { qiantangParkourGame } from '../games/01-qiantang-parkour';
import { wulinKungfuGame } from '../games/02-wulin-kungfu';
import { longjingHandsGame } from '../games/03-longjing-hands';
import { liangzhuPuzzleGame } from '../games/04-liangzhu-puzzle';
import { lotusBeatGame } from '../games/05-lotus-beat';
import { feilaiClimbGame } from '../games/06-feilai-climb';
import { binjiangFactoryGame } from '../games/07-binjiang-factory';
import { xianghuGaitGame } from '../games/08-xianghu-gait';

export const GAME_MODULES: GameModule[] = [
  qiantangParkourGame,
  wulinKungfuGame,
  longjingHandsGame,
  liangzhuPuzzleGame,
  lotusBeatGame,
  feilaiClimbGame,
  binjiangFactoryGame,
  xianghuGaitGame,
];

export function getGameModule(id: GameId): GameModule {
  const found = GAME_MODULES.find((m) => m.meta.id === id);
  if (!found) {
    throw new Error(`Unknown game module: ${id}`);
  }
  return found;
}
