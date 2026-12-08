import React from 'react';
import './CombatLog.css';

const CombatLog = ({ log }) => {
  if (!log || log.length === 0) {
    return <div className="empty-log">戰鬥尚未開始</div>;
  }

  return (
    <div className="combat-log">
      {log.map((entry) => (
        <div key={entry.id} className="log-entry">
          <div className="log-message">{entry.message}</div>
          {entry.turn > 0 && <div className="log-time">第 {entry.turn} 回合</div>}
        </div>
      ))}
    </div>
  );
};

export default CombatLog;
