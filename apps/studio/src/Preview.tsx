import type { FrameMessage, ShowMessage } from '@visual-forge/fake-host/messages';
import type { LayoutSpec, Row } from '@visual-forge/spec';
import { useEffect, useRef, useState } from 'react';

interface Props {
  spec: LayoutSpec;
  rows: Row[];
  mode?: ShowMessage['mode'];
  theme?: ShowMessage['theme'];
  empty?: boolean;
  regionScript?: string;
  title: string;
  onErrors?(errors: string[]): void;
}

/**
 * The kernel in a sandboxed frame: scripts allowed, same-origin access denied. Power BI isolates visuals the same way,
 * and it keeps region code an agent wrote away from the studio.
 */
export function Preview({ spec, rows, mode = 'design', theme = 'light', empty = false, regionScript, title, onErrors }: Props) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const errors = useRef(onErrors);
  errors.current = onErrors;

  useEffect(() => {
    const listen = (e: MessageEvent<FrameMessage>) => {
      if (e.source !== frame.current?.contentWindow) return;
      if (e.data.type === 'ready') setReady(true);
      if (e.data.type === 'rendered') errors.current?.(e.data.errors);
    };
    window.addEventListener('message', listen);
    return () => window.removeEventListener('message', listen);
  }, []);

  useEffect(() => {
    if (!ready) return;
    const message: ShowMessage = { type: 'show', spec, rows, mode, theme, empty, regionScript };
    // The frame's origin is opaque, so no target origin can be named. It only ever holds our own page.
    frame.current?.contentWindow?.postMessage(message, '*');
  }, [ready, spec, rows, mode, theme, empty, regionScript]);

  return <iframe ref={frame} className="preview" title={title} src="/preview" sandbox="allow-scripts" />;
}
