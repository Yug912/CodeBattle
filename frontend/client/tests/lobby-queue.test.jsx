import { describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';

// socket: emit is a mock, and server events are fired by the test through the registered handlers
const handlers = {};
const emit = vi.fn();
vi.mock('../src/context/SocketContext', () => ({
  useSocket: () => ({ emit, status: 'connected', online: [], currentRoomId: null, setCurrentRoomId: vi.fn() }),
  useSocketEvent: (event, fn) => {
    handlers[event] = fn;
  },
}));
vi.mock('../src/context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'me', username: 'alice', rating: 1200, wins: 0, losses: 0, draws: 0 } }),
}));
vi.mock('../src/context/ToastContext', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }) }));
const matches = [];
vi.mock('../src/lib/api', () => ({ api: { myMatches: async () => ({ matches }), problems: async () => ({ problems: [] }) } }));
vi.mock('../src/components/WeeklyContestCard', () => ({ default: () => null, useNextWeekly: () => null }));
vi.mock('../src/components/DailyProblemCard', () => ({ default: () => null }));

const { default: Lobby } = await import('../src/pages/Lobby');

describe('Lobby: fair matchmaking status', () => {
  it('shows the rating range from the server and updates it as it widens', async () => {
    emit.mockImplementation(async (ev) => (ev === 'queue:join' ? { ok: true, position: 1, rating: 1200, min: 1100, max: 1300 } : { ok: true }));
    render(<MemoryRouter><Lobby /></MemoryRouter>);
    await userEvent.click(screen.getByRole('button', { name: /quick match/i }));

    expect(emit).toHaveBeenCalledWith('queue:join', { difficulty: 'any' }); // no rating is sent: the server looks it up
    const status = await screen.findByTestId('queue-status');
    expect(status).toHaveTextContent('Searching 1100–1300');
    expect(status).toHaveTextContent(/0:0\d/);

    act(() => handlers['queue:status']({ rating: 1200, min: 1050, max: 1350 }));
    expect(screen.getByTestId('queue-status')).toHaveTextContent('Searching 1050–1350');

    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(emit).toHaveBeenCalledWith('queue:leave');
    expect(screen.queryByTestId('queue-status')).not.toBeInTheDocument();
  });

  it('stays idle when the server says the join was cancelled', async () => {
    emit.mockImplementation(async () => ({ ok: true, queued: false }));
    render(<MemoryRouter><Lobby /></MemoryRouter>);
    await userEvent.click(screen.getByRole('button', { name: /quick match/i }));
    expect(screen.queryByTestId('queue-status')).not.toBeInTheDocument();
  });

  it('shows when a CPU opponent will join', async () => {
    emit.mockImplementation(async () => ({ ok: true, position: 1, rating: 1200, min: 1100, max: 1300, botWaitSec: 30 }));
    render(<MemoryRouter><Lobby /></MemoryRouter>);
    await userEvent.click(screen.getByRole('button', { name: /quick match/i }));
    expect(await screen.findByTestId('bot-hint')).toHaveTextContent(/CPU opponent.*joins in 00:(30|29).*unranked/);
  });

  it('match history: a bot win is a loss, labelled BOT and unranked', async () => {
    matches.push({ id: 'm1', players: ['me'], winnerId: null, botWon: true, unranked: true, bot: { username: 'ByteBot', rating: 1230 }, problemSlug: 'sum-of-two', reason: 'solved', ratingChanges: null });
    render(<MemoryRouter><Lobby /></MemoryRouter>);
    const row = (await screen.findByText('ByteBot')).closest('li');
    expect(row).toHaveTextContent('Loss');
    expect(row).toHaveTextContent('BOT');
    expect(row).toHaveTextContent('solved · unranked');
    matches.length = 0;
  });
});
