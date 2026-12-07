import { format } from 'date-fns';
import { ACTIVITY_LEVEL_CLASS, activityLevel, dateKey, type ActivityDay } from '@/lib/activity';
import { cn } from '@/lib/utils';

function parseDay(date: string): Date {
  return new Date(date + 'T00:00:00');
}

export function WeekStrip({ days }: { days: ActivityDay[] }) {
  const today = dateKey(new Date());

  return (
    <div className="grid grid-cols-7 gap-1.5">
      {days.map((day) => {
        const level = activityLevel(day.reviewed);
        const isToday = day.date === today;
        const date = parseDay(day.date);

        return (
          <div
            key={day.date}
            title={`${format(date, 'EEE d MMM')} — ${day.solved} solved, ${day.reviewed} reviews`}
            className={cn(
              'rounded-xl border p-2 text-center transition',
              ACTIVITY_LEVEL_CLASS[level],
              isToday && 'ring-1 ring-primary/60'
            )}
          >
            <div className="text-[10px] font-medium uppercase tracking-wide text-white/40">
              {format(date, 'EEE')}
            </div>
            <div className="mt-0.5 font-mono text-base font-semibold leading-none text-white/90">
              {format(date, 'd')}
            </div>
            <div className="mt-1 text-[10px] leading-tight text-white/50">
              {day.reviewed} rev
            </div>
            <div className="text-[10px] leading-tight text-white/30">
              {day.solved > 0 ? `+${day.solved} solved` : '\u00a0'}
            </div>
          </div>
        );
      })}
    </div>
  );
}
