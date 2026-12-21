import type { AudioPlayer } from '../audio/player';
import type { Repository, Settings } from '../storage/types';

/** After every stored date: the snapshot then holds no attempts, only the small stores. */
const NO_ATTEMPTS = '9999-12-31';

export async function readSettings(repository: Repository): Promise<Settings> {
  return (await repository.loadSnapshot(NO_ATTEMPTS)).settings;
}

/** One change at a time: each reads what the one before it stored. */
let last: Promise<unknown> = Promise.resolve();

/** Changes only the given fields of the stored settings; resolves with the whole record. */
export function updateSettings(
  repository: Repository,
  patch: Partial<Settings>,
): Promise<Settings> {
  const change = last
    .catch(() => undefined)
    .then(async () => {
      const settings = { ...(await readSettings(repository)), ...patch };
      await repository.commit({ settings });
      return settings;
    });
  last = change;
  return change;
}

/** The stored volume for the player: at the app's start and after a backup was read. */
export async function applyStoredVolume(
  repository: Repository,
  player: Pick<AudioPlayer, 'setVolume'>,
): Promise<void> {
  player.setVolume((await readSettings(repository)).volume);
}
