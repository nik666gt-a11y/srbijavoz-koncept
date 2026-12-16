import { execFileSync } from 'node:child_process';

// Point git at the repository-tracked hooks directory. Safe to run outside a
// git checkout (e.g. when installed from a tarball): the failure is ignored.
try {
  execFileSync('git', ['config', 'core.hooksPath', '.githooks'], { stdio: 'ignore' });
} catch {
  // Not a git checkout; nothing to configure.
}
