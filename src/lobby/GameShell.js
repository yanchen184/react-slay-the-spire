import React, { useEffect, useState } from 'react';
import App from '../App';
import { GameProvider } from '../contexts/GameContext';
import { LobbyGameProvider, useLobby } from '../contexts/LobbyGameProvider';
import LobbyAccountBar from './LobbyAccountBar';
import { LOBBY_ORIGIN, SPIRE_API } from './lobbyClient';

/** 有服務端時預設大廳帳號（大廳卡片只能連到網站根目錄）；`#local` 是本機遊玩。 */
const currentMode = () => (SPIRE_API && window.location.hash !== '#local' ? 'lobby' : 'local');

function ModeTabs({ mode }) {
  return (
    <nav className="mode-tabs" aria-label="遊玩模式">
      <a href="#local" data-testid="mode-local" aria-current={mode === 'local' ? 'page' : undefined}>本機遊玩</a>
      <a href="#lobby" data-testid="mode-lobby" aria-current={mode === 'lobby' ? 'page' : undefined}>大廳帳號</a>
      <a href={LOBBY_ORIGIN} data-testid="back-to-lobby" className="mode-tabs-exit">← 回遊戲王大廳</a>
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
