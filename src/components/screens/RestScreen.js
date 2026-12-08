import React from 'react';
import { useGameContext } from '../../contexts/GameContext';
import { FLOOR_PLAN, REST_HEAL_RATIO } from '../../game/reducer';
import './ResultScreen.css';

const RestScreen = () => {
  const { player, floor, gold, piles, rest } = useGameContext();
  const heal = Math.min(player.maxHealth - player.currentHealth, Math.floor(player.maxHealth * REST_HEAL_RATIO));

  return (
    <div className="result-screen rest">
      <h2 className="result-title">營火</h2>
      <p className="result-message">第 {floor} / {FLOOR_PLAN.length} 層，在營火旁稍作休息。</p>

      <div className="character-stats">
        <div className="stat-row">
          <span className="stat-label">生命值</span>
          <span className="stat-value">{player.currentHealth} / {player.maxHealth}</span>
        </div>
        <div className="stat-row">
          <span className="stat-label">金幣</span>
          <span className="stat-value">{gold}</span>
        </div>
        <div className="stat-row">
          <span className="stat-label">牌組</span>
          <span className="stat-value">{piles.deck} 張</span>
        </div>
      </div>

      <button className="continue-button" onClick={rest}>
        休息：回復 {heal} 點生命
      </button>
    </div>
  );
};

export default RestScreen;
