import { format } from 'date-fns';
import { ACTIVITY_LEVEL_CLASS, activityLevel, dateKey, type ActivityDay } from '@/lib/activity';
import { cn } from '@/lib/utils';

function parseDay(date: string): Date {
  return new Date(date + 'T00:00:00');
}

export function ActivityHeatmap({ days }: { days: ActivityDay[] }) {
  const today = dateKey(new Date());

  return (
    <div>
      <div className="overflow-x-auto pb-2">
        <div
          className="grid grid-flow-col gap-1"
          style={{ gridTemplateRows: 'repeat(7, minmax(0, 1fr))', gridAutoColumns: 'minmax(0, 1fr)' }}
        >
          {days.map((day) => {
            const level = activityLevel(day.reviewed);
            const isToday = day.date === today;

            return (
              <div
                key={day.date}
                title={`${format(parseDay(day.date), 'EEE d MMM yyyy')} — ${day.reviewed} reviews, ${day.solved} solved`}
                className={cn(
                  'h-3.5 w-3.5 rounded-[3px] border transition hover:scale-125 hover:border-white/40',
                  ACTIVITY_LEVEL_CLASS[level],
                  isToday && 'ring-1 ring-primary/70'
                )}
              />
            );
          })}
        </div>
      </div>

      <div className="mt-2 flex items-center justify-between text-[10px] text-white/30">
        <span>
          {days.length > 0
            ? format(parseDay(days[0].date), 'd MMM') +
              ' – ' +
              format(parseDay(days[days.length - 1].date), 'd MMM yyyy')
            : ''}
        </span>
        <span className="flex items-center gap-1">
          Less
          {([0, 1, 2, 3, 4] as const).map((level) => (
            <span
              key={level}
              className={cn('h-2.5 w-2.5 rounded-[2px] border', ACTIVITY_LEVEL_CLASS[level])}
            />
          ))}
          More
        </span>
      </div>
    </div>
  );
}
