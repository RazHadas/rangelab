# One-time GitHub setup (already done)

This was run once and created the public repo [RazHadas/rangelab](https://github.com/RazHadas/rangelab)
with issues #1–#12 from `issues/`. You don't need it again.

It is safe to rerun (for example, after adding a new file to `issues/`): it skips the repo when it already
exists and skips every issue whose title is already on GitHub.

1. Install git and the GitHub CLI: https://cli.github.com
2. Log in once: `gh auth login`
3. From the repo folder:
   ```bash
   ./scripts/setup_github.sh                      # public repo named rangelab
   ./scripts/setup_github.sh my-repo --private    # another name, private
   ```
   On Windows, run it from **Git Bash** (installed with Git for Windows).
