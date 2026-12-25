import { applyState } from '../gitconfig.js';
import { switchGhAccount } from '../github.js';
import { findGitDir, linkFor, warnAboutOverrides } from '../inspect.js';
import { loadState, requireProfile } from '../store.js';

export function use(ctx, [nameArg]) {
  const state = loadState(ctx);
  const name = requireProfile(state, nameArg);
  state.active = name;
  applyState(ctx, state);
  const { gitName, email, username } = state.profiles[name];
  ctx.out(`Now using "${name}" as the global default: ${gitName} <${email}>`);
  ctx.out(`Note: ${switchGhAccount(ctx, username)}`);

  const gitDir = findGitDir(ctx);
  const link = gitDir && linkFor(state, gitDir);
  if (link && link.profile !== name) {
    ctx.out(`Note: this repo is inside ${link.folder}, which is linked to "${link.profile}", so it keeps using that profile.`);
  }
  warnAboutOverrides(ctx);
}
