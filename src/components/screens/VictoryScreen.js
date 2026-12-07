import React from 'react';
import { useGameContext } from '../../contexts/GameContext';
import { cardsData } from '../../data/cards';
import './ResultScreen.css';

const findCard = (cardId) => cardsData.find((card) => card.id === cardId);

const VictoryScreen = () => {
  const { player, currentEnemy, floor, gold, reward, chooseRewardCard, continueAdventure } = useGameContext();
  const picked = reward?.pickedCardId ? findCard(reward.pickedCardId) : null;

  return (
    <div className="result-screen victory">
      <h2 className="result-title">勝利！</h2>

      <div className="result-summary">
        <p className="result-message">你擊敗了 {currentEnemy.name}！</p>
        <div className="character-stats">
          <div className="stat-row">
            <span className="stat-label">樓層:</span>
            <span className="stat-value">{floor}</span>
          </div>
          <div className="stat-row">
            <span className="stat-label">你的生命值:</span>
            <span className="stat-value">{player.currentHealth} / {player.maxHealth}</span>
          </div>
          <div className="stat-row">
            <span className="stat-label">敵人生命值:</span>
            <span className="stat-value">0 / {currentEnemy.maxHealth}</span>
          </div>
        </div>
      </div>

      {reward && (
        <div className="rewards-section">
          <h3 className="rewards-title">獎勵</h3>
          <div className="rewards-list">
            <div className="reward-item">
              <div className="reward-icon gold"></div>
              <span className="reward-description">+{reward.gold} 金幣</span>
            </div>
          </div>
          <p className="reward-total">目前金幣：{gold}</p>

          <div className="reward-cards" role="group" aria-label="選擇一張卡牌加入牌組">
            {reward.cardChoices.map(findCard).map((card) => (
              <button
                key={card.id}
                type="button"
                className={`reward-card ${reward.pickedCardId === card.id ? 'picked' : ''}`}
                disabled={Boolean(reward.pickedCardId)}
                onClick={() => chooseRewardCard(card.id)}
              >
                <span className="reward-card-name">{card.name}</span>
                <span className="reward-card-cost">能量 {card.energy}</span>
                <span className="reward-card-description">{card.description}</span>
              </button>
            ))}
          </div>
          <p className="reward-hint">
            {picked ? `已加入牌組：${picked.name}` : '選一張卡牌加入牌組，或直接繼續（略過）'}
          </p>
        </div>
      )}

      <button className="continue-button" onClick={continueAdventure}>
        繼續冒險
      </button>
    </div>
  );
};

export default VictoryScreen;
