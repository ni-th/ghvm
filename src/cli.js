import fs from 'node:fs';
import { parseArgs } from 'node:util';
import { createContext } from './context.js';
import { GhvmError, UsageError } from './errors.js';
import { loadState } from './store.js';
import { add } from './commands/add.js';
import { current } from './commands/current.js';
import { fixRemote } from './commands/fix-remote.js';
import { link, unlink } from './commands/link.js';
import { list } from './commands/list.js';
import { remove } from './commands/remove.js';
import { test } from './commands/check-key.js';
import { use } from './commands/use.js';

const HELP = `ghvm - switch between GitHub accounts

Usage: ghvm <command>

  add <name>             Create a profile. Asks for what is missing, or accepts
                         --git-name, --email, --username and --key
  list                   List profiles and mark the active one
  use <name>             Make a profile the global default
  current                Show what Git really uses in this folder, and why
  link <name> [folder]   Always use a profile for repos inside a folder
  unlink [folder]        Remove that link
  test [name]            Check the SSH key of a profile with GitHub
  fix-remote [--yes]     Change origin from HTTPS to SSH
  remove <name> [--yes]  Remove a profile and its links (keeps the SSH key)
  help                   Show this help
  --version              Show the version`;

const WELCOME = `Welcome to ghvm! Switch between GitHub accounts with one command.

Get started:
  1. ghvm add personal      create a profile and SSH key
  2. ghvm test personal     check that GitHub accepts the key
  3. ghvm use personal      make it your default

Have a work account too?
  ghvm add work
  ghvm link work <folder>   always use it inside that folder

All commands: ghvm help`;

const YES = { yes: { type: 'boolean', short: 'y' } };
const TEXT = { type: 'string' };
const ADD_FLAGS = { 'git-name': TEXT, email: TEXT, username: TEXT, key: TEXT };

// min and max are the allowed numbers of positional arguments.
const COMMANDS = new Map(Object.entries({
  add: { run: add, min: 1, max: 1, usage: 'add <name> [--git-name <name>] [--email <email>] [--username <username>] [--key <path>]', options: ADD_FLAGS },
  list: { run: list, min: 0, max: 0, usage: 'list' },
  use: { run: use, min: 1, max: 1, usage: 'use <name>' },
  current: { run: current, min: 0, max: 0, usage: 'current' },
  link: { run: link, min: 1, max: 2, usage: 'link <name> [folder]' },
  unlink: { run: unlink, min: 0, max: 1, usage: 'unlink [folder]' },
  test: { run: test, min: 0, max: 1, usage: 'test [name]' },
  'fix-remote': { run: fixRemote, min: 0, max: 0, usage: 'fix-remote [--yes]', options: YES },
  remove: { run: remove, min: 1, max: 1, usage: 'remove <name> [--yes]', options: YES },
}));

function version() {
  return JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
}

/** New users get a short guide; everyone else gets the help. */
function intro() {
  try {
    return Object.keys(loadState(createContext()).profiles).length === 0 ? WELCOME : HELP;
  } catch {
    return HELP; // The help must work even when the saved data cannot be read.
  }
}

function parse(command, args) {
  let parsed;
  try {
    parsed = parseArgs({
      args,
      options: { ...command.options, help: { type: 'boolean', short: 'h' } },
      allowPositionals: true,
    });
  } catch (error) {
    if (!String(error.code).startsWith('ERR_PARSE_ARGS')) throw error;
    throw new UsageError(`${error.message}\nUsage: ghvm ${command.usage}`);
  }
  const count = parsed.positionals.length;
  if (!parsed.values.help && (count < command.min || count > command.max)) {
    throw new UsageError(`${count < command.min ? 'Missing argument' : 'Too many arguments'}.\nUsage: ghvm ${command.usage}`);
  }
  return parsed;
}

/** Runs the command line and returns the exit code. */
export async function main(argv) {
  try {
    const [name, ...args] = argv;
    if (name === undefined) {
      console.log(intro());
      return 0;
    }
    if (['help', '--help', '-h'].includes(name)) {
      console.log(HELP);
      return 0;
    }
    if (name === '--version' || name === '-v') {
      console.log(version());
      return 0;
    }
    const command = COMMANDS.get(name);
    if (!command) throw new UsageError(`Unknown command "${name}". Run: ghvm help`);
    const { values, positionals } = parse(command, args);
    if (values.help) {
      console.log(`Usage: ghvm ${command.usage}`);
      return 0;
    }
    await command.run(createContext(), positionals, values);
    return 0;
  } catch (error) {
    console.error(`ghvm: ${error.message}`);
    return error instanceof GhvmError ? error.exitCode : 1;
  }
}
