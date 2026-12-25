import { GhvmError } from '../errors.js';
import { httpsToSsh, isGithubSsh, redactUrl } from '../github.js';

export async function fixRemote(ctx, _args, flags) {
  const inRepo = ctx.run('git', ['rev-parse', '--git-dir']);
  if (inRepo.missing) throw new GhvmError('Git is not installed or not on PATH.');
  if (inRepo.status !== 0) throw new GhvmError('This folder is not inside a Git repo.');

  const urls = ctx.run('git', ['config', '-z', '--get-all', 'remote.origin.url']).stdout.split('\0').filter(Boolean);
  if (urls.length === 0) throw new GhvmError('This repo has no remote called origin.');
  if (urls.length > 1) throw new GhvmError('origin has more than one URL. Change it by hand with git remote set-url.');
  const [url] = urls;
  if (isGithubSsh(url)) {
    ctx.out(`origin already uses SSH: ${redactUrl(url)}`);
    return;
  }
  const next = httpsToSsh(url);
  if (!next) throw new GhvmError(`origin is not an https://github.com/owner/repo URL: ${redactUrl(url)}`);

  ctx.out(`Current origin: ${redactUrl(url)}`);
  ctx.out(`New origin:     ${next}`);
  if (!flags.yes && !(await ctx.prompt.confirm('Change it?'))) {
    ctx.out('Nothing changed.');
    return;
  }
  const result = ctx.run('git', ['remote', 'set-url', 'origin', next]);
  if (result.status !== 0) throw new GhvmError('Git could not change origin.');
  ctx.out('origin updated.');
  if (ctx.run('git', ['config', '--get', 'remote.origin.pushurl']).status === 0) {
    ctx.warn('origin also has a separate push URL, which was not changed. See: git remote -v');
  }
}
