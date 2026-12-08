import React from 'react';
import { useGameContext } from '../../contexts/GameContext';
import './ResultScreen.css';

const ClearedScreen = () => {
  const { player, currentEnemy, floor, gold, piles, reward, restartGame } = useGameContext();

  return (
    <div className="result-screen cleared">
      <h2 className="result-title">通關！</h2>
      <p className="result-message">你擊敗了 {currentEnemy.name}，登上第 {floor} 層頂端。</p>

      <div className="character-stats">
        <div className="stat-row">
          <span className="stat-label">角色</span>
          <span className="stat-value">{player.name}</span>
        </div>
        <div className="stat-row">
          <span className="stat-label">剩餘生命</span>
          <span className="stat-value">{player.currentHealth} / {player.maxHealth}</span>
        </div>
        <div className="stat-row">
          <span className="stat-label">金幣</span>
          <span className="stat-value">{gold}{reward ? `（本場 +${reward.gold}）` : ''}</span>
        </div>
        <div className="stat-row">
          <span className="stat-label">牌組</span>
          <span className="stat-value">{piles.deck} 張</span>
        </div>
      </div>

      <button className="restart-button" onClick={restartGame}>
        再玩一次
      </button>
    </div>
  );
};

export default ClearedScreen;
