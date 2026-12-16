/**
 * SATWQ // FRONT DOOR — unified login set (server-side only).
 *
 * Carried over 2026-12-15 from the Giles County Karst Atlas gate build,
 * whose courtesy gate has accepted these same accounts under Sheldon's
 * name. Values are SHA-256 hex digests ONLY — of the username after
 * trim + uppercase, and of the password verbatim — exactly as the
 * Karst gate computes them. No plaintext credential exists anywhere in
 * this repo, and these digests never leave the server: this module is
 * imported only by Pages Functions, which are never served as static
 * assets. Account ids are labels for the session token; they are not
 * usernames. `name` is the display name the hub greets by.
 *
 * The blank-username account is the OWNER (Sheldon himself). Its
 * digests carried over unchanged — the account verifies exactly as
 * recorded; the 2026-12-15 repair (his direct order) gave it its proper
 * id and display name after a live report that his login "did not
 * work" (traced to the door's first minutes / form entry, not the
 * digests: the pair verifies in the auth harness and at the live door).
 */
export const ACCOUNTS = [
  { id: 'kristen', name: 'Kristen', u: 'ed67e0e7b0d87904234d85a1a56926f31d0a022ac7782dff27eda3e52338a449', p: '24c3f0ab1e7d240a15ea6c9b23984db234539e971ea8bea4604756bcbb974a62' },
  { id: 'jaredl', name: 'Jared', u: '83fe327b9523ace5f13805828c0c35d25b623b3ee409b42c4ef6420a1cade774', p: '6ed95d8a5b9c6012f79295cfb7e4a6b7625a71003eaa3b76da8845d5f49e909b' },
  { id: 'owner', name: 'Sheldon', u: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855', p: '8d23cf6c86e834a7aa6eded54c26ce2bb2e74903538c61bdd5d2197997ab2f72' },
];
