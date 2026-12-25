import readline from 'node:readline';
import { GhvmError } from './errors.js';

/** Asks questions on the terminal. Refuses when there is no terminal to ask on. */
export function createPrompt(input = process.stdin, output = process.stdout) {
  const interactive = Boolean(input.isTTY && output.isTTY);

  function ask(question) {
    if (!interactive) {
      throw new GhvmError('This needs an answer, but there is no interactive terminal. Pass the values as flags, or --yes to confirm.');
    }
    // One interface per question, so the terminal is free when ssh-keygen needs it.
    const rl = readline.createInterface({ input, output });
    return new Promise((resolve, reject) => {
      let answered = false;
      rl.on('close', () => {
        if (!answered) {
          output.write('\n');
          reject(new GhvmError('Cancelled.', 130));
        }
      });
      rl.question(question, (answer) => {
        answered = true;
        rl.close();
        resolve(answer.trim());
      });
    });
  }

  return {
    interactive,
    ask,
    async confirm(question, defaultYes = false) {
      const answer = (await ask(`${question} ${defaultYes ? '[Y/n]' : '[y/N]'} `)).toLowerCase();
      if (answer === '') return defaultYes;
      return answer === 'y' || answer === 'yes';
    },
  };
}
