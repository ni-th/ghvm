import { ghvmPaths, globalConfigPath } from './paths.js';
import { createPrompt } from './prompt.js';
import { run } from './run.js';

/** Everything a command needs from the outside world. Tests replace parts of it. */
export function createContext(overrides = {}) {
  const env = overrides.env ?? process.env;
  const cwd = overrides.cwd ?? process.cwd();
  return {
    env,
    cwd,
    paths: ghvmPaths(env, cwd),
    globalConfig: globalConfigPath(env, cwd),
    prompt: createPrompt(),
    run: (program, args, options = {}) => run(program, args, { cwd, env, ...options }),
    out: (line = '') => console.log(line),
    warn: (line) => console.error(`Warning: ${line}`),
    ...overrides,
  };
}
