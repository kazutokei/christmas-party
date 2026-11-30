import React from 'react';

function AdminControls({ isRevealed, actions, canViewMasterList, showMasterList, onToggleMasterList, hasSecretResult }) {
  return (
    <div style={{
      background: '#f5faf5',
      padding: '20px',
      borderRadius: '16px',
      marginBottom: '24px',
      border: '1px solid #d8e8d8',
    }}>
      <p style={{
        margin: '0 0 12px 0',
        fontSize: '0.8rem',
        fontWeight: 500,
        color: '#4a6b4a',
      }}>
        Host controls
      </p>

      {!isRevealed ? (
        <button
          className="btn-primary"
          onClick={actions.revealAll}
          style={{ background: '#C62828' }}
        >
          Reveal all results
        </button>
      ) : (
        <div style={{
          padding: '12px 16px',
          background: '#eef5ee',
          color: '#2E7D32',
          borderRadius: '10px',
          fontWeight: 600,
          textAlign: 'center',
          border: '1px solid #d8e8d8',
        }}>
          Results are live
        </div>
      )}

      {canViewMasterList && (
        <button
          className="btn-secondary"
          onClick={onToggleMasterList}
          style={{ marginTop: '12px' }}
        >
          {showMasterList && hasSecretResult ? 'View my secret result' : showMasterList ? 'View participant results' : 'View master list'}
        </button>
      )}

      <button
        className="btn-secondary"
        onClick={actions.resetGame}
        style={{ marginTop: '12px' }}
      >
        Reset game
      </button>
    </div>
  );
}

export default AdminControls;
