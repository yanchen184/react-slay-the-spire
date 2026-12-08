import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ACTION_TYPES, GAME_STATE, initialState, pileCounts } from '../game/reducer';
import { GameContext } from './GameContext';
import {
  describeError,
  fetchMe,
  goToLobbyLogin,
  LobbyApiError,
  lobbyLogout,
  lobbySession,
  newRun,
  sendAction,
} from '../lobby/lobbyClient';

const LobbyContext = createContext(null);

/**
 * 大廳模式：對局存在殺戮尖塔服務端，畫面只送玩家動作，狀態以服務端回應為準。
 * 提供與 GameProvider 相同形狀的 GameContext，原有畫面元件不用改。
 */
export function LobbyGameProvider({ children }) {
  const [status, setStatus] = useState('loading');
  const [player, setPlayer] = useState(null);
  const [stats, setStats] = useState(null);
  const [run, setRun] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const runRef = useRef(null);

  const apply = useCallback((data) => {
    setPlayer(data.player);
    setStats(data.stats);
    setRun(data.run);
    runRef.current = data.run;
  }, []);

  const load = useCallback(async () => {
    setStatus('loading');
    setError('');
    try {
      const user = await lobbySession();
      if (!user) {
        setStatus('signed-out');
        return;
      }
      apply(await fetchMe());
      setStatus('signed-in');
    } catch (err) {
      setError(describeError(err));
      // 大廳本身回 401 代表沒登入；服務端回 401 代表票證被拒，顯示原因並可重試。
      const lobbySignedOut = err?.status === 401 && !(err instanceof LobbyApiError);
      setStatus(lobbySignedOut ? 'signed-out' : 'unavailable');
    }
  }, [apply]);

  useEffect(() => {
    load();
  }, [load]);

  const perform = useCallback(async (request) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError('');
    try {
      apply(await request());
    } catch (err) {
      setError(describeError(err));
      if (err?.status === 409) {
        try {
          apply(await fetchMe());
        } catch {
          // 重新讀取失敗時保留原畫面，錯誤訊息已顯示。
        }
      }
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [apply]);

  const act = useCallback((type, payload) => perform(() => sendAction(runRef.current?.id, type, payload)), [perform]);

  const startNewRun = useCallback(() => perform(newRun), [perform]);

  const selectCharacter = useCallback((characterId) => perform(async () => {
    const current = runRef.current?.gameState === GAME_STATE.START ? runRef.current : (await newRun()).run;
    return sendAction(current.id, ACTION_TYPES.SELECT_CHARACTER, characterId);
  }), [perform]);

  const logout = useCallback(async () => {
    setError('');
    try {
      await lobbyLogout();
      setPlayer(null);
      setStats(null);
      setRun(null);
      runRef.current = null;
      setStatus('signed-out');
    } catch (err) {
      setError(describeError(err));
    }
  }, []);

  const login = useCallback(() => {
    goToLobbyLogin().catch((err) => setError(describeError(err)));
  }, []);

  const game = useMemo(() => ({
    ...(run ?? { ...initialState, piles: pileCounts(initialState) }),
    initGame: startNewRun,
    restartGame: startNewRun,
    selectCharacter,
    startGame: () => act(ACTION_TYPES.START_GAME),
    playCard: (card) => act(ACTION_TYPES.PLAY_CARD, card.instanceId),
    endTurn: () => act(ACTION_TYPES.END_TURN),
    chooseRewardCard: (cardId) => act(ACTION_TYPES.CHOOSE_REWARD_CARD, cardId),
    continueAdventure: () => act(ACTION_TYPES.CONTINUE_ADVENTURE),
    rest: () => act(ACTION_TYPES.REST),
    ACTION_TYPES,
    GAME_STATE,
  }), [run, startNewRun, selectCharacter, act]);

  const lobby = useMemo(
    () => ({ status, player, stats, error, busy, login, logout, retry: load }),
    [status, player, stats, error, busy, login, logout, load],
  );

  return (
    <LobbyContext.Provider value={lobby}>
      <GameContext.Provider value={game}>{children}</GameContext.Provider>
    </LobbyContext.Provider>
  );
}

export function useLobby() {
  const context = useContext(LobbyContext);
  if (!context) throw new Error('useLobby must be used within a LobbyGameProvider');
  return context;
}
