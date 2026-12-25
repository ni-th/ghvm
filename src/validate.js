import { GhvmError } from './errors.js';

const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;
// Device names that Windows does not allow as file names, even with an extension.
const WINDOWS_RESERVED = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/i;

function requireText(value, label) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new GhvmError(`${label} cannot be empty.`);
  }
  if (CONTROL_CHARS.test(value)) {
    throw new GhvmError(`${label} cannot contain line breaks or control characters.`);
  }
  return value.trim();
}

export function validateProfileName(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9_][A-Za-z0-9_-]{0,63}$/.test(value)) {
    throw new GhvmError(
      'Invalid profile name. Use only letters, numbers, hyphens and underscores (max 64, not starting with a hyphen).',
    );
  }
  if (WINDOWS_RESERVED.test(value)) {
    throw new GhvmError(`"${value}" is a reserved file name on Windows. Choose another profile name.`);
  }
  return value;
}

export function validateGitName(value) {
  const text = requireText(value, 'Git name');
  if (/[<>]/.test(text)) throw new GhvmError('Git name cannot contain < or >.');
  return text;
}

export function validateEmail(value) {
  const text = requireText(value, 'Email');
  if (!/^[^\s@<>()",;:\\[\]]+@[^\s@<>()",;:\\[\].]+(\.[^\s@<>()",;:\\[\].]+)+$/.test(text)) {
    throw new GhvmError(`"${text}" is not a valid email address.`);
  }
  return text;
}

export function validateUsername(value) {
  const text = requireText(value, 'GitHub username');
  // Underscores appear in Enterprise Managed User names, such as "jane_company".
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,38}$/.test(text)) {
    throw new GhvmError(`"${text}" is not a valid GitHub username.`);
  }
  return text;
}

/** Checks the text of a key path. Whether the file exists is checked separately. */
export function validateKeyPathText(value, platform = process.platform) {
  const text = requireText(value, 'SSH key path');
  // Git runs core.sshCommand through a shell, and ssh expands % in -i, so these
  // characters could change the meaning of the command even inside quotes.
  const unsafe = platform === 'win32' ? /["`$%]/ : /["`$%\\]/;
  if (unsafe.test(text)) {
    throw new GhvmError(
      `SSH key path cannot contain any of these characters: " \` $ %${platform === 'win32' ? '' : ' \\'}`,
    );
  }
  if (/\.pub$/i.test(text)) {
    throw new GhvmError('That is a public key (.pub). Give the path of the private key, without .pub.');
  }
  return text;
}
