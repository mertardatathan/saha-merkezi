using System.Data;
using System.Text;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using TurfManagement.Api.Data;
using TurfManagement.Api.Models;
using TurfManagement.Api.Security;

namespace TurfManagement.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public sealed class TournamentsController(SqlDbExecutor db) : ControllerBase
{
    private async Task RecalculateTeamRatingAsync(int teamId, int userId)
    {
        const string updateSql = @"
UPDATE dbo.Teams
SET team_rating = ISNULL(
    (
        SELECT CAST(ROUND(AVG(CAST(ISNULL(pp.overall_rating, 70) AS FLOAT)), 0) AS TINYINT)
        FROM dbo.Team_Members tm
        INNER JOIN dbo.Player_Profiles pp ON pp.player_id = tm.player_id
        WHERE tm.team_id = @teamId AND tm.is_active = 1
    ),
    70
)
WHERE team_id = @teamId;";
        await db.ExecuteNonQueryAsync("TEAM-RATING", updateSql, [new SqlParameter("@teamId", teamId)], userId);
    }

    [HttpGet]
    public async Task<IActionResult> GetTournaments()
    {
        const string sql = @"
SELECT
    t.tournament_id,
    t.tournament_name,
    t.facility_id,
    t.organizer_id,
    f.facility_name,
    f.district,
    t.format_type,
    t.match_format,
    t.max_teams,
    t.min_roster_size,
    t.max_roster_size,
    t.entry_fee,
    t.start_date,
    t.end_date,
    t.status,
    (SELECT COUNT(*) FROM dbo.Tournament_Registrations tr WHERE tr.tournament_id = t.tournament_id) AS registered_teams
FROM dbo.Tournaments t
INNER JOIN dbo.Facilities f ON f.facility_id = t.facility_id
ORDER BY t.start_date DESC, t.tournament_id DESC;";

        var rows = await db.QueryAsync("OP-19", sql, r => new
        {
            tournamentId = r.GetInt32(0),
            tournamentName = r.GetString(1),
            facilityId = r.GetInt32(2),
            organizerId = r.GetInt32(3),
            facilityName = r.GetString(4),
            district = r.GetString(5),
            formatType = r.GetString(6),
            matchFormat = r.GetString(7),
            maxTeams = r.GetByte(8),
            minRosterSize = r.GetByte(9),
            maxRosterSize = r.GetByte(10),
            entryFee = r.GetDecimal(11),
            startDate = r.GetDateTime(12).ToString("yyyy-MM-dd"),
            endDate = r.GetDateTime(13).ToString("yyyy-MM-dd"),
            status = r.GetString(14),
            registeredTeams = r.GetInt32(15)
        }, logToDb: false);

        const string regsSql = @"
SELECT tournament_id, team_id
FROM dbo.Tournament_Registrations
WHERE registration_status <> 'Withdrawn';";

        var regs = await db.QueryAsync("OP-19-REGS", regsSql, r => new
        {
            tournamentId = r.GetInt32(0),
            teamId = r.GetInt32(1)
        }, logToDb: false);

        var regLookup = regs
            .GroupBy(x => x.tournamentId)
            .ToDictionary(g => g.Key, g => g.Select(x => x.teamId).ToList());

        var enriched = rows.Select(t => new
        {
            t.tournamentId,
            t.tournamentName,
            t.facilityId,
            t.organizerId,
            t.facilityName,
            t.district,
            t.formatType,
            t.matchFormat,
            t.maxTeams,
            t.minRosterSize,
            t.maxRosterSize,
            t.entryFee,
            t.startDate,
            t.endDate,
            t.status,
            t.registeredTeams,
            registeredTeamIds = regLookup.TryGetValue(t.tournamentId, out var ids) ? ids : []
        }).ToList();

        return Ok(enriched);
    }

    [HttpPost]
    public async Task<IActionResult> CreateTournament([FromBody] CreateTournamentRequest req)
    {
        if (!TokenService.TryValidate(Request, out int userId, out string role))
        {
            return Unauthorized(new { error = "Turnuva oluşturmak için giriş yapmalısınız." });
        }

        bool isAdmin = string.Equals(role, "Admin", StringComparison.OrdinalIgnoreCase);
        bool isOwner = string.Equals(role, "Facility_Owner", StringComparison.OrdinalIgnoreCase);
        if (!isAdmin && !isOwner)
        {
            return StatusCode(403, new { error = "Turnuva oluşturma yetkisi yalnızca halı saha sahiplerine ve sistem yöneticisine aittir." });
        }

        string name = (req.TournamentName ?? string.Empty).Trim();
        if (name.Length < 3)
        {
            return BadRequest(new { error = "Turnuva adı en az 3 karakter olmalıdır." });
        }

        if (req.FacilityId <= 0)
        {
            return BadRequest(new { error = "Geçerli bir halı saha tesisi seçmelisiniz." });
        }

        const string facSql = "SELECT owner_id FROM dbo.Facilities WHERE facility_id = @facilityId AND is_verified = 1;";
        var facOwners = await db.QueryAsync(
            "TOUR-FAC-CHK",
            facSql,
            r => r.GetInt32(0),
            [new SqlParameter("@facilityId", req.FacilityId)],
            userId: userId,
            logToDb: false);

        if (facOwners.Count == 0)
        {
            return NotFound(new { error = "Seçilen halı saha tesisi bulunamadı." });
        }

        if (!isAdmin && facOwners[0] != userId)
        {
            return StatusCode(403, new { error = "Yalnızca kendi sahibi olduğunuz halı saha tesisi için turnuva oluşturabilirsiniz." });
        }

        string formatType = req.FormatType is "Knockout" or "Group_Knockout" ? req.FormatType : "Group_Knockout";
        string matchFormat = req.MatchFormat is "6v6" or "7v7" or "8v8" ? req.MatchFormat : "7v7";
        byte maxTeams = req.MaxTeams is 4 or 8 or 16 or 32 ? req.MaxTeams : (byte)8;
        byte minRoster = Math.Clamp(req.MinRosterSize, (byte)6, (byte)25);
        byte maxRoster = Math.Clamp(Math.Max(req.MaxRosterSize, minRoster), minRoster, (byte)25);
        decimal entryFee = req.EntryFee < 0 ? 0m : req.EntryFee;
        DateTime startDate = req.StartDate == default ? DateTime.Today.AddDays(3) : req.StartDate.Date;
        DateTime endDate = req.EndDate == default || req.EndDate.Date < startDate ? startDate.AddDays(14) : req.EndDate.Date;

        const string sql = @"
INSERT INTO dbo.Tournaments (
    facility_id, organizer_id, tournament_name,
    format_type, match_format, max_teams,
    min_roster_size, max_roster_size, entry_fee,
    start_date, end_date, status
)
OUTPUT INSERTED.tournament_id
VALUES (
    @facilityId, @organizerId, @name,
    @formatType, @matchFormat, @maxTeams,
    @minRoster, @maxRoster, @entryFee,
    @startDate, @endDate, 'Registration_Open'
);";

        try
        {
            int tournamentId = await db.ExecuteScalarAsync<int>("TOUR-CREATE", sql,
            [
                new SqlParameter("@facilityId", req.FacilityId),
                new SqlParameter("@organizerId", userId),
                new SqlParameter("@name", name),
                new SqlParameter("@formatType", formatType),
                new SqlParameter("@matchFormat", matchFormat),
                new SqlParameter("@maxTeams", maxTeams),
                new SqlParameter("@minRoster", minRoster),
                new SqlParameter("@maxRoster", maxRoster),
                new SqlParameter("@entryFee", entryFee),
                new SqlParameter("@startDate", startDate),
                new SqlParameter("@endDate", endDate)
            ], userId);

            return CreatedAtAction(nameof(GetTournaments), new { tournamentId, status = "Registration_Open" });
        }
        catch (SqlException ex) when (ex.Number is 547)
        {
            return BadRequest(new { error = "Seçilen tesis veya turnuva parametreleri geçersiz." });
        }
    }

    [HttpPut("{id:int}/status")]
    public async Task<IActionResult> UpdateTournamentStatus(int id, [FromBody] UpdateTournamentStatusRequest req)
    {
        if (!TokenService.TryValidate(Request, out int userId, out string role))
        {
            return Unauthorized(new { error = "Turnuva durumunu güncellemek için giriş yapmalısınız." });
        }

        string nextStatus = (req.Status ?? string.Empty).Trim();
        if (nextStatus is not ("Registration_Open" or "Ongoing" or "Completed" or "Cancelled"))
        {
            return BadRequest(new { error = "Geçersiz turnuva durumu." });
        }

        const string chkSql = @"
SELECT t.organizer_id, f.owner_id
FROM dbo.Tournaments t
INNER JOIN dbo.Facilities f ON f.facility_id = t.facility_id
WHERE t.tournament_id = @id;";
        var rows = await db.QueryAsync(
            "TOUR-STATUS-CHK",
            chkSql,
            r => new { organizerId = r.GetInt32(0), facilityOwnerId = r.GetInt32(1) },
            [new SqlParameter("@id", id)],
            userId: userId,
            logToDb: false);

        if (rows.Count == 0)
        {
            return NotFound(new { error = "Turnuva bulunamadı." });
        }

        bool isAdmin = string.Equals(role, "Admin", StringComparison.OrdinalIgnoreCase);
        bool isOwner = string.Equals(role, "Facility_Owner", StringComparison.OrdinalIgnoreCase) &&
                       rows[0].facilityOwnerId == userId;
        if (!isAdmin && !isOwner && rows[0].organizerId != userId)
        {
            return StatusCode(403, new { error = "Bu turnuvanın durumunu güncelleme yetkiniz yok." });
        }

        await db.ExecuteNonQueryAsync(
            "TOUR-STATUS",
            "UPDATE dbo.Tournaments SET status = @status WHERE tournament_id = @id;",
            [new SqlParameter("@status", nextStatus), new SqlParameter("@id", id)],
            userId: userId);

        return Ok(new { tournamentId = id, status = nextStatus });
    }

    [HttpGet("{id:int}/standings")]
    public async Task<IActionResult> GetStandings(int id)
    {
        const string standingsSql = @"
SELECT
    tournament_id, tournament_name, match_format, group_code,
    team_id, team_name, abbreviation, registration_status,
    matches_played, wins, draws, losses,
    goals_for, goals_against, goal_difference, total_points
FROM dbo.vw_Tournament_Live_Standings
WHERE tournament_id = @tournamentId
ORDER BY group_code ASC, total_points DESC, goal_difference DESC, goals_for DESC;";

        var standings = await db.QueryAsync("OP-22-STANDINGS", standingsSql, r => new
        {
            tournamentId = r.GetInt32(0),
            tournamentName = r.GetString(1),
            matchFormat = r.GetString(2),
            groupCode = r.IsDBNull(3) ? null : r.GetString(3),
            teamId = r.GetInt32(4),
            teamName = r.GetString(5),
            abbreviation = r.GetString(6),
            registrationStatus = r.GetString(7),
            matchesPlayed = r.GetByte(8),
            wins = r.GetByte(9),
            draws = r.GetByte(10),
            losses = r.GetByte(11),
            goalsFor = r.GetInt16(12),
            goalsAgainst = r.GetInt16(13),
            goalDifference = r.GetInt16(14),
            totalPoints = r.GetInt16(15)
        }, [new SqlParameter("@tournamentId", id)], logToDb: false);

        const string scorersSql = @"
SELECT
    player_id, player_name, preferred_position,
    tournament_goals, tournament_assists, matches_appeared
FROM dbo.vw_Tournament_Top_Scorers
WHERE tournament_id = @tournamentId
ORDER BY tournament_goals DESC, tournament_assists DESC;";

        var topScorers = await db.QueryAsync("OP-22-SCORERS", scorersSql, r => new
        {
            playerId = r.GetInt32(0),
            playerName = r.GetString(1),
            preferredPosition = r.GetString(2),
            tournamentGoals = r.GetInt32(3),
            tournamentAssists = r.GetInt32(4),
            matchesAppeared = r.GetInt32(5)
        }, [new SqlParameter("@tournamentId", id)], logToDb: false);

        const string regTeamsSql = @"
SELECT tr.team_id, tm.team_name, tm.abbreviation, tm.captain_id, tr.group_code, tr.registration_status
FROM dbo.Tournament_Registrations tr
INNER JOIN dbo.Teams tm ON tm.team_id = tr.team_id
WHERE tr.tournament_id = @tournamentId
  AND tr.registration_status <> 'Withdrawn'
ORDER BY ISNULL(tr.group_code, 'Z'), tm.team_name ASC;";

        var registeredTeams = await db.QueryAsync("OP-22-TEAMS", regTeamsSql, r => new
        {
            teamId = r.GetInt32(0),
            teamName = r.GetString(1),
            abbreviation = r.GetString(2),
            captainId = r.GetInt32(3),
            groupCode = r.IsDBNull(4) ? null : r.GetString(4),
            registrationStatus = r.GetString(5)
        }, [new SqlParameter("@tournamentId", id)], logToDb: false);

        const string fixturesSql = @"
SELECT
    m.match_id, m.reservation_id, m.tournament_id,
    r.pitch_id, p.pitch_name, r.reservation_date,
    CONVERT(VARCHAR(5), pts.start_time, 108) AS start_time,
    CONVERT(VARCHAR(5), pts.end_time, 108) AS end_time,
    m.fixture_round, m.fixture_stage,
    m.team_a_id, m.team_a_name, ISNULL(ta.abbreviation, N'TMA') AS team_a_abbr,
    m.team_b_id, m.team_b_name, ISNULL(tb.abbreviation, N'TMB') AS team_b_abbr,
    m.team_a_score, m.team_b_score, m.match_status
FROM dbo.Matches m
INNER JOIN dbo.Reservations r ON r.reservation_id = m.reservation_id
INNER JOIN dbo.Pitches p ON p.pitch_id = r.pitch_id
INNER JOIN dbo.Pitch_Time_Slots pts ON pts.slot_id = r.slot_id
LEFT JOIN dbo.Teams ta ON ta.team_id = m.team_a_id
LEFT JOIN dbo.Teams tb ON tb.team_id = m.team_b_id
WHERE m.tournament_id = @tournamentId
ORDER BY ISNULL(m.fixture_round, 1) ASC, r.reservation_date ASC, pts.start_time ASC, m.match_id ASC;";

        var fixtures = await db.QueryAsync("OP-22-FIXTURES", fixturesSql, r => new
        {
            matchId = r.GetInt32(0),
            reservationId = r.GetInt32(1),
            tournamentId = r.GetInt32(2),
            pitchId = r.GetInt32(3),
            pitchName = r.GetString(4),
            reservationDate = r.GetDateTime(5).ToString("yyyy-MM-dd"),
            startTime = r.GetString(6),
            endTime = r.GetString(7),
            fixtureRound = r.IsDBNull(8) ? (byte)1 : r.GetByte(8),
            fixtureStage = r.IsDBNull(9) ? "1. Hafta" : r.GetString(9),
            teamAId = r.IsDBNull(10) ? (int?)null : r.GetInt32(10),
            teamAName = r.GetString(11),
            teamAAbbr = r.GetString(12),
            teamBId = r.IsDBNull(13) ? (int?)null : r.GetInt32(13),
            teamBName = r.GetString(14),
            teamBAbbr = r.GetString(15),
            teamAScore = r.IsDBNull(16) ? (int?)null : r.GetByte(16),
            teamBScore = r.IsDBNull(17) ? (int?)null : r.GetByte(17),
            matchStatus = r.GetString(18)
        }, [new SqlParameter("@tournamentId", id)], logToDb: false);

        return Ok(new { standings, topScorers, registeredTeams, fixtures });
    }

    private sealed record TourAuthInfo(
        int TournamentId, int FacilityId, int OrganizerId, int FacilityOwnerId,
        string FormatType, string MatchFormat, DateTime StartDate, DateTime EndDate, string Status);

    private sealed record RegisteredTeamRow(
        int TeamId, string TeamName, string Abbreviation, int CaptainId, string GroupCode);

    private sealed record FacilityPitchSlotRow(
        int PitchId, string CapacityFormat, decimal BaseHourlyPrice, int SlotId, byte DayOfWeek, string StartTime, decimal PriceMultiplier);

    private async Task<(TourAuthInfo? Tour, IActionResult? Error)> AuthorizeTournamentManagerAsync(int tournamentId, int userId, string role)
    {
        const string sql = @"
SELECT t.tournament_id, t.facility_id, t.organizer_id, f.owner_id,
       t.format_type, t.match_format, t.start_date, t.end_date, t.status
FROM dbo.Tournaments t
INNER JOIN dbo.Facilities f ON f.facility_id = t.facility_id
WHERE t.tournament_id = @id;";

        var rows = await db.QueryAsync(
            "TOUR-AUTH-CHK",
            sql,
            r => new TourAuthInfo(
                r.GetInt32(0), r.GetInt32(1), r.GetInt32(2), r.GetInt32(3),
                r.GetString(4), r.GetString(5), r.GetDateTime(6), r.GetDateTime(7), r.GetString(8)),
            [new SqlParameter("@id", tournamentId)],
            userId: userId,
            logToDb: false);

        if (rows.Count == 0)
        {
            return (null, NotFound(new { error = "Turnuva bulunamadı." }));
        }

        bool isAdmin = string.Equals(role, "Admin", StringComparison.OrdinalIgnoreCase);
        bool isOwner = string.Equals(role, "Facility_Owner", StringComparison.OrdinalIgnoreCase) &&
                       rows[0].FacilityOwnerId == userId;
        if (!isAdmin && !isOwner && rows[0].OrganizerId != userId)
        {
            return (null, StatusCode(403, new { error = "Bu turnuvanın fikstür ve maç ayarlarını yönetme yetkiniz yok." }));
        }

        return (rows[0], null);
    }

    private static List<(int TeamAId, int TeamBId, byte Round, string Stage)> GenerateAutoPairings(
        List<RegisteredTeamRow> teams, string formatType)
    {
        var result = new List<(int TeamAId, int TeamBId, byte Round, string Stage)>();

        if (string.Equals(formatType, "Knockout", StringComparison.OrdinalIgnoreCase))
        {
            int pairCount = teams.Count / 2;
            string stageName = pairCount switch
            {
                1 => "Final",
                2 => "Yarı Final",
                <= 4 => "Çeyrek Final",
                _ => "1. Tur"
            };
            for (int i = 0; i + 1 < teams.Count; i += 2)
            {
                result.Add((teams[i].TeamId, teams[i + 1].TeamId, 1, stageName));
            }
            return result;
        }

        static List<(int TeamAId, int TeamBId, byte Round, string Stage)> BuildRoundRobin(
            List<RegisteredTeamRow> list, string? groupPrefix)
        {
            var rr = new List<(int TeamAId, int TeamBId, byte Round, string Stage)>();
            var rot = new List<RegisteredTeamRow?>(list);
            if (rot.Count % 2 == 1) rot.Add(null);

            int n = rot.Count;
            int totalRounds = Math.Max(1, n - 1);
            int half = n / 2;

            for (int round = 1; round <= totalRounds; round++)
            {
                string stage = string.IsNullOrEmpty(groupPrefix)
                    ? $"{round}. Hafta"
                    : $"{groupPrefix} Grubu • {round}. Hafta";

                for (int i = 0; i < half; i++)
                {
                    var home = rot[i];
                    var away = rot[n - 1 - i];
                    if (home is not null && away is not null)
                    {
                        if (round % 2 == 0 && i == 0)
                            rr.Add((away.TeamId, home.TeamId, (byte)round, stage));
                        else
                            rr.Add((home.TeamId, away.TeamId, (byte)round, stage));
                    }
                }

                var last = rot[n - 1];
                rot.RemoveAt(n - 1);
                rot.Insert(1, last);
            }
            return rr;
        }

        if (string.Equals(formatType, "Group_Knockout", StringComparison.OrdinalIgnoreCase))
        {
            var groups = teams.GroupBy(t => string.IsNullOrWhiteSpace(t.GroupCode) ? "A" : t.GroupCode).OrderBy(g => g.Key).ToList();
            if (groups.Count > 1 && groups.All(g => g.Count() >= 2))
            {
                foreach (var g in groups)
                {
                    result.AddRange(BuildRoundRobin([.. g], g.Key));
                }
                return result;
            }
        }

        return BuildRoundRobin(teams, null);
    }

    private static byte ToSqlDayOfWeek(DateTime dt) =>
        dt.DayOfWeek == DayOfWeek.Sunday ? (byte)7 : (byte)dt.DayOfWeek;

    [HttpPost("{id:int}/start-fixtures")]
    public async Task<IActionResult> StartTournamentFixtures(int id, [FromBody] StartTournamentFixturesRequest req)
    {
        if (!TokenService.TryValidate(Request, out int userId, out string role))
        {
            return Unauthorized(new { error = "Turnuva başlatmak için giriş yapmalısınız." });
        }

        var (tour, authErr) = await AuthorizeTournamentManagerAsync(id, userId, role);
        if (authErr is not null) return authErr;

        if (tour!.Status is "Completed" or "Cancelled")
        {
            return Conflict(new { error = "Tamamlanmış veya iptal edilmiş bir turnuva yeniden başlatılamaz." });
        }

        int existingFixtures = await db.ExecuteScalarAsync<int>(
            "TOUR-FIX-CNT",
            "SELECT COUNT(*) FROM dbo.Matches WHERE tournament_id = @tid;",
            [new SqlParameter("@tid", id)],
            userId: userId,
            logToDb: false);

        if (existingFixtures > 0)
        {
            return Conflict(new { error = "Bu turnuvanın fikstürü zaten oluşturulmuş. Ek maç veya yeni tur için '+ Yeni Tur / Maç Ekle' kullanın." });
        }

        const string teamsSql = @"
SELECT tr.team_id, tm.team_name, tm.abbreviation, tm.captain_id, ISNULL(tr.group_code, 'A') AS group_code
FROM dbo.Tournament_Registrations tr
INNER JOIN dbo.Teams tm ON tm.team_id = tr.team_id
WHERE tr.tournament_id = @tid AND tr.registration_status <> 'Withdrawn'
ORDER BY ISNULL(tr.group_code, 'A'), tm.team_name;";

        var regTeams = await db.QueryAsync(
            "TOUR-FIX-TEAMS",
            teamsSql,
            r => new RegisteredTeamRow(r.GetInt32(0), r.GetString(1), r.GetString(2), r.GetInt32(3), r.GetString(4)),
            [new SqlParameter("@tid", id)],
            userId: userId,
            logToDb: false);

        if (regTeams.Count < 2)
        {
            return BadRequest(new { error = "Turnuvayı başlatmak ve fikstür oluşturmak için en az 2 kayıtlı takım gereklidir." });
        }

        var teamMap = regTeams.ToDictionary(t => t.TeamId);

        const string pitchSlotsSql = @"
SELECT p.pitch_id, p.capacity_format, p.base_hourly_price,
       pts.slot_id, pts.day_of_week, CONVERT(VARCHAR(5), pts.start_time, 108) AS start_time, pts.price_multiplier
FROM dbo.Pitches p
INNER JOIN dbo.Pitch_Time_Slots pts ON pts.pitch_id = p.pitch_id
WHERE p.facility_id = @fid AND p.is_active = 1 AND pts.is_active = 1
ORDER BY p.pitch_id, pts.day_of_week, pts.start_time;";

        var pitchSlots = await db.QueryAsync(
            "TOUR-FIX-SLOTS",
            pitchSlotsSql,
            r => new FacilityPitchSlotRow(
                r.GetInt32(0), r.GetString(1), r.GetDecimal(2),
                r.GetInt32(3), r.GetByte(4), r.GetString(5), r.GetDecimal(6)),
            [new SqlParameter("@fid", tour.FacilityId)],
            userId: userId,
            logToDb: false);

        if (pitchSlots.Count == 0)
        {
            return BadRequest(new { error = "Bu tesiste fikstür atanabilecek aktif saha ve saat dilimi bulunamadı." });
        }

        DateTime baseDate = (req.StartDate ?? tour.StartDate).Date;
        if (baseDate < DateTime.Today) baseDate = DateTime.Today;

        const string busySql = @"
SELECT r.pitch_id, r.slot_id, r.reservation_date
FROM dbo.Reservations r
INNER JOIN dbo.Pitches p ON p.pitch_id = r.pitch_id
WHERE p.facility_id = @fid
  AND r.reservation_date >= @fromDate
  AND r.status IN ('Pending', 'Confirmed');";

        var busyRows = await db.QueryAsync(
            "TOUR-FIX-BUSY",
            busySql,
            r => (r.GetInt32(0), r.GetInt32(1), r.GetDateTime(2).Date),
            [new SqlParameter("@fid", tour.FacilityId), new SqlParameter("@fromDate", baseDate)],
            userId: userId,
            logToDb: false);

        var occupiedSlots = new HashSet<(int PitchId, int SlotId, DateTime Date)>(busyRows);
        var occupiedTeamHours = new HashSet<(DateTime Date, string StartTime, int TeamId)>();

        List<FixturePairingDraftDto> drafts;
        if (!req.AutoGenerate && req.Fixtures is { Count: > 0 })
        {
            drafts = req.Fixtures;
        }
        else
        {
            var autoPairs = GenerateAutoPairings(regTeams, tour.FormatType);
            drafts = autoPairs.Select(p => new FixturePairingDraftDto
            {
                TeamAId = p.TeamAId,
                TeamBId = p.TeamBId,
                FixtureRound = p.Round,
                FixtureStage = p.Stage,
                PitchId = req.PitchId
            }).ToList();
        }

        if (drafts.Count == 0)
        {
            return BadRequest(new { error = "Oluşturulacak en az 1 fikstür eşleşmesi olmalıdır." });
        }

        string[] preferredHours = ["19:00", "20:00", "21:00", "18:00", "22:00", "17:00", "16:00", "23:00"];
        var orderedPitches = pitchSlots
            .Select(s => new { s.PitchId, s.CapacityFormat, s.BaseHourlyPrice })
            .Distinct()
            .OrderBy(p => req.PitchId.HasValue && p.PitchId == req.PitchId.Value ? 0 : 1)
            .ThenBy(p => string.Equals(p.CapacityFormat, tour.MatchFormat, StringComparison.OrdinalIgnoreCase) ? 0 : 1)
            .ThenBy(p => p.PitchId)
            .ToList();

        var resolvedFixtures = new List<(RegisteredTeamRow TeamA, RegisteredTeamRow TeamB, byte Round, string Stage, int PitchId, int SlotId, DateTime Date, decimal TotalPrice, string StartTime)>();

        foreach (var d in drafts)
        {
            if (!teamMap.TryGetValue(d.TeamAId, out var teamA) || !teamMap.TryGetValue(d.TeamBId, out var teamB))
            {
                return BadRequest(new { error = "Fikstürdeki takımlardan biri bu turnuvaya kayıtlı değil." });
            }
            if (d.TeamAId == d.TeamBId)
            {
                return BadRequest(new { error = "Aynı takım kendi kendisiyle eşleştirilemez." });
            }

            byte round = d.FixtureRound == 0 ? (byte)1 : d.FixtureRound;
            string stage = string.IsNullOrWhiteSpace(d.FixtureStage) ? $"{round}. Hafta" : d.FixtureStage.Trim();
            if (stage.Length > 60) stage = stage[..60];

            FacilityPitchSlotRow? chosenSlot = null;
            DateTime chosenDate = baseDate;

            if (d.PitchId.HasValue && d.ReservationDate.HasValue && !string.IsNullOrWhiteSpace(d.StartTime))
            {
                DateTime targetDate = d.ReservationDate.Value.Date;
                byte dow = ToSqlDayOfWeek(targetDate);
                string tTime = d.StartTime.Trim();
                chosenSlot = pitchSlots.FirstOrDefault(s =>
                    s.PitchId == d.PitchId.Value && s.DayOfWeek == dow && s.StartTime == tTime);
                if (chosenSlot is null)
                {
                    return BadRequest(new { error = $"{stage} maçı için seçilen saha ({d.PitchId}) veya saat ({tTime}) geçersiz." });
                }
                if (occupiedSlots.Contains((chosenSlot.PitchId, chosenSlot.SlotId, targetDate)))
                {
                    return Conflict(new { error = $"{targetDate:dd.MM.yyyy} {tTime} saatinde seçilen sahada zaten başka bir rezervasyon var." });
                }
                chosenDate = targetDate;
            }
            else
            {
                DateTime scanStart = baseDate.AddDays((round - 1) * 3);
                for (int dayOffset = 0; dayOffset < 60 && chosenSlot is null; dayOffset++)
                {
                    DateTime candDate = scanStart.AddDays(dayOffset);
                    byte dow = ToSqlDayOfWeek(candDate);

                    foreach (string hr in preferredHours)
                    {
                        if (occupiedTeamHours.Contains((candDate, hr, teamA.TeamId)) ||
                            occupiedTeamHours.Contains((candDate, hr, teamB.TeamId)))
                        {
                            continue;
                        }

                        var candPitches = d.PitchId.HasValue
                            ? orderedPitches.OrderBy(p => p.PitchId == d.PitchId.Value ? 0 : 1)
                            : orderedPitches.AsEnumerable();

                        foreach (var cp in candPitches)
                        {
                            var slotMatch = pitchSlots.FirstOrDefault(s =>
                                s.PitchId == cp.PitchId && s.DayOfWeek == dow && s.StartTime == hr);
                            if (slotMatch is not null && !occupiedSlots.Contains((slotMatch.PitchId, slotMatch.SlotId, candDate)))
                            {
                                chosenSlot = slotMatch;
                                chosenDate = candDate;
                                break;
                            }
                        }
                        if (chosenSlot is not null) break;
                    }
                }
            }

            if (chosenSlot is null)
            {
                return Conflict(new { error = "Önümüzdeki 60 gün içinde tüm fikstür maçlarına uygun boş saha/saat bulunamadı." });
            }

            occupiedSlots.Add((chosenSlot.PitchId, chosenSlot.SlotId, chosenDate));
            occupiedTeamHours.Add((chosenDate, chosenSlot.StartTime, teamA.TeamId));
            occupiedTeamHours.Add((chosenDate, chosenSlot.StartTime, teamB.TeamId));

            decimal price = Math.Round(chosenSlot.BaseHourlyPrice * chosenSlot.PriceMultiplier, 2);
            resolvedFixtures.Add((teamA, teamB, round, stage, chosenSlot.PitchId, chosenSlot.SlotId, chosenDate, price, chosenSlot.StartTime));
        }

        byte teamSize = tour.MatchFormat switch
        {
            "6v6" => 6,
            "8v8" => 8,
            _ => 7
        };

        await using var conn = await db.OpenConnectionAsync();
        await using var tx = await conn.BeginTransactionAsync();

        var createdIds = new List<int>();
        const string insResSql = @"
INSERT INTO dbo.Reservations (
    pitch_id, slot_id, organizer_id, reservation_date,
    total_price, deposit_paid, reservation_type, status
)
OUTPUT INSERTED.reservation_id
VALUES (
    @pitchId, @slotId, @orgId, @resDate,
    @totalPrice, 0.00, 'Tournament_Fixture', 'Confirmed'
);";

        const string insMatchSql = @"
INSERT INTO dbo.Matches (
    reservation_id, tournament_id, team_a_id, team_b_id,
    team_a_name, team_b_name, team_a_formation, team_b_formation,
    match_status, team_size, fixture_round, fixture_stage
)
OUTPUT INSERTED.match_id
VALUES (
    @resId, @tourId, @teamAId, @teamBId,
    @teamAName, @teamBName, '2-3-1', '2-3-1',
    'Scheduled', @teamSize, @round, @stage
);";

        foreach (var fx in resolvedFixtures)
        {
            await using var resCmd = new SqlCommand(insResSql, conn, (SqlTransaction)tx);
            resCmd.Parameters.AddWithValue("@pitchId", fx.PitchId);
            resCmd.Parameters.AddWithValue("@slotId", fx.SlotId);
            resCmd.Parameters.AddWithValue("@orgId", fx.TeamA.CaptainId);
            resCmd.Parameters.Add("@resDate", SqlDbType.Date).Value = fx.Date;
            resCmd.Parameters.AddWithValue("@totalPrice", fx.TotalPrice);
            int resId = (int)(await resCmd.ExecuteScalarAsync())!;

            await using var matchCmd = new SqlCommand(insMatchSql, conn, (SqlTransaction)tx);
            matchCmd.Parameters.AddWithValue("@resId", resId);
            matchCmd.Parameters.AddWithValue("@tourId", id);
            matchCmd.Parameters.AddWithValue("@teamAId", fx.TeamA.TeamId);
            matchCmd.Parameters.AddWithValue("@teamBId", fx.TeamB.TeamId);
            matchCmd.Parameters.AddWithValue("@teamAName", fx.TeamA.TeamName);
            matchCmd.Parameters.AddWithValue("@teamBName", fx.TeamB.TeamName);
            matchCmd.Parameters.AddWithValue("@teamSize", teamSize);
            matchCmd.Parameters.AddWithValue("@round", fx.Round);
            matchCmd.Parameters.AddWithValue("@stage", fx.Stage);
            int matchId = (int)(await matchCmd.ExecuteScalarAsync())!;
            createdIds.Add(matchId);
        }

        await using var updTourCmd = new SqlCommand(
            "UPDATE dbo.Tournaments SET status = 'Ongoing' WHERE tournament_id = @tid;",
            conn, (SqlTransaction)tx);
        updTourCmd.Parameters.AddWithValue("@tid", id);
        await updTourCmd.ExecuteNonQueryAsync();

        await tx.CommitAsync();
        await db.RecordExternalExecutionAsync(
            "TOUR-START-FIX",
            insMatchSql,
            [new SqlParameter("@tourId", id), new SqlParameter("@fixtureCount", createdIds.Count)],
            0,
            userId);

        return Ok(new
        {
            tournamentId = id,
            status = "Ongoing",
            createdCount = createdIds.Count,
            matchIds = createdIds,
            message = $"Turnuva başlatıldı ve {createdIds.Count} fikstür maçı takvime işlendi."
        });
    }

    [HttpPost("{id:int}/fixtures")]
    public async Task<IActionResult> CreateSingleFixture(int id, [FromBody] CreateSingleFixtureRequest req)
    {
        if (!TokenService.TryValidate(Request, out int userId, out string role))
        {
            return Unauthorized(new { error = "Fikstür eklemek için giriş yapmalısınız." });
        }

        var (tour, authErr) = await AuthorizeTournamentManagerAsync(id, userId, role);
        if (authErr is not null) return authErr;

        if (tour!.Status is "Completed" or "Cancelled")
        {
            return Conflict(new { error = "Tamamlanmış veya iptal edilmiş turnuvaya maç eklenemez." });
        }

        if (req.TeamAId <= 0 || req.TeamBId <= 0 || req.TeamAId == req.TeamBId)
        {
            return BadRequest(new { error = "İki farklı kayıtlı takım seçmelisiniz." });
        }

        const string regSql = @"
SELECT tr.team_id, tm.team_name, tm.abbreviation, tm.captain_id, ISNULL(tr.group_code, 'A')
FROM dbo.Tournament_Registrations tr
INNER JOIN dbo.Teams tm ON tm.team_id = tr.team_id
WHERE tr.tournament_id = @tid AND tr.team_id IN (@aId, @bId) AND tr.registration_status <> 'Withdrawn';";

        var regRows = await db.QueryAsync(
            "TOUR-ADD-FIX-TEAMS",
            regSql,
            r => new RegisteredTeamRow(r.GetInt32(0), r.GetString(1), r.GetString(2), r.GetInt32(3), r.GetString(4)),
            [new SqlParameter("@tid", id), new SqlParameter("@aId", req.TeamAId), new SqlParameter("@bId", req.TeamBId)],
            userId: userId,
            logToDb: false);

        var teamA = regRows.FirstOrDefault(x => x.TeamId == req.TeamAId);
        var teamB = regRows.FirstOrDefault(x => x.TeamId == req.TeamBId);
        if (teamA is null || teamB is null)
        {
            return BadRequest(new { error = "Her iki takım da bu turnuvaya kayıtlı olmalıdır." });
        }

        DateTime resDate = req.ReservationDate == default ? DateTime.Today.AddDays(1) : req.ReservationDate.Date;
        byte dow = ToSqlDayOfWeek(resDate);
        string startTime = string.IsNullOrWhiteSpace(req.StartTime) ? "19:00" : req.StartTime.Trim();

        const string slotSql = @"
SELECT p.pitch_id, p.base_hourly_price, pts.slot_id, pts.price_multiplier
FROM dbo.Pitches p
INNER JOIN dbo.Pitch_Time_Slots pts ON pts.pitch_id = p.pitch_id
WHERE p.pitch_id = @pid
  AND p.facility_id = @fid
  AND p.is_active = 1
  AND pts.is_active = 1
  AND pts.day_of_week = @dow
  AND CONVERT(VARCHAR(5), pts.start_time, 108) = @st;";

        var slots = await db.QueryAsync(
            "TOUR-ADD-FIX-SLOT",
            slotSql,
            r => new { pitchId = r.GetInt32(0), basePrice = r.GetDecimal(1), slotId = r.GetInt32(2), mult = r.GetDecimal(3) },
            [
                new SqlParameter("@pid", req.PitchId),
                new SqlParameter("@fid", tour.FacilityId),
                new SqlParameter("@dow", dow),
                new SqlParameter("@st", startTime)
            ],
            userId: userId,
            logToDb: false);

        if (slots.Count == 0)
        {
            return BadRequest(new { error = "Seçilen saha, tarih veya başlangıç saati bu tesis için uygun değil." });
        }

        int existsBusy = await db.ExecuteScalarAsync<int>(
            "TOUR-ADD-FIX-BUSY",
            "SELECT COUNT(*) FROM dbo.Reservations WHERE pitch_id = @pid AND slot_id = @sid AND reservation_date = @dt AND status IN ('Pending', 'Confirmed');",
            [new SqlParameter("@pid", req.PitchId), new SqlParameter("@sid", slots[0].slotId), new SqlParameter("@dt", resDate)],
            userId: userId,
            logToDb: false);

        if (existsBusy > 0)
        {
            return Conflict(new { error = "Bu saha ve saatte zaten aktif bir rezervasyon mevcut (CON-01)." });
        }

        byte round = req.FixtureRound == 0 ? (byte)1 : req.FixtureRound;
        string stage = string.IsNullOrWhiteSpace(req.FixtureStage) ? $"{round}. Tur" : req.FixtureStage.Trim();
        if (stage.Length > 60) stage = stage[..60];
        byte teamSize = tour.MatchFormat switch { "6v6" => 6, "8v8" => 8, _ => 7 };
        decimal totalPrice = Math.Round(slots[0].basePrice * slots[0].mult, 2);

        await using var conn = await db.OpenConnectionAsync();
        await using var tx = await conn.BeginTransactionAsync();

        await using var resCmd = new SqlCommand(@"
INSERT INTO dbo.Reservations (pitch_id, slot_id, organizer_id, reservation_date, total_price, deposit_paid, reservation_type, status)
OUTPUT INSERTED.reservation_id
VALUES (@pid, @sid, @orgId, @dt, @price, 0.00, 'Tournament_Fixture', 'Confirmed');", conn, (SqlTransaction)tx);
        resCmd.Parameters.AddWithValue("@pid", req.PitchId);
        resCmd.Parameters.AddWithValue("@sid", slots[0].slotId);
        resCmd.Parameters.AddWithValue("@orgId", teamA.CaptainId);
        resCmd.Parameters.Add("@dt", SqlDbType.Date).Value = resDate;
        resCmd.Parameters.AddWithValue("@price", totalPrice);
        int resId = (int)(await resCmd.ExecuteScalarAsync())!;

        await using var mCmd = new SqlCommand(@"
INSERT INTO dbo.Matches (
    reservation_id, tournament_id, team_a_id, team_b_id,
    team_a_name, team_b_name, team_a_formation, team_b_formation,
    match_status, team_size, fixture_round, fixture_stage
)
OUTPUT INSERTED.match_id
VALUES (@resId, @tid, @aId, @bId, @aName, @bName, '2-3-1', '2-3-1', 'Scheduled', @ts, @round, @stage);", conn, (SqlTransaction)tx);
        mCmd.Parameters.AddWithValue("@resId", resId);
        mCmd.Parameters.AddWithValue("@tid", id);
        mCmd.Parameters.AddWithValue("@aId", teamA.TeamId);
        mCmd.Parameters.AddWithValue("@bId", teamB.TeamId);
        mCmd.Parameters.AddWithValue("@aName", teamA.TeamName);
        mCmd.Parameters.AddWithValue("@bName", teamB.TeamName);
        mCmd.Parameters.AddWithValue("@ts", teamSize);
        mCmd.Parameters.AddWithValue("@round", round);
        mCmd.Parameters.AddWithValue("@stage", stage);
        int matchId = (int)(await mCmd.ExecuteScalarAsync())!;

        if (tour.Status == "Registration_Open")
        {
            await using var stCmd = new SqlCommand("UPDATE dbo.Tournaments SET status = 'Ongoing' WHERE tournament_id = @tid;", conn, (SqlTransaction)tx);
            stCmd.Parameters.AddWithValue("@tid", id);
            await stCmd.ExecuteNonQueryAsync();
        }

        await tx.CommitAsync();
        return Ok(new { matchId, reservationId = resId, message = "Fikstür maçı takvime eklendi." });
    }

    [HttpPut("{id:int}/fixtures/{matchId:int}")]
    public async Task<IActionResult> UpdateTournamentFixture(int id, int matchId, [FromBody] UpdateTournamentFixtureRequest req)
    {
        if (!TokenService.TryValidate(Request, out int userId, out string role))
        {
            return Unauthorized(new { error = "Fikstür güncellemek için giriş yapmalısınız." });
        }

        var (tour, authErr) = await AuthorizeTournamentManagerAsync(id, userId, role);
        if (authErr is not null) return authErr;

        var mRows = await db.QueryAsync(
            "TOUR-FIX-GET",
            @"SELECT m.match_id, m.reservation_id, m.match_status, m.fixture_stage, r.pitch_id, r.reservation_date
              FROM dbo.Matches m
              INNER JOIN dbo.Reservations r ON r.reservation_id = m.reservation_id
              WHERE m.match_id = @mid AND m.tournament_id = @tid;",
            r => new
            {
                matchId = r.GetInt32(0),
                reservationId = r.GetInt32(1),
                matchStatus = r.GetString(2),
                fixtureStage = r.IsDBNull(3) ? "1. Hafta" : r.GetString(3),
                pitchId = r.GetInt32(4),
                reservationDate = r.GetDateTime(5)
            },
            [new SqlParameter("@mid", matchId), new SqlParameter("@tid", id)],
            userId: userId,
            logToDb: false);

        if (mRows.Count == 0)
        {
            return NotFound(new { error = "Turnuvaya ait bu fikstür maçı bulunamadı." });
        }

        if (req.CompleteMatch && (!req.TeamAScore.HasValue || !req.TeamBScore.HasValue || req.TeamAScore < 0 || req.TeamBScore < 0))
        {
            return BadRequest(new { error = "Maçı tamamlamak için her iki takımın skorunu da (>= 0) girmelisiniz." });
        }

        if ((req.TeamAScore.HasValue && (req.TeamAScore < 0 || req.TeamAScore > 99)) ||
            (req.TeamBScore.HasValue && (req.TeamBScore < 0 || req.TeamBScore > 99)))
        {
            return BadRequest(new { error = "Maç skorları 0 ile 99 arasında olmalıdır." });
        }

        int targetPitchId = req.PitchId ?? mRows[0].pitchId;
        DateTime targetDate = (req.ReservationDate ?? mRows[0].reservationDate).Date;
        bool scheduleChanged = req.PitchId.HasValue || req.ReservationDate.HasValue || !string.IsNullOrWhiteSpace(req.StartTime);

        int? nextSlotId = null;
        decimal? nextTotalPrice = null;

        if (scheduleChanged)
        {
            byte dow = ToSqlDayOfWeek(targetDate);
            string startTime = string.IsNullOrWhiteSpace(req.StartTime) ? "19:00" : req.StartTime.Trim();
            var slotRows = await db.QueryAsync(
                "TOUR-FIX-UPD-SLOT",
                @"SELECT p.base_hourly_price, pts.slot_id, pts.price_multiplier
                  FROM dbo.Pitches p
                  INNER JOIN dbo.Pitch_Time_Slots pts ON pts.pitch_id = p.pitch_id
                  WHERE p.pitch_id = @pid AND p.facility_id = @fid AND p.is_active = 1 AND pts.is_active = 1
                    AND pts.day_of_week = @dow AND CONVERT(VARCHAR(5), pts.start_time, 108) = @st;",
                r => new { basePrice = r.GetDecimal(0), slotId = r.GetInt32(1), mult = r.GetDecimal(2) },
                [
                    new SqlParameter("@pid", targetPitchId),
                    new SqlParameter("@fid", tour!.FacilityId),
                    new SqlParameter("@dow", dow),
                    new SqlParameter("@st", startTime)
                ],
                userId: userId,
                logToDb: false);

            if (slotRows.Count == 0)
            {
                return BadRequest(new { error = "Yeni seçilen saha, tarih veya saat geçerli değil." });
            }

            int collision = await db.ExecuteScalarAsync<int>(
                "TOUR-FIX-UPD-BUSY",
                "SELECT COUNT(*) FROM dbo.Reservations WHERE pitch_id = @pid AND slot_id = @sid AND reservation_date = @dt AND reservation_id <> @rid AND status IN ('Pending', 'Confirmed');",
                [
                    new SqlParameter("@pid", targetPitchId),
                    new SqlParameter("@sid", slotRows[0].slotId),
                    new SqlParameter("@dt", targetDate),
                    new SqlParameter("@rid", mRows[0].reservationId)
                ],
                userId: userId,
                logToDb: false);

            if (collision > 0)
            {
                return Conflict(new { error = "Seçilen yeni saatte sahada başka bir rezervasyon var (CON-01)." });
            }

            nextSlotId = slotRows[0].slotId;
            nextTotalPrice = Math.Round(slotRows[0].basePrice * slotRows[0].mult, 2);
        }

        string nextStatus = req.CompleteMatch ? "Completed" : mRows[0].matchStatus;
        string nextStage = string.IsNullOrWhiteSpace(req.FixtureStage)
            ? mRows[0].fixtureStage
            : req.FixtureStage.Trim()[..Math.Min(60, req.FixtureStage.Trim().Length)];

        await using var conn = await db.OpenConnectionAsync();
        await using var tx = await conn.BeginTransactionAsync();

        if (nextSlotId.HasValue && nextTotalPrice.HasValue)
        {
            await using var rUpd = new SqlCommand(
                "UPDATE dbo.Reservations SET pitch_id = @pid, slot_id = @sid, reservation_date = @dt, total_price = @price WHERE reservation_id = @rid;",
                conn, (SqlTransaction)tx);
            rUpd.Parameters.AddWithValue("@pid", targetPitchId);
            rUpd.Parameters.AddWithValue("@sid", nextSlotId.Value);
            rUpd.Parameters.Add("@dt", SqlDbType.Date).Value = targetDate;
            rUpd.Parameters.AddWithValue("@price", nextTotalPrice.Value);
            rUpd.Parameters.AddWithValue("@rid", mRows[0].reservationId);
            await rUpd.ExecuteNonQueryAsync();
        }

        await using var mUpd = new SqlCommand(@"
UPDATE dbo.Matches
SET team_a_score = @aScore,
    team_b_score = @bScore,
    fixture_stage = @stage,
    match_status = @status
WHERE match_id = @mid AND tournament_id = @tid;", conn, (SqlTransaction)tx);
        mUpd.Parameters.AddWithValue("@aScore", req.TeamAScore.HasValue ? (object)(byte)req.TeamAScore.Value : DBNull.Value);
        mUpd.Parameters.AddWithValue("@bScore", req.TeamBScore.HasValue ? (object)(byte)req.TeamBScore.Value : DBNull.Value);
        mUpd.Parameters.AddWithValue("@stage", nextStage);
        mUpd.Parameters.AddWithValue("@status", nextStatus);
        mUpd.Parameters.AddWithValue("@mid", matchId);
        mUpd.Parameters.AddWithValue("@tid", id);
        await mUpd.ExecuteNonQueryAsync();

        if (req.CompleteMatch)
        {
            await using var rcCmd = new SqlCommand(
                "UPDATE dbo.Reservations SET status = 'Completed' WHERE reservation_id = @rid AND status IN ('Pending', 'Confirmed');",
                conn, (SqlTransaction)tx);
            rcCmd.Parameters.AddWithValue("@rid", mRows[0].reservationId);
            await rcCmd.ExecuteNonQueryAsync();
        }

        await tx.CommitAsync();
        await db.RecordExternalExecutionAsync(
            "TOUR-FIX-UPD",
            "UPDATE dbo.Matches SET team_a_score = @aScore, team_b_score = @bScore, match_status = @status WHERE match_id = @mid",
            [new SqlParameter("@mid", matchId), new SqlParameter("@status", nextStatus)],
            0,
            userId);

        return Ok(new
        {
            matchId,
            matchStatus = nextStatus,
            teamAScore = req.TeamAScore,
            teamBScore = req.TeamBScore,
            message = req.CompleteMatch ? "Skor kaydedildi ve puan durumu güncellendi." : "Fikstür bilgisi güncellendi."
        });
    }

    [HttpGet("teams")]
    public async Task<IActionResult> GetTeams()
    {
        const string sql = @"
SELECT
    tm.team_id,
    tm.captain_id,
    tm.team_name,
    tm.abbreviation,
    tm.primary_jersey_color,
    tm.home_district,
    tm.team_rating,
    u.full_name AS captain_name,
    (SELECT COUNT(*) FROM dbo.Team_Members m WHERE m.team_id = tm.team_id AND m.is_active = 1) AS active_members
FROM dbo.Teams tm
INNER JOIN dbo.Users u ON u.user_id = tm.captain_id
ORDER BY tm.team_rating DESC, tm.team_id DESC;";

        var teams = await db.QueryAsync("OP-18", sql, r => new
        {
            teamId = r.GetInt32(0),
            captainId = r.GetInt32(1),
            teamName = r.GetString(2),
            abbreviation = r.GetString(3),
            primaryJerseyColor = r.GetString(4),
            homeDistrict = r.GetString(5),
            teamRating = r.GetByte(6),
            captainName = r.GetString(7),
            activeMembers = r.GetInt32(8)
        }, logToDb: false);

        const string membersSql = @"
SELECT
    m.membership_id,
    m.team_id,
    m.player_id,
    u.full_name,
    m.squad_role,
    m.jersey_number,
    ISNULL(pp.preferred_position, 'MID') AS preferred_position,
    ISNULL(pp.overall_rating, 70) AS overall_rating
FROM dbo.Team_Members m
INNER JOIN dbo.Users u ON u.user_id = m.player_id
LEFT JOIN dbo.Player_Profiles pp ON pp.player_id = m.player_id
WHERE m.is_active = 1
ORDER BY CASE WHEN m.squad_role = 'Captain' THEN 0 ELSE 1 END, m.jersey_number ASC;";

        var members = await db.QueryAsync("OP-18-MEMBERS", membersSql, r => new
        {
            membershipId = r.GetInt32(0),
            teamId = r.GetInt32(1),
            playerId = r.GetInt32(2),
            fullName = r.GetString(3),
            squadRole = r.GetString(4),
            jerseyNumber = r.GetByte(5),
            preferredPosition = r.GetString(6),
            overallRating = r.GetByte(7)
        }, logToDb: false);

        var memberLookup = members
            .GroupBy(m => m.teamId)
            .ToDictionary(g => g.Key, g => g.ToList());

        var result = teams.Select(t => new
        {
            t.teamId,
            t.captainId,
            t.teamName,
            t.abbreviation,
            t.primaryJerseyColor,
            t.homeDistrict,
            t.teamRating,
            t.captainName,
            t.activeMembers,
            members = memberLookup.TryGetValue(t.teamId, out var list) ? list : []
        }).ToList();

        return Ok(result);
    }

    [HttpPost("teams")]
    public async Task<IActionResult> CreateTeam([FromBody] CreateTeamRequest req)
    {
        if (!TokenService.TryValidate(Request, out int userId, out _))
        {
            return Unauthorized(new { error = "Takım kurmak için giriş yapmalısınız." });
        }

        string teamName = (req.TeamName ?? string.Empty).Trim();
        if (teamName.Length < 2)
        {
            return BadRequest(new { error = "Takım adı en az 2 karakter olmalıdır." });
        }
        if (teamName.Length > 100)
        {
            teamName = teamName[..100];
        }

        string abbr = (req.Abbreviation ?? string.Empty).Trim().ToUpperInvariant();
        if (abbr.Length < 2)
        {
            abbr = new string(teamName.Where(char.IsLetterOrDigit).Take(3).ToArray()).ToUpperInvariant();
            if (abbr.Length < 2) abbr = "FC";
        }
        if (abbr.Length > 10)
        {
            abbr = abbr[..10];
        }

        string rawColor = string.IsNullOrWhiteSpace(req.PrimaryJerseyColor) ? "#0F766E" : req.PrimaryJerseyColor.Trim();
        string jerseyColor = Regex.IsMatch(rawColor, "^#[0-9A-Fa-f]{6}$") ? rawColor : "#0F766E";

        string district = string.IsNullOrWhiteSpace(req.HomeDistrict) ? "Buca" : req.HomeDistrict.Trim();
        if (district.Length > 60) district = district[..60];

        var invitedIds = (req.MemberPlayerIds ?? [])
            .Where(id => id > 0 && id != userId)
            .Distinct()
            .Take(20)
            .ToList();

        var sb = new StringBuilder();
        sb.AppendLine(@"
SET XACT_ABORT ON;
BEGIN TRANSACTION;

INSERT INTO dbo.Teams (captain_id, team_name, abbreviation, primary_jersey_color, home_district, team_rating)
VALUES (@captainId, @teamName, @abbr, @jerseyColor, @district, 70);

DECLARE @newTeamId INT = CAST(SCOPE_IDENTITY() AS INT);

INSERT INTO dbo.Team_Members (team_id, player_id, squad_role, jersey_number, is_active)
VALUES (@newTeamId, @captainId, 'Captain', 10, 1);");

        var parameters = new List<SqlParameter>
        {
            new("@captainId", userId),
            new("@teamName", teamName),
            new("@abbr", abbr),
            new("@jerseyColor", jerseyColor),
            new("@district", district)
        };

        int jerseySeed = 2;
        for (int i = 0; i < invitedIds.Count; i++)
        {
            if (jerseySeed == 10) jerseySeed++;
            byte jNum = (byte)Math.Min(99, jerseySeed++);
            sb.AppendLine($@"
IF EXISTS (SELECT 1 FROM dbo.Player_Profiles WHERE player_id = @m{i})
BEGIN
    INSERT INTO dbo.Team_Members (team_id, player_id, squad_role, jersey_number, is_active)
    VALUES (@newTeamId, @m{i}, 'Starter', {jNum}, 1);
END");
            parameters.Add(new SqlParameter($"@m{i}", invitedIds[i]));
        }

        sb.AppendLine(@"
UPDATE dbo.Teams
SET team_rating = ISNULL(
    (
        SELECT CAST(ROUND(AVG(CAST(ISNULL(pp.overall_rating, 70) AS FLOAT)), 0) AS TINYINT)
        FROM dbo.Team_Members tm
        INNER JOIN dbo.Player_Profiles pp ON pp.player_id = tm.player_id
        WHERE tm.team_id = @newTeamId AND tm.is_active = 1
    ),
    70
)
WHERE team_id = @newTeamId;

COMMIT TRANSACTION;
SELECT @newTeamId;");

        try
        {
            int newTeamId = await db.ExecuteScalarAsync<int>("TEAM-CREATE", sb.ToString(), [.. parameters], userId);
            return CreatedAtAction(nameof(GetTeams), new { teamId = newTeamId, teamName, abbreviation = abbr });
        }
        catch (SqlException ex) when (ex.Number is 2601 or 2627)
        {
            return Conflict(new { error = "Bu takım adı zaten başka bir kulüp tarafından kullanılıyor.", errorNumber = ex.Number });
        }
        catch (SqlException ex) when (ex.Number == 50007)
        {
            return Conflict(new { error = "CON-07 Kısıtlaması: Seçilen oyunculardan biri aktif bir turnuvada başka takımda kayıtlı.", errorNumber = ex.Number });
        }
        catch (SqlException ex)
        {
            return Conflict(new { error = "Takım oluşturulamadı. Lütfen bilgileri kontrol edin.", errorNumber = ex.Number });
        }
    }

    [HttpPost("teams/{teamId:int}/members")]
    public async Task<IActionResult> AddTeamMember(int teamId, [FromBody] AddTeamMemberRequest req)
    {
        if (!TokenService.TryValidate(Request, out int userId, out _))
        {
            return Unauthorized(new { error = "Takıma oyuncu eklemek için giriş yapmalısınız." });
        }

        var teamRows = await db.QueryAsync(
            "TEAM-AUTH",
            "SELECT captain_id FROM dbo.Teams WHERE team_id = @teamId;",
            r => r.GetInt32(0),
            [new SqlParameter("@teamId", teamId)]);

        if (teamRows.Count == 0)
        {
            return NotFound(new { error = "Takım bulunamadı." });
        }

        if (teamRows[0] != userId)
        {
            return StatusCode(403, new { error = "Yalnızca takım kaptanı kadroya oyuncu ekleyebilir." });
        }

        if (req.PlayerId <= 0)
        {
            return BadRequest(new { error = "Geçerli bir oyuncu seçilmelidir." });
        }

        int playerExists = await db.ExecuteScalarAsync<int>(
            "TEAM-PLY-CHK",
            "SELECT COUNT(1) FROM dbo.Player_Profiles pp INNER JOIN dbo.Users u ON u.user_id = pp.player_id WHERE pp.player_id = @pid AND u.is_active = 1;",
            [new SqlParameter("@pid", req.PlayerId)],
            userId,
            logToDb: false);
        if (playerExists == 0)
        {
            return NotFound(new { error = "Eklenecek oyuncu profili bulunamadı." });
        }

        string squadRole = req.SquadRole is "Starter" or "Substitute" ? req.SquadRole : "Starter";

        var usedNumbers = await db.QueryAsync(
            "TEAM-NUMS",
            "SELECT jersey_number FROM dbo.Team_Members WHERE team_id = @teamId;",
            r => r.GetByte(0),
            [new SqlParameter("@teamId", teamId)]);

        byte jersey = req.JerseyNumber is >= 1 and <= 99 ? req.JerseyNumber.Value : (byte)7;
        if (usedNumbers.Contains(jersey))
        {
            jersey = Enumerable.Range(1, 99).Select(n => (byte)n).FirstOrDefault(n => !usedNumbers.Contains(n), (byte)99);
        }

        const string sql = @"
IF EXISTS (SELECT 1 FROM dbo.Team_Members WHERE team_id = @teamId AND player_id = @playerId)
BEGIN
    UPDATE dbo.Team_Members
    SET is_active = 1, squad_role = @role, jersey_number = @jersey
    WHERE team_id = @teamId AND player_id = @playerId AND squad_role <> 'Captain';
END
ELSE
BEGIN
    INSERT INTO dbo.Team_Members (team_id, player_id, squad_role, jersey_number, is_active)
    VALUES (@teamId, @playerId, @role, @jersey, 1);
END;";

        try
        {
            await db.ExecuteNonQueryAsync("TEAM-ADD-MEMBER", sql,
            [
                new SqlParameter("@teamId", teamId),
                new SqlParameter("@playerId", req.PlayerId),
                new SqlParameter("@role", squadRole),
                new SqlParameter("@jersey", jersey)
            ], userId);

            await RecalculateTeamRatingAsync(teamId, userId);
            return Ok(new { teamId, playerId = req.PlayerId, jerseyNumber = jersey, status = "Added" });
        }
        catch (SqlException ex) when (ex.Number == 50007)
        {
            return Conflict(new
            {
                error = "CON-07 Kısıtlaması: Bu oyuncu aynı turnuvada başka bir kulüpte zaten aktif kadroda yer alıyor.",
                errorNumber = ex.Number
            });
        }
        catch (SqlException ex)
        {
            return Conflict(new { error = "Oyuncu kadroya eklenemedi.", errorNumber = ex.Number });
        }
    }

    [HttpDelete("teams/{teamId:int}/members/{playerId:int}")]
    public async Task<IActionResult> RemoveTeamMember(int teamId, int playerId)
    {
        if (!TokenService.TryValidate(Request, out int userId, out _))
        {
            return Unauthorized(new { error = "Kadro işlemi için giriş yapmalısınız." });
        }

        var teamRows = await db.QueryAsync(
            "TEAM-DEL-AUTH",
            "SELECT captain_id FROM dbo.Teams WHERE team_id = @teamId;",
            r => r.GetInt32(0),
            [new SqlParameter("@teamId", teamId)]);

        if (teamRows.Count == 0)
        {
            return NotFound(new { error = "Takım bulunamadı." });
        }

        if (teamRows[0] != userId)
        {
            return StatusCode(403, new { error = "Yalnızca takım kaptanı takımdan oyuncu çıkarabilir." });
        }

        if (playerId == userId)
        {
            return BadRequest(new { error = "Takım kaptanı kendi kulübünden çıkarılamaz." });
        }

        await db.ExecuteNonQueryAsync(
            "TEAM-DEL-MEMBER",
            "DELETE FROM dbo.Team_Members WHERE team_id = @teamId AND player_id = @playerId AND squad_role <> 'Captain';",
            [new SqlParameter("@teamId", teamId), new SqlParameter("@playerId", playerId)],
            userId);

        await RecalculateTeamRatingAsync(teamId, userId);
        return Ok(new { teamId, playerId, removed = true });
    }

    [HttpPost("{id:int}/register")]
    public async Task<IActionResult> RegisterTeam(int id, [FromBody] RegisterTournamentTeamRequest req)
    {
        if (!TokenService.TryValidate(Request, out int userId, out string role))
        {
            return Unauthorized(new { error = "Turnuvaya takım kaydetmek için giriş yapmalısınız." });
        }

        const string checkTourSql = @"
SELECT status, max_teams, format_type,
       (SELECT COUNT(*) FROM dbo.Tournament_Registrations tr WHERE tr.tournament_id = t.tournament_id) AS reg_count
FROM dbo.Tournaments t
WHERE t.tournament_id = @tournamentId;";

        var tours = await db.QueryAsync(
            "OP-20-TOUR",
            checkTourSql,
            r => new
            {
                status = r.GetString(0),
                maxTeams = r.GetByte(1),
                formatType = r.GetString(2),
                regCount = r.GetInt32(3)
            },
            [new SqlParameter("@tournamentId", id)]);

        if (tours.Count == 0)
        {
            return NotFound(new { error = "Turnuva bulunamadı." });
        }

        if (tours[0].status != "Registration_Open")
        {
            return Conflict(new { error = "Bu turnuvanın kayıt dönemi kapalıdır." });
        }

        if (tours[0].regCount >= tours[0].maxTeams)
        {
            return Conflict(new { error = "Bu turnuvadaki tüm takım kontenjanları dolmuştur." });
        }

        var teamRows = await db.QueryAsync(
            "OP-20-TEAM",
            "SELECT captain_id FROM dbo.Teams WHERE team_id = @teamId;",
            r => r.GetInt32(0),
            [new SqlParameter("@teamId", req.TeamId)]);

        if (teamRows.Count == 0)
        {
            return NotFound(new { error = "Kayıt edilmek istenen takım bulunamadı." });
        }

        if (teamRows[0] != userId && !string.Equals(role, "Admin", StringComparison.OrdinalIgnoreCase))
        {
            return StatusCode(403, new { error = "Turnuvaya yalnızca kendi kaptanı olduğunuz takımı kaydedebilirsiniz." });
        }

        object groupCodeVal = DBNull.Value;
        if (tours[0].formatType == "Group_Knockout")
        {
            string gc = (req.GroupCode ?? "A").Trim().ToUpperInvariant();
            groupCodeVal = gc.Length == 1 && gc[0] is >= 'A' and <= 'H' ? gc : "A";
        }

        const string sql = @"
INSERT INTO dbo.Tournament_Registrations (tournament_id, team_id, group_code, registration_status)
VALUES (@tournamentId, @teamId, @groupCode, 'Approved');
SELECT CAST(SCOPE_IDENTITY() AS INT);";

        var parameters = new[]
        {
            new SqlParameter("@tournamentId", id),
            new SqlParameter("@teamId", req.TeamId),
            new SqlParameter("@groupCode", groupCodeVal)
        };

        try
        {
            int regId = await db.ExecuteScalarAsync<int>("OP-20", sql, parameters, userId);
            return Ok(new { registrationId = regId, status = "Approved" });
        }
        catch (SqlException ex) when (ex.Number == 50007)
        {
            return Conflict(new
            {
                error = "CON-07 Kısıtlaması (Çifte Kayıt Engeli): Bu takımdaki en az bir oyuncu aynı turnuvada başka bir takımda zaten kayıtlı.",
                errorNumber = ex.Number
            });
        }
        catch (SqlException ex) when (ex.Number is 2601 or 2627)
        {
            return Conflict(new { error = "Bu takım bu turnuvaya zaten kayıt edilmiş.", errorNumber = ex.Number });
        }
        catch (SqlException ex)
        {
            return Conflict(new { error = "Takım turnuvaya kaydedilemedi.", errorNumber = ex.Number });
        }
    }
}
