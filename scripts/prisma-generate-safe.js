const { exec } = require('child_process');
const { spawnSync } = require('child_process');

function run(cmd) {
  return new Promise((resolve) => {
    exec(cmd, { windowsHide: true }, (error, stdout, stderr) => {
      resolve({ error, stdout, stderr });
    });
  });
}

async function main() {
  const maxAttempts = 5;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    console.log(`[prisma-generate-safe] Attempt ${attempt} of ${maxAttempts}...`);
    const { error, stdout, stderr } = await run('prisma generate');
    process.stdout.write(stdout);
    process.stderr.write(stderr);

    if (!error) {
      console.log('[prisma-generate-safe] prisma generate succeeded');
      process.exit(0);
    }

    const errStr = (stderr || error.message || '').toLowerCase();
    const isEPERM = errStr.includes('eperm') || errStr.includes('operation not permitted');

    console.error(`[prisma-generate-safe] prisma generate failed: ${error ? error.message : 'unknown error'}`);

    if (isEPERM && process.platform === 'win32') {
      console.log('[prisma-generate-safe] Detected EPERM on Windows, attempting to clear node.exe locks (taskkill)...');
      try {
        // Kill all node.exe processes except this one to avoid self-termination
        const { stdout: tasklistOut } = spawnSync('tasklist', ['/FI', 'IMAGENAME eq node.exe', '/FO', 'CSV', '/NH'], { encoding: 'utf8' });
        const pids = (tasklistOut || '').split('\n')
          .map(line => { const m = line.match(/"node.exe","(\d+)"/); return m ? m[1] : null; })
          .filter(pid => pid && pid !== String(process.pid));
        for (const pid of pids) {
          spawnSync('taskkill', ['/F', '/PID', pid], { stdio: 'inherit' });
        }
      } catch (e) {
        console.error('[prisma-generate-safe] taskkill failed:', e && e.message);
      }
      // small delay before retry
      await new Promise((r) => setTimeout(r, 500));
      continue;
    }

    // For non-EPERM or non-Windows, wait and retry once or exit early.
    if (attempt < maxAttempts) {
      console.log('[prisma-generate-safe] Waiting before retrying...');
      await new Promise((r) => setTimeout(r, 1000 * attempt));
      continue;
    }

    console.error('[prisma-generate-safe] All attempts failed. Exiting with error.');
    process.exit(1);
  }
}

main();
