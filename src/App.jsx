import React from 'react';
import { useGameContext } from './contexts/GameContext';
import StartScreen from './components/screens/StartScreen';
import CombatScreen from './components/screens/CombatScreen';
import GameOverScreen from './components/screens/GameOverScreen';
import VictoryScreen from './components/screens/VictoryScreen';
import RestScreen from './components/screens/RestScreen';
import ClearedScreen from './components/screens/ClearedScreen';
import { GAME_STATE } from './game/reducer';
import './App.css';

function App({ toolbar = null, hideGame = false }) {
  const { gameState } = useGameContext();

  // 根據不同的遊戲狀態渲染不同的畫面
  const renderGameScreen = () => {
    switch (gameState) {
      case GAME_STATE.START:
        return <StartScreen />;
      case GAME_STATE.COMBAT:
        return <CombatScreen />;
      case GAME_STATE.GAME_OVER:
        return <GameOverScreen />;
      case GAME_STATE.VICTORY:
        return <VictoryScreen />;
      case GAME_STATE.REST:
        return <RestScreen />;
      case GAME_STATE.CLEARED:
        return <ClearedScreen />;
      default:
        return <div className="loading">載入中…</div>;
    }
  };

  return (
    <div className="app">
      <header className="app-header">
        <h1>React 殺戮尖塔</h1>
        <span className="version">v0.3.0</span>
      </header>
      
      {toolbar && <div className="app-toolbar">{toolbar}</div>}

      <main className="game-container">
        {hideGame ? null : renderGameScreen()}
      </main>
      
      <footer className="app-footer">
        <p>&copy; 2026 | React Implementation of Slay the Spire | <a href="https://github.com/yanchen184/react-slay-the-spire" target="_blank" rel="noopener noreferrer">GitHub</a></p>
      </footer>
    </div>
  );
}

export default App;