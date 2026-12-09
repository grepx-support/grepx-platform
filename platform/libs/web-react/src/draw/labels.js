/*
 * From Wickline (https://github.com/grepx-support/wickline), public/js/point-editor.js (its label rules only - the
 * points editor itself, an HTML popover, is not taken: React screens edit drawings), MIT License,
 * Copyright (c) 2026 Wickline contributors - see THIRD_PARTY_NOTICES.md. Kept close to the original (imports rewritten).
 */

export const LABEL_TOOLS = new Set(['trend', 'ray', 'extended', 'arrow', 'channel', 'hline', 'hray', 'vline', 'rect']);

/**
 * Where a drawing's label sits unless the user picks a place (issue #18): 'left' | 'center' | 'right'
 * along it (on a vertical line: top / middle / bottom). A horizontal line's label sits at the right
 * edge, a ray's at its start, a rectangle's at its top-left corner, a line's above its middle.
 */
export function labelPosDefault(type) {
  switch (type) {
    case 'hline': return 'right';
    case 'hray': case 'vline': case 'rect': return 'left';
    default: return 'center';
  }
}
