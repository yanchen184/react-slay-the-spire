import React from 'react';
import { useGameContext } from '../../contexts/GameContext';
import PlayerStats from '../combat/PlayerStats';
import EnemyStats from '../combat/EnemyStats';
import Hand from '../combat/Hand';
import CombatLog from '../combat/CombatLog';
import EndTurnButton from '../combat/EndTurnButton';
import EnergyDisplay from '../combat/EnergyDisplay';
import './CombatScreen.css';

const CombatScreen = () => {
  const { 
    player, 
    currentEnemy, 
    hand, 
    energy, 
    maxEnergy,
    isPlayerTurn, 
    combatLog,
    floor,
    gold,
    playCard,
    endTurn
  } = useGameContext();

  // 確保數據載入
  if (!player || !currentEnemy) {
    return <div className="loading">載入戰鬥中...</div>;
  }

  // 處理卡牌點擊
  const handleCardPlay = (card) => {
    if (!isPlayerTurn || energy < card.energy) return;
    playCard(card);
  };

  // 處理結束回合
  const handleEndTurn = () => {
    if (isPlayerTurn) {
      endTurn();
    }
  };

  return (
    <div className="combat-screen">
      <div className="combat-header">
        <div className="turn-info">
          <span className="turn-label">當前回合: </span>
          <span className="turn-value">{isPlayerTurn ? '玩家' : '敵人'}</span>
        </div>
        <div className="run-info">
          <span>第 {floor} 層</span>
          <span>💰 {gold}</span>
        </div>
        <EnergyDisplay energy={energy} maxEnergy={maxEnergy} />
      </div>

      <div className="battlefield">
        <div className="player-area">
          <PlayerStats player={player} />
        </div>
        
        <div className="enemy-area">
          <EnemyStats enemy={currentEnemy} player={player} />
        </div>
      </div>
      
      <div className="combat-footer">
        <div className="log-container">
          <CombatLog log={combatLog} />
        </div>
        
        <div className="hand-container">
          <Hand cards={hand} onCardPlay={handleCardPlay} energy={energy} />
        </div>
        
        <div className="actions-container">
          <EndTurnButton onClick={handleEndTurn} disabled={!isPlayerTurn} />
        </div>
      </div>
    </div>
  );
};

export default CombatScreen;