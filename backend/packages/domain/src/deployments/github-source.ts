import { AppError } from '@nairacloud/common';

const MAX_SOURCE_BYTES = 25 * 1024 * 1024;
const COMMIT_SHA = /^[0-9a-f]{40}$/i;

export function githubRepository(value: string): string {
  const match = /^(?:https:\/\/github\.com\/)?([a-z\d][a-z\d-]*)\/([a-z\d_.-]+)\/?$/i.exec(value.trim());
  const name = match?.[2].replace(/\.git$/i, '');
  if (!match || !name || name === '.' || name === '..') {
    throw new AppError('INVALID_REPOSITORY', 'Enter a public GitHub repository as owner/name or a GitHub URL.', 400);
  }
  return `${match[1]}/${name}`;
}

export function isCommitSha(value: string): boolean {
  return COMMIT_SHA.test(value);
}

async function githubFetch(url: string) {
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'NairaCloud' },
      redirect: 'error',
      signal: AbortSignal.timeout(25_000),
    });
  } catch {
    throw new AppError('GITHUB_UNAVAILABLE', 'GitHub could not be reached. Try again shortly.', 502);
  }
  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    if (response.status === 404 || response.status === 422) {
      throw new AppError('SOURCE_NOT_FOUND', 'Check that the GitHub repository is public and the selected branch or commit exists.', 422);
    }
    throw new AppError('GITHUB_UNAVAILABLE', 'GitHub could not provide the source. Try again shortly.', 502);
  }
  return response;
}

export async function fetchGitHubSource(repository: string, branch: string, pinnedSha?: string) {
  const slug = githubRepository(repository);
  if (!branch.trim() || branch.length > 255) {
    throw new AppError('INVALID_BRANCH', 'Enter a valid GitHub branch.', 400);
  }
  const commit = pinnedSha && isCommitSha(pinnedSha)
    ? { sha: pinnedSha }
    : await (await githubFetch(`https://api.github.com/repos/${slug}/commits/${encodeURIComponent(branch)}`)).json() as {
      sha?: string;
      commit?: { message?: string; author?: { name?: string } };
    };
  if (!commit.sha || !isCommitSha(commit.sha)) {
    throw new AppError('INVALID_GITHUB_RESPONSE', 'GitHub did not return a commit for this branch.', 502);
  }

  const response = await githubFetch(`https://codeload.github.com/${slug}/tar.gz/${commit.sha}`);
  const reader = response.body?.getReader();
  if (!reader) throw new AppError('EMPTY_SOURCE', 'GitHub returned an empty source archive.', 502);
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    if (Number(response.headers.get('content-length')) > MAX_SOURCE_BYTES) {
      throw new AppError('SOURCE_TOO_LARGE', 'The source archive exceeds the 25 MiB limit.', 422);
    }
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_SOURCE_BYTES) {
        throw new AppError('SOURCE_TOO_LARGE', 'The source archive exceeds the 25 MiB limit.', 422);
      }
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
  if (!size) throw new AppError('EMPTY_SOURCE', 'GitHub returned an empty source archive.', 502);
  return {
    sha: commit.sha,
    message: commit.commit?.message?.slice(0, 1000) ?? `Deploy ${branch}`,
    author: commit.commit?.author?.name ?? 'GitHub',
    archive: Buffer.concat(chunks, size),
  };
}
