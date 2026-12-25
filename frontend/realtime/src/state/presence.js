/** Who's online. One user can have several tabs (sockets) open. */
export class Presence {
  constructor() {
    this.users = new Map(); // userId -> { userId, username, sockets: Set<socketId> }
  }
  add(user, socketId) {
    const entry = this.users.get(user.userId) ?? { ...user, sockets: new Set() };
    entry.sockets.add(socketId);
    this.users.set(user.userId, entry);
    return entry.sockets.size === 1; // true = this user just came online
  }
  remove(userId, socketId) {
    const entry = this.users.get(userId);
    if (!entry) return true;
    entry.sockets.delete(socketId);
    if (entry.sockets.size === 0) {
      this.users.delete(userId);
      return true; // user went fully offline
    }
    return false;
  }
  isOnline(userId) {
    return this.users.has(userId);
  }
  list() {
    return [...this.users.values()].map(({ userId, username }) => ({ userId, username }));
  }
}
