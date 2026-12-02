export type PeekOrientation = "peek-from-right" | "peek-from-left";

export interface RobotAnchor {
  id: string;
  label: string;
  orientation: PeekOrientation;
  /** CSS fixed coordinates */
  style: {
    top?: string;
    bottom?: string;
    left?: string;
    right?: string;
  };
  zIndex: number;
}

/**
 * Computes safe, non-obstructive hiding/peeking anchors for the current viewport.
 * - Desktop (>= 1024px): Sidebar right edge (occluded behind z-40 sidebar),
 *   upper-right edge, mid-right edge, and lower-right edge.
 * - Tablet (640px - 1023px): Upper-right edge, mid-right edge, lower-right edge.
 * - Mobile (< 640px): Compact lower-right edge and mid-right edge away from topbar/controls.
 */
export function getSafeRobotAnchors(viewportWidth: number): RobotAnchor[] {
  if (viewportWidth >= 1024) {
    return [
      {
        id: "screen-right-mid",
        label: "Right Edge",
        orientation: "peek-from-right",
        style: { top: "48%", right: "0px" },
        zIndex: 35,
      },
      {
        id: "sidebar-edge-lower",
        label: "Sidebar Edge",
        orientation: "peek-from-left",
        // Sidebar is w-64 (256px) at z-40; placing at left: 230px & z-30 physically clips the left edge behind the sidebar
        style: { bottom: "96px", left: "234px" },
        zIndex: 30,
      },
      {
        id: "screen-right-upper",
        label: "Top Right Edge",
        orientation: "peek-from-right",
        style: { top: "132px", right: "0px" },
        zIndex: 35,
      },
      {
        id: "sidebar-edge-mid",
        label: "Sidebar Mid",
        orientation: "peek-from-left",
        style: { top: "44%", left: "234px" },
        zIndex: 30,
      },
      {
        id: "screen-right-lower",
        label: "Lower Right",
        orientation: "peek-from-right",
        style: { bottom: "84px", right: "0px" },
        zIndex: 35,
      },
    ];
  }

  if (viewportWidth >= 640) {
    return [
      {
        id: "tablet-right-mid",
        label: "Right Edge",
        orientation: "peek-from-right",
        style: { top: "46%", right: "0px" },
        zIndex: 35,
      },
      {
        id: "tablet-right-lower",
        label: "Lower Right",
        orientation: "peek-from-right",
        style: { bottom: "76px", right: "0px" },
        zIndex: 35,
      },
      {
        id: "tablet-left-lower",
        label: "Lower Left",
        orientation: "peek-from-left",
        style: { bottom: "92px", left: "-10px" },
        zIndex: 35,
      },
    ];
  }

  // Mobile (< 640px): tucked cleanly into safe-area bottom corner so it never occludes card buttons
  return [
    {
      id: "mobile-right-lower",
      label: "Lower Right",
      orientation: "peek-from-right",
      style: { bottom: "calc(10px + env(safe-area-inset-bottom, 0px))", right: "0px" },
      zIndex: 35,
    },
    {
      id: "mobile-right-mid",
      label: "Mid Right",
      orientation: "peek-from-right",
      style: { bottom: "calc(18px + env(safe-area-inset-bottom, 0px))", right: "0px" },
      zIndex: 35,
    },
    {
      id: "mobile-left-lower",
      label: "Lower Left",
      orientation: "peek-from-left",
      style: { bottom: "calc(10px + env(safe-area-inset-bottom, 0px))", left: "-8px" },
      zIndex: 35,
    },
  ];
}

/**
 * Selects a different safe anchor from the previous one whenever possible.
 */
export function pickNextRobotAnchor(
  anchors: RobotAnchor[],
  previousId: string | null,
): RobotAnchor {
  if (anchors.length === 0) {
    return {
      id: "fallback-right",
      label: "Right Edge",
      orientation: "peek-from-right",
      style: { bottom: "84px", right: "0px" },
      zIndex: 35,
    };
  }
  const candidates = anchors.filter((a) => a.id !== previousId);
  const pool = candidates.length > 0 ? candidates : anchors;
  const prevIdx = anchors.findIndex((a) => a.id === previousId);
  if (prevIdx >= 0 && candidates.length > 0) {
    const nextIdx = (prevIdx + 1) % anchors.length;
    const picked = anchors[nextIdx];
    if (picked && picked.id !== previousId) return picked;
  }
  return pool[0];
}
