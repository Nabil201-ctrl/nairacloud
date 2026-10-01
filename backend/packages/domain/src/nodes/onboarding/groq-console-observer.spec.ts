import { decideKnownPrompt, looksLikePrompt, sanitizeAutoInput } from './groq-console-observer';

const FINGERPRINT = [
  "The authenticity of host '203.0.113.10' can't be established.",
  'ED25519 key fingerprint is SHA256:abcdefghijklmnopqrstuvwxyz0123456789ABCD.',
  'Are you sure you want to continue connecting (yes/no/[fingerprint])?',
].join('\n');

describe('decideKnownPrompt', () => {
  it('accepts an SSH host-key fingerprint prompt with yes', () => {
    const d = decideKnownPrompt(FINGERPRINT);
    expect(d).toMatchObject({ shouldInput: true, inputText: 'yes\n', source: 'pattern' });
  });

  it('answers a plain yes/no prompt with yes', () => {
    expect(decideKnownPrompt('Install package? (yes/no)')).toMatchObject({ inputText: 'yes\n' });
  });

  it('answers [y/n] with y', () => {
    expect(decideKnownPrompt('Do you want to continue? [Y/n]')).toMatchObject({ inputText: 'y\n' });
  });

  it('presses enter when asked', () => {
    expect(decideKnownPrompt('Press enter to continue')).toMatchObject({ inputText: '\n' });
  });

  it('holds a password prompt when Add node has no password', () => {
    const d = decideKnownPrompt('[sudo] password for root:');
    expect(d).toMatchObject({ shouldInput: false, held: true });
  });

  it('types the Add node SSH password and does not reveal it', () => {
    const d = decideKnownPrompt("root@203.0.113.10's password:", {
      password: 's3cret-pass',
      user: 'root',
    });
    expect(d?.shouldInput).toBe(true);
    expect(d?.inputText).toBe('s3cret-pass\n');
    expect(d?.displayText).toBe('SSH password');
    expect(JSON.stringify({ display: d?.displayText, reason: d?.reason })).not.toContain(
      's3cret-pass',
    );
  });

  it('types the Add node SSH user at a username prompt', () => {
    expect(decideKnownPrompt('login:', { user: 'ubuntu' })).toMatchObject({
      shouldInput: true,
      inputText: 'ubuntu\n',
      displayText: 'ubuntu',
    });
  });

  it('ignores normal command output', () => {
    expect(decideKnownPrompt('Linux node-01 6.8.0\nroot@node:~#')).toBeNull();
  });
});

describe('looksLikePrompt', () => {
  it('is true for a question and false for a shell prompt', () => {
    expect(looksLikePrompt('Really overwrite the file?')).toBe(true);
    expect(looksLikePrompt('total 12\nroot@node:~#')).toBe(false);
  });
});

describe('sanitizeAutoInput', () => {
  it('keeps yes/no/enter and drops anything else', () => {
    expect(sanitizeAutoInput('yes')).toBe('yes\n');
    expect(sanitizeAutoInput('Y')).toBe('Y\n');
    expect(sanitizeAutoInput('')).toBe('\n');
    expect(sanitizeAutoInput('rm -rf /')).toBeNull();
    expect(sanitizeAutoInput('SHA256:abc')).toBeNull();
  });
});
