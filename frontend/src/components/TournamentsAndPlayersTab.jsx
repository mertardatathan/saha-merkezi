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

function getRoleTr(role) {
  if (role === 'Captain') return 'Kaptan';
  if (role === 'Substitute') return 'Yedek';
  return 'İlk 11';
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
      notify('error', 'Turnuva adını girmelisiniz.');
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
      notify('success', 'Turnuva oluşturuldu ve takım kayıtlarına açıldı.');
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
      notify('error', 'Kayıt edilebilecek uygun bir takım seçin.');
      return;
    }

    setBusyKey(`reg-${tournament.tournamentId}`);
    try {
      await api.registerTournamentTeam(tournament.tournamentId, {
        teamId,
        groupCode: tournament.formatType === 'Group_Knockout' ? groupCode : null,
      });
      notify('success', 'Takımınız turnuvaya başarıyla kaydedildi.');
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
      notify('error', 'Takım adı en az 2 karakter olmalıdır.');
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
      notify('success', 'Amatör takımınız kuruldu.');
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
      notify('success', 'Oyuncu kulüp kadrosuna eklendi.');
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
      notify('success', 'Oyuncu kulüp kadrosundan çıkarıldı.');
      await loadAll();
    } catch (err) {
      notify('error', err.message);
    } finally {
      setBusyKey(null);
    }
  };

  const handleQuickFriendAction = async (player) => {
    if (!currentUser) {
      notify('error', 'Arkadaş eklemek için giriş yapmalısınız.');
      onOpenAuth && onOpenAuth('login');
      return;
    }
    const rel = relationsByUserId[player.playerId];
    setBusyKey(`friend-${player.playerId}`);
    try {
      if (rel?.relationStatus === 'Incoming' && rel.friendshipId) {
        await api.acceptFriendRequest(rel.friendshipId);
        notify('success', `${player.fullName} ile artık arkadaşsınız.`);
      } else {
        await api.sendFriendRequest(player.playerId);
        notify('success', `${player.fullName} kullanıcısına arkadaşlık isteği gönderildi.`);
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
        <span>+ Yeni Turnuva Oluştur</span>
      </button>
    ) : null;

  return (
    <div>
      {/* Section 1: Turnuvalar & Puan Durumu */}
      {tournaments.length === 0 ? (
        <SectionCard
          title="Aktif Turnuvalar & Puan Durumu"
          subtitle="Buca ve İzmir genelindeki halı saha turnuvaları ve canlı lig tabloları."
          icon={<TrophyIcon size={18} />}
          actions={adminCreateButton}
        >
          {loading ? (
            <div className="skeleton-card" style={{ height: '130px' }} />
          ) : (
            <EmptyState
              icon={<TrophyIcon size={22} />}
              title="Yaklaşan turnuva duyurulacak"
              description={
                canCreateTournament
                  ? 'Sağ üstteki "+ Yeni Turnuva Oluştur" butonuyla sezonun ilk halı saha turnuvasını başlatabilirsiniz.'
                  : 'Yeni sezon halı saha turnuvaları eklendiğinde puan tablosu ve gol krallığı burada yer alacaktır.'
              }
              actionLabel={canCreateTournament ? '+ Yeni Turnuva Oluştur' : undefined}
              onAction={canCreateTournament ? () => setTourModalOpen(true) : undefined}
            />
          )}
        </SectionCard>
      ) : (
        tournaments.map((t, tIndex) => {
          const stData = standingsByTour[t.tournamentId] || { standings: [], topScorers: [] };
          const eligible = eligibleTeamsForTournament(t);
          const draft = regDrafts[t.tournamentId] || {};
          const selectedTeamId = draft.teamId || (eligible[0] ? String(eligible[0].teamId) : '');
          const selectedGroup = draft.groupCode || 'A';

          return (
            <SectionCard
              key={t.tournamentId}
              title={`${t.tournamentName} (${t.matchFormat} • ${t.formatType.replace('_', ' / ')})`}
              subtitle={`${t.facilityName} (${t.district}) • ${t.startDate} – ${t.endDate}`}
              icon={<TrophyIcon size={18} />}
              actions={
                <div className="section-actions">
                  <Badge variant="neutral" className="tabular-nums">
                    Katılım: {Number(t.entryFee).toFixed(0)} ₺
                  </Badge>
                  <Badge variant="brand" dot className="tabular-nums">
                    {t.status === 'Registration_Open' ? 'Kayıtlar Açık' : t.status} (
                    {t.registeredTeams}/{t.maxTeams} Takım)
                  </Badge>
                  {tIndex === 0 && adminCreateButton}
                </div>
              }
            >
              {/* Team registration bar for club captains / admin */}
              {t.status === 'Registration_Open' && eligible.length > 0 && (
                <div className="tour-register-bar">
                  <div className="tour-register-info">
                    <ShieldIcon size={16} />
                    <span>
                      <strong>Turnuvaya Takım Kaydet:</strong> Kaptanı olduğunuz kulübü seçin.
                    </span>
                  </div>
                  <div className="tour-register-controls">
                    <select
                      className="select"
                      aria-label="Kayıt edilecek takım"
                      value={selectedTeamId}
                      onChange={(e) =>
                        setRegDrafts((prev) => ({
                          ...prev,
                          [t.tournamentId]: {
                            ...prev[t.tournamentId],
                            teamId: e.target.value,
                          },
                        }))
                      }
                    >
                      {eligible.map((tm) => (
                        <option key={tm.teamId} value={tm.teamId}>
                          {toTrUpper(tm.teamName)} ({toTrUpper(tm.abbreviation)}) • {tm.activeMembers} Oyuncu
                        </option>
                      ))}
                    </select>

                    {t.formatType === 'Group_Knockout' && (
                      <select
                        className="select"
                        aria-label="Grup seçimi"
                        value={selectedGroup}
                        onChange={(e) =>
                          setRegDrafts((prev) => ({
                            ...prev,
                            [t.tournamentId]: {
                              ...prev[t.tournamentId],
                              groupCode: e.target.value,
                            },
                          }))
                        }
                      >
                        {GROUP_CODES.map((g) => (
                          <option key={g} value={g}>
                            Grup {g}
                          </option>
                        ))}
                      </select>
                    )}

                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={busyKey === `reg-${t.tournamentId}`}
                      onClick={() => handleRegisterTeam(t)}
                    >
                      {busyKey === `reg-${t.tournamentId}` ? 'Kaydediliyor...' : 'Turnuvaya Kaydet'}
                    </button>
                  </div>
                </div>
              )}

              {stData.standings.length === 0 ? (
                <EmptyState
                  icon={<TrophyIcon size={20} />}
                  title="Henüz turnuva puan tablosu oluşmadı"
                  description="Aşağıdan bir amatör takım kurup bu turnuvaya kayıt ettiğinizde puan tablosu burada canlı güncellenir."
                />
              ) : (
                <div className="data-table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Grup</th>
                        <th>Takım</th>
                        <th className="text-right">O</th>
                        <th className="text-right">G</th>
                        <th className="text-right">B</th>
                        <th className="text-right">M</th>
                        <th className="text-right">AG</th>
                        <th className="text-right">YG</th>
                        <th className="text-right">AV</th>
                        <th className="text-right">P</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stData.standings.map((s, idx) => (
                        <tr key={s.teamId} className={idx === 0 ? 'row-leader' : ''}>
                          <td>
                            <Badge variant="purple">Grup {s.groupCode || '-'}</Badge>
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
                  <span className="field-label">Gol Krallığı</span>
                  <div className="scorers-grid">
                    {stData.topScorers.map((ts) => (
                      <Badge
                        key={ts.playerId}
                        variant="warning"
                        icon={<StarIcon size={12} />}
                        className="tabular-nums"
                      >
                        {ts.playerName} ({ts.preferredPosition}): {ts.tournamentGoals} Gol •{' '}
                        {ts.tournamentAssists} Asist
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {(stData.fixtures || []).length > 0 && (
                <div style={{ marginTop: '20px' }}>
                  <span className="field-label" style={{ display: 'block', marginBottom: '10px' }}>
                    Fikstür &amp; Maç Sonuçları ({stData.fixtures.length})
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
        title="Takımlar"
        subtitle="Arkadaşlarınızla kalıcı halı saha kulübü kurun, kadro oluşturun ve turnuvalara katılın."
        icon={<ShieldIcon size={18} />}
        actions={
          <div className="section-actions">
            <Badge variant="neutral" className="tabular-nums">
              {teams.length} Takım
            </Badge>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                if (!currentUser) {
                  notify('error', 'Yeni takım kurmak için giriş yapmalısınız.');
                  onOpenAuth && onOpenAuth('login');
                  return;
                }
                setTeamModalOpen(true);
              }}
            >
              <ShieldIcon size={15} />
              <span>+ Yeni Takım Kur</span>
            </button>
          </div>
        }
      >
        {teams.length === 0 ? (
          <EmptyState
            icon={<ShieldIcon size={22} />}
            title="Henüz kayıtlı amatör takım yok"
            description="Kendi halı saha kulübünüzü kurup arkadaşlarınızı kadroya ekleyebilir ve turnuvalara başvurabilirsiniz."
            actionLabel="+ Yeni Takım Kur"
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
                          Kaptan: <strong>{tm.captainName}</strong> • {tm.homeDistrict}
                        </div>
                      </div>
                    </div>

                    <div className="club-head-badges tabular-nums">
                      <Badge variant="info">{tm.teamRating} OVR</Badge>
                      <Badge variant="neutral">{tm.activeMembers} Oyuncu</Badge>
                    </div>
                  </div>

                  <div className="club-members-list">
                    {clubMembers.map((m) => (
                      <div key={m.membershipId || m.playerId} className="club-member-chip">
                        <span className="club-jersey-num tabular-nums">#{m.jerseyNumber}</span>
                        <span>{m.fullName}</span>
                        <Badge variant={m.squadRole === 'Captain' ? 'brand' : 'neutral'}>
                          {getRoleTr(m.squadRole)}
                        </Badge>
                        {isTeamCaptain && m.playerId !== tm.captainId && (
                          <button
                            type="button"
                            className="club-member-remove"
                            title="Kadrodan çıkar"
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
                        <span>+ Arkadaş Ekle</span>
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
        title="Haftanın Oyuncuları"
        subtitle="Son 7 günün maç performansları, MVP katkıları ve form puanlarına göre öne çıkan oyuncular."
        icon={<StarIcon size={18} filled />}
        actions={
          <Badge variant="brand" className="tabular-nums">
            Haftanın Kadrosu • Top {weeklyStars.length}
          </Badge>
        }
      >
        {weeklyStars.length === 0 ? (
          <EmptyState
            icon={<StarIcon size={22} />}
            title="Henüz öne çıkan oyuncu yok"
            description="Maçlar oynanıp tamamlandıkça haftanın en formda oyuncuları burada sergilenecektir."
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
                  ? 'Sol Ayak'
                  : p.preferredFoot === 'Both'
                  ? 'İki Ayak'
                  : 'Sağ Ayak';

              const isSelf = currentUser && currentUser.userId === p.playerId;
              const relStatus = relationsByUserId[p.playerId]?.relationStatus || 'None';

              const rankLabel = idx === 0 ? '#1 Haftanın Yıldızı' : `#${idx + 1} Haftanın Kadrosu`;
              const perfBadgeText = hasWeekly
                ? `${weeklyAvgRating ? `${weeklyAvgRating.toFixed(1)} Puan • ` : ''}${wk.weeklyGoals}G ${wk.weeklyAssists}A`
                : `${p.overallRating} OVR • %${p.reliabilityScore} Güven`;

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
                            Güvenilirlik %{p.reliabilityScore}
                          </Badge>
                        </div>
                      </div>

                      <div className="scout-career-strip tabular-nums">
                        <div>
                          <div className="career-stat-val">
                            {hasWeekly ? wk.weeklyMatches : p.matchesPlayed}
                          </div>
                          <div className="career-stat-lbl">
                            {hasWeekly ? 'Bu Hafta' : 'Maç'}
                          </div>
                        </div>
                        <div>
                          <div className="career-stat-val">
                            {hasWeekly ? wk.weeklyGoals : p.totalGoals}
                          </div>
                          <div className="career-stat-lbl">Gol</div>
                        </div>
                        <div>
                          <div className="career-stat-val">
                            {hasWeekly ? wk.weeklyAssists : p.totalAssists}
                          </div>
                          <div className="career-stat-lbl">Asist</div>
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
                          <span>Kartı Büyüt</span>
                        </button>

                        {isSelf ? (
                          <Badge variant="brand">Siz</Badge>
                        ) : !currentUser ? (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => handleQuickFriendAction(p)}
                          >
                            <UserPlusIcon size={14} />
                            <span>Arkadaş Ekle</span>
                          </button>
                        ) : relStatus === 'Friends' ? (
                          <Badge variant="brand" icon={<CheckCircleIcon size={12} />}>
                            Arkadaşsınız
                          </Badge>
                        ) : relStatus === 'Outgoing' ? (
                          <Badge variant="neutral">İstek Gönderildi</Badge>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            disabled={busyKey === `friend-${p.playerId}`}
                            onClick={() => handleQuickFriendAction(p)}
                          >
                            <UserPlusIcon size={14} />
                            <span>
                              {relStatus === 'Incoming' ? 'İsteği Kabul Et' : 'Arkadaş Ekle'}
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
          aria-label="Yeni Turnuva Oluştur"
          onClick={() => setTourModalOpen(false)}
        >
          <div className="booking-modal" onClick={(e) => e.stopPropagation()}>
            <div className="booking-modal-head">
              <div>
                <h3 className="section-title">Yeni Turnuva Oluştur</h3>
                <span className="section-subtitle">
                  Halı saha sahipleri kendi tesisleri için, sistem yöneticisi tüm tesisler için turnuva kurabilir.
                </span>
              </div>
              <button
                type="button"
                className="banner-close"
                aria-label="Kapat"
                onClick={() => setTourModalOpen(false)}
              >
                <XIcon size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateTournament} className="stack-form">
              <div className="field-group">
                <label htmlFor="tour-name" className="field-label">
                  Turnuva Adı
                </label>
                <input
                  id="tour-name"
                  type="text"
                  className="input"
                  required
                  placeholder="Örn. Buca Sonbahar Kupası 2026"
                  value={tourForm.tournamentName}
                  onChange={(e) =>
                    setTourForm((prev) => ({ ...prev, tournamentName: e.target.value }))
                  }
                />
              </div>

              <div className="field-group">
                <label htmlFor="tour-facility" className="field-label">
                  Ev Sahibi Halı Saha Tesisi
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
                    Turnuva Tipi
                  </label>
                  <select
                    id="tour-format"
                    className="select"
                    value={tourForm.formatType}
                    onChange={(e) =>
                      setTourForm((prev) => ({ ...prev, formatType: e.target.value }))
                    }
                  >
                    <option value="Group_Knockout">Grup + Eleme</option>
                    <option value="Knockout">Tek Eleme</option>
                  </select>
                </div>

                <div className="field-group">
                  <label htmlFor="tour-match-fmt" className="field-label">
                    Maç Formatı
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
                    Maks. Takım
                  </label>
                  <select
                    id="tour-max-teams"
                    className="select"
                    value={tourForm.maxTeams}
                    onChange={(e) =>
                      setTourForm((prev) => ({ ...prev, maxTeams: Number(e.target.value) }))
                    }
                  >
                    <option value={4}>4 Takım</option>
                    <option value={8}>8 Takım</option>
                    <option value={16}>16 Takım</option>
                    <option value={32}>32 Takım</option>
                  </select>
                </div>
              </div>

              <div className="form-grid-3">
                <div className="field-group">
                  <label htmlFor="tour-min-roster" className="field-label">
                    Min. Kadro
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
                    Maks. Kadro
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
                    Katılım Ücreti (₺)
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
                    Başlangıç Tarihi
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
                    Bitiş Tarihi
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
                    ? 'Oluşturuluyor...'
                    : 'Turnuvayı Yayınla'}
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
          aria-label="Yeni Takım Kur"
          onClick={() => setTeamModalOpen(false)}
        >
          <div className="booking-modal" onClick={(e) => e.stopPropagation()}>
            <div className="booking-modal-head">
              <div>
                <h3 className="section-title">Yeni Amatör Takım Kur</h3>
                <span className="section-subtitle">
                  Kulübünüzün adını, forma rengini belirleyin ve arkadaşlarınızı kadroya davet edin.
                </span>
              </div>
              <button
                type="button"
                className="banner-close"
                aria-label="Kapat"
                onClick={() => setTeamModalOpen(false)}
              >
                <XIcon size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateTeam} className="stack-form">
              <div className="form-grid-2">
                <div className="field-group">
                  <label htmlFor="club-name" className="field-label">
                    Takım Adı
                  </label>
                  <input
                    id="club-name"
                    type="text"
                    className="input input-uppercase"
                    required
                    placeholder="ÖRN. BUCA YILDIZLARI SK"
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
                    Kısaltma (2–10 Harf)
                  </label>
                  <input
                    id="club-abbr"
                    type="text"
                    className="input font-mono input-uppercase"
                    maxLength={10}
                    placeholder="ÖRN. BYS"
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
                  <span className="field-label">Forma Rengi</span>
                  <div className="swatch-picker-row">
                    {JERSEY_SWATCHES.map((sw) => (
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
                    Bölge / Semt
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
                  Kadronuza Arkadaş Ekleyin ({teamForm.memberPlayerIds.length} Seçili)
                </span>
                {friends.length === 0 ? (
                  <div className="rating-readonly-note">
                    Henüz ekli arkadaşınız yok. Takımı kurduktan sonra kaptan olarak dilediğiniz zaman üye ekleyebilirsiniz.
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
                <span>{busyKey === 'create-team' ? 'Kuruluyor...' : 'Takımı Kur'}</span>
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
          aria-label="Kulübe Arkadaş Ekle"
          onClick={() => setAddMemberTeam(null)}
        >
          <div className="booking-modal" onClick={(e) => e.stopPropagation()}>
            <div className="booking-modal-head">
              <div>
                <h3 className="section-title">{toTrUpper(addMemberTeam.teamName)} • Üye Ekle</h3>
                <span className="section-subtitle">
                  Arkadaş listenizden kulübünüze yeni oyuncu dahil edin.
                </span>
              </div>
              <button
                type="button"
                className="banner-close"
                aria-label="Kapat"
                onClick={() => setAddMemberTeam(null)}
              >
                <XIcon size={18} />
              </button>
            </div>

            {addableFriendsForModal.length === 0 ? (
              <EmptyState
                icon={<UsersIcon size={20} />}
                title="Eklenebilecek arkadaş bulunamadı"
                description="Tüm arkadaşlarınız zaten kadroda olabilir veya henüz Oyuncu Rehberinden arkadaş eklememiş olabilirsiniz."
              />
            ) : (
              <form onSubmit={handleAddMemberToTeam} className="stack-form">
                <div className="field-group">
                  <label htmlFor="add-member-friend" className="field-label">
                    Arkadaş Seçin
                  </label>
                  <select
                    id="add-member-friend"
                    className="select"
                    required
                    value={selectedFriendToAdd}
                    onChange={(e) => setSelectedFriendToAdd(e.target.value)}
                  >
                    <option value="">-- Oyuncu Seçin --</option>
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
                    Kadro Rolü
                  </label>
                  <select
                    id="add-member-role"
                    className="select"
                    value={selectedSquadRole}
                    onChange={(e) => setSelectedSquadRole(e.target.value)}
                  >
                    <option value="Starter">İlk 11 (Starter)</option>
                    <option value="Substitute">Yedek (Substitute)</option>
                  </select>
                </div>

                <button
                  type="submit"
                  className="btn btn-primary btn-full"
                  disabled={busyKey === `add-member-${addMemberTeam.teamId}`}
                >
                  <UserPlusIcon size={15} />
                  <span>Kulübe Ekle</span>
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
          aria-label="Oyuncu FIFA Kartı"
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
                  {previewPlayer.district} • Güvenilirlik %{previewPlayer.reliabilityScore}
                </span>
              </div>
              <button
                type="button"
                className="banner-close"
                aria-label="Kapat"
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
                    <small>MAÇ</small>
                    <strong>{previewPlayer.matchesPlayed}</strong>
                  </div>
                  <div>
                    <small>GOL</small>
                    <strong>{previewPlayer.totalGoals}</strong>
                  </div>
                  <div>
                    <small>ASİST</small>
                    <strong>{previewPlayer.totalAssists}</strong>
                  </div>
                  <div>
                    <small>MVP</small>
                    <strong>{previewPlayer.mvpCount}</strong>
                  </div>
                </div>

                <div className="merc-preview-note">
                  <strong>Pozisyon:</strong> {previewPlayer.preferredPosition}
                  {previewPlayer.secondaryPosition ? ` / ${previewPlayer.secondaryPosition}` : ''} •{' '}
                  <strong>Ayak:</strong>{' '}
                  {previewPlayer.preferredFoot === 'Left'
                    ? 'Sol'
                    : previewPlayer.preferredFoot === 'Both'
                    ? 'İki Ayak'
                    : 'Sağ'}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
