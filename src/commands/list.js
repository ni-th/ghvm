import { loadState } from '../store.js';

export function list(ctx) {
  const state = loadState(ctx);
  const names = Object.keys(state.profiles).sort();
  if (names.length === 0) {
    ctx.out('No profiles yet. Create one with: ghvm add <name>');
    return;
  }
  for (const name of names) {
    const { gitName, email, username, key } = state.profiles[name];
    ctx.out(name === state.active ? `* ${name} (active)` : `  ${name}`);
    ctx.out(`    ${gitName} <${email}>`);
    ctx.out(`    GitHub: ${username}`);
    ctx.out(`    Key:    ${key}`);
    for (const link of state.links.filter((item) => item.profile === name)) {
      ctx.out(`    Linked: ${link.folder}`);
    }
  }
}
