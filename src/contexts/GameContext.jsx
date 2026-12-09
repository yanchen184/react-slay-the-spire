import React, { createContext, useCallback, useContext, useEffect, useReducer, useRef } from 'react';
import { ACTION_TYPES, GAME_STATE, gameReducer, initialState, pileCounts } from '../game/reducer';
import { randomSeed } from '../game/rng';

export const ENEMY_ACTION_DELAY = 1000;
export const PLAYER_TURN_DELAY = 500;

export const GameContext = createContext();

/** createSeed 決定每局的種子；測試可注入固定種子重現同一局。 */
export const GameProvider = ({ children, createSeed = randomSeed }) => {
  const [state, dispatch] = useReducer(gameReducer, initialState);
  const timers = useRef([]);

  const clearTimers = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  }, []);

  const schedule = useCallback((callback, delay) => {
    const id = setTimeout(() => {
      timers.current = timers.current.filter((t) => t !== id);
      callback();
    }, delay);
    timers.current = [...timers.current, id];
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  const initGame = useCallback(() => {
    clearTimers();
    dispatch({ type: ACTION_TYPES.INIT_GAME });
  }, [clearTimers]);

  const selectCharacter = useCallback((characterId) => {
    dispatch({ type: ACTION_TYPES.SELECT_CHARACTER, payload: characterId });
  }, []);

  const startGame = useCallback(() => {
    clearTimers();
    dispatch({ type: ACTION_TYPES.START_GAME, payload: { seed: createSeed() } });
  }, [clearTimers, createSeed]);

  const playCard = useCallback((card) => {
    dispatch({ type: ACTION_TYPES.PLAY_CARD, payload: card });
  }, []);

  const chooseRewardCard = useCallback((cardId) => {
    dispatch({ type: ACTION_TYPES.CHOOSE_REWARD_CARD, payload: cardId });
  }, []);

  const continueAdventure = useCallback(() => {
    clearTimers();
    dispatch({ type: ACTION_TYPES.CONTINUE_ADVENTURE });
  }, [clearTimers]);

  const rest = useCallback(() => {
    dispatch({ type: ACTION_TYPES.REST });
  }, []);

  const endTurn = useCallback(() => {
    if (!state.isPlayerTurn || state.gameState !== GAME_STATE.COMBAT || timers.current.length > 0) return;
    dispatch({ type: ACTION_TYPES.END_TURN });
    schedule(() => {
      dispatch({ type: ACTION_TYPES.ENEMY_ACTION });
      schedule(() => dispatch({ type: ACTION_TYPES.START_PLAYER_TURN }), PLAYER_TURN_DELAY);
    }, ENEMY_ACTION_DELAY);
  }, [state.isPlayerTurn, state.gameState, schedule]);

  return (
    <GameContext.Provider
      value={{
        ...state,
        piles: pileCounts(state),
        initGame,
        selectCharacter,
        startGame,
        playCard,
        endTurn,
        chooseRewardCard,
        continueAdventure,
        rest,
        restartGame: initGame,
        ACTION_TYPES,
        GAME_STATE
      }}
    >
      {children}
    </GameContext.Provider>
  );
};

export const useGameContext = () => {
  const context = useContext(GameContext);
  if (!context) {
    throw new Error('useGameContext must be used within a GameProvider');
  }
  return context;
};
