import { useId } from 'react';
import { BarChart3 } from 'lucide-react';
import Card from '../../components/ui/Card';
import EmptyState from '../../components/ui/EmptyState';

function UsageChart({ points, conversations = false }) {
  const titleId = useId();
  const title = conversations ? 'Conversations started' : 'Chat messages';
  const total = points.reduce((sum, point) => sum + (conversations ? point.conversations : point.totalMessages), 0);
  const step = Math.max(1, Math.ceil(Math.max(...points.map((point) => conversations ? point.conversations : point.totalMessages)) / 4));
  const yMax = step * 4;
  const left = 42, top = 20, width = 660, height = 164;
  const slot = width / points.length;
  const labels = new Set(Array.from({ length: 5 }, (_, i) => Math.round(i * (points.length - 1) / 4)));
  return <Card className="min-w-0 p-5">
    <h3 id={titleId} className="font-semibold">{title}</h3>
    <p className="mt-1 text-sm text-muted">{total.toLocaleString()} in this period · daily totals in UTC</p>
    {!conversations && <div className="mt-3 flex gap-4 text-xs text-muted"><span><span className="mr-1 inline-block h-2 w-2 rounded bg-accent" />Sent by you</span><span><span className="mr-1 inline-block h-2 w-2 rounded bg-success" />AI replies</span></div>}
    {total === 0 ? <EmptyState icon={BarChart3} title={conversations ? 'No new conversations in this period' : 'No saved messages in this period'} description="Choose another period or start chatting with an agent." /> : <svg viewBox="0 0 720 225" role="img" aria-labelledby={titleId} className="mt-4 w-full">
      {Array.from({ length: 5 }, (_, i) => <g key={i}><line x1={left} x2={left + width} y1={top + height - i * height / 4} y2={top + height - i * height / 4} stroke="var(--ui-line)" /><text x={left - 8} y={top + height - i * height / 4 + 4} textAnchor="end" fill="var(--ui-muted)" fontSize="11">{i * step}</text></g>)}
      {points.map((point, index) => {
        const first = (conversations ? point.conversations : point.userMessages) / yMax * height;
        const second = (conversations ? 0 : point.assistantMessages) / yMax * height;
        const x = left + index * slot + slot * 0.15;
        return <g key={point.date}><title>{point.date}: {conversations ? `${point.conversations} conversations` : `${point.userMessages} sent, ${point.assistantMessages} replies`}</title>
          <rect x={x} y={top + height - first} width={slot * 0.7} height={first} fill="var(--ui-accent)" />
          <rect x={x} y={top + height - first - second} width={slot * 0.7} height={second} fill="var(--ui-success)" />
          {labels.has(index) && <text x={left + (index + 0.5) * slot} y={top + height + 22} textAnchor="middle" fill="var(--ui-muted)" fontSize="11">{point.date.slice(5)}</text>}
        </g>;
      })}
    </svg>}
    <details className="mt-3 text-xs text-muted"><summary className="cursor-pointer">View daily data</summary><div className="mt-2 max-h-56 overflow-auto"><table className="w-full text-left"><caption className="sr-only">{title}, daily UTC values</caption><thead><tr><th scope="col" className="py-1">Date (UTC)</th>{conversations ? <th scope="col">Started</th> : <><th scope="col">Sent</th><th scope="col">AI replies</th></>}</tr></thead><tbody>{points.map((point) => <tr key={point.date}><th scope="row" className="py-1 font-normal">{point.date}</th>{conversations ? <td>{point.conversations}</td> : <><td>{point.userMessages}</td><td>{point.assistantMessages}</td></>}</tr>)}</tbody></table></div></details>
  </Card>;
}
export default function UsageCharts({ points }) {
  return <section aria-label="Chat usage charts" className="grid gap-5 xl:grid-cols-2"><UsageChart points={points} /><UsageChart points={points} conversations /></section>;
}
