# ghvm

Switch between GitHub accounts, for example personal and work, the way nvm switches Node versions.

A profile holds a Git name, an email, a GitHub username and an SSH key. You choose one profile as the global default, and you can link folders to other profiles so that repos inside them always use the right account.

ghvm only writes Git configuration. It never asks for, stores or prints passwords, tokens or private keys.

## Installation

You need:

- Node.js 18.3 or newer
- Git 2.26 or newer (on Windows: `winget install Git.Git`)
- `ssh` and `ssh-keygen` (included in Windows 10/11, macOS and most Linux systems)
- Optional: the [GitHub CLI](https://cli.github.com) (`gh`) 2.40 or newer

```powershell
npm install -g @ni-th/ghvm
ghvm
```

The first time, `ghvm` shows a short guide to get started. Once you have a profile, it shows the help.

If you use nvm, global commands belong to one Node version. Install ghvm again after switching to another version.

## First-time setup: a personal and a work account

1. Create both profiles. ghvm asks for each value and offers to generate a key. `ssh-keygen` itself asks for the passphrase.

   ```powershell
   ghvm add personal
   ghvm add work
   ```

2. Each command prints a public key. Sign in to the matching GitHub account and add the key at <https://github.com/settings/keys>. One key cannot be used for two accounts.

3. Check that each key reaches the right account:

   ```powershell
   ghvm test personal
   ghvm test work
   ```

   The first connection may ask you to confirm GitHub's host key. Compare it with [GitHub's published fingerprints](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/githubs-ssh-key-fingerprints).

4. Make personal the default, and link your work folder:

   ```powershell
   ghvm use personal
   ghvm link work D:\Projects\work
   ```

5. Go into a repo and check the result:

   ```powershell
   ghvm current
   ```

SSH keys only apply to SSH remotes. If a repo was cloned with an `https://` URL, run `ghvm fix-remote` in it.

## Commands

| Command | What it does |
| --- | --- |
| `ghvm add <name>` | Creates a profile. |
| `ghvm list` | Lists profiles and their linked folders. `*` marks the active one. |
| `ghvm use <name>` | Makes a profile the global default. |
| `ghvm current` | Shows the name, email and SSH command that Git really uses here, the matching profile, and where it comes from. |
| `ghvm link <name> [folder]` | Always uses this profile for repos inside the folder. The default is the current folder. |
| `ghvm unlink [folder]` | Removes that link. |
| `ghvm test [name]` | Connects to GitHub with the profile's key and checks the username. Without a name, it tests the profile that applies in the current folder. |
| `ghvm fix-remote` | Changes `origin` from `https://github.com/owner/repo` to `git@github.com:owner/repo.git`. Shows the change and asks first. |
| `ghvm remove <name>` | Removes a profile and its links after asking. SSH keys are never deleted. |
| `ghvm help`, `ghvm --version` | Shows help or the version. |

Profile names can contain letters, numbers, hyphens and underscores.

`fix-remote` and `remove` accept `--yes` to skip the question. To add a profile without questions, pass every value. The key must already exist:

```powershell
ghvm add work --git-name "Jane Doe" --email jane@company.com --username jane-work --key ~/.ssh/id_ed25519_work
```

To change a profile, remove it and add it again. Then run `use` and `link` again, because removing a profile also removes its links.

Exit codes: `0` for success, `1` for a failure, `2` for a wrong command line, and `130` if you cancel a question.

## How it works

ghvm keeps its data in `~/.ghvm`:

```
profiles.json              profiles, links and the active profile
profiles/<name>.gitconfig  user.name, user.email and core.sshCommand
backup/                    copies of your global Git config
```

It also maintains one block at the end of your global Git config:

```ini
# >>> ghvm >>>
[include]
	path = "C:/Users/jane/.ghvm/profiles/personal.gitconfig"
[includeIf "gitdir/i:D:/Projects/work/"]
	path = "C:/Users/jane/.ghvm/profiles/work.gitconfig"
# <<< ghvm <<<
```

The last value wins in Git, so the block is moved to the end on every change, and parent folders come before their subfolders. Everything outside the block stays as it is. Before adding the block, ghvm copies the file to `~/.ghvm/backup`.

Two environment variables change the locations: `GIT_CONFIG_GLOBAL` (Git's own setting for the global config file) and `GHVM_HOME` (instead of `~/.ghvm`).

### Cloning inside a linked folder

`git clone git@github.com:owner/repo.git` inside a linked folder **does** use the linked profile. Git creates the new repo's `.git` folder before it connects, so the link already applies. A test checks this.

What counts is the folder the repo is cloned **into**, not the folder you are in.

Commands that use a URL without any repo, such as `git ls-remote git@github.com:owner/repo.git`, use the global default even in a linked folder. To choose a profile for one such command:

```powershell
git -c include.path="$HOME/.ghvm/profiles/work.gitconfig" ls-remote git@github.com:owner/repo.git
```

If an old Git version ignores the link while cloning, the same `-c include.path=...` works with `git clone`.

### The GitHub CLI account is global

If `gh` is logged in to the profile's username, `ghvm use` also runs `gh auth switch`. The `gh` account applies everywhere and **does not follow linked folders**. In a linked work repo, `git push` uses the work key while `gh pr create` still uses the account from the last `ghvm use`. Run `gh auth switch` or `ghvm use work` first.

## Troubleshooting

**Start with `ghvm current`.** It shows what Git really uses and warns about anything that overrides the profile.

**A repo uses the wrong name or email.** The repo may have its own settings. Remove them with `git config --local --unset-all user.email` (also `user.name` and `core.sshCommand`). `GIT_SSH_COMMAND` in your environment also wins over every profile.

**Settings you added with `git config --global` win over the profile.** Git may add them after the ghvm block. Run `ghvm use <name>` again to move the block to the end.

**`ghvm test` says `Permission denied (publickey)`.** The public key is not on GitHub, or it is on another account.

**`ghvm test` says `Host key verification failed`.** ssh asked whether to trust GitHub and did not get `yes`; pressing Enter counts as no. Run it again, compare the fingerprint with [GitHub's list](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/githubs-ssh-key-fingerprints) and type `yes`. If ssh warns that the host key has **changed**, do not continue until you know why.

**`ghvm test` greets the wrong user.** Look for a `Host github.com` section with an `IdentityFile` in `~/.ssh/config`. ssh also offers those keys, and a key loaded in ssh-agent can be offered first. Remove that `IdentityFile` line.

**`ghvm test` works but `git push` asks for the passphrase every time (Windows).** Git for Windows normally uses its own ssh, which cannot see the Windows ssh-agent. Run the Git installer again and choose "Use external OpenSSH", then load the key with `ssh-add`.

**`git push` still uses the wrong account or opens a sign-in window.** The remote probably uses HTTPS. Run `ghvm fix-remote`.

**`Repository not found` for a repo that exists.** The account in use has no access to it. Check with `ghvm test`. Some organizations also require you to authorize the key for SSO at <https://github.com/settings/keys>.

**A link does not apply to a worktree.** Git compares the link with the location of the main repo's `.git` folder. Link the folder that contains the main repo.

**PowerShell says that running scripts is disabled.** Use `ghvm.cmd`, or allow local scripts with `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

**`The Git config is locked`.** Another Git command is changing the file, or one crashed earlier. If no Git command is running, delete the `.lock` file named in the message.

## Uninstalling

1. Run `ghvm list`, then `ghvm remove <name>` for every profile. This also removes the block from your global Git config.
2. Run `npm uninstall -g @ni-th/ghvm`.
3. Delete the `.ghvm` folder in your home folder. It contains the backups of your Git config, so check first that you do not need them.

Your SSH keys stay in place. If ghvm is already gone, delete the lines from `# >>> ghvm >>>` to `# <<< ghvm <<<` in your global Git config by hand.

## Development

In a clone of this repo:

```powershell
npm link
npm test
```

`npm link` makes the `ghvm` command run the code in your clone.

The tests need `git` on PATH. They use temporary folders with their own `GIT_CONFIG_GLOBAL` and `GHVM_HOME`, so they never touch your real configuration. Test files run in parallel.

## License

[MIT](LICENSE)
