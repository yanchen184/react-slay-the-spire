import React from 'react';
import HealthBar from './HealthBar';
import { ORBS } from '../../game/orbs';
import { relicOf } from '../../game/relics';
import './PlayerStats.css';

// 最右側是下一顆被釋放的充能球（orbs[0]）。
const OrbSlots = ({ orbs, slots }) => {
  const empty = Array.from({ length: Math.max(slots - orbs.length, 0) }, () => null);
  const ordered = [...empty, ...[...orbs].reverse()];
  return (
    <div className="orb-slots" aria-label={`充能球 ${orbs.length}/${slots}`}>
      {ordered.map((type, index) => (type ? (
        <div key={index} className={`orb ${type}`} title={`${ORBS[type].name}球：被動 ${ORBS[type].passive}、釋放 ${ORBS[type].evoke}`}>
          {ORBS[type].icon}
        </div>
      ) : (
        <div key={index} className="orb empty" />
      )))}
    </div>
  );
};

const STATUSES = [
  { key: 'strength', icon: '💪', label: '力量', unit: '' },
  { key: 'dexterity', icon: '🤸', label: '敏捷', unit: '' },
  { key: 'blockNextTurn', icon: '⏳', label: '下回合格擋', unit: '' },
  { key: 'vulnerable', icon: '💔', label: '易傷', unit: ' 回合' },
  { key: 'weak', icon: '🥀', label: '虛弱', unit: ' 回合' }
];

const PlayerStats = ({ player }) => {
  if (!player) return null;
  const relic = relicOf(player);

  return (
    <div className="player-stats">
      <div className="player-info">
        <div className="player-avatar">
          {/* 使用角色首字母作為頭像 */}
          <div 
            className="avatar-placeholder"
            style={{ 
              backgroundColor: 
                player.id === 'ironclad' ? '#e74c3c' :
                player.id === 'silent' ? '#2ecc71' : '#3498db'
            }}
          >
            {player.name.substring(0, 1)}
          </div>
        </div>
        
        <div className="player-details">
          <h3 className="player-name">{player.name}</h3>
          <HealthBar 
            currentHealth={player.currentHealth} 
            maxHealth={player.maxHealth} 
            entity="player"
          />
        </div>
      </div>
      
      <div className="player-status-effects">
        {player.block > 0 && (
          <div className="status-effect block" title={`格擋 ${player.block}`}>
            <div className="effect-icon">🛡️</div>
            <span className="effect-value">{player.block}</span>
          </div>
        )}
        {STATUSES.filter(({ key }) => (player[key] ?? 0) !== 0).map(({ key, icon, label, unit }) => (
          <div key={key} className={`status-effect ${key}`} title={`${label} ${player[key]}${unit}`}>
            <div className="effect-icon">{icon}</div>
            <span className="effect-label">{label}</span>
            <span className="effect-value">{player[key]}</span>
          </div>
        ))}
      </div>

      {relic && (
        <div className="player-relic" title={relic.description}>
          <span className="relic-name">{relic.name}</span>
          <span className="relic-description">{relic.description}</span>
        </div>
      )}

      {player.orbSlots > 0 && <OrbSlots orbs={player.orbs ?? []} slots={player.orbSlots} />}
    </div>
  );
};

export default PlayerStats;
