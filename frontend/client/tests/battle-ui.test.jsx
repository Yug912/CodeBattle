import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

vi.mock('canvas-confetti', () => ({ default: vi.fn() }));
vi.mock('../src/lib/sound', () => ({ play: vi.fn(), sound: { muted: true } }));

const { default: confetti } = await import('canvas-confetti');
const { play } = await import('../src/lib/sound');
const { default: ResultModal } = await import('../src/components/ResultModal');
const { default: BattleHeader } = await import('../src/components/BattleHeader');

const players = [
  { userId: 'me', username: 'alice', connected: true },
  { userId: 'opp', username: 'bob', connected: true },
];

describe('ResultModal', () => {
  it('victory: shows the rating change, confetti and the win sound', () => {
    render(
      <ResultModal
        result={{ winnerId: 'me', reason: 'solved' }}
        meId="me"
        players={players}
        ratingChanges={{ me: { before: 1200, after: 1216, delta: 16 } }}
        onClose={() => {}}
        onLobby={() => {}}
      />,
    );
    expect(screen.getByText('Victory!')).toBeInTheDocument();
    expect(screen.getByText('(+16)')).toBeInTheDocument();
    expect(screen.getByText('1216')).toBeInTheDocument();
    expect(confetti).toHaveBeenCalled();
    expect(play).toHaveBeenCalledWith('win');
  });

  it('defeat: names the winner and shows a negative delta', () => {
    render(
      <ResultModal
        result={{ winnerId: 'opp', reason: 'forfeit' }}
        meId="me"
        players={players}
        ratingChanges={{ me: { before: 1200, after: 1184, delta: -16 } }}
        onClose={() => {}}
        onLobby={() => {}}
      />,
    );
    expect(screen.getByText('Defeat')).toBeInTheDocument();
    expect(screen.getByText(/bob won: by forfeit/)).toBeInTheDocument();
    expect(screen.getByText('(-16)')).toBeInTheDocument();
  });

  it('draw, with a placeholder while the rating is still being calculated', async () => {
    const onLobby = vi.fn();
    render(<ResultModal result={{ winnerId: null, reason: 'timeout' }} meId="me" players={players} onClose={() => {}} onLobby={onLobby} />);
    expect(screen.getByText('Draw')).toBeInTheDocument();
    expect(screen.getByLabelText('Calculating rating')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Back to lobby' }));
    expect(onLobby).toHaveBeenCalled();
  });

  it('renders nothing without a result', () => {
    const { container } = render(<ResultModal result={null} meId="me" players={players} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('BattleHeader', () => {
  const base = {
    id: 'R1',
    status: 'in_progress',
    startedAt: Date.now(),
    durationSec: 600,
    players,
    progress: { me: { passed: 3, total: 13, attempts: 2 }, opp: { passed: 0, total: 0, attempts: 0 } },
  };

  it('shows both players, progress and the timer', () => {
    render(<BattleHeader room={base} meId="me" onLeave={() => {}} />);
    expect(screen.getByText('alice')).toBeInTheDocument();
    expect(screen.getByText('3/13')).toBeInTheDocument();
    expect(screen.getByText('· 2 tries')).toBeInTheDocument();
    expect(screen.getByText('no submissions')).toBeInTheDocument();
    expect(screen.getByText(/^(10:00|09:59)$/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Forfeit' })).toBeInTheDocument();
  });

  it('warns when the opponent disconnects', () => {
    const room = { ...base, players: [players[0], { ...players[1], connected: false, disconnectDeadline: Date.now() + 25_000 }] };
    render(<BattleHeader room={room} meId="me" onLeave={() => {}} />);
    expect(screen.getByText(/disconnected \(00:2[45]\)/)).toBeInTheDocument();
  });
});

describe('CPU opponent labels', () => {
  const withBot = [players[0], { userId: 'bot:1', username: 'ByteBot', connected: true, isBot: true, rating: 1230 }];

  it('result: a bot win is a defeat, labelled BOT, and says unranked instead of waiting for a rating', () => {
    render(<ResultModal result={{ winnerId: 'bot:1', reason: 'solved' }} meId="me" players={withBot} unranked onClose={() => {}} onLobby={() => {}} />);
    expect(screen.getByText('Defeat')).toBeInTheDocument();
    expect(screen.getByTestId('bot-badge')).toBeInTheDocument();
    expect(screen.getByTestId('unranked')).toHaveTextContent('Unranked practice match');
    expect(screen.queryByLabelText('Calculating rating')).not.toBeInTheDocument();
  });

  it('battle header: the bot has a BOT badge', () => {
    const room = { id: 'R2', status: 'in_progress', startedAt: Date.now(), durationSec: 600, players: withBot, progress: { 'bot:1': { passed: 3, total: 13, attempts: 1 } } };
    render(<BattleHeader room={room} meId="me" onLeave={() => {}} />);
    expect(screen.getByText(/ByteBot/)).toBeInTheDocument();
    expect(screen.getByTestId('bot-badge')).toBeInTheDocument();
    expect(screen.getByText('3/13')).toBeInTheDocument();
  });
});
