// Run with Node 20+. Requires GNU tar, bash and awk.
// Compare the previous and current archive checks on the same fixtures, then
// extract and run the same Node build or restore the same immutable output.
const { execFileSync } = require('node:child_process');
const { createHash, randomBytes } = require('node:crypto');
const { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { performance } = require('node:perf_hooks');
const Module = require('node:module');
const ts = require('typescript');

const helperPath = join(__dirname, '../packages/domain/src/builds/release-performance.ts');
const helper = new Module(helperPath, module);
helper._compile(ts.transpileModule(readFileSync(helperPath, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, helperPath);
const { GUEST_ARCHIVE_VALIDATED, guestArchiveValidationCommand, stripArchiveTopLevel } = helper.exports;

const rounds = 7;
const root = mkdtempSync(join(tmpdir(), 'release-staging-benchmark-'));
const checksum = (data) => createHash('sha256').update(data).digest('hex');
const run = (command, args, options = {}) => execFileSync(command, args, {
  encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
  maxBuffer: 8 * 1024 * 1024, timeout: 120_000, ...options,
});

function previousValidation(archive) {
  const count = Number(run('bash', ['-o', 'pipefail', '-c', 'tar -tzf "$1" | wc -l', '--', archive]).trim());
  if (!Number.isSafeInteger(count) || count < 1 || count > 20_000) throw Error('Invalid entry count');
  const entries = run('tar', ['-tvzf', archive]).trimEnd().split('\n');
  if (entries.some((entry) => !['-', 'd'].includes(entry[0]))) throw Error('Invalid entry type');
  run('bash', ['-c', `tar -tvzf "$1" | awk '{
    total += $3
    if (total > 536870912) exit 1
  } END { if (total > 536870912) exit 1 }'`, '--', archive]);
  const names = run('tar', ['-tzf', archive]).trimEnd().split('\n');
  if (names.some((name) => name.startsWith('/') || name.split('/').includes('..') || name.includes('\\'))) {
    throw Error('Invalid entry path');
  }
}

function summarize(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return {
    medianMs: Number(sorted[Math.floor(sorted.length / 2)].toFixed(1)),
    rangeMs: [Number(sorted[0].toFixed(1)), Number(sorted.at(-1).toFixed(1))],
  };
}

function measure({ archive, expected, built }, version) {
  const output = mkdtempSync(join(root, 'release-'));
  try {
    const started = performance.now();
    if (version === 'previous') previousValidation(archive);
    else if (run('sh', ['-c', guestArchiveValidationCommand(archive)]).trim() !== GUEST_ARCHIVE_VALIDATED) {
      throw Error('Guest archive validation did not complete');
    }
    const validated = performance.now();
    const strip = stripArchiveTopLevel(true, built) ? ['--strip-components=1'] : [];
    run('tar', ['--no-same-owner', '--no-same-permissions', ...strip, '-xzf', archive, '-C', output]);
    if (!built) run(process.execPath, ['build.cjs'], { cwd: output });
    const elapsed = performance.now() - started;
    if (checksum(readFileSync(join(output, 'dist', 'index.html'))) !== expected.output ||
        checksum(readFileSync(join(output, 'payload.bin'))) !== expected.payload) {
      throw Error('Staged files differ from the expected build and source data');
    }
    return { validation: validated - started, stagingAndBuild: elapsed };
  } finally {
    rmSync(output, { recursive: true, force: true });
  }
}

function benchmark(name, fixture) {
  measure(fixture, 'previous');
  measure(fixture, 'current');
  const samples = { previous: [], current: [] };
  const failures = [];
  for (let round = 0; round < rounds; round++) {
    for (const version of round % 2 ? ['current', 'previous'] : ['previous', 'current']) {
      try {
        samples[version].push(measure(fixture, version));
      } catch (error) {
        failures.push({ version, round, error: error.message });
      }
    }
  }
  const results = Object.fromEntries(Object.entries(samples).map(([version, rows]) => [
    version,
    {
      completed: rows.length,
      ...(rows.length && {
        validation: summarize(rows.map((row) => row.validation)),
        stagingAndBuild: summarize(rows.map((row) => row.stagingAndBuild)),
      }),
    },
  ]));
  console.log(JSON.stringify({ fixture: name, compressedBytes: statSync(fixture.archive).size, rounds, failures, results }));
  if (failures.length) process.exitCode = 1;
}

try {
  for (const sizeMiB of [1, 18]) {
    const repo = join(root, 'repository');
    mkdirSync(repo);
    const source = '<!doctype html><title>Release staging fixture</title>\n';
    const payload = randomBytes(sizeMiB * 1024 * 1024);
    writeFileSync(join(repo, 'index.html'), source);
    writeFileSync(join(repo, 'payload.bin'), payload);
    writeFileSync(join(repo, 'build.cjs'),
      "const fs = require('node:fs'); fs.mkdirSync('dist'); fs.copyFileSync('index.html', 'dist/index.html');");
    const expected = { output: checksum(source), payload: checksum(payload) };
    const archive = join(root, 'source.tgz');
    run('tar', ['-czf', archive, '-C', root, 'repository']);
    benchmark(`source checkout and Node build (${sizeMiB} MiB project)`, { archive, expected, built: false });

    run(process.execPath, ['build.cjs'], { cwd: repo });
    const built = join(root, 'built.tgz');
    run('tar', ['-czf', built, '-C', repo, 'dist', 'payload.bin']);
    benchmark(`immutable release restore (${sizeMiB} MiB project)`, { archive: built, expected, built: true });
    rmSync(repo, { recursive: true, force: true });
  }
} finally {
  rmSync(root, { recursive: true, force: true });
}
