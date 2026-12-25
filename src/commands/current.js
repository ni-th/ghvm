import {
  findGitDir, findOverrides, inspectConfig, isProfileFile, linkFor, matchProfile,
} from '../inspect.js';
import { normalizeFolder } from '../paths.js';
import { loadState } from '../store.js';

function describeSource(ctx, state, config, link) {
  const values = [config.name, config.email, config.ssh];
  const allFrom = (name) => values.every((value) => isProfileFile(ctx, value, name));
  if (link && allFrom(link.profile)) return `linked folder ${link.folder}`;
  if (allFrom(state.active)) return 'global default';
  const places = new Set(values.filter(Boolean).map((value) => value.file ?? value.scope));
  return places.size ? `other Git settings (${[...places].join(', ')})` : 'nothing is set';
}

export function current(ctx) {
  const state = loadState(ctx);
  const config = inspectConfig(ctx);
  const { env } = ctx;
  const values = {
    name: env.GIT_AUTHOR_NAME || config.name?.value,
    email: env.GIT_AUTHOR_EMAIL || config.email?.value,
    ssh: env.GIT_SSH_COMMAND || config.ssh?.value,
  };
  const gitDir = findGitDir(ctx);
  const link = gitDir ? linkFor(state, gitDir) : null;

  ctx.out(`Name:    ${values.name ?? '(not set)'}`);
  ctx.out(`Email:   ${values.email ?? '(not set)'}`);
  ctx.out(`SSH:     ${values.ssh ?? env.GIT_SSH ?? 'ssh (Git default)'}`);
  ctx.out(`Profile: ${matchProfile(state, values) ?? 'none (the values do not match a profile)'}`);
  ctx.out(`Source:  ${describeSource(ctx, state, config, link)}`);

  if (!gitDir) {
    const folderLink = linkFor(state, normalizeFolder('.', ctx.cwd));
    if (folderLink) {
      ctx.out(`\nThis folder is linked to "${folderLink.profile}", but you are not inside a Git repo. The link applies to repos in it, including new clones.`);
    }
  }
  for (const message of findOverrides(ctx, config)) ctx.warn(message);

  const expected = link?.profile ?? state.active;
  const beaten = expected && Object.values(config).some(
    (value) => value?.scope === 'global' && !isProfileFile(ctx, value, expected),
  );
  if (beaten) {
    ctx.warn(`Your global Git config overrides profile "${expected}", probably because settings were added after the ghvm block. Run ghvm use or ghvm link again to move the block to the end.`);
  }
}
