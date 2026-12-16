import { Spinner } from '@fluentui/react-components';
import { useEffect, useRef } from 'react';

/** What a long task is doing, newest line in view. */
export function TaskLog({ label, log, done }: { label: string; log: string[]; done?: boolean }) {
  const end = useRef<HTMLPreElement>(null);
  useEffect(() => { end.current?.scrollTo(0, end.current.scrollHeight); }, [log]);
  return (
    <div className="task">
      {!done && <Spinner size="tiny" label={label} labelPosition="after" />}
      {log.length > 0 && <pre ref={end} aria-live="polite">{log.join('\n')}</pre>}
    </div>
  );
}
