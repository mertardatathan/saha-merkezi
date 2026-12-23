import React, { useEffect, useMemo, useState } from 'react';
import { api } from '../api';
import FutPlayerCard from './FutPlayerCard';
import {
  BuildingIcon,
  CalendarIcon,
  CheckCircleIcon,
  MapPinIcon,
  ShieldIcon,
  StarIcon,
  TrashIcon,
  TrophyIcon,
  UserIcon,
  UserPlusIcon,
  UsersIcon,
  XIcon,
} from './Icons';
import { Badge, EmptyState, OvrFormDelta, SectionCard } from './ui/Primitives';
import { useI18n } from '../i18n/I18nContext';

const JERSEY_COLOR_MAP = {
  'navy blue': '#1e3a8a',
  crimson: '#dc2626',
  emerald: '#059669',
  gold: '#eab308',
  'royal blue': '#2563eb',
  black: '#0f172a',
  white: '#f8fafc',
};

const JERSEY_SWATCHES = [
  { color: '#0F766E', label: 'Zümrüt Yeşil' },
  { color: '#1D4ED8', label: 'Lacivert Mavi' },
  { color: '#B91C1C', label: 'Koyu Kırmızı' },
  { color: '#1E293B', label: 'Antrasit Siyah' },
  { color: '#B45309', label: 'Altın Kehribar' },
  { color: '#047857', label: 'Orman Yeşili' },
];

const GROUP_CODES = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];

function resolveJerseyColor(raw) {
  const key = String(raw || '').trim().toLowerCase();
  return JERSEY_COLOR_MAP[key] || raw || '#0F766E';
}

function getDefaultDateString(offsetDays) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

function getRoleLabel(role, isEn) {
  if (role === 'Captain') return isEn ? 'Captain' : 'Kaptan';
  if (role === 'Substitute') return isEn ? 'Sub' : 'Yedek';
  return isEn ? 'Starter' : 'İlk 11';
}

function toTrUpper(value) {
  return String(value ?? '').toLocaleUpperCase('tr-TR');
}

export default function TournamentsAndPlayersTab({
  players,
  currentUser,
  onOpenAuth,
  notify,
  onDataChanged,
}) {
  const { isEn, t } = useI18n();
  const jerseySwatches = [
    { color: '#0F766E', label: t('Zümrüt Yeşil', 'Emerald Green') },
    { color: '#1D4ED8', label: t('Lacivert Mavi', 'Royal Blue') },
    { color: '#B91C1C', label: t('Koyu Kırmızı', 'Crimson Red') },
    { color: '#1E293B', label: t('Antrasit Siyah', 'Charcoal Black') },
    { color: '#B45309', label: t('Altın Kehribar', 'Amber Gold') },
    { color: '#047857', label: t('Orman Yeşili', 'Forest Green') },
  ];
  const [tournaments, setTournaments] = useState([]);
  const [standingsByTour, setStandingsByTour] = useState({});
  const [teams, setTeams] = useState([]);
  const [facilities, setFacilities] = useState([]);
  const [friends, setFriends] = useState([]);
  const [relationsByUserId, setRelationsByUserId] = useState({});
  const [weeklyStatsByPlayer, setWeeklyStatsByPlayer] = useState({});
  const [loading, setLoading] = useState(true);

  // Registration draft per tournament: { [tournamentId]: { teamId, groupCode } }
  const [regDrafts, setRegDrafts] = useState({});
  const [busyKey, setBusyKey] = useState(null);

  // Modals
  const [tourModalOpen, setTourModalOpen] = useState(false);
  const [teamModalOpen, setTeamModalOpen] = useState(false);
  const [addMemberTeam, setAddMemberTeam] = useState(null);
  const [previewPlayer, setPreviewPlayer] = useState(null);

  // Create Tournament form (Admin only)
  const [tourForm, setTourForm] = useState({
    facilityId: '',
    tournamentName: '',
    formatType: 'Group_Knockout',
    matchFormat: '7v7',
    maxTeams: 8,
    minRosterSize: 7,
    maxRosterSize: 14,
    entryFee: 0,
    startDate: getDefaultDateString(3),
    endDate: getDefaultDateString(24),
  });

  // Create Team form
  const [teamForm, setTeamForm] = useState({
    teamName: '',
    abbreviation: '',
    primaryJerseyColor: '#0F766E',
    homeDistrict: 'Buca',
    memberPlayerIds: [],
  });

  // Add Member modal state
  const [selectedFriendToAdd, setSelectedFriendToAdd] = useState('');
  const [selectedSquadRole, setSelectedSquadRole] = useState('Starter');

  const loadAll = async () => {
    setLoading(true);
    try {
      const [tourList, teamList, facilityList, matchList] = await Promise.all([
        api.getTournaments(),
        api.getTeams(),
        api.getFacilities(),
        api.getMatches().catch(() => []),
      ]);
      const safeTours = Array.isArray(tourList) ? tourList : [];
      const safeTeams = Array.isArray(teamList) ? teamList : [];
      const safeFacilities = Array.isArray(facilityList) ? facilityList : [];
      const safeMatches = Array.isArray(matchList) ? matchList : [];

      setTournaments(safeTours);
      setTeams(safeTeams);
      setFacilities(safeFacilities);

      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - 7);
      cutoff.setHours(0, 0, 0, 0);
      const weeklyCompleted = safeMatches
        .filter((m) => {
          if (m.matchStatus !== 'Completed') return false;
          const dt = new Date(`${m.reservationDate}T12:00:00`);
          return !Number.isNaN(dt.getTime()) && dt >= cutoff;
        })
        .slice(0, 10);

      if (weeklyCompleted.length > 0) {
        const matchDetails = await Promise.all(
          weeklyCompleted.map((m) => api.getMatchDetail(m.matchId).catch(() => null))
        );
        const statsAcc = {};
        matchDetails.forEach((d) => {
          if (!d) return;
          const dSummary = d.summary;
          const dRoster = d.roster || [];
          const dReviews = d.reviews || [];
          dRoster.forEach((r) => {
            if (r.attendanceStatus === 'No-Show') return;
            const cur = statsAcc[r.playerId] || {
              weeklyMatches: 0,
              weeklyGoals: 0,
              weeklyAssists: 0,
              weeklyMvpCount: 0,
              ratingSum: 0,
              ratingVotes: 0,
            };
            cur.weeklyMatches += 1;
            cur.weeklyGoals += Number(r.goalsScored || 0);
            cur.weeklyAssists += Number(r.assists || 0);
            if (dSummary?.mvpPlayerId && dSummary.mvpPlayerId === r.playerId) {
              cur.weeklyMvpCount += 1;
            }
            const pReviews = dReviews.filter(
              (rv) => rv.reviewedId === r.playerId && rv.rating10 != null
            );
            if (pReviews.length > 0) {
              pReviews.forEach((rv) => {
                cur.ratingSum += Number(rv.rating10);
                cur.ratingVotes += 1;
              });
            } else if (r.matchRatingCount > 0 && r.matchAvgRating10 != null) {
              cur.ratingSum += Number(r.matchAvgRating10) * Number(r.matchRatingCount);
              cur.ratingVotes += Number(r.matchRatingCount);
            }
            statsAcc[r.playerId] = cur;
          });
        });
        setWeeklyStatsByPlayer(statsAcc);
      } else {
        setWeeklyStatsByPlayer({});
      }

      const ownedFacility = currentUser?.role === 'Facility_Owner'
        ? safeFacilities.find((f) => f.ownerId === currentUser.userId)
        : safeFacilities[0];
      if (ownedFacility && (!tourForm.facilityId || currentUser?.role === 'Facility_Owner')) {
        setTourForm((prev) => ({ ...prev, facilityId: String(ownedFacility.facilityId) }));
      }

      if (safeTours.length > 0) {
        const standingPairs = await Promise.all(
          safeTours.map(async (t) => {
            try {
              const st = await api.getTournamentStandings(t.tournamentId);
              return [t.tournamentId, st];
            } catch {
              return [t.tournamentId, { standings: [], topScorers: [] }];
            }
          })
        );
        const mapObj = {};
        standingPairs.forEach(([id, st]) => {
          mapObj[id] = st;
        });
        setStandingsByTour(mapObj);
      } else {
        setStandingsByTour({});
      }

      if (currentUser) {
        const [friendData, discoverList] = await Promise.all([
          api.getFriends().catch(() => ({ friends: [] })),
          api.discoverPlayers('').catch(() => []),
        ]);
        setFriends(friendData?.friends || []);
        const relMap = {};
        (discoverList || []).forEach((d) => {
          relMap[d.userId] = {
            relationStatus: d.relationStatus,
            friendshipId: d.friendshipId,
          };
        });
        setRelationsByUserId(relMap);
      } else {
        setFriends([]);
        setRelationsByUserId({});
      }
    } catch (err) {
      notify('error', err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [currentUser?.userId]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setTourModalOpen(false);
        setTeamModalOpen(false);
        setAddMemberTeam(null);
        setPreviewPlayer(null);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const eligibleTeamsForTournament = (tournament) => {
    if (!currentUser) return [];
    const registeredSet = new Set(tournament.registeredTeamIds || []);
    return teams.filter((tm) => {
      if (registeredSet.has(tm.teamId)) return false;
      if (currentUser.role === 'Admin') return true;
      return tm.captainId === currentUser.userId;
    });
  };

  const isFacilityOwner = currentUser?.role === 'Facility_Owner';
  const canCreateTournament =
    currentUser?.role === 'Admin' || isFacilityOwner;

  const creatableFacilities = useMemo(() => {
    if (!isFacilityOwner || !currentUser) return facilities;
    return facilities.filter((f) => f.ownerId === currentUser.userId);
  }, [facilities, isFacilityOwner, currentUser?.userId]);

  const handleCreateTournament = async (e) => {
    e.preventDefault();
    if (!currentUser || !canCreateTournament) return;
    if (!tourForm.tournamentName.trim()) {
      notify('error', t('Turnuva adını girmelisiniz.', 'Please enter a tournament name.'));
      return;
    }

    setBusyKey('create-tournament');
    try {
      await api.createTournament({
        facilityId: Number(tourForm.facilityId),
        tournamentName: tourForm.tournamentName.trim(),
        formatType: tourForm.formatType,
        matchFormat: tourForm.matchFormat,
        maxTeams: Number(tourForm.maxTeams),
        minRosterSize: Number(tourForm.minRosterSize),
        maxRosterSize: Number(tourForm.maxRosterSize),
        entryFee: Number(tourForm.entryFee) || 0,
        startDate: tourForm.startDate,
        endDate: tourForm.endDate,
      });
      notify('success', t('Turnuva oluşturuldu ve takım kayıtlarına açıldı.', 'Tournament created and opened for team registration.'));
      setTourModalOpen(false);
      setTourForm((prev) => ({ ...prev, tournamentName: '' }));
      await loadAll();
    } catch (err) {
      notify('error', err.message);
    } finally {
      setBusyKey(null);
    }
  };

  const handleRegisterTeam = async (tournament) => {
    if (!currentUser) {
      onOpenAuth && onOpenAuth('login');
      return;
    }
    const eligible = eligibleTeamsForTournament(tournament);
    const draft = regDrafts[tournament.tournamentId] || {};
    const teamId = Number(draft.teamId || eligible[0]?.teamId);
    const groupCode = draft.groupCode || 'A';
    if (!teamId) {
      notify('error', t('Kayıt edilebilecek uygun bir takım seçin.', 'Select an eligible team to register.'));
      return;
    }

    setBusyKey(`reg-${tournament.tournamentId}`);
    try {
      await api.registerTournamentTeam(tournament.tournamentId, {
        teamId,
        groupCode: tournament.formatType === 'Group_Knockout' ? groupCode : null,
      });
      notify('success', t('Takımınız turnuvaya başarıyla kaydedildi.', 'Your team has been registered for the tournament.'));
      await loadAll();
      if (onDataChanged) onDataChanged();
    } catch (err) {
      notify('error', err.message);
    } finally {
      setBusyKey(null);
    }
  };

  const toggleFriendInNewTeam = (friendUserId) => {
    setTeamForm((prev) => {
      const exists = prev.memberPlayerIds.includes(friendUserId);
      return {
        ...prev,
        memberPlayerIds: exists
          ? prev.memberPlayerIds.filter((id) => id !== friendUserId)
          : [...prev.memberPlayerIds, friendUserId],
      };
    });
  };

  const handleCreateTeam = async (e) => {
    e.preventDefault();
    if (!currentUser) {
      onOpenAuth && onOpenAuth('login');
      return;
    }
    if (teamForm.teamName.trim().length < 2) {
      notify('error', t('Takım adı en az 2 karakter olmalıdır.', 'Team name must be at least 2 characters.'));
      return;
    }

    setBusyKey('create-team');
    try {
      await api.createTeam({
        teamName: toTrUpper(teamForm.teamName.trim()),
        abbreviation: toTrUpper(teamForm.abbreviation.trim()),
        primaryJerseyColor: teamForm.primaryJerseyColor,
        homeDistrict: teamForm.homeDistrict.trim() || 'Buca',
        memberPlayerIds: teamForm.memberPlayerIds,
      });
      notify('success', t('Amatör takımınız kuruldu.', 'Your amateur club has been created.'));
      setTeamModalOpen(false);
      setTeamForm({
        teamName: '',
        abbreviation: '',
        primaryJerseyColor: '#0F766E',
        homeDistrict: 'Buca',
        memberPlayerIds: [],
      });
      await loadAll();
    } catch (err) {
      notify('error', err.message);
    } finally {
      setBusyKey(null);
    }
  };

  const handleAddMemberToTeam = async (e) => {
    e.preventDefault();
    if (!addMemberTeam || !selectedFriendToAdd) return;
    setBusyKey(`add-member-${addMemberTeam.teamId}`);
    try {
      await api.addTeamMember(addMemberTeam.teamId, {
        playerId: Number(selectedFriendToAdd),
        squadRole: selectedSquadRole,
      });
      notify('success', t('Oyuncu kulüp kadrosuna eklendi.', 'Player added to the club roster.'));
      setAddMemberTeam(null);
      setSelectedFriendToAdd('');
      await loadAll();
    } catch (err) {
      notify('error', err.message);
    } finally {
      setBusyKey(null);
    }
  };

  const handleRemoveMemberFromTeam = async (teamId, playerId) => {
    setBusyKey(`rem-member-${teamId}-${playerId}`);
    try {
      await api.removeTeamMember(teamId, playerId);
      notify('success', t('Oyuncu kulüp kadrosundan çıkarıldı.', 'Player removed from the club roster.'));
      await loadAll();
    } catch (err) {
      notify('error', err.message);
    } finally {
      setBusyKey(null);
    }
  };

  const handleQuickFriendAction = async (player) => {
    if (!currentUser) {
      notify('error', t('Arkadaş eklemek için giriş yapmalısınız.', 'Please sign in to add friends.'));
      onOpenAuth && onOpenAuth('login');
      return;
    }
    const rel = relationsByUserId[player.playerId];
    setBusyKey(`friend-${player.playerId}`);
    try {
      if (rel?.relationStatus === 'Incoming' && rel.friendshipId) {
        await api.acceptFriendRequest(rel.friendshipId);
        notify('success', t(`${player.fullName} ile artık arkadaşsınız.`, `You are now friends with ${player.fullName}.`));
      } else {
        await api.sendFriendRequest(player.playerId);
        notify('success', t(`${player.fullName} kullanıcısına arkadaşlık isteği gönderildi.`, `Friend request sent to ${player.fullName}.`));
      }
      await loadAll();
    } catch (err) {
      notify('error', err.message);
    } finally {
      setBusyKey(null);
    }
  };

  const weeklyStars = useMemo(() => {
    return [...players]
      .map((p) => {
        const wk = weeklyStatsByPlayer[p.playerId];
        const hasWeekly = Boolean(wk && wk.weeklyMatches > 0);
        const weeklyAvgRating =
          wk && wk.ratingVotes > 0 ? wk.ratingSum / wk.ratingVotes : null;
        const formScore = hasWeekly
          ? 10000 +
            (weeklyAvgRating ?? 7.5) * 10 +
            wk.weeklyMvpCount * 12 +
            wk.weeklyGoals * 5 +
            wk.weeklyAssists * 3.5 +
            p.overallRating * 0.25
          : p.overallRating * 0.75 +
            p.reliabilityScore * 0.25 +
            p.mvpCount * 4 +
            p.totalGoals * 2 +
            p.totalAssists * 1.5;
        return {
          player: p,
          wk,
          hasWeekly,
          weeklyAvgRating,
          formScore,
        };
      })
      .sort((a, b) => b.formScore - a.formScore)
      .slice(0, 6);
  }, [players, weeklyStatsByPlayer]);

  const addableFriendsForModal = useMemo(() => {
    if (!addMemberTeam) return [];
    const existingIds = new Set((addMemberTeam.members || []).map((m) => m.playerId));
    return friends.filter((f) => !existingIds.has(f.userId));
  }, [addMemberTeam, friends]);

  const adminCreateButton =
    canCreateTournament ? (
      <button
        type="button"
        className="btn btn-primary btn-sm"
        onClick={() => setTourModalOpen(true)}
      >
        <TrophyIcon size={15} />
        <span>{t('+ Yeni Turnuva Oluştur', '+ Create Tournament')}</span>
      </button>
    ) : null;

  return (
    <div>
      {/* Section 1: Turnuvalar & Puan Durumu */}
      {tournaments.length === 0 ? (
        <SectionCard
          title={t('Aktif Turnuvalar & Puan Durumu', 'Active Tournaments & Standings')}
          subtitle={t(
            'Buca ve İzmir genelindeki halı saha turnuvaları ve canlı lig tabloları.',
            'Turf football tournaments and live league tables across Buca & Izmir.'
          )}
          icon={<TrophyIcon size={18} />}
          actions={adminCreateButton}
        >
          {loading ? (
            <div className="skeleton-card" style={{ height: '130px' }} />
          ) : (
            <EmptyState
              icon={<TrophyIcon size={22} />}
              title={t('Yaklaşan turnuva duyurulacak', 'Upcoming tournaments coming soon')}
              description={
                canCreateTournament
                  ? t(
                      'Sağ üstteki "+ Yeni Turnuva Oluştur" butonuyla sezonun ilk halı saha turnuvasını başlatabilirsiniz.',
                      'Click "+ Create Tournament" above to launch the first turf tournament of the season.'
                    )
                  : t(
                      'Yeni sezon halı saha turnuvaları eklendiğinde puan tablosu ve gol krallığı burada yer alacaktır.',
                      'Standings, fixtures, and top scorers will appear here once a tournament is announced.'
                    )
              }
              actionLabel={canCreateTournament ? t('+ Yeni Turnuva Oluştur', '+ Create Tournament') : undefined}
              onAction={canCreateTournament ? () => setTourModalOpen(true) : undefined}
            />
          )}
        </SectionCard>
      ) : (
        tournaments.map((tour, tIndex) => {
          const stData = standingsByTour[tour.tournamentId] || { standings: [], topScorers: [] };
          const eligible = eligibleTeamsForTournament(tour);
          const draft = regDrafts[tour.tournamentId] || {};
          const selectedTeamId = draft.teamId || (eligible[0] ? String(eligible[0].teamId) : '');
          const selectedGroup = draft.groupCode || 'A';

          const statusLabel =
            tour.status === 'Registration_Open'
              ? t('Kayıtlar Açık', 'Registration Open')
              : tour.status === 'Ongoing'
              ? t('Devam Ediyor', 'Ongoing')
              : tour.status === 'Completed'
              ? t('Tamamlandı', 'Completed')
              : tour.status;

          return (
            <SectionCard
              key={tour.tournamentId}
              title={`${tour.tournamentName} (${tour.matchFormat} • ${tour.formatType.replace('_', ' / ')})`}
              subtitle={`${tour.facilityName} (${tour.district}) • ${tour.startDate} – ${tour.endDate}`}
              icon={<TrophyIcon size={18} />}
              actions={
                <div className="section-actions">
                  <Badge variant="neutral" className="tabular-nums">
                    {t('Katılım:', 'Entry:')} {Number(tour.entryFee).toFixed(0)} ₺
                  </Badge>
                  <Badge variant="brand" dot className="tabular-nums">
                    {statusLabel} ({tour.registeredTeams}/{tour.maxTeams} {t('Takım', 'Teams')})
                  </Badge>
                  {tIndex === 0 && adminCreateButton}
                </div>
              }
            >
              {/* Team registration bar for club captains / admin */}
              {tour.status === 'Registration_Open' && eligible.length > 0 && (
                <div className="tour-register-bar">
                  <div className="tour-register-info">
                    <ShieldIcon size={16} />
                    <span>
                      <strong>{t('Turnuvaya Takım Kaydet:', 'Register Team:')}</strong>{' '}
                      {t('Kaptanı olduğunuz kulübü seçin.', 'Choose a club you captain.')}
                    </span>
                  </div>
                  <div className="tour-register-controls">
                    <select
                      className="select"
                      aria-label={t('Kayıt edilecek takım', 'Team to register')}
                      value={selectedTeamId}
                      onChange={(e) =>
                        setRegDrafts((prev) => ({
                          ...prev,
                          [tour.tournamentId]: {
                            ...prev[tour.tournamentId],
                            teamId: e.target.value,
                          },
                        }))
                      }
                    >
                      {eligible.map((tm) => (
                        <option key={tm.teamId} value={tm.teamId}>
                          {toTrUpper(tm.teamName)} ({toTrUpper(tm.abbreviation)}) • {tm.activeMembers}{' '}
                          {t('Oyuncu', 'Players')}
                        </option>
                      ))}
                    </select>

                    {tour.formatType === 'Group_Knockout' && (
                      <select
                        className="select"
                        aria-label={t('Grup seçimi', 'Group selection')}
                        value={selectedGroup}
                        onChange={(e) =>
                          setRegDrafts((prev) => ({
                            ...prev,
                            [tour.tournamentId]: {
                              ...prev[tour.tournamentId],
                              groupCode: e.target.value,
                            },
                          }))
                        }
                      >
                        {GROUP_CODES.map((g) => (
                          <option key={g} value={g}>
                            {t('Grup', 'Group')} {g}
                          </option>
                        ))}
                      </select>
                    )}

                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={busyKey === `reg-${tour.tournamentId}`}
                      onClick={() => handleRegisterTeam(tour)}
                    >
                      {busyKey === `reg-${tour.tournamentId}`
                        ? t('Kaydediliyor...', 'Registering...')
                        : t('Turnuvaya Kaydet', 'Register Team')}
                    </button>
                  </div>
                </div>
              )}

              {stData.standings.length === 0 ? (
                <EmptyState
                  icon={<TrophyIcon size={20} />}
                  title={t('Henüz turnuva puan tablosu oluşmadı', 'No standings yet')}
                  description={t(
                    'Aşağıdan bir amatör takım kurup bu turnuvaya kayıt ettiğinizde puan tablosu burada canlı güncellenir.',
                    'Create a club below and register it to see live tournament standings here.'
                  )}
                />
              ) : (
                <div className="data-table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>{t('Grup', 'Group')}</th>
                        <th>{t('Takım', 'Team')}</th>
                        <th className="text-right">{t('O', 'P')}</th>
                        <th className="text-right">{t('G', 'W')}</th>
                        <th className="text-right">{t('B', 'D')}</th>
                        <th className="text-right">{t('M', 'L')}</th>
                        <th className="text-right">{t('AG', 'GF')}</th>
                        <th className="text-right">{t('YG', 'GA')}</th>
                        <th className="text-right">{t('AV', 'GD')}</th>
                        <th className="text-right">{t('P', 'PTS')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stData.standings.map((s, idx) => (
                        <tr key={s.teamId} className={idx === 0 ? 'row-leader' : ''}>
                          <td>
                            <Badge variant="purple">
                              {t('Grup', 'Group')} {s.groupCode || '-'}
                            </Badge>
                          </td>
                          <td>
                            <strong>{toTrUpper(s.teamName)}</strong>{' '}
                            <span className="table-subtext font-mono">
                              ({toTrUpper(s.abbreviation)})
                            </span>
                          </td>
                          <td className="text-right tabular-nums">{s.matchesPlayed}</td>
                          <td className="text-right tabular-nums">{s.wins}</td>
                          <td className="text-right tabular-nums">{s.draws}</td>
                          <td className="text-right tabular-nums">{s.losses}</td>
                          <td className="text-right tabular-nums">{s.goalsFor}</td>
                          <td className="text-right tabular-nums">{s.goalsAgainst}</td>
                          <td className="text-right tabular-nums">{s.goalDifference}</td>
                          <td className="text-right tabular-nums">
                            <Badge variant={s.totalPoints > 0 ? 'brand' : 'neutral'}>
                              {s.totalPoints}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {stData.topScorers.length > 0 && (
                <div style={{ marginTop: '20px' }}>
                  <span className="field-label">{t('Gol Krallığı', 'Top Scorers')}</span>
                  <div className="scorers-grid">
                    {stData.topScorers.map((ts) => (
                      <Badge
                        key={ts.playerId}
                        variant="warning"
                        icon={<StarIcon size={12} />}
                        className="tabular-nums"
                      >
                        {ts.playerName} ({ts.preferredPosition}): {ts.tournamentGoals} {t('Gol', 'G')} •{' '}
                        {ts.tournamentAssists} {t('Asist', 'A')}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {(stData.fixtures || []).length > 0 && (
                <div style={{ marginTop: '20px' }}>
                  <span className="field-label" style={{ display: 'block', marginBottom: '10px' }}>
                    {t('Fikstür & Maç Sonuçları', 'Fixtures & Results')} ({stData.fixtures.length})
                  </span>
                  <div className="public-fixtures-grid">
                    {stData.fixtures.map((fx) => (
                      <div key={fx.matchId} className="public-fixture-card">
                        <div className="public-fixture-meta">
                          <Badge variant="info">{fx.fixtureStage}</Badge>
                          <span className="tabular-nums">
                            {fx.reservationDate} • {fx.startTime} • {fx.pitchName}
                          </span>
                        </div>
                        <div className="public-fixture-matchup">
                          <span className="public-fixture-team">
                            [{fx.teamAAbbr}] {fx.teamAName}
                          </span>
                          <span className="fixture-score-pill tabular-nums">
                            {fx.teamAScore !== null && fx.teamBScore !== null
                              ? `${fx.teamAScore} - ${fx.teamBScore}`
                              : 'VS'}
                          </span>
                          <span className="public-fixture-team public-fixture-team-right">
                            {fx.teamBName} [{fx.teamBAbbr}]
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </SectionCard>
          );
        })
      )}

      {/* Section 2: Takımlar (ALWAYS visible) */}
      <SectionCard
        title={t('Takımlar', 'Teams')}
        subtitle={t(
          'Arkadaşlarınızla kalıcı halı saha kulübü kurun, kadro oluşturun ve turnuvalara katılın.',
          'Create a permanent club with friends, build your roster, and compete in tournaments.'
        )}
        icon={<ShieldIcon size={18} />}
        actions={
          <div className="section-actions">
            <Badge variant="neutral" className="tabular-nums">
              {teams.length} {t('Takım', 'Teams')}
            </Badge>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                if (!currentUser) {
                  notify('error', t('Yeni takım kurmak için giriş yapmalısınız.', 'Please sign in to create a team.'));
                  onOpenAuth && onOpenAuth('login');
                  return;
                }
                setTeamModalOpen(true);
              }}
            >
              <ShieldIcon size={15} />
              <span>{t('+ Yeni Takım Kur', '+ Create Team')}</span>
            </button>
          </div>
        }
      >
        {teams.length === 0 ? (
          <EmptyState
            icon={<ShieldIcon size={22} />}
            title={t('Henüz kayıtlı amatör takım yok', 'No amateur teams yet')}
            description={t(
              'Kendi halı saha kulübünüzü kurup arkadaşlarınızı kadroya ekleyebilir ve turnuvalara başvurabilirsiniz.',
              'Create your own club, invite friends to the roster, and enter tournaments.'
            )}
            actionLabel={t('+ Yeni Takım Kur', '+ Create Team')}
            onAction={() => {
              if (!currentUser) {
                onOpenAuth && onOpenAuth('login');
                return;
              }
              setTeamModalOpen(true);
            }}
          />
        ) : (
          <div className="teams-cards-grid">
            {teams.map((tm) => {
              const isTeamCaptain = Boolean(currentUser && currentUser.userId === tm.captainId);
              const clubMembers = tm.members || [];
              return (
                <article key={tm.teamId} className="club-card">
                  <div className="club-card-head">
                    <div className="club-identity">
                      <span
                        className="jersey-swatch jersey-swatch--lg"
                        style={{ backgroundColor: resolveJerseyColor(tm.primaryJerseyColor) }}
                        aria-hidden="true"
                      />
                      <div>
                        <h3 className="club-name">
                          {toTrUpper(tm.teamName)}{' '}
                          <span className="table-subtext font-mono">
                            ({toTrUpper(tm.abbreviation)})
                          </span>
                        </h3>
                        <div className="club-meta">
                          {t('Kaptan:', 'Captain:')} <strong>{tm.captainName}</strong> • {tm.homeDistrict}
                        </div>
                      </div>
                    </div>

                    <div className="club-head-badges tabular-nums">
                      <Badge variant="info">{tm.teamRating} OVR</Badge>
                      <Badge variant="neutral">
                        {tm.activeMembers} {t('Oyuncu', 'Players')}
                      </Badge>
                    </div>
                  </div>

                  <div className="club-members-list">
                    {clubMembers.map((m) => (
                      <div key={m.membershipId || m.playerId} className="club-member-chip">
                        <span className="club-jersey-num tabular-nums">#{m.jerseyNumber}</span>
                        <span>{m.fullName}</span>
                        <Badge variant={m.squadRole === 'Captain' ? 'brand' : 'neutral'}>
                          {getRoleLabel(m.squadRole, isEn)}
                        </Badge>
                        {isTeamCaptain && m.playerId !== tm.captainId && (
                          <button
                            type="button"
                            className="club-member-remove"
                            title={t('Kadrodan çıkar', 'Remove from roster')}
                            disabled={busyKey === `rem-member-${tm.teamId}-${m.playerId}`}
                            onClick={() => handleRemoveMemberFromTeam(tm.teamId, m.playerId)}
                          >
                            <TrashIcon size={12} />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  {isTeamCaptain && (
                    <div className="club-card-footer">
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => {
                          setAddMemberTeam(tm);
                          setSelectedFriendToAdd('');
                        }}
                      >
                        <UserPlusIcon size={14} />
                        <span>{t('+ Arkadaş Ekle', '+ Add Friend')}</span>
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </SectionCard>

      {/* Section 3: Haftanın Oyuncuları */}
      <SectionCard
        title={t('Haftanın Oyuncuları', 'Players of the Week')}
        subtitle={t(
          'Son 7 günün maç performansları, MVP katkıları ve form puanlarına göre öne çıkan oyuncular.',
          'Top performers based on the last 7 days of match ratings, MVP awards, and form index.'
        )}
        icon={<StarIcon size={18} filled />}
        actions={
          <Badge variant="brand" className="tabular-nums">
            {t(`Haftanın Kadrosu • Top ${weeklyStars.length}`, `Team of the Week • Top ${weeklyStars.length}`)}
          </Badge>
        }
      >
        {weeklyStars.length === 0 ? (
          <EmptyState
            icon={<StarIcon size={22} />}
            title={t('Henüz öne çıkan oyuncu yok', 'No featured players yet')}
            description={t(
              'Maçlar oynanıp tamamlandıkça haftanın en formda oyuncuları burada sergilenecektir.',
              'As matches are completed, the highest-rated players of the week will appear here.'
            )}
          />
        ) : (
          <div className="potw-grid">
            {weeklyStars.map(({ player: p, wk, hasWeekly, weeklyAvgRating }, idx) => {
              const relVariant =
                p.reliabilityScore >= 80
                  ? 'brand'
                  : p.reliabilityScore >= 60
                  ? 'warning'
                  : 'danger';

              const footLabel =
                p.preferredFoot === 'Left'
                  ? t('Sol Ayak', 'Left Foot')
                  : p.preferredFoot === 'Both'
                  ? t('İki Ayak', 'Both Feet')
                  : t('Sağ Ayak', 'Right Foot');

              const isSelf = currentUser && currentUser.userId === p.playerId;
              const relStatus = relationsByUserId[p.playerId]?.relationStatus || 'None';

              const rankLabel =
                idx === 0
                  ? t('#1 Haftanın Yıldızı', '#1 Player of the Week')
                  : t(`#${idx + 1} Haftanın Kadrosu`, `#${idx + 1} Team of the Week`);
              const perfBadgeText = hasWeekly
                ? `${weeklyAvgRating ? `${weeklyAvgRating.toFixed(1)} ${t('Puan', 'Avg')} • ` : ''}${wk.weeklyGoals}G ${wk.weeklyAssists}A`
                : `${p.overallRating} OVR • ${isEn ? `${p.reliabilityScore}% Rel.` : `%${p.reliabilityScore} Güven`}`;

              return (
                <article
                  key={p.playerId}
                  className={idx === 0 ? 'potw-card potw-card--mvp' : 'potw-card'}
                >
                  <div className="potw-ribbon">
                    <span className="potw-rank-badge tabular-nums">
                      <StarIcon size={13} filled={idx === 0} />
                      <span>{rankLabel}</span>
                    </span>
                    <Badge variant={idx === 0 ? 'warning' : 'neutral'} className="tabular-nums">
                      {perfBadgeText}
                    </Badge>
                  </div>

                  <div className="potw-body">
                    <div className="potw-card-visual">
                      <FutPlayerCard player={p} maxWidth={150} />
                    </div>

                    <div className="potw-info">
                      <div>
                        <h3 className="scout-name">
                          {p.fullName}{' '}
                          {p.username && <span className="username-handle">@{p.username}</span>}
                        </h3>
                        <div className="scout-meta">
                          <MapPinIcon size={12} /> {p.district} • {footLabel} •{' '}
                          {p.cardPosition || p.preferredPosition} •{' '}
                          <span className="ovr-with-delta tabular-nums">
                            <strong>{p.overallRating} OVR</strong>
                            <OvrFormDelta player={p} />
                          </span>
                        </div>
                        <div style={{ marginTop: '6px' }}>
                          <Badge variant={relVariant} dot className="tabular-nums">
                            {t('Güvenilirlik', 'Reliability')}{' '}
                            {isEn ? `${p.reliabilityScore}%` : `%${p.reliabilityScore}`}
                          </Badge>
                        </div>
                      </div>

                      <div className="scout-career-strip tabular-nums">
                        <div>
                          <div className="career-stat-val">
                            {hasWeekly ? wk.weeklyMatches : p.matchesPlayed}
                          </div>
                          <div className="career-stat-lbl">
                            {hasWeekly ? t('Bu Hafta', 'This Week') : t('Maç', 'Matches')}
                          </div>
                        </div>
                        <div>
                          <div className="career-stat-val">
                            {hasWeekly ? wk.weeklyGoals : p.totalGoals}
                          </div>
                          <div className="career-stat-lbl">{t('Gol', 'Goals')}</div>
                        </div>
                        <div>
                          <div className="career-stat-val">
                            {hasWeekly ? wk.weeklyAssists : p.totalAssists}
                          </div>
                          <div className="career-stat-lbl">{t('Asist', 'Assists')}</div>
                        </div>
                        <div>
                          <div className="career-stat-val">
                            {hasWeekly ? wk.weeklyMvpCount : p.mvpCount}
                          </div>
                          <div className="career-stat-lbl">MVP</div>
                        </div>
                      </div>

                      <div className="potw-actions">
                        <button
                          type="button"
                          className="btn btn-outline btn-sm"
                          onClick={() => setPreviewPlayer(p)}
                        >
                          <UserIcon size={14} />
                          <span>{t('Kartı Büyüt', 'Inspect Card')}</span>
                        </button>

                        {isSelf ? (
                          <Badge variant="brand">{t('Siz', 'You')}</Badge>
                        ) : !currentUser ? (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => handleQuickFriendAction(p)}
                          >
                            <UserPlusIcon size={14} />
                            <span>{t('Arkadaş Ekle', 'Add Friend')}</span>
                          </button>
                        ) : relStatus === 'Friends' ? (
                          <Badge variant="brand" icon={<CheckCircleIcon size={12} />}>
                            {t('Arkadaşsınız', 'Friends')}
                          </Badge>
                        ) : relStatus === 'Outgoing' ? (
                          <Badge variant="neutral">{t('İstek Gönderildi', 'Request Sent')}</Badge>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={busyKey === `friend-${p.playerId}`}
                            onClick={() => handleQuickFriendAction(p)}
                          >
                            <UserPlusIcon size={14} />
                            <span>
                              {relStatus === 'Incoming'
                                ? t('İsteği Kabul Et', 'Accept Request')
                                : t('Arkadaş Ekle', 'Add Friend')}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </SectionCard>

      {/* Modal 1: Admin Create Tournament */}
      {tourModalOpen && (
        <div
          className="booking-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={t('Yeni Turnuva Oluştur', 'Create Tournament')}
          onClick={() => setTourModalOpen(false)}
        >
          <div className="booking-modal" onClick={(e) => e.stopPropagation()}>
            <div className="booking-modal-head">
              <div>
                <h3 className="section-title">{t('Yeni Turnuva Oluştur', 'Create New Tournament')}</h3>
                <span className="section-subtitle">
                  {t(
                    'Halı saha sahipleri kendi tesisleri için, sistem yöneticisi tüm tesisler için turnuva kurabilir.',
                    'Facility owners can create tournaments for their venues; admins can create across all venues.'
                  )}
                </span>
              </div>
              <button
                type="button"
                className="banner-close"
                aria-label={t('Kapat', 'Close')}
                onClick={() => setTourModalOpen(false)}
              >
                <XIcon size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateTournament} className="stack-form">
              <div className="field-group">
                <label htmlFor="tour-name" className="field-label">
                  {t('Turnuva Adı', 'Tournament Name')}
                </label>
                <input
                  id="tour-name"
                  type="text"
                  className="input"
                  required
                  placeholder={t('Örn. Buca Sonbahar Kupası 2026', 'e.g. Buca Autumn Cup 2026')}
                  value={tourForm.tournamentName}
                  onChange={(e) =>
                    setTourForm((prev) => ({ ...prev, tournamentName: e.target.value }))
                  }
                />
              </div>

              <div className="field-group">
                <label htmlFor="tour-facility" className="field-label">
                  {t('Ev Sahibi Halı Saha Tesisi', 'Host Turf Facility')}
                </label>
                <select
                  id="tour-facility"
                  className="select"
                  value={tourForm.facilityId}
                  onChange={(e) =>
                    setTourForm((prev) => ({ ...prev, facilityId: e.target.value }))
                  }
                >
                  {creatableFacilities.map((f) => (
                    <option key={f.facilityId} value={f.facilityId}>
                      {f.facilityName} ({f.district})
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-grid-3">
                <div className="field-group">
                  <label htmlFor="tour-format" className="field-label">
                    {t('Turnuva Tipi', 'Tournament Type')}
                  </label>
                  <select
                    id="tour-format"
                    className="select"
                    value={tourForm.formatType}
                    onChange={(e) =>
                      setTourForm((prev) => ({ ...prev, formatType: e.target.value }))
                    }
                  >
                    <option value="Group_Knockout">{t('Grup + Eleme', 'Group + Knockout')}</option>
                    <option value="Knockout">{t('Tek Eleme', 'Single Knockout')}</option>
                  </select>
                </div>

                <div className="field-group">
                  <label htmlFor="tour-match-fmt" className="field-label">
                    {t('Maç Formatı', 'Match Format')}
                  </label>
                  <select
                    id="tour-match-fmt"
                    className="select"
                    value={tourForm.matchFormat}
                    onChange={(e) =>
                      setTourForm((prev) => ({ ...prev, matchFormat: e.target.value }))
                    }
                  >
                    <option value="6v6">6v6</option>
                    <option value="7v7">7v7</option>
                    <option value="8v8">8v8</option>
                  </select>
                </div>

                <div className="field-group">
                  <label htmlFor="tour-max-teams" className="field-label">
                    {t('Maks. Takım', 'Max Teams')}
                  </label>
                  <select
                    id="tour-max-teams"
                    className="select"
                    value={tourForm.maxTeams}
                    onChange={(e) =>
                      setTourForm((prev) => ({ ...prev, maxTeams: Number(e.target.value) }))
                    }
                  >
                    <option value={4}>4 {t('Takım', 'Teams')}</option>
                    <option value={8}>8 {t('Takım', 'Teams')}</option>
                    <option value={16}>16 {t('Takım', 'Teams')}</option>
                    <option value={32}>32 {t('Takım', 'Teams')}</option>
                  </select>
                </div>
              </div>

              <div className="form-grid-3">
                <div className="field-group">
                  <label htmlFor="tour-min-roster" className="field-label">
                    {t('Min. Kadro', 'Min Roster')}
                  </label>
                  <input
                    id="tour-min-roster"
                    type="number"
                    min="6"
                    max="25"
                    className="input"
                    value={tourForm.minRosterSize}
                    onChange={(e) =>
                      setTourForm((prev) => ({
                        ...prev,
                        minRosterSize: Number(e.target.value),
                      }))
                    }
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="tour-max-roster" className="field-label">
                    {t('Maks. Kadro', 'Max Roster')}
                  </label>
                  <input
                    id="tour-max-roster"
                    type="number"
                    min="6"
                    max="25"
                    className="input"
                    value={tourForm.maxRosterSize}
                    onChange={(e) =>
                      setTourForm((prev) => ({
                        ...prev,
                        maxRosterSize: Number(e.target.value),
                      }))
                    }
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="tour-fee" className="field-label">
                    {t('Katılım Ücreti (₺)', 'Entry Fee (₺)')}
                  </label>
                  <input
                    id="tour-fee"
                    type="number"
                    min="0"
                    step="50"
                    className="input"
                    value={tourForm.entryFee}
                    onChange={(e) =>
                      setTourForm((prev) => ({ ...prev, entryFee: Number(e.target.value) }))
                    }
                  />
                </div>
              </div>

              <div className="form-grid-2">
                <div className="field-group">
                  <label htmlFor="tour-start" className="field-label">
                    {t('Başlangıç Tarihi', 'Start Date')}
                  </label>
                  <input
                    id="tour-start"
                    type="date"
                    className="input"
                    value={tourForm.startDate}
                    onChange={(e) =>
                      setTourForm((prev) => ({ ...prev, startDate: e.target.value }))
                    }
                  />
                </div>
                <div className="field-group">
                  <label htmlFor="tour-end" className="field-label">
                    {t('Bitiş Tarihi', 'End Date')}
                  </label>
                  <input
                    id="tour-end"
                    type="date"
                    className="input"
                    value={tourForm.endDate}
                    onChange={(e) =>
                      setTourForm((prev) => ({ ...prev, endDate: e.target.value }))
                    }
                  />
                </div>
              </div>

              <button
                type="submit"
                className="btn btn-primary btn-full"
                disabled={busyKey === 'create-tournament'}
              >
                <TrophyIcon size={16} />
                <span>
                  {busyKey === 'create-tournament'
                    ? t('Oluşturuluyor...', 'Creating...')
                    : t('Turnuvayı Yayınla', 'Publish Tournament')}
                </span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal 2: Create Amateur Team */}
      {teamModalOpen && (
        <div
          className="booking-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={t('Yeni Takım Kur', 'Create Team')}
          onClick={() => setTeamModalOpen(false)}
        >
          <div className="booking-modal" onClick={(e) => e.stopPropagation()}>
            <div className="booking-modal-head">
              <div>
                <h3 className="section-title">{t('Yeni Amatör Takım Kur', 'Create New Amateur Club')}</h3>
                <span className="section-subtitle">
                  {t(
                    'Kulübünüzün adını, forma rengini belirleyin ve arkadaşlarınızı kadroya davet edin.',
                    'Choose your club name and jersey color, then invite friends into the squad.'
                  )}
                </span>
              </div>
              <button
                type="button"
                className="banner-close"
                aria-label={t('Kapat', 'Close')}
                onClick={() => setTeamModalOpen(false)}
              >
                <XIcon size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateTeam} className="stack-form">
              <div className="form-grid-2">
                <div className="field-group">
                  <label htmlFor="club-name" className="field-label">
                    {t('Takım Adı', 'Team Name')}
                  </label>
                  <input
                    id="club-name"
                    type="text"
                    className="input input-uppercase"
                    required
                    placeholder={t('ÖRN. BUCA YILDIZLARI SK', 'E.G. BUCA STARS FC')}
                    value={teamForm.teamName}
                    onChange={(e) =>
                      setTeamForm((prev) => ({
                        ...prev,
                        teamName: toTrUpper(e.target.value),
                      }))
                    }
                  />
                </div>

                <div className="field-group">
                  <label htmlFor="club-abbr" className="field-label">
                    {t('Kısaltma (2–10 Harf)', 'Abbreviation (2–10 chars)')}
                  </label>
                  <input
                    id="club-abbr"
                    type="text"
                    className="input font-mono input-uppercase"
                    maxLength={10}
                    placeholder={t('ÖRN. BYS', 'E.G. BSF')}
                    value={teamForm.abbreviation}
                    onChange={(e) =>
                      setTeamForm((prev) => ({
                        ...prev,
                        abbreviation: toTrUpper(e.target.value),
                      }))
                    }
                  />
                </div>
              </div>

              <div className="form-grid-2">
                <div className="field-group">
                  <span className="field-label">{t('Forma Rengi', 'Jersey Color')}</span>
                  <div className="swatch-picker-row">
                    {jerseySwatches.map((sw) => (
                      <button
                        key={sw.color}
                        type="button"
                        title={sw.label}
                        aria-label={sw.label}
                        className={`color-swatch-btn ${
                          teamForm.primaryJerseyColor === sw.color ? 'is-active' : ''
                        }`}
                        style={{ backgroundColor: sw.color }}
                        onClick={() =>
                          setTeamForm((prev) => ({
                            ...prev,
                            primaryJerseyColor: sw.color,
                          }))
                        }
                      />
                    ))}
                  </div>
                </div>

                <div className="field-group">
                  <label htmlFor="club-district" className="field-label">
                    {t('Bölge / Semt', 'Home District')}
                  </label>
                  <input
                    id="club-district"
                    type="text"
                    className="input"
                    value={teamForm.homeDistrict}
                    onChange={(e) =>
                      setTeamForm((prev) => ({ ...prev, homeDistrict: e.target.value }))
                    }
                  />
                </div>
              </div>

              <div className="field-group">
                <span className="field-label">
                  {t('Kadronuza Arkadaş Ekleyin', 'Add Friends to Roster')} ({teamForm.memberPlayerIds.length}{' '}
                  {t('Seçili', 'Selected')})
                </span>
                {friends.length === 0 ? (
                  <div className="rating-readonly-note">
                    {t(
                      'Henüz ekli arkadaşınız yok. Takımı kurduktan sonra kaptan olarak dilediğiniz zaman üye ekleyebilirsiniz.',
                      'No friends added yet. You can invite teammates anytime after creating the club.'
                    )}
                  </div>
                ) : (
                  <div className="friends-check-list">
                    {friends.map((fr) => {
                      const checked = teamForm.memberPlayerIds.includes(fr.userId);
                      return (
                        <label
                          key={fr.userId}
                          className={`friend-check-item ${checked ? 'is-checked' : ''}`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleFriendInNewTeam(fr.userId)}
                          />
                          <span>
                            <strong>{fr.fullName}</strong> ({fr.cardPosition || fr.preferredPosition} •{' '}
                            {fr.overallRating} OVR)
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              <button
                type="submit"
                className="btn btn-primary btn-full"
                disabled={busyKey === 'create-team'}
              >
                <ShieldIcon size={16} />
                <span>{busyKey === 'create-team' ? t('Kuruluyor...', 'Creating...') : t('Takımı Kur', 'Create Team')}</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal 3: Add Friend to Existing Club */}
      {addMemberTeam && (
        <div
          className="booking-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={t('Kulübe Arkadaş Ekle', 'Add Friend to Club')}
          onClick={() => setAddMemberTeam(null)}
        >
          <div className="booking-modal" onClick={(e) => e.stopPropagation()}>
            <div className="booking-modal-head">
              <div>
                <h3 className="section-title">
                  {toTrUpper(addMemberTeam.teamName)} • {t('Üye Ekle', 'Add Member')}
                </h3>
                <span className="section-subtitle">
                  {t(
                    'Arkadaş listenizden kulübünüze yeni oyuncu dahil edin.',
                    'Add a player from your friends list into your club roster.'
                  )}
                </span>
              </div>
              <button
                type="button"
                className="banner-close"
                aria-label={t('Kapat', 'Close')}
                onClick={() => setAddMemberTeam(null)}
              >
                <XIcon size={18} />
              </button>
            </div>

            {addableFriendsForModal.length === 0 ? (
              <EmptyState
                icon={<UsersIcon size={20} />}
                title={t('Eklenebilecek arkadaş bulunamadı', 'No eligible friends found')}
                description={t(
                  'Tüm arkadaşlarınız zaten kadroda olabilir veya henüz arkadaş eklememiş olabilirsiniz.',
                  'All your friends may already be in the roster, or add more friends first.'
                )}
              />
            ) : (
              <form onSubmit={handleAddMemberToTeam} className="stack-form">
                <div className="field-group">
                  <label htmlFor="add-member-friend" className="field-label">
                    {t('Arkadaş Seçin', 'Select Friend')}
                  </label>
                  <select
                    id="add-member-friend"
                    className="select"
                    required
                    value={selectedFriendToAdd}
                    onChange={(e) => setSelectedFriendToAdd(e.target.value)}
                  >
                    <option value="">{t('-- Oyuncu Seçin --', '-- Select Player --')}</option>
                    {addableFriendsForModal.map((fr) => (
                      <option key={fr.userId} value={fr.userId}>
                        {fr.fullName} ({fr.cardPosition || fr.preferredPosition} • {fr.overallRating}{' '}
                        OVR)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field-group">
                  <label htmlFor="add-member-role" className="field-label">
                    {t('Kadro Rolü', 'Squad Role')}
                  </label>
                  <select
                    id="add-member-role"
                    className="select"
                    value={selectedSquadRole}
                    onChange={(e) => setSelectedSquadRole(e.target.value)}
                  >
                    <option value="Starter">{t('İlk 11 (Starter)', 'Starter')}</option>
                    <option value="Substitute">{t('Yedek (Substitute)', 'Substitute')}</option>
                  </select>
                </div>

                <button
                  type="submit"
                  className="btn btn-primary btn-full"
                  disabled={busyKey === `add-member-${addMemberTeam.teamId}`}
                >
                  <UserPlusIcon size={15} />
                  <span>{t('Kulübe Ekle', 'Add to Club')}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Modal 4: Player FUT Card Preview Modal */}
      {previewPlayer && (
        <div
          className="booking-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={t('Oyuncu FIFA Kartı', 'Player FIFA Card')}
          onClick={() => setPreviewPlayer(null)}
        >
          <div
            className="booking-modal fut-preview-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="booking-modal-head">
              <div>
                <h3 className="section-title">{previewPlayer.fullName}</h3>
                <span className="section-subtitle">
                  {previewPlayer.district} • {t('Güvenilirlik', 'Reliability')}{' '}
                  {isEn ? `${previewPlayer.reliabilityScore}%` : `%${previewPlayer.reliabilityScore}`}
                </span>
              </div>
              <button
                type="button"
                className="banner-close"
                aria-label={t('Kapat', 'Close')}
                onClick={() => setPreviewPlayer(null)}
              >
                <XIcon size={18} />
              </button>
            </div>

            <div className="fut-preview-body">
              <FutPlayerCard player={previewPlayer} maxWidth={290} />

              <div className="fut-preview-stats tabular-nums">
                <div className="player-mini-stats">
                  <div>
                    <small>{t('MAÇ', 'MATCHES')}</small>
                    <strong>{previewPlayer.matchesPlayed}</strong>
                  </div>
                  <div>
                    <small>{t('GOL', 'GOALS')}</small>
                    <strong>{previewPlayer.totalGoals}</strong>
                  </div>
                  <div>
                    <small>{t('ASİST', 'ASSISTS')}</small>
                    <strong>{previewPlayer.totalAssists}</strong>
                  </div>
                  <div>
                    <small>MVP</small>
                    <strong>{previewPlayer.mvpCount}</strong>
                  </div>
                </div>

                <div className="merc-preview-note">
                  <strong>{t('Pozisyon:', 'Position:')}</strong> {previewPlayer.preferredPosition}
                  {previewPlayer.secondaryPosition ? ` / ${previewPlayer.secondaryPosition}` : ''} •{' '}
                  <strong>{t('Ayak:', 'Foot:')}</strong>{' '}
                  {previewPlayer.preferredFoot === 'Left'
                    ? t('Sol', 'Left')
                    : previewPlayer.preferredFoot === 'Both'
                    ? t('İki Ayak', 'Both')
                    : t('Sağ', 'Right')}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
