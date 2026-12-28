// Standalone replacement for the one "@hatch/space-sdk/client" component
// App.tsx uses. A plain safe-area scrim: fixed at the top, never focusable,
// never announced, no timers, no re-renders.
export function SafeAreaTopScrim({ backgroundColor }: { backgroundColor?: string }) {
  return (
    <div
      aria-hidden="true"
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        height: "env(safe-area-inset-top, 0px)",
        backgroundColor: backgroundColor ?? "transparent",
        pointerEvents: "none",
        zIndex: 50,
      }}
    />
  );
}
