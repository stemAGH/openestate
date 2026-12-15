import { useEffect, useState } from 'react';

const formatTime = new Intl.DateTimeFormat(undefined, {
  hour: 'numeric',
  minute: '2-digit',
  second: '2-digit',
});

export default function DigitalClock() {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const update = () => setNow(new Date());
    const timer = window.setInterval(update, 1000);
    document.addEventListener('visibilitychange', update);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);

  return (
    <time
      dateTime={now.toISOString()}
      title="Local time on this device"
      className="shrink-0 whitespace-nowrap rounded-md bg-slate-100 px-2.5 py-1 text-sm font-medium tabular-nums text-slate-700"
    >
      {formatTime.format(now)}
    </time>
  );
}
