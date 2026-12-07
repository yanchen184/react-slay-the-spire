import React, { useEffect, useState } from 'react';
import App from '../App';
import { GameProvider } from '../contexts/GameContext';
import { LobbyGameProvider, useLobby } from '../contexts/LobbyGameProvider';
import LobbyAccountBar from './LobbyAccountBar';
import { SPIRE_API } from './lobbyClient';

const currentMode = () => (SPIRE_API && window.location.hash === '#lobby' ? 'lobby' : 'local');

function ModeTabs({ mode }) {
  return (
    <nav className="mode-tabs" aria-label="遊玩模式">
      <a href="#local" data-testid="mode-local" aria-current={mode === 'local' ? 'page' : undefined}>本機遊玩</a>
      <a href="#lobby" data-testid="mode-lobby" aria-current={mode === 'lobby' ? 'page' : undefined}>大廳帳號</a>
    </nav>
  );
}

function LobbyApp({ tabs }) {
  const { status } = useLobby();
  return (
    <App
      toolbar={<>{tabs}<LobbyAccountBar /></>}
      hideGame={status !== 'signed-in'}
    />
  );
}

/** 沒設定 REACT_APP_SPIRE_API 時只有本機模式，畫面與原本相同。 */
export default function GameShell() {
  const [mode, setMode] = useState(currentMode);

  useEffect(() => {
    const onHashChange = () => setMode(currentMode());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const tabs = SPIRE_API ? <ModeTabs mode={mode} /> : null;

  if (mode === 'lobby') {
    return (
      <LobbyGameProvider key="lobby">
        <LobbyApp tabs={tabs} />
      </LobbyGameProvider>
    );
  }
  return (
    <GameProvider key="local">
      <App toolbar={tabs} />
    </GameProvider>
  );
}
