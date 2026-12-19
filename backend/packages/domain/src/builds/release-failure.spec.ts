import { commandFailureMessage, commandExitDetail } from './release-failure';

describe('release command failure messages', () => {
  it('explains exit code 137 as a likely out-of-memory kill', () => {
    expect(commandFailureMessage('Install', 137)).toBe(
      'Install failed with exit code 137 (killed, likely out of memory)',
    );
    expect(commandExitDetail(137)).toBe('killed, likely out of memory');
  });

  it('keeps generic and command-specific exit codes readable', () => {
    expect(commandFailureMessage('Build', 1)).toBe('Build failed with exit code 1');
    expect(commandFailureMessage('Install', 127)).toBe('Install failed with exit code 127 (command not found)');
    expect(commandFailureMessage('Build', 124)).toBe('Build failed with exit code 124 (timed out)');
  });
});
