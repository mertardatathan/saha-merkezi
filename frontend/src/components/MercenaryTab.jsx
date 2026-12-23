import React, { useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import FutPlayerCard from './FutPlayerCard';
import {
  CheckCircleIcon,
  ClockIcon,
  MapPinIcon,
  ShieldIcon,
  SparklesIcon,
  TrashIcon,
  UserIcon,
  UserPlusIcon,
  UsersIcon,
  XIcon,
} from './Icons';
import { Badge, EmptyState, KpiCard, OvrFormDelta, SectionCard } from './ui/Primitives';
import { useI18n } from '../i18n/I18nContext';

function getStatusVariant(status) {
  if (status === 'Open' || status === 'Accepted') return 'brand';
  if (status === 'Filled' || status === 'Pending') return 'warning';
  return 'neutral';
}

function getStatusLabel(status, isEn) {
  if (status === 'Open') return isEn ? 'Open' : 'Açık';
  if (status === 'Filled') return isEn ? 'Filled' : 'Doldu';
  if (status === 'Cancelled') return isEn ? 'Cancelled' : 'İptal';
  if (status === 'Pending') return isEn ? 'Pending' : 'Beklemede';
  if (status === 'Accepted') return isEn ? 'Accepted' : 'Kabul Edildi';
  if (status === 'Rejected') return isEn ? 'Rejected' : 'Reddedildi';
  return status;
}

function normalizePositionRole(badgeOrPos) {
  const upper = String(badgeOrPos || 'MID').trim().toUpperCase();
  if (upper === 'GK') return 'GK';
  if (['DEF', 'CB', 'LCB', 'RCB', 'LB', 'RB', 'LWB', 'RWB'].includes(upper)) return 'DEF';
  if (['FWD', 'ST', 'CF', 'LW', 'RW'].includes(upper)) return 'FWD';
  return 'MID';
}

function toTrUpper(value) {
  return String(value ?? '').toLocaleUpperCase('tr-TR');
}

export default function MercenaryTab({
  currentUser,
  initialDraft,
  onClearDraft,
  onRequireAuth,
  notify,
  onDataChanged,
}) {
  const { isEn, t } = useI18n();
  const POSITION_OPTIONS = [
    { value: 'GK', label: t('Kaleci (GK)', 'Goalkeeper (GK)') },
    { value: 'DEF', label: t('Defans (DEF)', 'Defender (DEF)') },
    { value: 'MID', label: t('Orta Saha (MID)', 'Midfielder (MID)') },
    { value: 'FWD', label: t('Forvet (FWD)', 'Forward (FWD)') },
  ];
  const POSITION_FILTERS = [
    { value: '', label: t('Tümü', 'All') },
    { value: 'GK', label: 'GK' },
    { value: 'DEF', label: 'DEF' },
    { value: 'MID', label: 'MID' },
    { value: 'FWD', label: 'FWD' },
  ];
  const [data, setData] = useState({ listings: [], applications: [] });
  const [matches, setMatches] = useState([]);
  const [includeAll, setIncludeAll] = useState(true);
  const [positionFilter, setPositionFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const [matchId, setMatchId] = useState('');
  const [neededPosition, setNeededPosition] = useState('GK');
  const [targetTeamSide, setTargetTeamSide] = useState('A');
  const [targetSlotKey, setTargetSlotKey] = useState('');
  const [minRating, setMinRating] = useState(70);
  const [minReliability, setMinReliability] = useState(80);
  const [quotaNeeded, setQuotaNeeded] = useState(1);
  const [isFree, setIsFree] = useState(true);
  const [note, setNote] = useState('Maçımıza uygun mevki için güvenilir oyuncu arıyoruz.');
  const [publishing, setPublishing] = useState(false);

  const [applyNotes, setApplyNotes] = useState({});
  const [busyActionId, setBusyActionId] = useState(null);
  const [previewApplicant, setPreviewApplicant] = useState(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [mercData, matchList] = await Promise.all([
        api.getMercenaryListings(includeAll),
        api.getMatches(),
      ]);
      setData(mercData || { listings: [], applications: [] });
      setMatches(Array.isArray(matchList) ? matchList : []);
    } catch (err) {
      notify('error', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [includeAll]);

  useEffect(() => {
    if (!previewApplicant) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setPreviewApplicant(null);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [previewApplicant]);

  const myActiveMatches = useMemo(() => {
    if (!currentUser) return [];
    const now = new Date();
    return matches.filter((m) => {
      if (m.organizerId !== currentUser.userId) return false;
      if (m.isPast || m.matchStatus === 'Completed' || m.matchStatus === 'Cancelled') return false;
      if (m.reservationDate && m.startTime) {
        const dt = new Date(`${m.reservationDate}T${m.startTime}:00`);
        if (!Number.isNaN(dt.getTime()) && dt <= now) return false;
      }
      return true;
    });
  }, [matches, currentUser]);

  // Pre-fill form when coming from TacticalMatchTab slot picker or pick first owned match
  useEffect(() => {
    if (initialDraft?.matchId) {
      const stillValid = myActiveMatches.some(
        (m) => String(m.matchId) === String(initialDraft.matchId)
      );
      if (stillValid) {
        setMatchId(String(initialDraft.matchId));
        setTargetTeamSide(initialDraft.teamSide === 'B' ? 'B' : 'A');
        setNeededPosition(normalizePositionRole(initialDraft.badge));
        setTargetSlotKey(initialDraft.targetSlotKey || '');
        setNote(
          `${initialDraft.badge || ''} pozisyonu için güvenilir oyuncu arıyoruz.`.trim()
        );
        return;
      }
      if (onClearDraft) onClearDraft();
    }

    if (
      myActiveMatches.length > 0 &&
      (!matchId || !myActiveMatches.some((m) => String(m.matchId) === String(matchId)))
    ) {
      setMatchId(String(myActiveMatches[0].matchId));
    } else if (myActiveMatches.length === 0) {
      setMatchId('');
    }
  }, [initialDraft, myActiveMatches]);

  const selectedMatch = useMemo(
    () => myActiveMatches.find((m) => String(m.matchId) === String(matchId)) || null,
    [myActiveMatches, matchId]
  );

  const filteredListings = useMemo(() => {
    const list = data.listings || [];
    if (!positionFilter) return list;
    return list.filter((l) => l.neededPosition === positionFilter);
  }, [data.listings, positionFilter]);

  const openCount = (data.listings || []).filter((l) => l.listingStatus === 'Open').length;
  const pendingAppCount = (data.applications || []).filter((a) => a.status === 'Pending').length;
  const freeCount = (data.listings || []).filter(
    (l) => l.listingStatus === 'Open' && l.isFreeForMercenary
  ).length;
  const myListingsCount = currentUser
    ? (data.listings || []).filter((l) => l.captainId === currentUser.userId).length
    : 0;

  const handlePublish = async (e) => {
    e.preventDefault();
    if (!currentUser) {
      notify('error', t('Oyuncu ilanı yayınlamak için giriş yapmalısınız.', 'Please sign in to publish a player listing.'));
      onRequireAuth();
      return;
    }
    if (!matchId) {
      notify('error', t('İlan açmak için organizatörü olduğunuz aktif bir maç seçmelisiniz.', 'Select an active match you organize to post a listing.'));
      return;
    }

    setPublishing(true);
    try {
      await api.createMercenaryListing({
        matchId: Number(matchId),
        captainId: currentUser.userId,
        neededPosition,
        targetTeamSide,
        targetSlotKey: targetSlotKey || null,
        minRatingRequired: Number(minRating),
        minReliabilityRequired: Number(minReliability),
        quotaNeeded: Number(quotaNeeded),
        isFreeForMercenary: isFree,
        descriptionNote: note,
      });
      notify('success', 'Eksik oyuncu ilanınız yayınlandı.');
      if (targetSlotKey) setTargetSlotKey('');
      if (onClearDraft) onClearDraft();
      await loadData();
      onDataChanged();
    } catch (err) {
      notify('error', err.message);
    } finally {
      setPublishing(false);
    }
  };

  const handleApply = async (listingId) => {
    if (!currentUser) {
      notify('error', t('İlanlara başvurmak için giriş yapmalısınız.', 'Please sign in to apply to listings.'));
      onRequireAuth();
      return;
    }
    setBusyActionId(`apply-${listingId}`);
    try {
      await api.applyMercenary({
        listingId,
        applicantId: currentUser.userId,
        applicationNote:
          applyNotes[listingId] ||
          `${currentUser.preferredPosition || 'MID'} mevkisinde hazırım, maça katılabilirim.`,
      });
      notify('success', 'Başvurunuz kaptana iletildi.');
      await loadData();
    } catch (err) {
      notify('error', err.message);
    } finally {
      setBusyActionId(null);
    }
  };

  const handleApprove = async (applicationId, listing) => {
    if (!currentUser) return;
    setBusyActionId(`approve-${applicationId}`);
    try {
      await api.approveMercenary({
        applicationId,
        captainId: currentUser.userId,
        tacticalPosition:
          listing.targetSlotKey || `${listing.targetTeamSide}_${listing.neededPosition}`,
      });
      notify('success', 'Başvuru onaylandı; oyuncu kadroya eklendi ve ücretler güncellendi.');
      setPreviewApplicant(null);
      await loadData();
      onDataChanged();
    } catch (err) {
      notify('error', err.message);
    } finally {
      setBusyActionId(null);
    }
  };

  const handleReject = async (applicationId) => {
    if (!currentUser) return;
    setBusyActionId(`reject-${applicationId}`);
    try {
      await api.rejectMercenaryApplication(applicationId);
      notify('success', 'Başvuru reddedildi.');
      setPreviewApplicant(null);
      await loadData();
    } catch (err) {
      notify('error', err.message);
    } finally {
      setBusyActionId(null);
    }
  };

  const handleCancelListing = async (listingId) => {
    if (!currentUser) return;
    setBusyActionId(`cancel-${listingId}`);
    try {
      await api.cancelMercenaryListing(listingId);
      notify('success', 'İlan kapatıldı.');
      await loadData();
    } catch (err) {
      notify('error', err.message);
    } finally {
      setBusyActionId(null);
    }
  };

  return (
    <div>
      <div className="kpi-grid">
        <KpiCard
          label={t('Açık İlan', 'Open Listings')}
          value={openCount}
          meta={t('Aktif oyuncu arayan maç', 'Matches looking for players')}
          icon={<UserPlusIcon size={16} />}
        />
        <KpiCard
          label={t('Bekleyen Başvuru', 'Pending Applications')}
          value={pendingAppCount}
          meta={t('Kaptan onayı bekliyor', 'Awaiting captain approval')}
          icon={<UsersIcon size={16} />}
        />
        <KpiCard
          label={t('Ücretsiz Davet', 'Free Invites')}
          value={freeCount}
          meta={t('Saha payı muaf ilan', 'Fee-waived player slots')}
          icon={<SparklesIcon size={16} />}
        />
        <KpiCard
          label={t('Benim İlanlarım', 'My Listings')}
          value={myListingsCount}
          meta={currentUser ? currentUser.fullName : t('Giriş gereklidir', 'Sign in required')}
          icon={<ShieldIcon size={16} />}
        />
      </div>

      <div className="mercenary-layout">
        <SectionCard
          title={t('Eksik Oyuncu İlanı Yayınla', 'Post Open Player Listing')}
          subtitle={t(
            'Rezerve ettiğiniz aktif maçlarda boş kalan taktik slotlar için oyuncu arayın.',
            'Recruit reliable players for open tactical slots in your active booked matches.'
          )}
          icon={<UserPlusIcon size={18} />}
        >
          {!currentUser ? (
            <EmptyState
              icon={<ShieldIcon size={22} />}
              title={t('İlan açmak için giriş yapın', 'Sign in to post a listing')}
              description={t(
                'Yalnızca maçı rezerve eden organizatör kendi maçı için dışarıdan oyuncu ilanı açabilir.',
                'Only the match organizer can post open player listings for their booked match.'
              )}
              actionLabel={t('Giriş Yap', 'Sign In')}
              onAction={onRequireAuth}
            />
          ) : myActiveMatches.length === 0 ? (
            <EmptyState
              icon={<UsersIcon size={22} />}
              title={t('Aktif organizatör maçınız bulunmuyor', 'No active organized matches')}
              description={t(
                'Önce Halı Sahalar sekmesinden rezervasyon yaparak bir maç oluşturun; ardından eksik mevkiler için buradan ilan açabilirsiniz.',
                'Book a pitch slot under the Pitches tab first; then post listings for missing positions here.'
              )}
            />
          ) : (
            <form onSubmit={handlePublish} className="stack-form">
              {targetSlotKey && (
                <div className="mercenary-draft-pill">
                  <span>
                    {t('Tahtadan Seçilen Slot:', 'Selected Board Slot:')} <strong>{targetSlotKey}</strong>
                  </span>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => {
                      setTargetSlotKey('');
                      if (onClearDraft) onClearDraft();
                    }}
                  >
                    {t('Slot Bağını Kaldır', 'Unlink Slot')}
                  </button>
                </div>
              )}

              <div className="field-group">
                <label htmlFor="merc-match" className="field-label">
                  {t('Organizatörü Olduğunuz Maç', 'Your Organized Match')}
                </label>
                <select
                  id="merc-match"
                  className="select"
                  value={matchId}
                  onChange={(e) => {
                    setMatchId(e.target.value);
                    setTargetSlotKey('');
                    if (onClearDraft) onClearDraft();
                  }}
                >
                  {myActiveMatches.map((m) => (
                    <option key={m.matchId} value={m.matchId}>
                      {toTrUpper(m.teamAName)} vs {toTrUpper(m.teamBName)} ({m.reservationDate} •{' '}
                      {m.startTime})
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-grid-2">
                <div className="field-group">
                  <label htmlFor="merc-pos" className="field-label">
                    {t('Aranan Mevki', 'Needed Position')}
                  </label>
                  <select
                    id="merc-pos"
                    className="select"
                    value={neededPosition}
                    onChange={(e) => setNeededPosition(e.target.value)}
                  >
                    {POSITION_OPTIONS.map((p) => (
                      <option key={p.value} value={p.value}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field-group">
                  <label htmlFor="merc-side" className="field-label">
                    {t('Takım Tarafı', 'Team Side')}
                  </label>
                  <select
                    id="merc-side"
                    className="select"
                    value={targetTeamSide}
                    onChange={(e) => {
                      setTargetTeamSide(e.target.value);
                      setTargetSlotKey('');
                    }}
                  >
                    <option value="A">
                      {selectedMatch ? `${toTrUpper(selectedMatch.teamAName)} (A)` : t('A TAKIMI', 'TEAM A')}
                    </option>
                    <option value="B">
                      {selectedMatch ? `${toTrUpper(selectedMatch.teamBName)} (B)` : t('B TAKIMI', 'TEAM B')}
                    </option>
                  </select>
                </div>
              </div>

              <div className="form-grid-3">
                <div className="field-group">
                  <label htmlFor="merc-ovr" className="field-label">
                    Min. OVR
                  </label>
                  <input
                    id="merc-ovr"
                    type="number"
                    min="40"
                    max="99"
                    className="input"
                    value={minRating}
                    onChange={(e) => setMinRating(e.target.value)}
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="merc-rel" className="field-label">
                    {t('Min. Güven (%)', 'Min. Reliability (%)')}
                  </label>
                  <input
                    id="merc-rel"
                    type="number"
                    min="60"
                    max="100"
                    className="input"
                    value={minReliability}
                    onChange={(e) => setMinReliability(e.target.value)}
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="merc-quota" className="field-label">
                    {t('Kontenjan', 'Quota')}
                  </label>
                  <input
                    id="merc-quota"
                    type="number"
                    min="1"
                    max="10"
                    className="input"
                    value={quotaNeeded}
                    onChange={(e) => setQuotaNeeded(e.target.value)}
                  />
                </div>
              </div>

              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={isFree}
                  onChange={(e) => setIsFree(e.target.checked)}
                />
                <span>
                  {t(
                    'Ücretsiz Katılım (Ekstra saha payı ödemez)',
                    'Free Join (Exempt from split pitch fee)'
                  )}
                </span>
              </label>

              <div className="field-group">
                <label htmlFor="merc-note" className="field-label">
                  {t('İlan Açıklaması', 'Listing Note')}
                </label>
                <input
                  id="merc-note"
                  type="text"
                  maxLength={220}
                  className="input"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={t(
                    'Saat, saha seviyesi veya mevki notu ekleyin...',
                    'Add match tempo, pitch level, or position details...'
                  )}
                />
              </div>

              <button type="submit" className="btn btn-primary btn-full" disabled={publishing}>
                <UserPlusIcon size={16} />
                <span>
                  {publishing
                    ? t('Yayınlanıyor...', 'Publishing...')
                    : t('Eksik Oyuncu İlanını Yayınla', 'Publish Player Listing')}
                </span>
              </button>
            </form>
          )}
        </SectionCard>

        <SectionCard
          title={t('Açık Oyuncu İlanları & Başvurular', 'Open Player Listings & Applications')}
          subtitle={t(
            'Mevkiye göre filtreleyin, başvuruların FIFA oyuncu kartını inceleyip onaylayın.',
            'Filter by position, inspect applicant FIFA cards, and approve players onto your squad.'
          )}
          icon={<UsersIcon size={18} />}
          actions={
            <div className="mercenary-filter-bar">
              <div className="pos-filter-pills" role="group" aria-label={t('Mevki filtresi', 'Position filter')}>
                {POSITION_FILTERS.map((f) => (
                  <button
                    key={f.value || 'all'}
                    type="button"
                    className={`btn btn-sm ${
                      positionFilter === f.value ? 'btn-primary' : 'btn-outline'
                    }`}
                    onClick={() => setPositionFilter(f.value)}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setIncludeAll((v) => !v)}
              >
                {includeAll ? t('Sadece Açıklar', 'Open Only') : t('Tüm İlanları Göster', 'Show All Listings')}
              </button>
            </div>
          }
        >
          {loading ? (
            <div className="skeleton-card" style={{ height: '180px' }} />
          ) : filteredListings.length === 0 ? (
            <EmptyState
              icon={<UserPlusIcon size={22} />}
              title={t('Filtreye uygun açık ilan yok', 'No matching open listings')}
              description={t(
                'Soldaki formdan yeni bir eksik oyuncu ilanı açabilir veya diğer mevkileri görüntüleyebilirsiniz.',
                'Post a new listing from the form on the left or switch position filters.'
              )}
            />
          ) : (
            <div className="listing-cards-stack">
              {filteredListings.map((listing) => {
                const listingApps = (data.applications || []).filter(
                  (a) => a.listingId === listing.listingId
                );
                const isCaptain = Boolean(currentUser && currentUser.userId === listing.captainId);
                const myApp = currentUser
                  ? listingApps.find((a) => a.applicantId === currentUser.userId)
                  : null;
                const sideLabel =
                  listing.targetTeamSide === 'A'
                    ? toTrUpper(listing.teamAName || t('A TAKIMI', 'TEAM A'))
                    : toTrUpper(listing.teamBName || t('B TAKIMI', 'TEAM B'));

                return (
                  <article key={listing.listingId} className="merc-listing-card">
                    <div className="merc-listing-head">
                      <div className="merc-listing-badges">
                        <Badge variant="brand">{listing.neededPosition}</Badge>
                        {listing.targetSlotKey && (
                          <Badge variant="neutral">Slot: {listing.targetSlotKey}</Badge>
                        )}
                        <Badge variant={listing.isFreeForMercenary ? 'brand' : 'warning'}>
                          {listing.isFreeForMercenary
                            ? t('Ücretsiz Davet', 'Free Invite')
                            : t('Saha Paylı', 'Shared Fee')}
                        </Badge>
                        <Badge variant={getStatusVariant(listing.listingStatus)}>
                          {getStatusLabel(listing.listingStatus, isEn)}
                        </Badge>
                      </div>

                      <div className="merc-listing-head-right">
                        <span className="tabular-nums merc-quota-chip">
                          {listing.quotaFilled} / {listing.quotaNeeded} {t('Doldu', 'Filled')}
                        </span>
                        {isCaptain && listing.listingStatus === 'Open' && (
                          <button
                            type="button"
                            className="btn btn-danger-ghost btn-sm"
                            disabled={busyActionId === `cancel-${listing.listingId}`}
                            onClick={() => handleCancelListing(listing.listingId)}
                          >
                            <TrashIcon size={13} />
                            <span>{t('İlanı Kapat', 'Close Listing')}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="merc-listing-title-row">
                      <strong>
                        {toTrUpper(listing.teamAName)} vs {toTrUpper(listing.teamBName)}
                      </strong>
                      <span className="merc-side-tag">
                        {t('Aranan Takım:', 'Target Team:')} {sideLabel}
                      </span>
                    </div>

                    <div className="merc-meta-row tabular-nums">
                      <span>
                        <MapPinIcon size={13} /> {listing.facilityName} • {listing.pitchName}
                      </span>
                      <span>
                        <ClockIcon size={13} /> {listing.reservationDate} • {listing.startTime}
                      </span>
                      <span>
                        <ShieldIcon size={13} /> {t('Kaptan:', 'Captain:')} {listing.captainName}
                      </span>
                    </div>

                    <div className="merc-req-row tabular-nums">
                      <span>Min. OVR: {listing.minRatingRequired}+</span>
                      <span>
                        {t('Min. Güvenilirlik:', 'Min. Reliability:')}{' '}
                        {isEn ? `${listing.minReliabilityRequired}%+` : `%${listing.minReliabilityRequired}+`}
                      </span>
                      <span>Format: {listing.capacityFormat}</span>
                    </div>

                    {listing.descriptionNote && (
                      <p className="merc-note-text">{listing.descriptionNote}</p>
                    )}

                    {/* Apply row for non-captain viewers */}
                    {listing.listingStatus === 'Open' && !listing.isPast && !isCaptain && (
                      <div className="merc-apply-bar">
                        {myApp ? (
                          <div className="merc-my-app-status">
                            <CheckCircleIcon size={15} />
                            <span>
                              {t('Başvuru Durumunuz:', 'Your Application Status:')}{' '}
                              <strong>{getStatusLabel(myApp.status, isEn)}</strong>
                            </span>
                          </div>
                        ) : (
                          <>
                            <input
                              type="text"
                              className="input"
                              placeholder={t(
                                'Kaptana kısa başvuru notu (örn. 7 numara orta sahayım)...',
                                'Short note to the captain (e.g. box-to-box midfielder)...'
                              )}
                              value={applyNotes[listing.listingId] || ''}
                              onChange={(e) =>
                                setApplyNotes((prev) => ({
                                  ...prev,
                                  [listing.listingId]: e.target.value,
                                }))
                              }
                            />
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              disabled={busyActionId === `apply-${listing.listingId}`}
                              onClick={() => handleApply(listing.listingId)}
                            >
                              {currentUser
                                ? busyActionId === `apply-${listing.listingId}`
                                  ? t('Gönderiliyor...', 'Applying...')
                                  : t('İlana Başvur', 'Apply')
                                : t('Giriş Yap & Başvur', 'Sign In & Apply')}
                            </button>
                          </>
                        )}
                      </div>
                    )}

                    {/* Applications list */}
                    {listingApps.length > 0 && (
                      <div className="merc-apps-section">
                        <div className="merc-apps-heading">
                          {t('Başvuran Oyuncular', 'Applicants')} ({listingApps.length})
                        </div>
                        <div className="merc-apps-list">
                          {listingApps.map((app) => (
                            <div key={app.applicationId} className="merc-app-row">
                              <div className="merc-app-player">
                                <div className="friend-avatar-box">
                                  {app.avatarUrl ? (
                                    <img src={app.avatarUrl} alt={app.applicantName} />
                                  ) : (
                                    <span>{app.overallRating}</span>
                                  )}
                                </div>
                                <div>
                                  <div className="merc-app-name">
                                    <strong>{app.applicantName}</strong>
                                    {app.username && (
                                      <span className="username-handle">@{app.username}</span>
                                    )}
                                    <Badge variant="neutral">
                                      {app.cardPosition || app.preferredPosition}
                                    </Badge>
                                    <span className="tabular-nums merc-ovr-chip ovr-with-delta">
                                      {app.overallRating} OVR
                                      <OvrFormDelta player={app} />
                                    </span>
                                    <span className="tabular-nums merc-rel-chip">
                                      {isEn ? `${app.reliabilityScore}% Rel.` : `%${app.reliabilityScore} Güven`}
                                    </span>
                                  </div>
                                  {app.applicationNote && (
                                    <div className="merc-app-note">“{app.applicationNote}”</div>
                                  )}
                                </div>
                              </div>

                              <div className="merc-app-actions">
                                <button
                                  type="button"
                                  className="btn btn-outline btn-sm"
                                  onClick={() =>
                                    setPreviewApplicant({ app, listing, isCaptain })
                                  }
                                >
                                  <UserIcon size={13} />
                                  <span>{t('Kartı Gör', 'View Card')}</span>
                                </button>

                                {app.status === 'Pending' &&
                                isCaptain &&
                                listing.listingStatus === 'Open' ? (
                                  <>
                                    <button
                                      type="button"
                                      className="btn btn-primary btn-sm"
                                      disabled={busyActionId === `approve-${app.applicationId}`}
                                      onClick={() => handleApprove(app.applicationId, listing)}
                                    >
                                      {busyActionId === `approve-${app.applicationId}`
                                        ? '...'
                                        : t('Onayla', 'Approve')}
                                    </button>
                                    <button
                                      type="button"
                                      className="btn btn-danger-ghost btn-sm"
                                      disabled={busyActionId === `reject-${app.applicationId}`}
                                      onClick={() => handleReject(app.applicationId)}
                                    >
                                      {t('Reddet', 'Reject')}
                                    </button>
                                  </>
                                ) : (
                                  <Badge variant={getStatusVariant(app.status)}>
                                    {getStatusLabel(app.status, isEn)}
                                  </Badge>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </SectionCard>
      </div>

      {/* Applicant FIFA Card Preview Modal */}
      {previewApplicant && (
        <div
          className="booking-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={t('Başvuran Oyuncu Kartı', 'Applicant Player Card')}
          onClick={() => setPreviewApplicant(null)}
        >
          <div
            className="booking-modal fut-preview-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="booking-modal-head">
              <div>
                <h3 className="section-title">{previewApplicant.app.applicantName}</h3>
                <span className="section-subtitle">
                  {previewApplicant.app.district} • {previewApplicant.app.preferredFoot} •{' '}
                  {t('Güvenilirlik', 'Reliability')}{' '}
                  {isEn
                    ? `${previewApplicant.app.reliabilityScore}%`
                    : `%${previewApplicant.app.reliabilityScore}`}
                </span>
              </div>
              <button
                type="button"
                className="banner-close"
                aria-label={t('Kapat', 'Close')}
                onClick={() => setPreviewApplicant(null)}
              >
                <XIcon size={18} />
              </button>
            </div>

            <div className="fut-preview-body">
              <FutPlayerCard player={previewApplicant.app} maxWidth={290} />

              <div className="fut-preview-stats tabular-nums">
                <div className="player-mini-stats">
                  <div>
                    <small>{t('MAÇ', 'MATCHES')}</small>
                    <strong>{previewApplicant.app.matchesPlayed}</strong>
                  </div>
                  <div>
                    <small>{t('GOL', 'GOALS')}</small>
                    <strong>{previewApplicant.app.totalGoals}</strong>
                  </div>
                  <div>
                    <small>{t('ASİST', 'ASSISTS')}</small>
                    <strong>{previewApplicant.app.totalAssists}</strong>
                  </div>
                  <div>
                    <small>MVP</small>
                    <strong>{previewApplicant.app.mvpCount}</strong>
                  </div>
                </div>

                {previewApplicant.app.applicationNote && (
                  <div className="merc-preview-note">
                    <strong>{t('Başvuru Notu:', 'Application Note:')}</strong>{' '}
                    {previewApplicant.app.applicationNote}
                  </div>
                )}

                {previewApplicant.isCaptain &&
                  previewApplicant.app.status === 'Pending' &&
                  previewApplicant.listing.listingStatus === 'Open' && (
                    <div className="fut-preview-actions">
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={
                          busyActionId === `approve-${previewApplicant.app.applicationId}`
                        }
                        onClick={() =>
                          handleApprove(
                            previewApplicant.app.applicationId,
                            previewApplicant.listing
                          )
                        }
                      >
                        <CheckCircleIcon size={15} />
                        <span>{t('Kadromuza Onayla', 'Approve into Squad')}</span>
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger-ghost"
                        disabled={
                          busyActionId === `reject-${previewApplicant.app.applicationId}`
                        }
                        onClick={() => handleReject(previewApplicant.app.applicationId)}
                      >
                        {t('Reddet', 'Reject')}
                      </button>
                    </div>
                  )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
