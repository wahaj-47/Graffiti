import { createContext, useContext, useEffect, useState, type PropsWithChildren } from "react";
import { useYProvider } from "./YContext";

export interface Identity {
  name: string;
  color: string;
}

export interface PresenceUser {
  clientId: number;
  name: string;
  color: string;
  cursor: { x: number; y: number } | null;
}

const ADJECTIVES = ["Swift", "Bold", "Lucky", "Quiet", "Wild", "Neon", "Cosmic", "Rapid", "Gentle", "Brave"];
const NOUNS = ["Otter", "Falcon", "Comet", "Pixel", "Tiger", "Heron", "Viper", "Meteor", "Panda", "Raven"];

const IDENTITY_KEY = "graffiti-identity";

function loadIdentity(): Identity {
  const persistent = typeof localStorage !== "undefined";
  const stored = persistent ? localStorage.getItem(IDENTITY_KEY) : null;
  if (stored) {
    try {
      const parsed = JSON.parse(stored) as Partial<Identity>;
      if (typeof parsed.name === "string" && typeof parsed.color === "string") {
        return { name: parsed.name, color: parsed.color };
      }
    } catch {
      // fall through to a fresh identity
    }
  }

  const name = `${ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)]} ${
    NOUNS[Math.floor(Math.random() * NOUNS.length)]
  }`;
  const color = `hsl(${Math.floor(Math.random() * 360)}, 70%, 60%)`;
  const identity = { name, color };
  if (persistent) localStorage.setItem(IDENTITY_KEY, JSON.stringify(identity));
  return identity;
}

type PresenceContextType = {
  identity: Identity;
  setIdentity: (identity: Identity) => void;
  users: PresenceUser[];
  setCursor: (x: number, y: number) => void;
};

const PresenceContext = createContext<PresenceContextType | null>(null);

export function PresenceProvider({ children }: PropsWithChildren) {
  const provider = useYProvider();
  const [identity, setIdentity] = useState<Identity>(loadIdentity);
  const [users, setUsers] = useState<PresenceUser[]>([]);

  useEffect(() => {
    const awareness = provider.awareness;
    if (!awareness) return;
    awareness.setLocalStateField("user", identity);
    return () => {
      awareness.setLocalStateField("user", null);
      awareness.setLocalStateField("cursor", null);
    };
  }, [provider, identity]);

  useEffect(() => {
    const awareness = provider.awareness;
    if (!awareness) return;
    const read = () => {
      const states = awareness.getStates();
      const next: PresenceUser[] = [];
      states.forEach((state, clientId) => {
        if (clientId === provider.document.clientID) return;
        const user = state.user as Partial<Identity> | null;
        if (!user || typeof user.name !== "string") return;
        const cursor = state.cursor as { x: number; y: number } | null;
        next.push({
          clientId,
          name: user.name,
          color: typeof user.color === "string" ? user.color : "#ffffff",
          cursor: cursor && typeof cursor.x === "number" && typeof cursor.y === "number" ? cursor : null,
        });
      });
      setUsers(next);
    };

    awareness.on("update", read);
    read();
    return () => awareness.off("update", read);
  }, [provider]);

  const setCursor = (x: number, y: number) => {
    if (!provider.awareness) return;
    provider.awareness.setLocalStateField("cursor", { x, y });
  };

  return (
    <PresenceContext.Provider value={{ identity, setIdentity, users, setCursor }}>{children}</PresenceContext.Provider>
  );
}

export function usePresence(): PresenceContextType {
  const context = useContext(PresenceContext);
  if (!context) {
    throw new Error("Presence hooks must be used within a PresenceProvider");
  }
  return context;
}
