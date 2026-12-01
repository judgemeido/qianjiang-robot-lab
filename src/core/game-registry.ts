import type { GameId, GameModule } from './game-interface';
import { qiantangParkourGame } from '../games/01-qiantang-parkour';
import { wulinKungfuGame } from '../games/02-wulin-kungfu';
import { huanglongSoccerGame } from '../games/03-huanglong-soccer';
import { hubinGuidedogGame } from '../games/04-hubin-guidedog';
import { qiantangBatteryGame } from '../games/05-qiantang-battery';
import { feilaiClimbGame } from '../games/06-feilai-climb';
import { yunhePingpongGame } from '../games/07-yunhe-pingpong';
import { xianghuGaitGame } from '../games/08-xianghu-gait';

export const GAME_MODULES: GameModule[] = [
  qiantangParkourGame,
  wulinKungfuGame,
  huanglongSoccerGame,
  hubinGuidedogGame,
  qiantangBatteryGame,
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
