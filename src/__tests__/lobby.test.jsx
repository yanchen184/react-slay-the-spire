import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import GameShell from '../lobby/GameShell';
import { ACTION_TYPES, gameReducer, initialState, pileCounts } from '../game/reducer';
import * as client from '../lobby/lobbyClient';

vi.mock('../lobby/lobbyClient', () => {
  class LobbyApiError extends Error {
    constructor(status, message) {
      super(message);
      this.status = status;
    }
  }
  return {
    SPIRE_API: 'http://api.test',
    LOBBY_ORIGIN: 'http://lobby.test',
    LobbyApiError,
    lobbySession: vi.fn(),
    fetchMe: vi.fn(),
    newRun: vi.fn(),
    sendAction: vi.fn(),
    goToLobbyLogin: vi.fn(() => Promise.resolve()),
    lobbyLogout: vi.fn(() => Promise.resolve()),
    describeError: (error) => error.message,
  };
});

const PLAYER = { id: 'user-a', name: '阿明' };
const STATS = { runs: 2, deaths: 1, combatsWon: 3, bestFloor: 4 };

/** 服務端回傳的對局：沒有牌堆內容，只有張數。 */
function view(state, id = 'run-1') {
  const { deck, drawPile, discardPile, exhaustPile, seed, rng, ...rest } = state;
  return { ...rest, id, piles: pileCounts(state) };
}

const startState = { ...initialState, deck: [], drawPile: [], discardPile: [] };
const combatState = () => {
  const selected = gameReducer(initialState, { type: ACTION_TYPES.SELECT_CHARACTER, payload: 'ironclad' });
  return gameReducer(selected, { type: ACTION_TYPES.START_GAME, payload: { seed: 1 } });
};

async function renderLobby() {
  window.location.hash = '#lobby';
  render(<GameShell />);
  await screen.findByRole('region', { name: '遊戲王大廳帳號' });
}

beforeEach(() => {
  client.goToLobbyLogin.mockResolvedValue(undefined);
  client.lobbyLogout.mockResolvedValue(undefined);
  window.location.hash = '';
});

describe('模式切換', () => {
  it('網址沒有 hash 時預設大廳帳號模式', async () => {
    client.lobbySession.mockResolvedValue(null);
    render(<GameShell />);
    expect(screen.getByTestId('mode-lobby')).toHaveAttribute('aria-current', 'page');
    expect(await screen.findByTestId('lobby-login-button')).toBeInTheDocument();
    expect(screen.queryByText('選擇你的角色')).not.toBeInTheDocument();
  });

  it('#local 是本機模式，不連大廳，原有選角畫面照常', () => {
    window.location.hash = '#local';
    render(<GameShell />);
    expect(screen.getByTestId('mode-local')).toHaveAttribute('aria-current', 'page');
    expect(screen.getByText('選擇你的角色')).toBeInTheDocument();
    expect(client.lobbySession).not.toHaveBeenCalled();
  });
});

describe('大廳模式', () => {
  it('未登入只顯示登入按鈕，不顯示遊戲', async () => {
    client.lobbySession.mockResolvedValue(null);
    await renderLobby();
    const button = await screen.findByTestId('lobby-login-button');
    expect(screen.queryByText('選擇你的角色')).not.toBeInTheDocument();
    fireEvent.click(button);
    expect(client.goToLobbyLogin).toHaveBeenCalled();
  });

  it('登入後名稱唯讀、顯示戰績，續玩服務端的對局', async () => {
    client.lobbySession.mockResolvedValue(PLAYER);
    client.fetchMe.mockResolvedValue({ player: PLAYER, stats: STATS, run: view(combatState()) });
    await renderLobby();

    const name = await screen.findByTestId('lobby-player-name');
    expect(name).toHaveValue('阿明');
    expect(name).toHaveAttribute('readonly');
    expect(screen.getByTestId('lobby-stats')).toHaveTextContent('勝場3');
    expect(screen.getByText('當前回合:')).toBeInTheDocument();
  });

  it('選角先開新局再送角色；出牌只送 instanceId', async () => {
    client.lobbySession.mockResolvedValue(PLAYER);
    client.fetchMe.mockResolvedValue({ player: PLAYER, stats: STATS, run: null });
    client.newRun.mockResolvedValue({ player: PLAYER, stats: STATS, run: view(startState) });
    const selected = gameReducer(initialState, { type: ACTION_TYPES.SELECT_CHARACTER, payload: 'ironclad' });
    client.sendAction.mockResolvedValueOnce({ player: PLAYER, stats: STATS, run: view(selected) });
    await renderLobby();

    fireEvent.click(await screen.findByText('鐵甲戰士'));
    await waitFor(() => expect(client.sendAction).toHaveBeenCalledWith('run-1', 'SELECT_CHARACTER', 'ironclad'));
    expect(client.newRun).toHaveBeenCalledTimes(1);

    const combat = combatState();
    client.sendAction.mockResolvedValueOnce({ player: PLAYER, stats: STATS, run: view(combat) });
    fireEvent.click(screen.getByText(/開始/));
    await screen.findByText('當前回合:');

    const card = combat.hand.find((c) => c.energy <= combat.energy);
    client.sendAction.mockResolvedValueOnce({ player: PLAYER, stats: STATS, run: view(combat) });
    const cardEl = screen.getAllByText(card.name)[0];
    fireEvent.click(cardEl);
    fireEvent.click(cardEl);
    await waitFor(() => expect(client.sendAction).toHaveBeenLastCalledWith('run-1', 'PLAY_CARD', expect.any(String)));
    const sentId = client.sendAction.mock.calls.at(-1)[2];
    expect(combat.hand.some((c) => c.instanceId === sentId)).toBe(true);
  });

  it('對局被取代（409）時顯示原因並重新讀取', async () => {
    client.lobbySession.mockResolvedValue(PLAYER);
    client.fetchMe.mockResolvedValue({ player: PLAYER, stats: STATS, run: view(combatState()) });
    client.sendAction.mockRejectedValue(new client.LobbyApiError(409, '這局已不存在或已被取代'));
    await renderLobby();
    await screen.findByText('當前回合:');

    fireEvent.click(screen.getByText('結束回合'));
    expect(await screen.findByTestId('lobby-error')).toHaveTextContent('這局已不存在或已被取代');
    await waitFor(() => expect(client.fetchMe).toHaveBeenCalledTimes(2));
  });

  it('伺服器連不上時可以重試', async () => {
    client.lobbySession.mockRejectedValueOnce(new Error('連不上')).mockResolvedValue(null);
    await renderLobby();
    fireEvent.click(await screen.findByTestId('lobby-retry'));
    expect(await screen.findByTestId('lobby-login-button')).toBeInTheDocument();
  });

  it('服務端拒絕票證時顯示原因，不誤判成未登入', async () => {
    client.lobbySession.mockResolvedValue(PLAYER);
    client.fetchMe.mockRejectedValue(new client.LobbyApiError(401, '票證簽章無效'));
    await renderLobby();
    expect(await screen.findByTestId('lobby-error')).toHaveTextContent('票證簽章無效');
    expect(screen.getByTestId('lobby-account')).toHaveAttribute('data-status', 'unavailable');
    expect(screen.queryByTestId('lobby-login-button')).not.toBeInTheDocument();
  });

  it('登出後回到未登入', async () => {
    client.lobbySession.mockResolvedValue(PLAYER);
    client.fetchMe.mockResolvedValue({ player: PLAYER, stats: STATS, run: null });
    await renderLobby();
    fireEvent.click(await screen.findByTestId('lobby-logout-button'));
    expect(client.lobbyLogout).toHaveBeenCalled();
    expect(await screen.findByTestId('lobby-login-button')).toBeInTheDocument();
    expect(screen.queryByTestId('lobby-player-name')).not.toBeInTheDocument();
  });
});
