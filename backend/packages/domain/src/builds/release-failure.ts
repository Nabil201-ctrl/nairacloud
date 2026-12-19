/**
 * Turn a command's non-zero exit code into a user-facing reason. NairaCloud
 * deliberately never forwards raw build output (it can contain environment
 * secrets), so the exit code is what identifies common failures such as the
 * container OOM killer (137).
 */
export function commandFailureMessage(action: string, code: number): string {
  const detail = commandExitDetail(code);
  return `${action} failed with exit code ${code}${detail ? ` (${detail})` : ''}`;
}

export function commandExitDetail(code: number): string {
  if (code === 137) return 'killed, likely out of memory';
  if (code === 127) return 'command not found';
  if (code === 124) return 'timed out';
  return '';
}
