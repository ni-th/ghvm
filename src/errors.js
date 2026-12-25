/** An expected failure: shown to the user as a plain message, never a stack trace. */
export class GhvmError extends Error {
  constructor(message, exitCode = 1) {
    super(message);
    this.name = 'GhvmError';
    this.exitCode = exitCode;
  }
}

/** The command line itself was wrong. */
export class UsageError extends GhvmError {
  constructor(message) {
    super(message, 2);
    this.name = 'UsageError';
  }
}
