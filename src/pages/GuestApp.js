import React, { useState, useEffect, useRef } from 'react';
import { Pencil, ChevronDown, RotateCcw } from 'lucide-react';
import { supabase } from '../services/supabaseClient';
import { showToast, showConfirm } from '../services/alertService';
import { getGuestProfile, clearGuestProfile, getProfileDaysLeft } from '../services/guestProfile';
import { AVATARS } from '../assets/christmasAvatars';
import ProfileSetup from '../components/ProfileSetup';
import Home from '../components/Home';
import Lobby from '../components/Lobby';
import GameArea from '../components/GameArea';
import ParticipantTree from '../components/ParticipantTree';

function GuestApp() {
  const [guestProfile, setGuestProfile] = useState(null);
  const [profileChecked, setProfileChecked] = useState(false);
  const [editingProfile, setEditingProfile] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const [roomId, setRoomId]           = useState(null);
  const [roomData, setRoomData]       = useState(null);
  const [participants, setParticipants] = useState([]);
  const [myParticipant, setMyParticipant] = useState(null);

  const menuRef = useRef(null);

  // --- CHECK PROFILE ON LOAD ---
  useEffect(() => {
    const profile = getGuestProfile();
    setGuestProfile(profile);
    setProfileChecked(true);
  }, []);

  // --- CLOSE PROFILE MENU ON OUTSIDE CLICK ---
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // --- ROOM LISTENER ---
  useEffect(() => {
    if (!roomId || !guestProfile) return;

    fetchRoomData();

    const participantChannel = supabase
      .channel(`participants_${roomId}`)
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'participants',
        filter: `room_id=eq.${roomId}`,
      }, () => fetchParticipants())
      .subscribe();

    const roomChannel = supabase
      .channel(`room_state_${roomId}`)
      .on('postgres_changes', {
        event: 'UPDATE', schema: 'public', table: 'rooms',
        filter: `id=eq.${roomId}`,
      }, (payload) => setRoomData(payload.new))
      .subscribe();

    return () => {
      supabase.removeChannel(participantChannel);
      supabase.removeChannel(roomChannel);
    };
    // eslint-disable-next-line
  }, [roomId, guestProfile]);

  const fetchRoomData = async () => {
    const { data: r } = await supabase.from('rooms').select('*').eq('id', roomId).single();
    if (r) setRoomData(r);
    fetchParticipants();
  };

  const fetchParticipants = async () => {
    const { data: p } = await supabase
      .from('participants').select('*')
      .eq('room_id', roomId)
      .order('joined_at', { ascending: true });
    if (p) {
      setParticipants(p);
      const me = p.find(user => user.guest_id === guestProfile.id);
      setMyParticipant(me);
    }
  };

  const handleLeaveRoom = () => {
    setRoomId(null);
    setRoomData(null);
    setParticipants([]);
    setMyParticipant(null);
  };

  const handleProfileComplete = async (profile) => {
    setGuestProfile(profile);
    setEditingProfile(false);

    // Keep active room participant row in sync if already joined
    if (myParticipant) {
      const avatarUrl = AVATARS.find(a => a.id === profile.avatarId)?.url || '';
      await supabase
        .from('participants')
        .update({ name: profile.name, avatar_url: avatarUrl })
        .eq('id', myParticipant.id);
      showToast('Profile updated', 'success');
    }
  };

  const handleResetProfile = () => {
    clearGuestProfile();
    setMenuOpen(false);
    setEditingProfile(false);
    handleLeaveRoom();
    setGuestProfile(null);
  };

  // --- GAME ACTIONS ---
  const actions = {
    startGame: async () => {
      await supabase.from('rooms').update({ is_started: true, reveal_phase: false }).eq('id', roomId);
      showToast('Game started', 'success');
    },
    updatePriceRule: async (val) => {
      await supabase.from('rooms').update({ price_rule: val }).eq('id', roomId);
      showToast('Budget updated', 'success');
    },
    saveWishlist: async (val) => {
      await supabase.from('participants').update({ wishlist: val }).eq('id', myParticipant.id);
    },
    pickNumber: async (num) => {
      const active = participants.find(p => p.picked_number === null);
      if (active?.id !== myParticipant?.id) return showToast('Wait your turn', 'warning');
      if (participants.some(p => p.picked_number === num)) return showToast('That number is already taken', 'error');
      await supabase.from('participants').update({ picked_number: num }).eq('id', myParticipant.id);
      showToast(`Picked #${num}`, 'success');
    },
    revealAll: async () => {
      const confirmed = await showConfirm(
        'Reveal results?',
        'This will show everyone who got who. There is no going back.'
      );
      if (confirmed) {
        await supabase.from('rooms').update({ reveal_phase: true }).eq('id', roomId);
      }
    },
    resetGame: async () => {
      const confirmed = await showConfirm(
        'Reset game?',
        'This clears all picked numbers and restarts the lobby.',
        'Reset'
      );
      if (confirmed) {
        await supabase.from('rooms').update({ is_started: false, reveal_phase: false, price_rule: 'Open budget' }).eq('id', roomId);
        await supabase.from('participants').update({ picked_number: null }).eq('room_id', roomId);
        showToast('Game reset', 'info');
      }
    },
  };

  // --- DERIVED STATE ---
  const isHost        = roomData?.host_id === guestProfile?.id;
  const activePlayer  = participants.find(p => p.picked_number === null);
  const isMyTurn      = activePlayer?.id === myParticipant?.id;
  const isGameOver    = participants.length > 0 && !activePlayer;
  const myBroughtGift = myParticipant ? participants.findIndex(p => p.id === myParticipant.id) + 1 : -1;

  const currentAvatarUrl = guestProfile
    ? AVATARS.find(a => a.id === guestProfile.avatarId)?.url || ''
    : '';
  const daysLeft = guestProfile ? getProfileDaysLeft() : 0;

  // --- RENDER ---
  if (!profileChecked) return null;

  return (
    <div className="App">
      <nav className="navbar">
        <img src="/logo.png" alt="Gift Exchange" className="logo-image" onError={(e) => e.target.style.display = 'none'} />
        <div className="navbar-actions" style={{ display: 'flex', gap: '8px', alignItems: 'center', minWidth: 0 }}>
          {roomId && (
            <button className="logout leave-room" onClick={handleLeaveRoom}>Leave room</button>
          )}

          {guestProfile && !editingProfile && (
            <div ref={menuRef} style={{ position: 'relative' }}>
              <button
                className="logout guest-profile-button"
                onClick={() => setMenuOpen(!menuOpen)}
                aria-expanded={menuOpen}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '6px 12px 6px 6px',
                }}
              >
                {currentAvatarUrl && (
                  <img
                    src={currentAvatarUrl}
                    alt=""
                    style={{
                      width: '24px',
                      height: '24px',
                      borderRadius: '50%',
                      objectFit: 'cover',
                      border: '1.5px solid #2E7D32',
                    }}
                  />
                )}
                <span className="guest-profile-name" style={{ color: '#1a2e1a', fontWeight: 500 }}>{guestProfile.name}</span>
                <ChevronDown size={16} strokeWidth={1.5} style={{ color: '#4a6b4a' }} />
              </button>

              {menuOpen && (
                <div style={{
                  position: 'absolute',
                  right: 0,
                  top: 'calc(100% + 8px)',
                  width: '200px',
                  background: 'white',
                  border: '1px solid #d8e8d8',
                  borderRadius: '12px',
                  boxShadow: '0 8px 24px rgba(26, 46, 26, 0.12)',
                  padding: '8px',
                  zIndex: 50,
                  textAlign: 'left',
                }}>
                  <div style={{
                    padding: '6px 8px 8px 8px',
                    borderBottom: '1px solid #eef5ee',
                    marginBottom: '4px',
                    fontSize: '0.75rem',
                    color: '#7a9a7a',
                  }}>
                    Saved for {daysLeft} {daysLeft === 1 ? 'day' : 'days'}
                  </div>

                  <button
                    type="button"
                    onClick={() => { setMenuOpen(false); setEditingProfile(true); }}
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '8px',
                      border: 'none',
                      background: 'transparent',
                      borderRadius: '8px',
                      cursor: 'pointer',
                      color: '#1a2e1a',
                      fontSize: '0.875rem',
                      fontWeight: 500,
                      fontFamily: 'inherit',
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.background = '#eef5ee'}
                    onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                  >
                    <Pencil size={16} strokeWidth={1.5} style={{ color: '#4a6b4a' }} />
                    <span>Edit profile</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleResetProfile}
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '8px',
                      border: 'none',
                      background: 'transparent',
                      borderRadius: '8px',
                      cursor: 'pointer',
                      color: '#C62828',
                      fontSize: '0.875rem',
                      fontWeight: 500,
                      fontFamily: 'inherit',
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.background = '#fdecea'}
                    onMouseLeave={(e) => e.currentTarget.style.background = 'transparent'}
                  >
                    <RotateCcw size={16} strokeWidth={1.5} />
                    <span>Switch guest</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </nav>

      <div className={`main-content${roomData?.reveal_phase ? ' results-layout' : ''}`}>
        {/* 1. No profile → show setup */}
        {!guestProfile || editingProfile ? (
          <>
            <div className="text-section">
              <ProfileSetup
                existingProfile={editingProfile ? guestProfile : null}
                onComplete={handleProfileComplete}
                onCancel={() => setEditingProfile(false)}
              />
            </div>
            <div className="image-section">
              <img src="/cat-gift.png" alt="Gift Cat" className="hero-image" />
            </div>
          </>
        ) : !roomId ? (
          /* 2. Profile exists, no room → show Home (room entry) */
          <>
            <div className="text-section">
              <Home guestProfile={guestProfile} onJoinRoom={setRoomId} />
            </div>
            <div className="image-section">
              <img src="/cat-gift.png" alt="Gift Cat" className="hero-image" />
            </div>
          </>
        ) : !roomData ? (
          /* 3. Loading room */
          <div style={{ color: '#2E7D32', fontSize: '1.25rem', fontWeight: 500 }}>
            Loading party
          </div>
        ) : (
          /* 4. Inside a room */
          <>
            <div className="text-section">
              {!roomData.is_started ? (
                <Lobby
                  roomCode={roomData.code}
                  players={participants}
                  myPlayer={myParticipant}
                  isHost={isHost}
                  actions={actions}
                  priceRule={roomData.price_rule}
                />
              ) : (
                <GameArea
                  players={participants}
                  myPlayer={myParticipant}
                  isHost={isHost}
                  isGameOver={isGameOver}
                  isRevealed={roomData.reveal_phase}
                  activePlayer={activePlayer}
                  isMyTurn={isMyTurn}
                  myBroughtGift={myBroughtGift}
                  actions={actions}
                />
              )}
            </div>
            {!roomData.reveal_phase && (
              <div className="image-section">
                {!roomData.is_started ? (
                <ParticipantTree players={participants} myPlayer={myParticipant} />
                ) : (
                  <img src="/cat-gift.png" alt="Gift Cat" className="hero-image" />
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default GuestApp;
