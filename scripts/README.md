# One-time GitHub setup

Creates a **private** repo called `rangelab` in your account, pushes everything, and opens the 12 issues from `issues/`
(numbered #1–#12 in the same order as the files).

1. Install git and the GitHub CLI: https://cli.github.com
2. Log in once: `gh auth login`
3. From the repo folder:
   ```bash
   ./scripts/setup_github.sh            # or: ./scripts/setup_github.sh my-repo-name
   ```
   On Windows, run it from **Git Bash** (installed with Git for Windows).

If you use Claude Code, you can instead ask it: “create a private GitHub repo from this folder and open the issues in issues/”.
