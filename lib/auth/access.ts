export function isAuthorized(account: { id: string } | null): boolean {
  return account !== null;
}
