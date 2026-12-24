// Live play through the claude.ai artifact "room" capability: whoever has this app open right now.
// Only presence is used (anyone in a room may set their own presence), so friends need only view access.
// Nothing here is trusted: every move is re-validated with chess.js (see friendgame.ts).

export interface Peer { peer: string; isMe: boolean; sameTab: boolean; presence: Readonly<Record<string, unknown>>; updatedAt: number }
export interface PeersChange { peers: readonly Peer[] }
export interface NamedRoom {
  name: string;
  presence(patch: Record<string, unknown>): Promise<void>;
  peers(): readonly Peer[];
  onPeers(fn: (c: PeersChange) => void, onError?: (e: { code: string }) => void): () => void;
  connected(): boolean;
  onConnection(fn: (c: boolean) => void): () => void;
  leave(): Promise<void>;
}
export interface Room extends Omit<NamedRoom, 'name' | 'leave'> { join(name: string): Promise<NamedRoom> }

declare global { interface Window { claude?: { use?: (name: string) => Promise<unknown> } } }

let roomPromise: Promise<Room | null> | null = null;
/** The room, or null when this copy of the app runs outside claude.ai (or the viewer cannot connect). */
export function getRoom(): Promise<Room | null> {
  if (!roomPromise) {
    roomPromise = (async () => {
      const use = window.claude?.use;
      if (typeof use !== 'function') return null;
      try { return ((await use('room')) as Room | null) ?? null; } catch { return null; }
    })();
  }
  return roomPromise;
}

/** True when the page is opened inside the claude.ai artifact viewer (so the room may exist). */
export const insideArtifact = () => typeof window.claude?.use === 'function';
