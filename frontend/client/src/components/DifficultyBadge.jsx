import { DIFFICULTY_CLS } from '../lib/format';

export default function DifficultyBadge({ difficulty }) {
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-medium capitalize ${DIFFICULTY_CLS[difficulty] ?? ''}`}>
      {difficulty}
    </span>
  );
}
