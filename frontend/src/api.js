const API_BASE = '/api';
const TOKEN_KEY = 'sm-auth-token';

export function getStoredToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Ignore storage errors
  }
}

function cleanUserMessage(raw) {
  if (!raw) return 'İşlem tamamlanamadı.';
  return String(raw)
    .replace(/^CON-\d+\s*Violation\s*(\([^)]*\))?:\s*/i, '')
    .trim();
}

async function request(path, options = {}) {
  const token = getStoredToken();
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
    ...options,
  });

  const text = await res.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { message: text };
    }
  }

  if (!res.ok) {
    const errMsg = cleanUserMessage(data?.error || data?.message || `HTTP ${res.status} hatası`);
    const err = new Error(errMsg);
    err.status = res.status;
    err.errorNumber = data?.errorNumber;
    throw err;
  }

  return data;
}

export const api = {
  // Auth
  login: (payload) => request('/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  sendRegisterCode: (payload) =>
    request('/auth/register/send-code', { method: 'POST', body: JSON.stringify(payload) }),
  register: (payload) => request('/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  changePassword: (payload) =>
    request('/auth/change-password', { method: 'POST', body: JSON.stringify(payload) }),
  forgotPassword: (payload) =>
    request('/auth/forgot-password', { method: 'POST', body: JSON.stringify(payload) }),
  resetPassword: (payload) =>
    request('/auth/reset-password', { method: 'POST', body: JSON.stringify(payload) }),
  getMe: () => request('/auth/me'),

  // System & Admin Portal
  getSystemStatus: () => request('/system/status'),
  getQueryLogs: (top = 50) => request(`/system/query-logs?top=${top}`),
  getSystemOverview: () => request('/system/overview'),
  updateAdminUserStatus: (userId, isActive) =>
    request(`/system/users/${userId}/status`, {
      method: 'PUT',
      body: JSON.stringify({ isActive }),
    }),
  updateAdminFacilityManage: (facilityId, payload) =>
    request(`/system/facilities/${facilityId}/manage`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  // Players
  getPlayers: (district = '') =>
    request(`/players${district ? `?district=${encodeURIComponent(district)}` : ''}`),
  getMyProfile: () => request('/players/me'),
  updateMyProfile: (payload) =>
    request('/players/me', { method: 'PUT', body: JSON.stringify(payload) }),

  // Facilities & Weekly Booking
  getFacilities: () => request('/pitches/facilities'),
  getFacilityDetail: (id) => request(`/pitches/facilities/${id}`),
  getFacilityWeeklySchedule: (id, weekStart = '') =>
    request(
      `/pitches/facilities/${id}/weekly-schedule${
        weekStart ? `?weekStart=${encodeURIComponent(weekStart)}` : ''
      }`
    ),
  upsertFacilityReview: (facilityId, payload) =>
    request(`/pitches/facilities/${facilityId}/reviews`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteFacilityReview: (facilityId, reviewId) =>
    request(`/pitches/facilities/${facilityId}/reviews/${reviewId}`, {
      method: 'DELETE',
    }),

  getAvailableSlots: ({ date = '', district = '', format = '' } = {}) => {
    const q = new URLSearchParams();
    if (date) q.set('date', date);
    if (district) q.set('district', district);
    if (format) q.set('format', format);
    return request(`/pitches/available-slots?${q.toString()}`);
  },
  getReservations: () => request('/pitches/reservations'),
  createReservation: (payload) =>
    request('/pitches/reservations', { method: 'POST', body: JSON.stringify(payload) }),
  cancelReservation: (id) =>
    request(`/pitches/reservations/${id}/cancel`, {
      method: 'POST',
    }),
  joinWaitlist: (payload) =>
    request('/pitches/waitlist', { method: 'POST', body: JSON.stringify(payload) }),

  // Friends
  getFriends: () => request('/friends'),
  discoverPlayers: (q = '') =>
    request(`/friends/discover${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  sendFriendRequest: (targetOrPayload) =>
    request('/friends/request', {
      method: 'POST',
      body: JSON.stringify(
        typeof targetOrPayload === 'object' && targetOrPayload !== null
          ? targetOrPayload
          : typeof targetOrPayload === 'string'
          ? { username: targetOrPayload }
          : { targetUserId: targetOrPayload }
      ),
    }),
  acceptFriendRequest: (friendshipId) =>
    request(`/friends/${friendshipId}/accept`, { method: 'POST' }),
  removeFriendship: (friendshipId) =>
    request(`/friends/${friendshipId}`, { method: 'DELETE' }),

  // Matches
  getMatches: () => request('/matches'),
  getMatchDetail: (id, invite = '') =>
    request(`/matches/${id}${invite ? `?invite=${encodeURIComponent(invite)}` : ''}`),
  joinMatchPool: (id, inviteCode = '') =>
    request(`/matches/${id}/pool/join`, {
      method: 'POST',
      body: JSON.stringify({ inviteCode: inviteCode || null }),
    }),
  addPlayerToPool: (id, playerId) =>
    request(`/matches/${id}/pool/add`, {
      method: 'POST',
      body: JSON.stringify({ playerId }),
    }),
  leaveMatchPool: (id, playerId) =>
    request(`/matches/${id}/pool/${playerId}`, { method: 'DELETE' }),
  claimMatchSlot: (id, payload) =>
    request(`/matches/${id}/claim-slot`, { method: 'POST', body: JSON.stringify(payload) }),
  assignMatchCaptain: (id, payload) =>
    request(`/matches/${id}/captain`, { method: 'PUT', body: JSON.stringify(payload) }),
  updateMatchTactics: (id, payload) =>
    request(`/matches/${id}/tactics`, { method: 'PUT', body: JSON.stringify(payload) }),
  assignMatchSlot: (id, payload) =>
    request(`/matches/${id}/slot`, { method: 'PUT', body: JSON.stringify(payload) }),
  removeRosterPlayer: (id, rosterId, moveToPool = false) =>
    request(`/matches/${id}/roster/${rosterId}${moveToPool ? '?moveToPool=true' : ''}`, {
      method: 'DELETE',
    }),
  addRosterPlayer: (matchId, payload) =>
    request(`/matches/${matchId}/roster`, { method: 'POST', body: JSON.stringify(payload) }),
  updatePaymentStatus: (rosterId, payload) =>
    request(`/matches/roster/${rosterId}/payment`, { method: 'PUT', body: JSON.stringify(payload) }),
  completeMatch: (id, payload) =>
    request(`/matches/${id}/complete`, { method: 'POST', body: JSON.stringify(payload) }),
  submitMatchRatings: (id, payload) =>
    request(`/matches/${id}/ratings`, { method: 'POST', body: JSON.stringify(payload) }),

  // Facility Owner Dashboard
  getOwnerDashboard: () => request('/owner/dashboard'),
  updateOwnerFacility: (facilityId, payload) =>
    request(`/owner/facilities/${facilityId}`, { method: 'PUT', body: JSON.stringify(payload) }),
  createOwnerPitch: (facilityId, payload) =>
    request(`/owner/facilities/${facilityId}/pitches`, { method: 'POST', body: JSON.stringify(payload) }),
  updateOwnerPitch: (pitchId, payload) =>
    request(`/owner/pitches/${pitchId}`, { method: 'PUT', body: JSON.stringify(payload) }),

  // Mercenary
  getMercenaryListings: (includeAll = false) =>
    request(`/mercenary/listings?includeAll=${includeAll}`),
  createMercenaryListing: (payload) =>
    request('/mercenary/listings', { method: 'POST', body: JSON.stringify(payload) }),
  applyMercenary: (payload) =>
    request('/mercenary/apply', { method: 'POST', body: JSON.stringify(payload) }),
  approveMercenary: (payload) =>
    request('/mercenary/approve', { method: 'POST', body: JSON.stringify(payload) }),
  rejectMercenaryApplication: (applicationId) =>
    request(`/mercenary/applications/${applicationId}/reject`, { method: 'POST' }),
  cancelMercenaryListing: (listingId) =>
    request(`/mercenary/listings/${listingId}/cancel`, { method: 'POST' }),

  // Tournaments & Teams
  getTournaments: () => request('/tournaments'),
  createTournament: (payload) =>
    request('/tournaments', { method: 'POST', body: JSON.stringify(payload) }),
  updateTournamentStatus: (tournamentId, status) =>
    request(`/tournaments/${tournamentId}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    }),
  startTournamentFixtures: (tournamentId, payload) =>
    request(`/tournaments/${tournamentId}/start-fixtures`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  createTournamentFixture: (tournamentId, payload) =>
    request(`/tournaments/${tournamentId}/fixtures`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateTournamentFixture: (tournamentId, matchId, payload) =>
    request(`/tournaments/${tournamentId}/fixtures/${matchId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  getTournamentStandings: (id) => request(`/tournaments/${id}/standings`),
  registerTournamentTeam: (tournamentId, payload) =>
    request(`/tournaments/${tournamentId}/register`, { method: 'POST', body: JSON.stringify(payload) }),
  getTeams: () => request('/tournaments/teams'),
  createTeam: (payload) =>
    request('/tournaments/teams', { method: 'POST', body: JSON.stringify(payload) }),
  addTeamMember: (teamId, payload) =>
    request(`/tournaments/teams/${teamId}/members`, { method: 'POST', body: JSON.stringify(payload) }),
  removeTeamMember: (teamId, playerId) =>
    request(`/tournaments/teams/${teamId}/members/${playerId}`, { method: 'DELETE' }),
};
