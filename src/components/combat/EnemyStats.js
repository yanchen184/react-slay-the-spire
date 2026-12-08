import React from 'react';
import HealthBar from './HealthBar';
import { enemyAttackDamage } from '../../game/rules';
import { intentKinds } from '../../game/enemyMoves';
import './EnemyStats.css';

const DEBUFFS = [
  { key: 'vulnerable', icon: '💔', label: '易傷' },
  { key: 'weak', icon: '🥀', label: '虛弱' },
  { key: 'poison', icon: '☠️', label: '中毒' }
];

const INTENT = {
  attack: { icon: '⚔️', label: '攻擊' },
  defend: { icon: '🛡️', label: '防禦' },
  buff: { icon: '💪', label: '強化' },
  debuff: { icon: '🌀', label: '施加減益' },
  sleep: { icon: '💤', label: '沉睡' },
  stun: { icon: '💫', label: '暈眩' }
};

const EnemyStats = ({ enemy, player }) => {
  if (!enemy) return null;

  const renderIntent = () => {
    const kinds = intentKinds(enemy.intent);
    if (kinds.length === 0) return null;
    const damage = enemyAttackDamage(enemy, player);
    const hits = enemy.intent.hits ?? 1;
    const parts = kinds.map((kind) => {
      if (kind === 'attack') return `${INTENT[kind].icon} ${damage}${hits > 1 ? `×${hits}` : ''}`;
      if (kind === 'defend') return `${INTENT[kind].icon} ${enemy.intent.block}`;
      return `${INTENT[kind].icon} ${INTENT[kind].label}`;
    });
    const summary = kinds.includes('attack')
      ? `將造成 ${damage * hits} 點傷害`
      : INTENT[kinds[0]].label;

    return (
      <div className={`enemy-intent ${kinds[0]}`} title={`意圖：${enemy.intent.name}（${summary}）`}>
        <div className="intent-name">{enemy.intent.name}</div>
        <div className="intent-text">{parts.join('  ')}</div>
      </div>
    );
  };

  return (
    <div className="enemy-stats">
      <div className="enemy-info">
        <div className="enemy-avatar">
          {/* 使用敵人名稱首字母作為頭像 */}
          <div 
            className="avatar-placeholder"
            style={{ 
              backgroundColor: 
                enemy.difficulty === 'easy' ? '#3498db' :
                enemy.difficulty === 'elite' ? '#9b59b6' : '#e74c3c'
            }}
          >
            {enemy.name.substring(0, 1)}
          </div>
        </div>
        
        <div className="enemy-details">
          <div className="enemy-name-container">
            <h3 className="enemy-name">{enemy.name}</h3>
            {enemy.difficulty === 'elite' && <span className="enemy-tag elite">精英</span>}
            {enemy.difficulty === 'boss' && <span className="enemy-tag boss">BOSS</span>}
          </div>
          <HealthBar 
            currentHealth={enemy.currentHealth} 
            maxHealth={enemy.maxHealth} 
            entity="enemy"
          />
        </div>
      </div>
      
      <div className="enemy-status">
        {renderIntent()}
        
        {enemy.block > 0 && (
          <div className="status-effect block">
            <div className="effect-icon">🛡️</div>
            <span className="effect-value">{enemy.block}</span>
          </div>
        )}
        
        {enemy.strength > 0 && (
          <div className="status-effect strength" title={`力量 ${enemy.strength}`}>
            <div className="effect-icon">💪</div>
            <span className="effect-label">力量</span>
            <span className="effect-value">{enemy.strength}</span>
          </div>
        )}

        {DEBUFFS.filter(({ key }) => enemy[key] > 0).map(({ key, icon, label }) => (
          <div key={key} className={`status-effect ${key}`} title={`${label} ${enemy[key]} 層`}>
            <div className="effect-icon">{icon}</div>
            <span className="effect-label">{label}</span>
            <span className="effect-value">{enemy[key]}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default EnemyStats;
