import fs from 'node:fs';
import { applyState } from '../gitconfig.js';
import { loadState, requireProfile } from '../store.js';

export async function remove(ctx, [nameArg], flags) {
  const state = loadState(ctx);
  const name = requireProfile(state, nameArg);
  const wasActive = state.active === name;
  const links = state.links.filter((link) => link.profile === name);
  if (!flags.yes) {
    ctx.out(`This removes profile "${name}"${wasActive ? ', which is active,' : ''} and ${links.length} linked folder(s).`);
    for (const link of links) ctx.out(`  ${link.folder}`);
    if (!(await ctx.prompt.confirm('Remove it?'))) {
      ctx.out('Nothing changed.');
      return;
    }
  }
  const { key } = state.profiles[name];
  delete state.profiles[name];
  state.links = state.links.filter((link) => link.profile !== name);
  if (wasActive) state.active = null;
  applyState(ctx, state);
  fs.rmSync(ctx.paths.profileConfig(name), { force: true });
  ctx.out(`Removed profile "${name}". Its SSH key was kept: ${key}`);
  if (wasActive) ctx.out('No profile is active now. Choose one with: ghvm use <name>');
}
