import { usePresence } from "~/context/PresenceContext";
import { useViewport } from "~/context/ViewportContext";
import { useViewportTick } from "~/hooks/useViewportTick";

/** Remote cursors as a DOM overlay, positioned via the viewport's world→screen transform. */
export function PresenceOverlay() {
  const { users } = usePresence();
  const bridge = useViewport();
  useViewportTick(bridge);

  const viewport = bridge.getViewport();

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {users.map((user) => {
        if (!user.cursor || !viewport) return null;
        const screen = viewport.toScreen(user.cursor);
        return (
          <div
            key={user.clientId}
            className="absolute"
            style={{ left: screen.x, top: screen.y, transform: "translate(-2px, -2px)" }}
          >
            <svg width="18" height="18" viewBox="0 0 18 18">
              <path d="M2 2 L16 7 L9 9 L7 16 Z" fill={user.color} stroke="#000" strokeWidth="1" />
            </svg>
            <div
              className="mt-1 px-1.5 py-0.5 rounded text-xs text-white whitespace-nowrap"
              style={{ backgroundColor: user.color }}
            >
              {user.name}
            </div>
          </div>
        );
      })}
    </div>
  );
}
