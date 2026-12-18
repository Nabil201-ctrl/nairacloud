const ACCOUNT_RELEASE_PREFIX = 'account:';

export function accountReleaseOwner(userId: string): string {
  return ACCOUNT_RELEASE_PREFIX + userId;
}

export function isAccountRelease(owner: string): boolean {
  return owner.startsWith(ACCOUNT_RELEASE_PREFIX);
}

/** Customer releases use the same worker without assigning a wholesale partner to their compute. */
export function releaseInstanceScope(owner: string) {
  return isAccountRelease(owner)
    ? { userId: owner.slice(ACCOUNT_RELEASE_PREFIX.length), partnerId: null }
    : { partnerId: owner };
}
