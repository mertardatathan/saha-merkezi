import React, { useEffect, useState } from 'react';
import { api } from '../api';
import FutPlayerCard from './FutPlayerCard';
import {
  CheckCircleIcon,
  LogInIcon,
  MapPinIcon,
  SearchIcon,
  TrashIcon,
  UserIcon,
  UserPlusIcon,
  UsersIcon,
  XIcon,
} from './Icons';
import { Badge, EmptyState, OvrFormDelta, SectionCard } from './ui/Primitives';
import { useI18n } from '../i18n/I18nContext';

function resolveFootLabel(foot, isEn) {
  if (foot === 'Left') return isEn ? 'Left Foot' : 'Sol Ayak';
  if (foot === 'Both') return isEn ? 'Both Feet' : 'Her İki Ayak';
  return isEn ? 'Right Foot' : 'Sağ Ayak';
}

export default function FriendsTab({
  currentUser,
  onOpenAuth,
  onGoProfile,
  notify,
}) {
  const { isEn, t } = useI18n();
  const [friendsData, setFriendsData] = useState({
    friends: [],
    incomingRequests: [],
    outgoingRequests: [],
  });
  const [discoverList, setDiscoverList] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [directUsername, setDirectUsername] = useState('');
  const [loadingFriends, setLoadingFriends] = useState(false);
  const [loadingDiscover, setLoadingDiscover] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [inspectFriend, setInspectFriend] = useState(null);

  const loadFriends = async () => {
    if (!currentUser) return;
    setLoadingFriends(true);
    try {
      const data = await api.getFriends();
      setFriendsData({
        friends: data.friends || [],
        incomingRequests: data.incomingRequests || [],
        outgoingRequests: data.outgoingRequests || [],
      });
    } catch (err) {
      notify('error', err.message);
    } finally {
      setLoadingFriends(false);
    }
  };

  const loadDiscover = async (queryText = searchQuery) => {
    if (!currentUser) return;
    setLoadingDiscover(true);
    try {
      const rows = await api.discoverPlayers(queryText);
      setDiscoverList(rows || []);
    } catch (err) {
      notify('error', err.message);
    } finally {
      setLoadingDiscover(false);
    }
  };

  useEffect(() => {
    if (currentUser?.userId) {
      loadFriends();
      loadDiscover('');
    }
  }, [currentUser?.userId]);

  const handleSendRequestByUsername = async (e) => {
    e.preventDefault();
    const cleaned = directUsername.trim().replace(/^@+/, '');
    if (!cleaned) {
      notify('error', t('Lütfen arkadaş eklemek için bir kullanıcı adı yazın.', 'Please enter a username to send a friend request.'));
      return;
    }
    setBusyId('direct-username');
    try {
      const res = await api.sendFriendRequest({ username: cleaned });
      notify('success', res.message || `@${cleaned} kullanıcısına arkadaşlık isteği gönderildi.`);
      setDirectUsername('');
      await Promise.all([loadFriends(), loadDiscover(searchQuery)]);
    } catch (err) {
      notify('error', err.message);
    } finally {
      setBusyId(null);
    }
  };

  const handleSendRequest = async (targetUserId) => {
    setBusyId(`user-${targetUserId}`);
    try {
      const res = await api.sendFriendRequest(targetUserId);
      notify('success', res.message || 'Arkadaşlık isteği gönderildi.');
      await Promise.all([loadFriends(), loadDiscover(searchQuery)]);
    } catch (err) {
      notify('error', err.message);
    } finally {
      setBusyId(null);
    }
  };

  const handleAccept = async (friendshipId) => {
    setBusyId(`f-${friendshipId}`);
    try {
      const res = await api.acceptFriendRequest(friendshipId);
      notify('success', res.message || 'Arkadaşlık isteği kabul edildi.');
      await Promise.all([loadFriends(), loadDiscover(searchQuery)]);
    } catch (err) {
      notify('error', err.message);
    } finally {
      setBusyId(null);
    }
  };

  const handleRemove = async (friendshipId, label = 'Arkadaşlık kaldırıldı.') => {
    setBusyId(`f-${friendshipId}`);
    try {
      await api.removeFriendship(friendshipId);
      notify('success', label);
      await Promise.all([loadFriends(), loadDiscover(searchQuery)]);
    } catch (err) {
      notify('error', err.message);
    } finally {
      setBusyId(null);
    }
  };

  if (!currentUser) {
    return (
      <SectionCard
        title={t('Arkadaşlarım & Halı Saha Çevresi', 'Friends & Turf Network')}
        subtitle={t(
          'Arkadaşlarınızı ekleyin, özel oyuncu kartlarını inceleyin ve rezerve ettiğiniz maçların kadrolarına doğrudan yerleştirin.',
          'Add friends, inspect custom player cards, and place teammates directly onto your match lineups.'
        )}
        icon={<UsersIcon size={18} />}
      >
        <EmptyState
          icon={<UsersIcon size={24} />}
          title={t('Arkadaş listenizi görmek için giriş yapın', 'Sign in to view your friends list')}
          description={t(
            'Saha Merkezi üyelerini arayıp arkadaş ekleyebilir, maç kadrolarınızda arkadaşlarınızı doğrudan sahaya yerleştirebilirsiniz.',
            'Search Saha Merkezi players, add friends, and draft them straight into your tactical pitch lineups.'
          )}
          actionLabel={t('Giriş Yap', 'Sign In')}
          onAction={() => onOpenAuth('login')}
        />
        <div style={{ display: 'flex', justifyContent: 'center', marginTop: '12px' }}>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => onOpenAuth('register')}
          >
            <UserPlusIcon size={15} />
            <span>{t('Yeni Hesap Oluştur', 'Create Account')}</span>
          </button>
        </div>
      </SectionCard>
    );
  }

  const { friends, incomingRequests, outgoingRequests } = friendsData;

  return (
    <div>
      {(incomingRequests.length > 0 || outgoingRequests.length > 0) && (
        <SectionCard
          title={t('Bekleyen Arkadaşlık İstekleri', 'Pending Friend Requests')}
          subtitle={t(
            'Gelen istekleri onaylayın veya gönderdiğiniz istekleri yönetin.',
            'Accept incoming requests or manage your sent requests.'
          )}
          icon={<UserPlusIcon size={18} />}
          actions={
            <Badge variant="warning" className="tabular-nums">
              {incomingRequests.length + outgoingRequests.length} {t('İstek', 'Pending')}
            </Badge>
          }
        >
          <div className="requests-grid">
            {incomingRequests.map((req) => (
              <div key={req.friendshipId} className="friend-request-card">
                <div className="friend-row-left">
                  <div className="friend-avatar-box">
                    {req.avatarUrl ? (
                      <img src={req.avatarUrl} alt={req.fullName} />
                    ) : (
                      <span>{req.overallRating}</span>
                    )}
                  </div>
                  <div>
                    <div className="friend-row-name">
                      {req.fullName}{' '}
                      {req.username && <span className="username-handle">@{req.username}</span>}
                    </div>
                    <div className="friend-row-meta">
                      {req.cardPosition || req.preferredPosition} • {req.district} • {t('Gelen İstek', 'Incoming Request')}
                    </div>
                  </div>
                </div>
                <div className="friend-row-actions">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={busyId === `f-${req.friendshipId}`}
                    onClick={() => handleAccept(req.friendshipId)}
                  >
                    <CheckCircleIcon size={14} />
                    <span>{t('Kabul Et', 'Accept')}</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    disabled={busyId === `f-${req.friendshipId}`}
                    onClick={() =>
                      handleRemove(
                        req.friendshipId,
                        t('Arkadaşlık isteği reddedildi.', 'Friend request declined.')
                      )
                    }
                  >
                    <XIcon size={14} />
                    <span>{t('Reddet', 'Decline')}</span>
                  </button>
                </div>
              </div>
            ))}

            {outgoingRequests.map((req) => (
              <div key={req.friendshipId} className="friend-request-card">
                <div className="friend-row-left">
                  <div className="friend-avatar-box">
                    {req.avatarUrl ? (
                      <img src={req.avatarUrl} alt={req.fullName} />
                    ) : (
                      <span>{req.overallRating}</span>
                    )}
                  </div>
                  <div>
                    <div className="friend-row-name">
                      {req.fullName}{' '}
                      {req.username && <span className="username-handle">@{req.username}</span>}
                    </div>
                    <div className="friend-row-meta">
                      {req.cardPosition || req.preferredPosition} • {req.district} • {t('Onay Bekleniyor', 'Awaiting Approval')}
                    </div>
                  </div>
                </div>
                <div className="friend-row-actions">
                  <Badge variant="neutral">{t('İstek Gönderildi', 'Request Sent')}</Badge>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    disabled={busyId === `f-${req.friendshipId}`}
                    onClick={() =>
                      handleRemove(
                        req.friendshipId,
                        t('Arkadaşlık isteği geri çekildi.', 'Friend request cancelled.')
                      )
                    }
                  >
                    <span>{t('Geri Çek', 'Cancel')}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </SectionCard>
      )}

      <SectionCard
        title={t('Arkadaşlarım', 'My Friends')}
        subtitle={
          currentUser?.username
            ? t(
                `Kullanıcı adınız: @${currentUser.username} — Benzersiz kullanıcı adıyla doğrudan arkadaşlık isteği gönderin.`,
                `Your handle: @${currentUser.username} — Send a direct friend request using a unique username.`
              )
            : t(
                'Maç kadrolarınızda hızlıca sahaya yerleştirebileceğiniz halı saha arkadaşlarınız.',
                'Your football friends ready to be drafted into match lineups.'
              )
        }
        icon={<UsersIcon size={18} />}
        actions={
          <div className="section-actions">
            {currentUser?.username && <Badge variant="brand">@{currentUser.username}</Badge>}
            <Badge variant="neutral" className="tabular-nums">
              {friends.length} {t('Arkadaş', 'Friends')}
            </Badge>
            <button type="button" className="btn btn-outline btn-sm" onClick={onGoProfile}>
              <UserIcon size={15} />
              <span>{t('Profilim & Kartım', 'My Profile & Card')}</span>
            </button>
          </div>
        }
      >
        <form onSubmit={handleSendRequestByUsername} className="username-invite-bar">
          <div className="field-group" style={{ flex: 1 }}>
            <label htmlFor="direct-username-invite" className="field-label">
              {t('Kullanıcı Adı ile Arkadaşlık İsteği Gönder', 'Send Friend Request by Username')}
            </label>
            <input
              id="direct-username-invite"
              type="text"
              className="input"
              placeholder={t('ör. @kullanici_adi', 'e.g. @player_handle')}
              value={directUsername}
              onChange={(e) => setDirectUsername(e.target.value)}
            />
          </div>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={busyId === 'direct-username'}
          >
            <UserPlusIcon size={15} />
            <span>
              {busyId === 'direct-username'
                ? t('Gönderiliyor...', 'Sending...')
                : t('İstek Gönder', 'Send Request')}
            </span>
          </button>
        </form>
        {loadingFriends ? (
          <div className="skeleton-card" style={{ height: '140px' }} />
        ) : friends.length === 0 ? (
          <EmptyState
            icon={<UsersIcon size={22} />}
            title={t('Henüz ekli arkadaşınız yok', 'No friends added yet')}
            description={t(
              'Aşağıdaki Oyuncu Keşfet bölümünden arkadaşlarınızı arayıp ekleyebilirsiniz.',
              'Use the Discover Players section below to find and add your teammates.'
            )}
          />
        ) : (
          <div className="friends-grid">
            {friends.map((f) => (
              <article key={f.friendshipId} className="friend-card">
                <div className="friend-card-head">
                  <div className="ovr-shield">
                    <span className="ovr-number tabular-nums">
                      {f.overallRating}
                      <OvrFormDelta player={f} />
                    </span>
                    <span className="ovr-pos">{f.cardPosition || f.preferredPosition}</span>
                  </div>
                  {f.avatarUrl && (
                    <img src={f.avatarUrl} alt={f.fullName} className="scout-avatar-thumb" />
                  )}
                  <div className="scout-identity">
                    <h3 className="scout-name">
                      {f.fullName}{' '}
                      {f.username && <span className="username-handle">@{f.username}</span>}
                    </h3>
                    <div className="scout-meta">
                      <MapPinIcon size={12} /> {f.district} • {resolveFootLabel(f.preferredFoot, isEn)}
                    </div>
                  </div>
                </div>

                <div className="stat-bars-grid">
                  {[
                    { label: isEn ? 'PAC' : 'HIZ', value: f.paceRating },
                    { label: isEn ? 'SHO' : 'ŞUT', value: f.shootingRating },
                    { label: 'PAS', value: f.passingRating },
                    { label: 'DRI', value: f.dribblingRating },
                    { label: 'DEF', value: f.defendingRating },
                    { label: isEn ? 'PHY' : 'FİZ', value: f.physicalRating },
                  ].map((st) => (
                    <div key={st.label} className="stat-bar-item">
                      <span className="stat-bar-label">{st.label}</span>
                      <span className="stat-bar-val tabular-nums">{st.value}</span>
                      <div className="stat-bar-track" aria-hidden="true">
                        <div className="stat-bar-fill" style={{ width: `${st.value}%` }} />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="friend-card-actions">
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => setInspectFriend(f)}
                  >
                    <UserIcon size={14} />
                    <span>{t('Kartı Gör', 'View Card')}</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger-ghost btn-sm"
                    disabled={busyId === `f-${f.friendshipId}`}
                    onClick={() =>
                      handleRemove(
                        f.friendshipId,
                        t(
                          `${f.fullName} arkadaş listenizden çıkarıldı.`,
                          `${f.fullName} was removed from your friends list.`
                        )
                      )
                    }
                  >
                    <TrashIcon size={14} />
                    <span>{t('Çıkar', 'Remove')}</span>
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </SectionCard>

      <SectionCard
        title={t('Oyuncu Keşfet & Arkadaş Ekle', 'Discover Players & Add Friends')}
        subtitle={t(
          'Platforma kayıtlı oyuncuları kullanıcı adı, isim, ilçe veya mevkiyle arayıp arkadaşlık isteği gönderin.',
          'Search registered players by username, name, district, or position and send friend requests.'
        )}
        icon={<UserPlusIcon size={18} />}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadDiscover(searchQuery);
          }}
          className="form-grid"
        >
          <div className="field-group col-9">
            <label htmlFor="friend-discover-input" className="field-label">
              {t('Oyuncu Ara', 'Search Players')}
            </label>
            <input
              id="friend-discover-input"
              type="search"
              className="input"
              placeholder={t(
                'Kullanıcı adı (@...), isim, ilçe veya mevki yazın...',
                'Type username (@...), name, district, or position...'
              )}
              value={searchQuery}
              onChange={(e) => {
                const v = e.target.value;
                setSearchQuery(v);
                loadDiscover(v);
              }}
            />
          </div>
          <div className="field-group col-3">
            <button type="submit" className="btn btn-outline btn-full">
              <SearchIcon size={15} />
              <span>{t('Ara', 'Search')}</span>
            </button>
          </div>
        </form>

        {loadingDiscover ? (
          <div className="skeleton-card" style={{ height: '120px' }} />
        ) : discoverList.length === 0 ? (
          <EmptyState
            icon={<SearchIcon size={22} />}
            title={t('Eşleşen kullanıcı bulunamadı', 'No matching players found')}
            description={t(
              'Farklı bir isim, ilçe veya mevki ile tekrar arama yapabilirsiniz.',
              'Try searching with a different name, district, or position.'
            )}
          />
        ) : (
          <div className="discover-list">
            {discoverList.map((u) => (
              <div key={u.userId} className="discover-user-row">
                <div className="friend-row-left">
                  <div className="friend-avatar-box">
                    {u.avatarUrl ? (
                      <img src={u.avatarUrl} alt={u.fullName} />
                    ) : (
                      <span>{u.overallRating}</span>
                    )}
                  </div>
                  <div>
                    <div className="friend-row-name">
                      {u.fullName}{' '}
                      {u.username && <span className="username-handle">@{u.username}</span>}{' '}
                      <span className="tabular-nums" style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                        {u.overallRating} OVR
                      </span>
                      <OvrFormDelta player={u} />
                    </div>
                    <div className="friend-row-meta">
                      {u.cardPosition || u.preferredPosition} • {u.district} •{' '}
                      {resolveFootLabel(u.preferredFoot, isEn)}
                    </div>
                  </div>
                </div>
                <div className="friend-row-actions">
                  {u.relationStatus === 'Friends' && <Badge variant="brand">{t('Arkadaşsınız', 'Friends')}</Badge>}
                  {u.relationStatus === 'Outgoing' && (
                    <Badge variant="neutral">{t('İstek Gönderildi', 'Request Sent')}</Badge>
                  )}
                  {u.relationStatus === 'Incoming' && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={busyId === `f-${u.friendshipId}`}
                      onClick={() => handleAccept(u.friendshipId)}
                    >
                      <CheckCircleIcon size={14} />
                      <span>{t('İsteği Kabul Et', 'Accept Request')}</span>
                    </button>
                  )}
                  {u.relationStatus === 'None' && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={busyId === `user-${u.userId}`}
                      onClick={() => handleSendRequest(u.userId)}
                    >
                      <UserPlusIcon size={14} />
                      <span>{t('Arkadaş Ekle', 'Add Friend')}</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      {inspectFriend && (
        <div
          className="booking-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`${inspectFriend.fullName} ${t('oyuncu kartı', 'player card')}`}
          onClick={() => setInspectFriend(null)}
        >
          <div className="booking-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '400px' }}>
            <div className="booking-modal-head">
              <div>
                <h3 className="section-title">{inspectFriend.fullName}</h3>
                <span className="section-subtitle">
                  {inspectFriend.district} • {resolveFootLabel(inspectFriend.preferredFoot, isEn)}
                </span>
              </div>
              <button
                type="button"
                className="banner-close"
                aria-label={t('Kapat', 'Close')}
                onClick={() => setInspectFriend(null)}
              >
                <XIcon size={18} />
              </button>
            </div>
            <div style={{ display: 'flex', justifyContent: 'center', padding: '16px 0 8px' }}>
              <FutPlayerCard player={inspectFriend} maxWidth={290} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
