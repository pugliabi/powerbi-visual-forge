import type { LayoutSpec, Row } from '@visual-forge/spec';

export type ThemeName = 'light' | 'dark' | 'contrast';

/** What the studio tells the preview frame to show. */
export interface ShowMessage {
  type: 'show';
  spec: LayoutSpec;
  rows: Row[];
  /** `design` is the visual alone. `report` puts it in the pretend report. */
  mode: 'design' | 'report';
  theme?: ThemeName;
  empty?: boolean;
  /** Bundled region modules. They only ever run inside the frame. */
  regionScript?: string;
}

export type FrameMessage = { type: 'ready' } | { type: 'rendered'; errors: string[] } | { type: 'event'; name: string; detail: string };
