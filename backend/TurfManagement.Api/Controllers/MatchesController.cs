using System.Data;
using System.Diagnostics;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using TurfManagement.Api.Data;
using TurfManagement.Api.Models;
using TurfManagement.Api.Security;

namespace TurfManagement.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public sealed class MatchesController(SqlDbExecutor db) : ControllerBase
{
    private static readonly HashSet<byte> AllowedTeamSizes = [5, 6, 7, 8, 9, 10, 11];
    private static readonly HashSet<string> ValidUniversalGridIds = new(StringComparer.OrdinalIgnoreCase)
    {
        "GK",
        "DEF_L", "DEF_LC", "DEF_C", "DEF_RC", "DEF_R",
        "DM_L", "DM_LC", "DM_C", "DM_RC", "DM_R",
        "CM_L", "CM_LC", "CM_C", "CM_RC", "CM_R",
        "AM_L", "AM_LC", "AM_C", "AM_RC", "AM_R",
        "FWD_LC", "FWD_RC"
    };

    private static bool IsValidSlotKeyForSide(string teamSide, string slotKey)
    {
        string prefix = $"{teamSide}_";
        if (!slotKey.StartsWith(prefix, StringComparison.OrdinalIgnoreCase)) return false;
        string suffix = slotKey[prefix.Length..];
        return ValidUniversalGridIds.Contains(suffix);
    }

    private async Task<(bool Found, int OrganizerId, byte TeamSize, string MatchStatus, string ReservationStatus, string InviteCode, bool IsPast)> GetMatchOwnershipAsync(int matchId)
    {
        const string sql = @"
SELECT
    r.organizer_id,
    ISNULL(m.team_size, CAST(p.max_players / 2 AS TINYINT)) AS team_size,
    m.match_status,
    r.status AS reservation_status,
    m.invite_code,
    CASE
        WHEN m.match_status IN ('Completed', 'Cancelled')
          OR r.status IN ('Completed', 'Cancelled')
          OR r.reservation_date < CAST(SYSDATETIME() AS DATE)
          OR (r.reservation_date = CAST(SYSDATETIME() AS DATE) AND pts.end_time > pts.start_time AND pts.end_time <= CAST(SYSDATETIME() AS TIME))
        THEN CAST(1 AS BIT)
        ELSE CAST(0 AS BIT)
    END AS is_past
FROM dbo.Matches m
INNER JOIN dbo.Reservations r ON r.reservation_id = m.reservation_id
INNER JOIN dbo.Pitches p ON p.pitch_id = r.pitch_id
INNER JOIN dbo.Pitch_Time_Slots pts ON pts.slot_id = r.slot_id
WHERE m.match_id = @matchId;";

        var rows = await db.QueryAsync(
            "MATCH-OWNER",
            sql,
            r => (
                OrganizerId: r.GetInt32(0),
                TeamSize: r.GetByte(1),
                MatchStatus: r.GetString(2),
                ReservationStatus: r.GetString(3),
                InviteCode: r.GetString(4),
                IsPast: r.GetBoolean(5)
            ),
            [new SqlParameter("@matchId", matchId)],
            logToDb: false);

        var row = rows.FirstOrDefault();
        return rows.Count == 0
            ? (false, 0, (byte)7, string.Empty, string.Empty, string.Empty, true)
            : (true, row.OrganizerId, row.TeamSize, row.MatchStatus, row.ReservationStatus, row.InviteCode, row.IsPast);
    }

    private async Task<(bool IsCaptainA, bool IsCaptainB)> GetUserCaptainSidesAsync(int matchId, int userId)
    {
        const string sql = @"
SELECT DISTINCT team_side
FROM dbo.Match_Rosters
WHERE match_id = @matchId AND player_id = @uid AND is_captain = 1;";

        var sides = await db.QueryAsync(
            "MATCH-CAP-CHK",
            sql,
            r => r.GetString(0),
            [new SqlParameter("@matchId", matchId), new SqlParameter("@uid", userId)],
            logToDb: false);

        return (
            sides.Any(s => string.Equals(s, "A", StringComparison.OrdinalIgnoreCase)),
            sides.Any(s => string.Equals(s, "B", StringComparison.OrdinalIgnoreCase))
        );
    }

    private static string MapMatchSqlError(SqlException ex) => ex.Number switch
    {
        50003 => "Saha oyuncu kapasitesi aşıldı.",
        50004 => "Seçilen oyuncunun aynı tarih ve saatte çakışan başka bir aktif maçı bulunuyor.",
        50005 => "Puanlama yalnızca tamamlanmış maçlarda maça katılan oyuncular arasında yapılabilir.",
        2601 or 2627 => "Oyuncu veya pozisyon slotu bu maçta zaten dolu.",
        547 => "Seçilen oyuncu veya durum parametresi geçersiz.",
        _ => "Maç işlemi tamamlanamadı."
    };

    [HttpGet]
    public async Task<IActionResult> GetMatches()
    {
        TokenService.TryValidate(Request, out int viewerUserId, out _);

        const string sql = @"
SELECT
    v.match_id,
    v.match_status,
    v.reservation_date,
    v.capacity_format,
    v.max_players,
    v.total_price,
    v.team_a_name,
    v.team_a_formation,
    v.team_b_name,
    v.team_b_formation,
    v.team_a_count,
    v.team_b_count,
    v.team_a_avg_rating,
    v.team_b_avg_rating,
    v.allocated_fee_sum,
    f.facility_name,
    p.pitch_name,
    CONVERT(VARCHAR(5), pts.start_time, 108) AS start_time,
    m.team_a_score,
    m.team_b_score,
    v.team_size,
    v.organizer_id,
    org.full_name AS organizer_name,
    f.district,
    CONVERT(VARCHAR(5), pts.end_time, 108) AS end_time,
    r.status AS reservation_status,
    CASE
        WHEN m.match_status IN ('Completed', 'Cancelled')
          OR r.status IN ('Completed', 'Cancelled')
          OR r.reservation_date < CAST(SYSDATETIME() AS DATE)
          OR (r.reservation_date = CAST(SYSDATETIME() AS DATE) AND pts.end_time > pts.start_time AND pts.end_time <= CAST(SYSDATETIME() AS TIME))
        THEN CAST(1 AS BIT)
        ELSE CAST(0 AS BIT)
    END AS is_past,
    ISNULL((
        SELECT STRING_AGG(CAST(pid AS VARCHAR(12)), ',')
        FROM (
            SELECT player_id AS pid FROM dbo.Match_Rosters WHERE match_id = v.match_id
            UNION
            SELECT player_id AS pid FROM dbo.Match_Squad_Pool WHERE match_id = v.match_id
        ) AS all_p
    ), '') AS participant_ids,
    (SELECT COUNT(*) FROM dbo.Match_Squad_Pool msp WHERE msp.match_id = v.match_id) AS pool_count,
    m.invite_code
FROM dbo.vw_Match_Tactical_Balance v
INNER JOIN dbo.Matches m ON m.match_id = v.match_id
INNER JOIN dbo.Reservations r ON r.reservation_id = m.reservation_id
INNER JOIN dbo.Users org ON org.user_id = r.organizer_id
INNER JOIN dbo.Pitches p ON p.pitch_id = r.pitch_id
INNER JOIN dbo.Facilities f ON f.facility_id = p.facility_id
INNER JOIN dbo.Pitch_Time_Slots pts ON pts.slot_id = r.slot_id
ORDER BY v.reservation_date DESC, pts.start_time DESC, v.match_id DESC;";

        var rows = await db.QueryAsync("OP-09-LIST", sql, r =>
        {
            string rawParticipants = r.GetString(27);
            int[] participantIds = string.IsNullOrWhiteSpace(rawParticipants)
                ? []
                : rawParticipants
                    .Split(',', StringSplitOptions.RemoveEmptyEntries)
                    .Select(s => int.TryParse(s, out int val) ? val : 0)
                    .Where(val => val > 0)
                    .Distinct()
                    .ToArray();
            int organizerId = r.GetInt32(21);
            int poolCount = r.GetInt32(28);
            string rawInvite = r.GetString(29);

            return new
            {
                matchId = r.GetInt32(0),
                matchStatus = r.GetString(1),
                reservationDate = r.GetDateTime(2).ToString("yyyy-MM-dd"),
                capacityFormat = r.GetString(3),
                maxPlayers = r.GetByte(4),
                totalPrice = r.GetDecimal(5),
                teamAName = r.GetString(6),
                teamAFormation = r.GetString(7),
                teamBName = r.GetString(8),
                teamBFormation = r.GetString(9),
                teamACount = r.GetInt32(10),
                teamBCount = r.GetInt32(11),
                teamAAvgRating = r.IsDBNull(12) ? 0m : r.GetDecimal(12),
                teamBAvgRating = r.IsDBNull(13) ? 0m : r.GetDecimal(13),
                allocatedFeeSum = r.GetDecimal(14),
                facilityName = r.GetString(15),
                pitchName = r.GetString(16),
                startTime = r.GetString(17),
                teamAScore = r.IsDBNull(18) ? (byte?)null : r.GetByte(18),
                teamBScore = r.IsDBNull(19) ? (byte?)null : r.GetByte(19),
                teamSize = r.GetByte(20),
                organizerId,
                organizerName = r.GetString(22),
                district = r.GetString(23),
                endTime = r.GetString(24),
                reservationStatus = r.GetString(25),
                isPast = r.GetBoolean(26),
                participantIds,
                poolCount,
                inviteCode = (viewerUserId > 0 && organizerId == viewerUserId) ? rawInvite : null
            };
        }, logToDb: false);

        return Ok(rows);
    }

    [HttpGet("{id:int}")]
    public async Task<IActionResult> GetMatchDetail(int id, [FromQuery] string? invite = null)
    {
        TokenService.TryValidate(Request, out int viewerUserId, out _);

        const string headerSql = @"
SELECT
    v.match_id,
    v.match_status,
    v.reservation_date,
    v.capacity_format,
    v.max_players,
    v.total_price,
    v.team_a_name,
    v.team_a_formation,
    v.team_b_name,
    v.team_b_formation,
    v.team_a_count,
    v.team_b_count,
    v.team_a_avg_rating,
    v.team_b_avg_rating,
    v.allocated_fee_sum,
    m.team_a_score,
    m.team_b_score,
    mvp.full_name AS mvp_name,
    f.facility_name,
    p.pitch_name,
    CONVERT(VARCHAR(5), pts.start_time, 108) AS start_time,
    v.team_size,
    v.organizer_id,
    org.full_name AS organizer_name,
    f.district,
    CONVERT(VARCHAR(5), pts.end_time, 108) AS end_time,
    r.status AS reservation_status,
    CASE
        WHEN m.match_status IN ('Completed', 'Cancelled')
          OR r.status IN ('Completed', 'Cancelled')
          OR r.reservation_date < CAST(SYSDATETIME() AS DATE)
          OR (r.reservation_date = CAST(SYSDATETIME() AS DATE) AND pts.end_time > pts.start_time AND pts.end_time <= CAST(SYSDATETIME() AS TIME))
        THEN CAST(1 AS BIT)
        ELSE CAST(0 AS BIT)
    END AS is_past,
    m.invite_code
FROM dbo.vw_Match_Tactical_Balance v
INNER JOIN dbo.Matches m ON m.match_id = v.match_id
INNER JOIN dbo.Reservations r ON r.reservation_id = m.reservation_id
INNER JOIN dbo.Users org ON org.user_id = r.organizer_id
INNER JOIN dbo.Pitches p ON p.pitch_id = r.pitch_id
INNER JOIN dbo.Facilities f ON f.facility_id = p.facility_id
INNER JOIN dbo.Pitch_Time_Slots pts ON pts.slot_id = r.slot_id
LEFT JOIN dbo.Users mvp ON mvp.user_id = m.mvp_player_id
WHERE v.match_id = @matchId;";

        string? actualInviteCode = null;
        var headers = await db.QueryAsync("OP-10", headerSql, r =>
        {
            actualInviteCode = r.GetString(28);
            return new
            {
                matchId = r.GetInt32(0),
                matchStatus = r.GetString(1),
                reservationDate = r.GetDateTime(2).ToString("yyyy-MM-dd"),
                capacityFormat = r.GetString(3),
                maxPlayers = r.GetByte(4),
                totalPrice = r.GetDecimal(5),
                teamAName = r.GetString(6),
                teamAFormation = r.GetString(7),
                teamBName = r.GetString(8),
                teamBFormation = r.GetString(9),
                teamACount = r.GetInt32(10),
                teamBCount = r.GetInt32(11),
                teamAAvgRating = r.IsDBNull(12) ? 0m : r.GetDecimal(12),
                teamBAvgRating = r.IsDBNull(13) ? 0m : r.GetDecimal(13),
                allocatedFeeSum = r.GetDecimal(14),
                teamAScore = r.IsDBNull(15) ? (byte?)null : r.GetByte(15),
                teamBScore = r.IsDBNull(16) ? (byte?)null : r.GetByte(16),
                mvpName = r.IsDBNull(17) ? null : r.GetString(17),
                facilityName = r.GetString(18),
                pitchName = r.GetString(19),
                startTime = r.GetString(20),
                teamSize = r.GetByte(21),
                organizerId = r.GetInt32(22),
                organizerName = r.GetString(23),
                district = r.GetString(24),
                endTime = r.GetString(25),
                reservationStatus = r.GetString(26),
                isPast = r.GetBoolean(27)
            };
        }, [new SqlParameter("@matchId", id)], logToDb: false);

        var rawSummary = headers.FirstOrDefault();
        if (rawSummary is null) return NotFound(new { error = $"Match {id} not found." });

        const string rosterSql = @"
SELECT
    mr.roster_id,
    mr.player_id,
    u.full_name,
    u.username,
    pp.preferred_position,
    pp.overall_rating,
    pp.reliability_score,
    mr.team_side,
    mr.tactical_position,
    mr.is_captain,
    mr.recruitment_source,
    mr.allocated_fee_share,
    mr.payment_status,
    mr.attendance_status,
    mr.goals_scored,
    mr.assists,
    pp.pace_rating,
    pp.shooting_rating,
    pp.passing_rating,
    ISNULL(pp.dribbling_rating, 70) AS dribbling_rating,
    pp.defending_rating,
    pp.physical_rating,
    pp.preferred_foot,
    pp.district,
    pp.card_name,
    pp.card_position,
    ISNULL(pp.nationality, 'TR') AS nationality,
    pp.avatar_url,
    ISNULL(pp.avatar_zoom, 1.00) AS avatar_zoom,
    ISNULL(pp.avatar_offset_x, 0) AS avatar_offset_x,
    ISNULL(pp.avatar_offset_y, 0) AS avatar_offset_y,
    CAST(ROUND((
        CAST(pp.pace_rating AS FLOAT) + pp.shooting_rating + pp.passing_rating +
        ISNULL(pp.dribbling_rating, 70) + pp.defending_rating + pp.physical_rating
    ) / 6.0, 0) AS INT) AS self_base_ovr,
    (SELECT CAST(ROUND(AVG(CAST(pmr.skill_rating_vote AS FLOAT)) / 10.0, 2) AS DECIMAL(4,2))
     FROM dbo.Post_Match_Reviews pmr
     WHERE pmr.match_id = mr.match_id AND pmr.reviewed_id = mr.player_id) AS match_avg_rating_10,
    (SELECT COUNT(*)
     FROM dbo.Post_Match_Reviews pmr
     WHERE pmr.match_id = mr.match_id AND pmr.reviewed_id = mr.player_id) AS match_rating_count
FROM dbo.Match_Rosters mr
INNER JOIN dbo.Users u ON u.user_id = mr.player_id
INNER JOIN dbo.Player_Profiles pp ON pp.player_id = mr.player_id
WHERE mr.match_id = @matchId
ORDER BY mr.team_side ASC, mr.is_captain DESC, mr.roster_id ASC;";

        var roster = await db.QueryAsync("OP-09", rosterSql, r =>
        {
            byte overall = r.GetByte(5);
            int selfBase = r.GetInt32(31);
            return new
            {
                rosterId = r.GetInt32(0),
                playerId = r.GetInt32(1),
                fullName = r.GetString(2),
                username = r.GetString(3),
                preferredPosition = r.GetString(4),
                overallRating = overall,
                reliabilityScore = r.GetByte(6),
                teamSide = r.GetString(7),
                tacticalPosition = r.GetString(8),
                isCaptain = r.GetBoolean(9),
                recruitmentSource = r.GetString(10),
                allocatedFeeShare = r.GetDecimal(11),
                paymentStatus = r.GetString(12),
                attendanceStatus = r.GetString(13),
                goalsScored = r.GetByte(14),
                assists = r.GetByte(15),
                paceRating = r.GetByte(16),
                shootingRating = r.GetByte(17),
                passingRating = r.GetByte(18),
                dribblingRating = r.GetByte(19),
                defendingRating = r.GetByte(20),
                physicalRating = r.GetByte(21),
                preferredFoot = r.GetString(22),
                district = r.GetString(23),
                cardName = r.IsDBNull(24) ? r.GetString(2).ToUpperInvariant() : r.GetString(24),
                cardPosition = r.IsDBNull(25) ? r.GetString(4) : r.GetString(25),
                nationality = r.GetString(26),
                avatarUrl = r.IsDBNull(27) ? null : r.GetString(27),
                avatarZoom = r.GetDecimal(28),
                avatarOffsetX = r.GetInt16(29),
                avatarOffsetY = r.GetInt16(30),
                selfBaseOvr = selfBase,
                ovrDelta = UsernameHelper.ComputeOvrDelta(overall, selfBase),
                matchAvgRating10 = r.IsDBNull(32) ? (decimal?)null : r.GetDecimal(32),
                matchRatingCount = r.GetInt32(33)
            };
        }, [new SqlParameter("@matchId", id)], logToDb: false);

        const string reviewsSql = @"
SELECT
    pmr.review_id,
    pmr.reviewer_id,
    revr.full_name AS reviewer_name,
    pmr.reviewed_id,
    revd.full_name AS reviewed_name,
    CAST(ROUND(CAST(pmr.skill_rating_vote AS FLOAT) / 10.0, 1) AS DECIMAL(3,1)) AS rating_10,
    pmr.is_mvp_vote,
    pmr.comment,
    pmr.submitted_at
FROM dbo.Post_Match_Reviews pmr
INNER JOIN dbo.Users revr ON revr.user_id = pmr.reviewer_id
INNER JOIN dbo.Users revd ON revd.user_id = pmr.reviewed_id
WHERE pmr.match_id = @matchId
ORDER BY pmr.submitted_at DESC, pmr.review_id DESC;";

        var reviews = await db.QueryAsync("OP-17-LIST", reviewsSql, r => new
        {
            reviewId = r.GetInt32(0),
            reviewerId = r.GetInt32(1),
            reviewerName = r.GetString(2),
            reviewedId = r.GetInt32(3),
            reviewedName = r.GetString(4),
            rating10 = r.GetDecimal(5),
            isMvpVote = r.GetBoolean(6),
            comment = r.IsDBNull(7) ? null : r.GetString(7),
            submittedAt = r.GetDateTime(8).ToString("yyyy-MM-dd HH:mm")
        }, [new SqlParameter("@matchId", id)], logToDb: false);

        const string poolSql = @"
SELECT
    msp.pool_id,
    msp.player_id,
    u.full_name,
    u.username,
    ISNULL(pp.preferred_position, 'MID') AS preferred_position,
    ISNULL(pp.overall_rating, 70) AS overall_rating,
    ISNULL(pp.reliability_score, 100) AS reliability_score,
    ISNULL(pp.district, N'Buca') AS district,
    pp.card_name,
    pp.card_position,
    ISNULL(pp.nationality, 'TR') AS nationality,
    pp.avatar_url,
    ISNULL(pp.avatar_zoom, 1.00) AS avatar_zoom,
    ISNULL(pp.avatar_offset_x, 0) AS avatar_offset_x,
    ISNULL(pp.avatar_offset_y, 0) AS avatar_offset_y,
    ISNULL(pp.pace_rating, 70) AS pace_rating,
    ISNULL(pp.shooting_rating, 70) AS shooting_rating,
    ISNULL(pp.passing_rating, 70) AS passing_rating,
    ISNULL(pp.dribbling_rating, 70) AS dribbling_rating,
    ISNULL(pp.defending_rating, 70) AS defending_rating,
    ISNULL(pp.physical_rating, 70) AS physical_rating,
    msp.joined_at
FROM dbo.Match_Squad_Pool msp
INNER JOIN dbo.Users u ON u.user_id = msp.player_id
INNER JOIN dbo.Player_Profiles pp ON pp.player_id = msp.player_id
WHERE msp.match_id = @matchId
ORDER BY msp.joined_at ASC, msp.pool_id ASC;";

        var pool = await db.QueryAsync("MATCH-POOL-LIST", poolSql, r =>
        {
            byte pace = r.GetByte(15);
            byte shooting = r.GetByte(16);
            byte passing = r.GetByte(17);
            byte dribbling = r.GetByte(18);
            byte defending = r.GetByte(19);
            byte physical = r.GetByte(20);
            byte overall = r.GetByte(5);
            int selfBase = UsernameHelper.ComputeSelfBaseOvr(pace, shooting, passing, dribbling, defending, physical);
            return new
            {
                poolId = r.GetInt32(0),
                playerId = r.GetInt32(1),
                fullName = r.GetString(2),
                username = r.GetString(3),
                preferredPosition = r.GetString(4),
                overallRating = overall,
                reliabilityScore = r.GetByte(6),
                district = r.GetString(7),
                cardName = r.IsDBNull(8) ? r.GetString(2).ToUpperInvariant() : r.GetString(8),
                cardPosition = r.IsDBNull(9) ? r.GetString(4) : r.GetString(9),
                nationality = r.GetString(10),
                avatarUrl = r.IsDBNull(11) ? null : r.GetString(11),
                avatarZoom = r.GetDecimal(12),
                avatarOffsetX = r.GetInt16(13),
                avatarOffsetY = r.GetInt16(14),
                paceRating = pace,
                shootingRating = shooting,
                passingRating = passing,
                dribblingRating = dribbling,
                defendingRating = defending,
                physicalRating = physical,
                selfBaseOvr = selfBase,
                ovrDelta = UsernameHelper.ComputeOvrDelta(overall, selfBase),
                joinedAt = r.GetDateTime(21).ToString("yyyy-MM-dd HH:mm")
            };
        }, [new SqlParameter("@matchId", id)], logToDb: false);

        bool hasValidInvite = !string.IsNullOrWhiteSpace(invite) &&
                              !string.IsNullOrWhiteSpace(actualInviteCode) &&
                              string.Equals(invite.Trim(), actualInviteCode, StringComparison.OrdinalIgnoreCase);
        bool viewerInMatch = viewerUserId > 0 &&
                             (rawSummary.organizerId == viewerUserId ||
                              roster.Any(x => x.playerId == viewerUserId) ||
                              pool.Any(x => x.playerId == viewerUserId));

        var summary = new
        {
            rawSummary.matchId,
            rawSummary.matchStatus,
            rawSummary.reservationDate,
            rawSummary.capacityFormat,
            rawSummary.maxPlayers,
            rawSummary.totalPrice,
            rawSummary.teamAName,
            rawSummary.teamAFormation,
            rawSummary.teamBName,
            rawSummary.teamBFormation,
            rawSummary.teamACount,
            rawSummary.teamBCount,
            rawSummary.teamAAvgRating,
            rawSummary.teamBAvgRating,
            rawSummary.allocatedFeeSum,
            rawSummary.teamAScore,
            rawSummary.teamBScore,
            rawSummary.mvpName,
            rawSummary.facilityName,
            rawSummary.pitchName,
            rawSummary.startTime,
            rawSummary.teamSize,
            rawSummary.organizerId,
            rawSummary.organizerName,
            rawSummary.district,
            rawSummary.endTime,
            rawSummary.reservationStatus,
            rawSummary.isPast,
            inviteCode = (viewerInMatch || hasValidInvite) ? actualInviteCode : null,
            canJoinViaInvite = hasValidInvite
        };

        return Ok(new { summary, roster, pool, reviews });
    }

    [HttpPut("{id:int}/tactics")]
    public async Task<IActionResult> UpdateMatchTactics(int id, [FromBody] UpdateMatchTacticsRequest req)
    {
        if (!TokenService.TryValidate(Request, out int userId, out _))
        {
            return Unauthorized(new { error = "Maç taktiğini güncellemek için giriş yapmalısınız." });
        }

        var ownership = await GetMatchOwnershipAsync(id);
        if (!ownership.Found)
        {
            return NotFound(new { error = "Maç bulunamadı." });
        }
        bool isOrganizer = ownership.OrganizerId == userId;
        var cap = isOrganizer ? (IsCaptainA: true, IsCaptainB: true) : await GetUserCaptainSidesAsync(id, userId);
        if (!isOrganizer && !cap.IsCaptainA && !cap.IsCaptainB)
        {
            return StatusCode(403, new { error = "Yalnızca maçı rezerve eden kişi veya atanan takım kaptanları dizilişi değiştirebilir." });
        }
        if (ownership.MatchStatus is "Completed" or "Cancelled" || ownership.ReservationStatus == "Cancelled")
        {
            return Conflict(new { error = "Tamamlanmış veya iptal edilmiş maç üzerinde değişiklik yapılamaz." });
        }

        if (isOrganizer && !AllowedTeamSizes.Contains(req.TeamSize))
        {
            return BadRequest(new { error = "Desteklenen takım formatları: 5v5, 6v6, 7v7, 8v8, 9v9, 10v10 ve 11v11." });
        }

        string formA = string.IsNullOrWhiteSpace(req.TeamAFormation) ? "2-3-1" : req.TeamAFormation.Trim();
        string formB = string.IsNullOrWhiteSpace(req.TeamBFormation) ? "2-3-1" : req.TeamBFormation.Trim();
        if (formA.Length > 15) formA = formA[..15];
        if (formB.Length > 15) formB = formB[..15];

        if (isOrganizer)
        {
            const string countsSql = @"
SELECT
    SUM(CASE WHEN team_side = 'A' THEN 1 ELSE 0 END) AS team_a_count,
    SUM(CASE WHEN team_side = 'B' THEN 1 ELSE 0 END) AS team_b_count
FROM dbo.Match_Rosters
WHERE match_id = @matchId;";

            var countRows = await db.QueryAsync(
                "MATCH-TACTICS-CHK",
                countsSql,
                r => (A: r.IsDBNull(0) ? 0 : r.GetInt32(0), B: r.IsDBNull(1) ? 0 : r.GetInt32(1)),
                [new SqlParameter("@matchId", id)],
                logToDb: false);
            var sideCounts = countRows.FirstOrDefault();

            if (sideCounts.A > req.TeamSize || sideCounts.B > req.TeamSize)
            {
                return BadRequest(new
                {
                    error = $"Kadroda şu an A takımında {sideCounts.A}, B takımında {sideCounts.B} oyuncu bulunuyor. {req.TeamSize}v{req.TeamSize} formatına geçmeden önce fazla oyuncuları sahadan çıkarın."
                });
            }

            string? nameA = string.IsNullOrWhiteSpace(req.TeamAName) ? null : req.TeamAName.Trim();
            string? nameB = string.IsNullOrWhiteSpace(req.TeamBName) ? null : req.TeamBName.Trim();
            if (nameA is not null && nameA.Length > 80) nameA = nameA[..80];
            if (nameB is not null && nameB.Length > 80) nameB = nameB[..80];

            const string updateSql = @"
UPDATE dbo.Matches
SET team_size = @teamSize,
    team_a_formation = @formA,
    team_b_formation = @formB,
    team_a_name = ISNULL(@nameA, team_a_name),
    team_b_name = ISNULL(@nameB, team_b_name)
WHERE match_id = @matchId;";

            await db.ExecuteNonQueryAsync(
                "MATCH-TACTICS-UPDATE",
                updateSql,
                [
                    new SqlParameter("@matchId", id),
                    new SqlParameter("@teamSize", req.TeamSize),
                    new SqlParameter("@formA", formA),
                    new SqlParameter("@formB", formB),
                    new SqlParameter("@nameA", (object?)nameA ?? DBNull.Value),
                    new SqlParameter("@nameB", (object?)nameB ?? DBNull.Value)
                ],
                userId: userId);
        }
        else
        {
            const string capUpdateSql = @"
UPDATE dbo.Matches
SET team_a_formation = CASE WHEN @capA = 1 THEN @formA ELSE team_a_formation END,
    team_b_formation = CASE WHEN @capB = 1 THEN @formB ELSE team_b_formation END
WHERE match_id = @matchId;";

            await db.ExecuteNonQueryAsync(
                "MATCH-TACTICS-CAP",
                capUpdateSql,
                [
                    new SqlParameter("@matchId", id),
                    new SqlParameter("@capA", cap.IsCaptainA ? 1 : 0),
                    new SqlParameter("@capB", cap.IsCaptainB ? 1 : 0),
                    new SqlParameter("@formA", formA),
                    new SqlParameter("@formB", formB)
                ],
                userId: userId);
        }

        return await GetMatchDetail(id);
    }

    [HttpPut("{id:int}/slot")]
    public async Task<IActionResult> AssignMatchSlot(int id, [FromBody] AssignMatchSlotRequest req)
    {
        if (!TokenService.TryValidate(Request, out int userId, out _))
        {
            return Unauthorized(new { error = "Kadroya oyuncu eklemek için giriş yapmalısınız." });
        }

        var ownership = await GetMatchOwnershipAsync(id);
        if (!ownership.Found)
        {
            return NotFound(new { error = "Maç bulunamadı." });
        }
        string teamSide = req.TeamSide?.Trim().ToUpperInvariant() ?? "";
        if (teamSide is not ("A" or "B"))
        {
            return BadRequest(new { error = "Takım tarafı A veya B olmalıdır." });
        }

        bool isOrganizer = ownership.OrganizerId == userId;
        var cap = isOrganizer ? (IsCaptainA: true, IsCaptainB: true) : await GetUserCaptainSidesAsync(id, userId);
        bool canEditTargetSide = isOrganizer || (teamSide == "A" ? cap.IsCaptainA : cap.IsCaptainB);
        if (!canEditTargetSide)
        {
            return StatusCode(403, new { error = "Yalnızca maç organizatörü veya bu takımın kaptanı slot düzenleyebilir." });
        }
        if (ownership.MatchStatus is "Completed" or "Cancelled" || ownership.ReservationStatus == "Cancelled")
        {
            return Conflict(new { error = "Tamamlanmış veya iptal edilmiş maç kadrosu değiştirilemez." });
        }

        string slotKey = (req.SlotKey ?? string.Empty).Trim();
        if (string.IsNullOrWhiteSpace(slotKey) || slotKey.Length > 15)
        {
            return BadRequest(new { error = "Geçerli bir pozisyon slotu seçilmelidir." });
        }

        // Verify req.PlayerId is organizer self, accepted friend, in squad pool, or already in this match
        if (req.PlayerId != userId)
        {
            int low = Math.Min(userId, req.PlayerId);
            int high = Math.Max(userId, req.PlayerId);
            const string eligSql = @"
SELECT
    CASE
        WHEN EXISTS (SELECT 1 FROM dbo.Friendships WHERE user_low = @low AND user_high = @high AND status = 'Accepted')
          OR EXISTS (SELECT 1 FROM dbo.Match_Rosters WHERE match_id = @matchId AND player_id = @targetId)
          OR EXISTS (SELECT 1 FROM dbo.Match_Squad_Pool WHERE match_id = @matchId AND player_id = @targetId)
        THEN 1 ELSE 0
    END;";
            int allowed = await db.ExecuteScalarAsync<int>(
                "MATCH-SLOT-ELIG",
                eligSql,
                [
                    new SqlParameter("@low", low),
                    new SqlParameter("@high", high),
                    new SqlParameter("@matchId", id),
                    new SqlParameter("@targetId", req.PlayerId)
                ],
                userId: userId);

            if (allowed == 0)
            {
                return BadRequest(new { error = "Maç kadrosuna yalnızca kendinizi, arkadaşlarınızı veya maç havuzundaki oyuncuları ekleyebilirsiniz." });
            }
        }

        var sw = Stopwatch.StartNew();
        try
        {
            await using var conn = await db.OpenConnectionAsync();
            await using var tx = (SqlTransaction)await conn.BeginTransactionAsync();

            // Check existing player placement in this match
            int? existingRosterId = null;
            string? existingSide = null;
            string? existingPos = null;
            const string findPlayerSql = "SELECT roster_id, team_side, tactical_position FROM dbo.Match_Rosters WHERE match_id = @matchId AND player_id = @playerId;";
            await using (var cmd = new SqlCommand(findPlayerSql, conn, tx))
            {
                cmd.Parameters.AddWithValue("@matchId", id);
                cmd.Parameters.AddWithValue("@playerId", req.PlayerId);
                await using var rdr = await cmd.ExecuteReaderAsync();
                if (await rdr.ReadAsync())
                {
                    existingRosterId = rdr.GetInt32(0);
                    existingSide = rdr.GetString(1);
                    existingPos = rdr.GetString(2);
                }
            }

            // Check target slot occupant
            int? occupantRosterId = null;
            int? occupantPlayerId = null;
            const string findOccupantSql = "SELECT roster_id, player_id FROM dbo.Match_Rosters WHERE match_id = @matchId AND team_side = @side AND tactical_position = @pos;";
            await using (var cmd = new SqlCommand(findOccupantSql, conn, tx))
            {
                cmd.Parameters.AddWithValue("@matchId", id);
                cmd.Parameters.AddWithValue("@side", teamSide);
                cmd.Parameters.AddWithValue("@pos", slotKey);
                await using var rdr = await cmd.ExecuteReaderAsync();
                if (await rdr.ReadAsync())
                {
                    occupantRosterId = rdr.GetInt32(0);
                    occupantPlayerId = rdr.GetInt32(1);
                }
            }

            // Count players currently on target side
            int sideCount;
            const string sideCountSql = "SELECT COUNT(1) FROM dbo.Match_Rosters WHERE match_id = @matchId AND team_side = @side;";
            await using (var cmd = new SqlCommand(sideCountSql, conn, tx))
            {
                cmd.Parameters.AddWithValue("@matchId", id);
                cmd.Parameters.AddWithValue("@side", teamSide);
                sideCount = Convert.ToInt32(await cmd.ExecuteScalarAsync());
            }

            if (existingRosterId.HasValue && occupantRosterId.HasValue && existingRosterId.Value == occupantRosterId.Value)
            {
                // Already in exact slot; nothing to change
            }
            else if (existingRosterId.HasValue && occupantRosterId.HasValue)
            {
                // Swap existing player and occupant cleanly avoiding UQ_MR_SidePosition
                const string step1 = "UPDATE dbo.Match_Rosters SET tactical_position = '__SWAP__' WHERE roster_id = @rid;";
                const string step2 = "UPDATE dbo.Match_Rosters SET team_side = @newSide, tactical_position = @newPos WHERE roster_id = @rid;";

                await using (var c1 = new SqlCommand(step1, conn, tx))
                {
                    c1.Parameters.AddWithValue("@rid", existingRosterId.Value);
                    await c1.ExecuteNonQueryAsync();
                }
                await using (var c2 = new SqlCommand(step2, conn, tx))
                {
                    c2.Parameters.AddWithValue("@rid", occupantRosterId.Value);
                    c2.Parameters.AddWithValue("@newSide", existingSide!);
                    c2.Parameters.AddWithValue("@newPos", existingPos!);
                    await c2.ExecuteNonQueryAsync();
                }
                await using (var c3 = new SqlCommand(step2, conn, tx))
                {
                    c3.Parameters.AddWithValue("@rid", existingRosterId.Value);
                    c3.Parameters.AddWithValue("@newSide", teamSide);
                    c3.Parameters.AddWithValue("@newPos", slotKey);
                    await c3.ExecuteNonQueryAsync();
                }
            }
            else if (existingRosterId.HasValue)
            {
                // Move existing player into empty target slot
                if (existingSide != teamSide && sideCount >= ownership.TeamSize)
                {
                    await tx.RollbackAsync();
                    return BadRequest(new { error = $"{teamSide} takımı seçili {ownership.TeamSize}v{ownership.TeamSize} kapasitesine ulaştı." });
                }

                const string moveSql = @"
UPDATE dbo.Match_Rosters
SET is_captain = CASE WHEN team_side = @side THEN is_captain ELSE 0 END,
    team_side = @side,
    tactical_position = @pos
WHERE roster_id = @rid;";
                await using var cmd = new SqlCommand(moveSql, conn, tx);
                cmd.Parameters.AddWithValue("@rid", existingRosterId.Value);
                cmd.Parameters.AddWithValue("@side", teamSide);
                cmd.Parameters.AddWithValue("@pos", slotKey);
                await cmd.ExecuteNonQueryAsync();
            }
            else if (occupantRosterId.HasValue)
            {
                // Replace occupant in target slot with new player, moving displaced player to squad pool
                const string replaceSql = @"
UPDATE dbo.Match_Rosters
SET player_id = @playerId,
    is_captain = CASE WHEN @playerId = @organizerId THEN 1 ELSE 0 END,
    recruitment_source = 'Invited'
WHERE roster_id = @rid;";
                await using (var cmd = new SqlCommand(replaceSql, conn, tx))
                {
                    cmd.Parameters.AddWithValue("@rid", occupantRosterId.Value);
                    cmd.Parameters.AddWithValue("@playerId", req.PlayerId);
                    cmd.Parameters.AddWithValue("@organizerId", ownership.OrganizerId);
                    await cmd.ExecuteNonQueryAsync();
                }

                if (occupantPlayerId.HasValue && occupantPlayerId.Value != req.PlayerId)
                {
                    const string restorePoolSql = @"
IF EXISTS (SELECT 1 FROM dbo.Player_Profiles WHERE player_id = @displacedId)
AND NOT EXISTS (SELECT 1 FROM dbo.Match_Squad_Pool WHERE match_id = @matchId AND player_id = @displacedId)
BEGIN
    INSERT INTO dbo.Match_Squad_Pool (match_id, player_id) VALUES (@matchId, @displacedId);
END;";
                    await using var poolCmd = new SqlCommand(restorePoolSql, conn, tx);
                    poolCmd.Parameters.AddWithValue("@matchId", id);
                    poolCmd.Parameters.AddWithValue("@displacedId", occupantPlayerId.Value);
                    await poolCmd.ExecuteNonQueryAsync();
                }
            }
            else
            {
                // Insert new player into empty target slot
                if (sideCount >= ownership.TeamSize)
                {
                    await tx.RollbackAsync();
                    return BadRequest(new { error = $"{teamSide} takımı seçili {ownership.TeamSize}v{ownership.TeamSize} kapasitesine ulaştı." });
                }

                const string insertSql = @"
INSERT INTO dbo.Match_Rosters
    (match_id, player_id, team_side, tactical_position, is_captain, recruitment_source, allocated_fee_share, payment_status)
VALUES
    (@matchId, @playerId, @side, @pos, @isCap, 'Invited', 0.00, 'Unpaid');";
                await using var cmd = new SqlCommand(insertSql, conn, tx);
                cmd.Parameters.AddWithValue("@matchId", id);
                cmd.Parameters.AddWithValue("@playerId", req.PlayerId);
                cmd.Parameters.AddWithValue("@side", teamSide);
                cmd.Parameters.AddWithValue("@pos", slotKey);
                cmd.Parameters.AddWithValue("@isCap", req.PlayerId == ownership.OrganizerId);
                await cmd.ExecuteNonQueryAsync();
            }

            // Remove placed player from squad pool if present
            const string clearPoolSql = "DELETE FROM dbo.Match_Squad_Pool WHERE match_id = @matchId AND player_id = @playerId;";
            await using (var delPoolCmd = new SqlCommand(clearPoolSql, conn, tx))
            {
                delPoolCmd.Parameters.AddWithValue("@matchId", id);
                delPoolCmd.Parameters.AddWithValue("@playerId", req.PlayerId);
                await delPoolCmd.ExecuteNonQueryAsync();
            }

            await using (var feeCmd = new SqlCommand("dbo.sp_RecalculateMatchSplitFees", conn, tx) { CommandType = CommandType.StoredProcedure })
            {
                feeCmd.Parameters.AddWithValue("@match_id", id);
                await feeCmd.ExecuteNonQueryAsync();
            }

            await tx.CommitAsync();
            sw.Stop();
            await db.RecordExternalExecutionAsync(
                "MATCH-SLOT-ASSIGN",
                $"ASSIGN/MOVE match_id={id} player_id={req.PlayerId} side={teamSide} slot={slotKey}",
                [new SqlParameter("@matchId", id), new SqlParameter("@playerId", req.PlayerId)],
                sw.ElapsedMilliseconds,
                userId);

            return await GetMatchDetail(id);
        }
        catch (SqlException ex) when (ex.Number is 3609 or 50003 or 50004 or 2601 or 2627 or 547)
        {
            sw.Stop();
            await db.RecordExternalExecutionAsync("MATCH-SLOT:ERR", ex.Message, [new SqlParameter("@matchId", id)], sw.ElapsedMilliseconds, userId);
            return Conflict(new { error = MapMatchSqlError(ex), errorNumber = ex.Number });
        }
    }

    [HttpDelete("{id:int}/roster/{rosterId:int}")]
    public async Task<IActionResult> RemoveRosterPlayer(int id, int rosterId, [FromQuery] bool moveToPool = false)
    {
        if (!TokenService.TryValidate(Request, out int userId, out _))
        {
            return Unauthorized(new { error = "Kadro düzenlemek için giriş yapmalısınız." });
        }

        var ownership = await GetMatchOwnershipAsync(id);
        if (!ownership.Found)
        {
            return NotFound(new { error = "Maç bulunamadı." });
        }
        if (ownership.MatchStatus is "Completed" or "Cancelled" || ownership.ReservationStatus == "Cancelled")
        {
            return Conflict(new { error = "Tamamlanmış veya iptal edilmiş maç kadrosundan oyuncu çıkarılamaz." });
        }

        var targetRows = await db.QueryAsync(
            "MATCH-SLOT-TARGET",
            "SELECT player_id, team_side FROM dbo.Match_Rosters WHERE match_id = @matchId AND roster_id = @rosterId;",
            r => new { playerId = r.GetInt32(0), teamSide = r.GetString(1) },
            [new SqlParameter("@matchId", id), new SqlParameter("@rosterId", rosterId)],
            logToDb: false);

        var target = targetRows.FirstOrDefault();
        if (target is null)
        {
            return NotFound(new { error = "Kadrodaki oyuncu kaydı bulunamadı." });
        }

        bool isOrganizer = ownership.OrganizerId == userId;
        var cap = isOrganizer ? (IsCaptainA: true, IsCaptainB: true) : await GetUserCaptainSidesAsync(id, userId);
        bool canRemove = isOrganizer || (target.teamSide == "A" ? cap.IsCaptainA : cap.IsCaptainB);
        if (!canRemove)
        {
            return StatusCode(403, new { error = "Yalnızca maç organizatörü veya bu takımın kaptanı oyuncuyu kadrodan çıkarabilir." });
        }

        const string sql = @"
IF @moveToPool = 1
   AND EXISTS (SELECT 1 FROM dbo.Player_Profiles WHERE player_id = @playerId)
   AND NOT EXISTS (SELECT 1 FROM dbo.Match_Squad_Pool WHERE match_id = @matchId AND player_id = @playerId)
BEGIN
    INSERT INTO dbo.Match_Squad_Pool (match_id, player_id) VALUES (@matchId, @playerId);
END;

DELETE FROM dbo.Match_Rosters
WHERE match_id = @matchId AND roster_id = @rosterId;
EXEC dbo.sp_RecalculateMatchSplitFees @match_id = @matchId;";

        await db.ExecuteNonQueryAsync(
            moveToPool ? "MATCH-SLOT-TOPOOL" : "MATCH-SLOT-REMOVE",
            sql,
            [
                new SqlParameter("@matchId", id),
                new SqlParameter("@rosterId", rosterId),
                new SqlParameter("@playerId", target.playerId),
                new SqlParameter("@moveToPool", moveToPool ? 1 : 0)
            ],
            userId: userId);

        return await GetMatchDetail(id);
    }

    [HttpPost("{id:int}/pool/join")]
    public async Task<IActionResult> JoinMatchPool(int id, [FromBody] JoinMatchPoolRequest? req = null)
    {
        if (!TokenService.TryValidate(Request, out int userId, out string role))
        {
            return Unauthorized(new { error = "Kadro havuzuna katılmak için giriş yapmalısınız." });
        }

        if (role is "Admin" or "Facility_Owner")
        {
            return BadRequest(new { error = "Yönetici ve tesis sahibi hesapları oyuncu kadrosuna katılamaz." });
        }

        var ownership = await GetMatchOwnershipAsync(id);
        if (!ownership.Found)
        {
            return NotFound(new { error = "Maç bulunamadı." });
        }
        if (ownership.IsPast || ownership.MatchStatus is "Completed" or "Cancelled" || ownership.ReservationStatus == "Cancelled")
        {
            return Conflict(new { error = "Geçmiş, tamamlanmış veya iptal edilmiş maçın kadro havuzuna katılınamaz." });
        }

        int hasProfile = await db.ExecuteScalarAsync<int>(
            "POOL-PROF-CHK",
            "SELECT COUNT(1) FROM dbo.Player_Profiles WHERE player_id = @uid;",
            [new SqlParameter("@uid", userId)],
            userId: userId,
            logToDb: false);
        if (hasProfile == 0)
        {
            return BadRequest(new { error = "Kadro havuzuna katılmak için aktif bir oyuncu profiline sahip olmalısınız." });
        }

        string? inviteTrim = string.IsNullOrWhiteSpace(req?.InviteCode) ? null : req!.InviteCode!.Trim();
        bool hasValidInvite = inviteTrim is not null &&
                              string.Equals(inviteTrim, ownership.InviteCode, StringComparison.OrdinalIgnoreCase);

        if (!hasValidInvite && userId != ownership.OrganizerId)
        {
            int low = Math.Min(userId, ownership.OrganizerId);
            int high = Math.Max(userId, ownership.OrganizerId);
            int relCount = await db.ExecuteScalarAsync<int>(
                "POOL-REL-CHK",
                @"
SELECT
    CASE
        WHEN EXISTS (SELECT 1 FROM dbo.Friendships WHERE user_low = @low AND user_high = @high AND status = 'Accepted')
          OR EXISTS (SELECT 1 FROM dbo.Match_Rosters WHERE match_id = @matchId AND player_id = @uid)
          OR EXISTS (SELECT 1 FROM dbo.Match_Squad_Pool WHERE match_id = @matchId AND player_id = @uid)
        THEN 1 ELSE 0
    END;",
                [
                    new SqlParameter("@low", low),
                    new SqlParameter("@high", high),
                    new SqlParameter("@matchId", id),
                    new SqlParameter("@uid", userId)
                ],
                userId: userId,
                logToDb: false);

            if (relCount == 0)
            {
                return StatusCode(403, new { error = "Bu maçın kadro havuzuna katılmak için geçerli maç davet linkine veya organizatör arkadaşlığına sahip olmalısınız." });
            }
        }

        var sw = Stopwatch.StartNew();
        await using var conn = await db.OpenConnectionAsync();
        await using var tx = (SqlTransaction)await conn.BeginTransactionAsync();

        int deletedFromRoster;
        await using (var delCmd = new SqlCommand(
            "DELETE FROM dbo.Match_Rosters WHERE match_id = @matchId AND player_id = @playerId;",
            conn,
            tx))
        {
            delCmd.Parameters.AddWithValue("@matchId", id);
            delCmd.Parameters.AddWithValue("@playerId", userId);
            deletedFromRoster = await delCmd.ExecuteNonQueryAsync();
        }

        if (deletedFromRoster > 0)
        {
            await using var feeCmd = new SqlCommand("dbo.sp_RecalculateMatchSplitFees", conn, tx)
            {
                CommandType = CommandType.StoredProcedure
            };
            feeCmd.Parameters.AddWithValue("@match_id", id);
            await feeCmd.ExecuteNonQueryAsync();
        }

        const string insertPoolSql = @"
IF NOT EXISTS (SELECT 1 FROM dbo.Match_Squad_Pool WHERE match_id = @matchId AND player_id = @playerId)
BEGIN
    INSERT INTO dbo.Match_Squad_Pool (match_id, player_id) VALUES (@matchId, @playerId);
END;";
        await using (var poolCmd = new SqlCommand(insertPoolSql, conn, tx))
        {
            poolCmd.Parameters.AddWithValue("@matchId", id);
            poolCmd.Parameters.AddWithValue("@playerId", userId);
            await poolCmd.ExecuteNonQueryAsync();
        }

        await tx.CommitAsync();
        sw.Stop();
        await db.RecordExternalExecutionAsync(
            "MATCH-POOL-JOIN",
            $"JOIN POOL match_id={id} player_id={userId}",
            [new SqlParameter("@matchId", id), new SqlParameter("@playerId", userId)],
            sw.ElapsedMilliseconds,
            userId);

        return await GetMatchDetail(id, inviteTrim ?? (hasValidInvite ? ownership.InviteCode : null));
    }

    [HttpDelete("{id:int}/pool/{playerId:int}")]
    public async Task<IActionResult> LeaveMatchPool(int id, int playerId)
    {
        if (!TokenService.TryValidate(Request, out int userId, out _))
        {
            return Unauthorized(new { error = "Havuz işlemi için giriş yapmalısınız." });
        }

        var ownership = await GetMatchOwnershipAsync(id);
        if (!ownership.Found)
        {
            return NotFound(new { error = "Maç bulunamadı." });
        }
        bool isOrganizer = userId == ownership.OrganizerId;
        var cap = (userId == playerId || isOrganizer)
            ? (IsCaptainA: false, IsCaptainB: false)
            : await GetUserCaptainSidesAsync(id, userId);
        if (userId != playerId && !isOrganizer && !cap.IsCaptainA && !cap.IsCaptainB)
        {
            return StatusCode(403, new { error = "Yalnızca kendi havuz kaydınızı, organizatör veya takım kaptanıysanız havuz oyuncularını çıkarabilirsiniz." });
        }

        await db.ExecuteNonQueryAsync(
            "MATCH-POOL-LEAVE",
            "DELETE FROM dbo.Match_Squad_Pool WHERE match_id = @matchId AND player_id = @playerId;",
            [new SqlParameter("@matchId", id), new SqlParameter("@playerId", playerId)],
            userId: userId);

        return await GetMatchDetail(id);
    }

    [HttpPut("{id:int}/captain")]
    public async Task<IActionResult> AssignMatchCaptain(int id, [FromBody] AssignMatchCaptainRequest req)
    {
        if (!TokenService.TryValidate(Request, out int userId, out _))
        {
            return Unauthorized(new { error = "Kaptan atamak için giriş yapmalısınız." });
        }

        var ownership = await GetMatchOwnershipAsync(id);
        if (!ownership.Found)
        {
            return NotFound(new { error = "Maç bulunamadı." });
        }
        if (ownership.OrganizerId != userId)
        {
            return StatusCode(403, new { error = "Yalnızca halı sahayı rezerve eden organizatör kaptan ataması yapabilir." });
        }
        if (ownership.MatchStatus is "Completed" or "Cancelled" || ownership.ReservationStatus == "Cancelled")
        {
            return Conflict(new { error = "Tamamlanmış veya iptal edilmiş maçta kaptan değiştirilemez." });
        }

        string side = (req.TeamSide ?? string.Empty).Trim().ToUpperInvariant();
        if (side is not ("A" or "B"))
        {
            return BadRequest(new { error = "Takım tarafı A veya B olmalıdır." });
        }

        int exists = await db.ExecuteScalarAsync<int>(
            "MATCH-CAP-EXIST",
            "SELECT COUNT(*) FROM dbo.Match_Rosters WHERE match_id = @matchId AND player_id = @pid AND team_side = @side;",
            [new SqlParameter("@matchId", id), new SqlParameter("@pid", req.PlayerId), new SqlParameter("@side", side)],
            logToDb: false);

        if (exists == 0)
        {
            return BadRequest(new { error = "Kaptan olarak atanacak oyuncu önce bu takımın kadrosunda yer almalıdır." });
        }

        const string sql = @"
IF @isCap = 1
BEGIN
    UPDATE dbo.Match_Rosters
    SET is_captain = 0
    WHERE match_id = @matchId AND team_side = @side;

    UPDATE dbo.Match_Rosters
    SET is_captain = 1
    WHERE match_id = @matchId AND team_side = @side AND player_id = @pid;
END
ELSE
BEGIN
    UPDATE dbo.Match_Rosters
    SET is_captain = 0
    WHERE match_id = @matchId AND team_side = @side AND player_id = @pid;
END;";

        await db.ExecuteNonQueryAsync(
            "MATCH-CAP-SET",
            sql,
            [
                new SqlParameter("@matchId", id),
                new SqlParameter("@side", side),
                new SqlParameter("@pid", req.PlayerId),
                new SqlParameter("@isCap", req.IsCaptain ? 1 : 0)
            ],
            userId: userId);

        return await GetMatchDetail(id);
    }

    [HttpPost("{id:int}/pool/add")]
    public async Task<IActionResult> AddPlayerToPool(int id, [FromBody] AddPlayerToPoolRequest req)
    {
        if (!TokenService.TryValidate(Request, out int userId, out _))
        {
            return Unauthorized(new { error = "Havuza oyuncu aktarmak için giriş yapmalısınız." });
        }

        var ownership = await GetMatchOwnershipAsync(id);
        if (!ownership.Found)
        {
            return NotFound(new { error = "Maç bulunamadı." });
        }
        if (ownership.IsPast || ownership.MatchStatus is "Completed" or "Cancelled" || ownership.ReservationStatus == "Cancelled")
        {
            return Conflict(new { error = "Geçmiş, tamamlanmış veya iptal edilmiş maçın havuzuna oyuncu eklenemez." });
        }

        bool isOrganizer = ownership.OrganizerId == userId;
        var cap = isOrganizer ? (IsCaptainA: true, IsCaptainB: true) : await GetUserCaptainSidesAsync(id, userId);
        if (!isOrganizer && !cap.IsCaptainA && !cap.IsCaptainB)
        {
            return StatusCode(403, new { error = "Yalnızca maç organizatörü veya atanan takım kaptanları havuza oyuncu aktarabilir." });
        }

        if (req.PlayerId <= 0)
        {
            return BadRequest(new { error = "Geçerli bir oyuncu seçilmelidir." });
        }

        var roleRows = await db.QueryAsync(
            "MATCH-POOL-ROLE",
            @"SELECT u.role, CASE WHEN EXISTS (SELECT 1 FROM dbo.Player_Profiles pp WHERE pp.player_id = u.user_id) THEN 1 ELSE 0 END
              FROM dbo.Users u WHERE u.user_id = @pid AND u.is_active = 1;",
            r => new { role = r.GetString(0), hasProfile = r.GetInt32(1) == 1 },
            [new SqlParameter("@pid", req.PlayerId)],
            logToDb: false);

        var target = roleRows.FirstOrDefault();
        if (target is null || !target.hasProfile || target.role is "Admin" or "Facility_Owner")
        {
            return BadRequest(new { error = "Seçilen hesap aktif bir oyuncu hesabı değildir." });
        }

        if (req.PlayerId != userId)
        {
            int low = Math.Min(userId, req.PlayerId);
            int high = Math.Max(userId, req.PlayerId);
            int allowed = await db.ExecuteScalarAsync<int>(
                "MATCH-POOL-ELIG",
                @"SELECT CASE
                      WHEN EXISTS (SELECT 1 FROM dbo.Friendships WHERE user_low = @low AND user_high = @high AND status = 'Accepted')
                        OR EXISTS (SELECT 1 FROM dbo.Match_Rosters WHERE match_id = @matchId AND player_id = @pid)
                      THEN 1 ELSE 0 END;",
                [
                    new SqlParameter("@low", low),
                    new SqlParameter("@high", high),
                    new SqlParameter("@matchId", id),
                    new SqlParameter("@pid", req.PlayerId)
                ],
                logToDb: false);

            if (allowed == 0)
            {
                return StatusCode(403, new { error = "Havuza yalnızca onaylı arkadaşlarınızı veya kadrodaki oyuncuları aktarabilirsiniz." });
            }
        }

        const string transferSql = @"
IF EXISTS (SELECT 1 FROM dbo.Match_Rosters WHERE match_id = @matchId AND player_id = @pid)
BEGIN
    DELETE FROM dbo.Match_Rosters WHERE match_id = @matchId AND player_id = @pid;
    EXEC dbo.sp_RecalculateMatchSplitFees @match_id = @matchId;
END;

IF NOT EXISTS (SELECT 1 FROM dbo.Match_Squad_Pool WHERE match_id = @matchId AND player_id = @pid)
BEGIN
    INSERT INTO dbo.Match_Squad_Pool (match_id, player_id) VALUES (@matchId, @pid);
END;";

        await db.ExecuteNonQueryAsync(
            "MATCH-POOL-ADD",
            transferSql,
            [new SqlParameter("@matchId", id), new SqlParameter("@pid", req.PlayerId)],
            userId: userId);

        return await GetMatchDetail(id);
    }

    [HttpPost("{id:int}/claim-slot")]
    public async Task<IActionResult> ClaimMatchSlot(int id, [FromBody] ClaimMatchSlotRequest req)
    {
        if (!TokenService.TryValidate(Request, out int userId, out string role))
        {
            return Unauthorized(new { error = "Boş slota geçmek için giriş yapmalısınız." });
        }

        if (role is "Admin" or "Facility_Owner")
        {
            return BadRequest(new { error = "Yönetici ve tesis sahibi hesapları saha slotuna geçemez." });
        }

        var ownership = await GetMatchOwnershipAsync(id);
        if (!ownership.Found)
        {
            return NotFound(new { error = "Maç bulunamadı." });
        }
        if (ownership.IsPast || ownership.MatchStatus is "Completed" or "Cancelled" || ownership.ReservationStatus == "Cancelled")
        {
            return Conflict(new { error = "Geçmiş, tamamlanmış veya iptal edilmiş maçta slot seçimi yapılamaz." });
        }

        string teamSide = req.TeamSide?.Trim().ToUpperInvariant() ?? "";
        if (teamSide is not ("A" or "B"))
        {
            return BadRequest(new { error = "Takım tarafı A veya B olmalıdır." });
        }

        string slotKey = (req.SlotKey ?? string.Empty).Trim().ToUpperInvariant();
        if (slotKey.Length > 15 || !IsValidSlotKeyForSide(teamSide, slotKey))
        {
            return BadRequest(new { error = "Lütfen geçerli bir saha pozisyonu seçin." });
        }

        string? inviteTrim = string.IsNullOrWhiteSpace(req.InviteCode) ? null : req.InviteCode.Trim();
        bool hasValidInvite = inviteTrim is not null &&
                              string.Equals(inviteTrim, ownership.InviteCode, StringComparison.OrdinalIgnoreCase);

        if (!hasValidInvite && userId != ownership.OrganizerId)
        {
            int allowed = await db.ExecuteScalarAsync<int>(
                "CLAIM-SLOT-ELIG",
                @"
SELECT
    CASE
        WHEN EXISTS (SELECT 1 FROM dbo.Match_Squad_Pool WHERE match_id = @matchId AND player_id = @uid)
          OR EXISTS (SELECT 1 FROM dbo.Match_Rosters WHERE match_id = @matchId AND player_id = @uid)
        THEN 1 ELSE 0
    END;",
                [new SqlParameter("@matchId", id), new SqlParameter("@uid", userId)],
                userId: userId,
                logToDb: false);

            if (allowed == 0)
            {
                return StatusCode(403, new { error = "Boş slota geçmek için önce geçerli maç davet linkiyle kadro havuzuna katılmalısınız." });
            }
        }

        var sw = Stopwatch.StartNew();
        try
        {
            await using var conn = await db.OpenConnectionAsync();
            await using var tx = (SqlTransaction)await conn.BeginTransactionAsync();

            // Target slot MUST be empty for self-claim
            await using (var occCmd = new SqlCommand(
                "SELECT TOP (1) player_id FROM dbo.Match_Rosters WHERE match_id = @matchId AND team_side = @side AND tactical_position = @pos;",
                conn,
                tx))
            {
                occCmd.Parameters.AddWithValue("@matchId", id);
                occCmd.Parameters.AddWithValue("@side", teamSide);
                occCmd.Parameters.AddWithValue("@pos", slotKey);
                var occObj = await occCmd.ExecuteScalarAsync();
                if (occObj is not null and not DBNull)
                {
                    await tx.RollbackAsync();
                    return Conflict(new { error = "Seçtiğiniz pozisyon az önce başka bir oyuncu tarafından dolduruldu." });
                }
            }

            int? existingRosterId = null;
            string? existingSide = null;
            await using (var selfCmd = new SqlCommand(
                "SELECT roster_id, team_side FROM dbo.Match_Rosters WHERE match_id = @matchId AND player_id = @uid;",
                conn,
                tx))
            {
                selfCmd.Parameters.AddWithValue("@matchId", id);
                selfCmd.Parameters.AddWithValue("@uid", userId);
                await using var rdr = await selfCmd.ExecuteReaderAsync();
                if (await rdr.ReadAsync())
                {
                    existingRosterId = rdr.GetInt32(0);
                    existingSide = rdr.GetString(1);
                }
            }

            int sideCount;
            await using (var cntCmd = new SqlCommand(
                "SELECT COUNT(1) FROM dbo.Match_Rosters WHERE match_id = @matchId AND team_side = @side;",
                conn,
                tx))
            {
                cntCmd.Parameters.AddWithValue("@matchId", id);
                cntCmd.Parameters.AddWithValue("@side", teamSide);
                sideCount = Convert.ToInt32(await cntCmd.ExecuteScalarAsync());
            }

            if (existingRosterId.HasValue)
            {
                if (existingSide != teamSide && sideCount >= ownership.TeamSize)
                {
                    await tx.RollbackAsync();
                    return BadRequest(new { error = $"{teamSide} takımı seçili {ownership.TeamSize}v{ownership.TeamSize} kapasitesine ulaştı." });
                }

                await using var updCmd = new SqlCommand(
                    "UPDATE dbo.Match_Rosters SET team_side = @side, tactical_position = @pos WHERE roster_id = @rid;",
                    conn,
                    tx);
                updCmd.Parameters.AddWithValue("@rid", existingRosterId.Value);
                updCmd.Parameters.AddWithValue("@side", teamSide);
                updCmd.Parameters.AddWithValue("@pos", slotKey);
                await updCmd.ExecuteNonQueryAsync();
            }
            else
            {
                if (sideCount >= ownership.TeamSize)
                {
                    await tx.RollbackAsync();
                    return BadRequest(new { error = $"{teamSide} takımı seçili {ownership.TeamSize}v{ownership.TeamSize} kapasitesine ulaştı." });
                }

                await using var insCmd = new SqlCommand(@"
INSERT INTO dbo.Match_Rosters
    (match_id, player_id, team_side, tactical_position, is_captain, recruitment_source, allocated_fee_share, payment_status)
VALUES
    (@matchId, @uid, @side, @pos, @isCap, 'Invited', 0.00, 'Unpaid');", conn, tx);
                insCmd.Parameters.AddWithValue("@matchId", id);
                insCmd.Parameters.AddWithValue("@uid", userId);
                insCmd.Parameters.AddWithValue("@side", teamSide);
                insCmd.Parameters.AddWithValue("@pos", slotKey);
                insCmd.Parameters.AddWithValue("@isCap", userId == ownership.OrganizerId);
                await insCmd.ExecuteNonQueryAsync();
            }

            await using (var delPoolCmd = new SqlCommand(
                "DELETE FROM dbo.Match_Squad_Pool WHERE match_id = @matchId AND player_id = @uid;",
                conn,
                tx))
            {
                delPoolCmd.Parameters.AddWithValue("@matchId", id);
                delPoolCmd.Parameters.AddWithValue("@uid", userId);
                await delPoolCmd.ExecuteNonQueryAsync();
            }

            await using (var feeCmd = new SqlCommand("dbo.sp_RecalculateMatchSplitFees", conn, tx) { CommandType = CommandType.StoredProcedure })
            {
                feeCmd.Parameters.AddWithValue("@match_id", id);
                await feeCmd.ExecuteNonQueryAsync();
            }

            await tx.CommitAsync();
            sw.Stop();
            await db.RecordExternalExecutionAsync(
                "MATCH-CLAIM-SLOT",
                $"CLAIM SLOT match_id={id} player_id={userId} side={teamSide} slot={slotKey}",
                [new SqlParameter("@matchId", id), new SqlParameter("@playerId", userId)],
                sw.ElapsedMilliseconds,
                userId);

            return await GetMatchDetail(id, inviteTrim);
        }
        catch (SqlException ex) when (ex.Number is 3609 or 50003 or 50004 or 2601 or 2627 or 547)
        {
            sw.Stop();
            await db.RecordExternalExecutionAsync("MATCH-CLAIM:ERR", ex.Message, [new SqlParameter("@matchId", id)], sw.ElapsedMilliseconds, userId);
            return Conflict(new { error = MapMatchSqlError(ex), errorNumber = ex.Number });
        }
    }

    [HttpPost("{id:int}/roster")]
    public async Task<IActionResult> AddRosterPlayer(int id, [FromBody] AddRosterPlayerRequest req)
    {
        if (!TokenService.TryValidate(Request, out int userId, out _))
        {
            return Unauthorized(new { error = "Kadroya oyuncu eklemek için giriş yapmalısınız." });
        }

        var ownership = await GetMatchOwnershipAsync(id);
        if (!ownership.Found) return NotFound(new { error = "Maç bulunamadı." });
        if (ownership.OrganizerId != userId)
        {
            return StatusCode(403, new { error = "Yalnızca maçı rezerve eden organizatör kadroya oyuncu ekleyebilir." });
        }
        if (ownership.MatchStatus is "Completed" or "Cancelled" || ownership.ReservationStatus == "Cancelled")
        {
            return Conflict(new { error = "Tamamlanmış veya iptal edilmiş maç kadrosuna oyuncu eklenemez." });
        }

        const string insertSql = @"
INSERT INTO dbo.Match_Rosters
    (match_id, player_id, team_side, tactical_position, is_captain, recruitment_source, allocated_fee_share, payment_status)
VALUES
    (@matchId, @playerId, @teamSide, @tacticalPos, @isCaptain, @source, 0.00, @payStatus);
EXEC dbo.sp_RecalculateMatchSplitFees @match_id = @matchId;";

        var parameters = new[]
        {
            new SqlParameter("@matchId", id),
            new SqlParameter("@playerId", req.PlayerId),
            new SqlParameter("@teamSide", req.TeamSide),
            new SqlParameter("@tacticalPos", req.TacticalPosition),
            new SqlParameter("@isCaptain", req.IsCaptain),
            new SqlParameter("@source", req.RecruitmentSource),
            new SqlParameter("@payStatus", req.PaymentStatus)
        };

        try
        {
            await db.ExecuteNonQueryAsync("OP-09/OP-11", insertSql, parameters, userId);
            return Ok(new { message = "Player added to tactical board and split fees recalculated under CON-10." });
        }
        catch (SqlException ex) when (ex.Number is 3609 or 50003 or 50004 or 2601 or 2627 or 547)
        {
            return Conflict(new { error = MapMatchSqlError(ex), errorNumber = ex.Number });
        }
    }

    [HttpPut("roster/{rosterId:int}/payment")]
    public async Task<IActionResult> UpdatePaymentStatus(int rosterId, [FromBody] UpdatePaymentStatusRequest req)
    {
        if (!TokenService.TryValidate(Request, out int userId, out _))
        {
            return Unauthorized(new { error = "Ödeme durumunu güncellemek için giriş yapmalısınız." });
        }

        if (req.PaymentStatus is not ("Unpaid" or "Paid_Cash" or "Paid_Transfer" or "Exempt"))
        {
            return BadRequest(new { error = "Geçersiz ödeme durumu." });
        }

        const string ownerCheckSql = @"
SELECT r.organizer_id, r.status AS reservation_status, m.match_status
FROM dbo.Match_Rosters mr
INNER JOIN dbo.Matches m ON m.match_id = mr.match_id
INNER JOIN dbo.Reservations r ON r.reservation_id = m.reservation_id
WHERE mr.roster_id = @rosterId;";

        var owners = await db.QueryAsync(
            "PAY-OWNER-CHK",
            ownerCheckSql,
            r => (OrganizerId: r.GetInt32(0), ResStatus: r.GetString(1), MatchStatus: r.GetString(2)),
            [new SqlParameter("@rosterId", rosterId)],
            logToDb: false);

        if (owners.Count == 0) return NotFound(new { error = "Kadro kaydı bulunamadı." });
        if (owners[0].OrganizerId != userId)
        {
            return StatusCode(403, new { error = "Yalnızca maçı rezerve eden organizatör ödeme durumunu değiştirebilir." });
        }
        if (owners[0].ResStatus == "Cancelled" || owners[0].MatchStatus == "Cancelled")
        {
            return Conflict(new { error = "İptal edilmiş maçlarda ödeme durumu güncellenemez." });
        }

        const string sql = @"
DECLARE @matchId INT;
SELECT @matchId = match_id FROM dbo.Match_Rosters WHERE roster_id = @rosterId;
IF @matchId IS NULL THROW 50020, 'Roster entry not found.', 1;

UPDATE dbo.Match_Rosters
SET payment_status = @payStatus,
    allocated_fee_share = CASE WHEN @payStatus = 'Exempt' THEN 0.00 ELSE allocated_fee_share END
WHERE roster_id = @rosterId;

EXEC dbo.sp_RecalculateMatchSplitFees @match_id = @matchId;";

        var parameters = new[]
        {
            new SqlParameter("@rosterId", rosterId),
            new SqlParameter("@payStatus", req.PaymentStatus)
        };

        try
        {
            await db.ExecuteNonQueryAsync("OP-11", sql, parameters, userId);
            return Ok(new { rosterId, paymentStatus = req.PaymentStatus });
        }
        catch (SqlException ex) when (ex.Number is 50020 or 547)
        {
            return BadRequest(new { error = MapMatchSqlError(ex), errorNumber = ex.Number });
        }
    }

    [HttpPost("{id:int}/complete")]
    public async Task<IActionResult> CompleteMatch(int id, [FromBody] CompleteMatchRequest req)
    {
        if (!TokenService.TryValidate(Request, out int userId, out _))
        {
            return Unauthorized(new { error = "Maçı tamamlamak için giriş yapmalısınız." });
        }

        var ownership = await GetMatchOwnershipAsync(id);
        if (!ownership.Found)
        {
            return NotFound(new { error = "Maç bulunamadı." });
        }
        if (ownership.OrganizerId != userId)
        {
            return StatusCode(403, new { error = "Yalnızca maçı rezerve eden organizatör maçı tamamlayabilir." });
        }
        if (ownership.MatchStatus is "Completed" or "Cancelled" || ownership.ReservationStatus == "Cancelled")
        {
            return Conflict(new { error = "Bu maç zaten tamamlanmış veya iptal edilmiş." });
        }

        const string defaultPresentSql = @"
UPDATE dbo.Match_Rosters
SET attendance_status = 'Present'
WHERE match_id = @matchId AND attendance_status = 'Pending';";

        const string attSql = @"
UPDATE dbo.Match_Rosters
SET attendance_status = @attStatus,
    goals_scored = @goals,
    assists = @assists
WHERE match_id = @matchId AND player_id = @playerId;";

        const string procName = "dbo.sp_CompleteMatchAndLogScores";
        var sw = Stopwatch.StartNew();

        try
        {
            await using var conn = await db.OpenConnectionAsync();
            await using var tx = (SqlTransaction)await conn.BeginTransactionAsync();

            await using (var defCmd = new SqlCommand(defaultPresentSql, conn, tx))
            {
                defCmd.Parameters.AddWithValue("@matchId", id);
                await defCmd.ExecuteNonQueryAsync();
            }

            foreach (var item in req.Attendances)
            {
                string cleanAtt = item.AttendanceStatus is "Present" or "Late" or "No-Show" or "Pending"
                    ? item.AttendanceStatus
                    : "Present";
                await using var cmd = new SqlCommand(attSql, conn, tx);
                cmd.Parameters.AddWithValue("@matchId", id);
                cmd.Parameters.AddWithValue("@playerId", item.PlayerId);
                cmd.Parameters.AddWithValue("@attStatus", cleanAtt);
                cmd.Parameters.AddWithValue("@goals", item.GoalsScored);
                cmd.Parameters.AddWithValue("@assists", item.Assists);
                await cmd.ExecuteNonQueryAsync();
            }

            await using (var procCmd = new SqlCommand(procName, conn, tx) { CommandType = CommandType.StoredProcedure })
            {
                procCmd.Parameters.AddWithValue("@match_id", id);
                procCmd.Parameters.AddWithValue("@team_a_score", req.TeamAScore);
                procCmd.Parameters.AddWithValue("@team_b_score", req.TeamBScore);
                await procCmd.ExecuteNonQueryAsync();
            }

            await tx.CommitAsync();
            sw.Stop();

            await db.RecordExternalExecutionAsync(
                "OP-15/OP-16",
                $"{defaultPresentSql} {attSql} EXEC {procName} @match_id={id}, @team_a_score={req.TeamAScore}, @team_b_score={req.TeamBScore}",
                [new SqlParameter("@matchId", id), new SqlParameter("@attendanceRows", req.Attendances.Count)],
                sw.ElapsedMilliseconds,
                userId);

            return await GetMatchDetail(id);
        }
        catch (SqlException ex)
        {
            sw.Stop();
            await db.RecordExternalExecutionAsync("OP-15:ERR", procName, [new SqlParameter("@matchId", id)], sw.ElapsedMilliseconds, userId);
            return BadRequest(new { error = MapMatchSqlError(ex), errorNumber = ex.Number });
        }
    }

    [HttpPost("{id:int}/ratings")]
    public async Task<IActionResult> SubmitMatchRatings(int id, [FromBody] SubmitMatchRatingsRequest req)
    {
        if (!TokenService.TryValidate(Request, out int reviewerId, out _))
        {
            return Unauthorized(new { error = "Maç sonu puanlama yapmak için giriş yapmalısınız." });
        }

        var items = req.Ratings
            .Where(x => x.ReviewedPlayerId > 0 && x.ReviewedPlayerId != reviewerId)
            .GroupBy(x => x.ReviewedPlayerId)
            .Select(g => g.First())
            .ToList();

        if (items.Count == 0)
        {
            return BadRequest(new { error = "Puanlamak için en az bir takım/rakip oyuncu seçilmelidir." });
        }

        const string checkEligibilitySql = @"
SELECT
    m.match_status,
    CASE WHEN EXISTS (
        SELECT 1 FROM dbo.Match_Rosters mr
        WHERE mr.match_id = @matchId
          AND mr.player_id = @reviewerId
          AND mr.attendance_status IN ('Present', 'Late')
    ) THEN 1 ELSE 0 END AS is_eligible
FROM dbo.Matches m
WHERE m.match_id = @matchId;";

        var eligRows = await db.QueryAsync(
            "OP-17-ELIG",
            checkEligibilitySql,
            r => (Status: r.GetString(0), IsEligible: r.GetInt32(1) == 1),
            [new SqlParameter("@matchId", id), new SqlParameter("@reviewerId", reviewerId)],
            userId: reviewerId,
            logToDb: false);

        if (eligRows.Count == 0)
        {
            return NotFound(new { error = "Maç bulunamadı." });
        }
        if (eligRows[0].Status != "Completed")
        {
            return BadRequest(new { error = "Maç tamamlandıktan sonra oyuncu puanlaması yapılabilir." });
        }
        if (!eligRows[0].IsEligible)
        {
            return StatusCode(403, new { error = "Yalnızca maça katılan oyuncular (Katıldı/Geç) puanlama yapabilir." });
        }

        const string clearMvpSql = @"
UPDATE dbo.Post_Match_Reviews
SET is_mvp_vote = 0
WHERE match_id = @matchId AND reviewer_id = @reviewerId AND is_mvp_vote = 1;";

        const string upsertReviewSql = @"
IF EXISTS (
    SELECT 1 FROM dbo.Post_Match_Reviews
    WHERE match_id = @matchId AND reviewer_id = @reviewerId AND reviewed_id = @reviewedId
)
BEGIN
    UPDATE dbo.Post_Match_Reviews
    SET skill_rating_vote = @vote,
        fair_play_vote = @vote,
        is_mvp_vote = @isMvp,
        comment = @comment,
        submitted_at = SYSDATETIME()
    WHERE match_id = @matchId AND reviewer_id = @reviewerId AND reviewed_id = @reviewedId;
END
ELSE
BEGIN
    INSERT INTO dbo.Post_Match_Reviews
        (match_id, reviewer_id, reviewed_id, skill_rating_vote, fair_play_vote, is_mvp_vote, comment)
    VALUES
        (@matchId, @reviewerId, @reviewedId, @vote, @vote, @isMvp, @comment);
END;";

        var sw = Stopwatch.StartNew();
        try
        {
            await using var conn = await db.OpenConnectionAsync();
            await using var tx = (SqlTransaction)await conn.BeginTransactionAsync();

            await using (var clearCmd = new SqlCommand(clearMvpSql, conn, tx))
            {
                clearCmd.Parameters.AddWithValue("@matchId", id);
                clearCmd.Parameters.AddWithValue("@reviewerId", reviewerId);
                await clearCmd.ExecuteNonQueryAsync();
            }

            foreach (var item in items)
            {
                decimal clamped10 = Math.Clamp(item.Rating10, 1.0m, 10.0m);
                byte vote100 = (byte)Math.Clamp((int)Math.Round(clamped10 * 10m), 10, 100);
                bool isMvp = req.MvpPlayerId.HasValue && req.MvpPlayerId.Value == item.ReviewedPlayerId;
                string? comment = string.IsNullOrWhiteSpace(item.Comment) ? null : item.Comment.Trim();
                if (comment is not null && comment.Length > 300) comment = comment[..300];

                await using var cmd = new SqlCommand(upsertReviewSql, conn, tx);
                cmd.Parameters.AddWithValue("@matchId", id);
                cmd.Parameters.AddWithValue("@reviewerId", reviewerId);
                cmd.Parameters.AddWithValue("@reviewedId", item.ReviewedPlayerId);
                cmd.Parameters.AddWithValue("@vote", vote100);
                cmd.Parameters.AddWithValue("@isMvp", isMvp);
                cmd.Parameters.AddWithValue("@comment", (object?)comment ?? DBNull.Value);
                await cmd.ExecuteNonQueryAsync();
            }

            await tx.CommitAsync();
            sw.Stop();
            await db.RecordExternalExecutionAsync(
                "OP-17-BATCH",
                upsertReviewSql,
                [new SqlParameter("@matchId", id), new SqlParameter("@reviewerId", reviewerId), new SqlParameter("@ratedCount", items.Count)],
                sw.ElapsedMilliseconds,
                reviewerId);

            return await GetMatchDetail(id);
        }
        catch (SqlException ex) when (ex.Number is 3609 or 50005 or 2601 or 2627 or 547)
        {
            sw.Stop();
            await db.RecordExternalExecutionAsync("OP-17-BATCH:ERR", ex.Message, [new SqlParameter("@matchId", id)], sw.ElapsedMilliseconds, reviewerId);
            return Conflict(new { error = MapMatchSqlError(ex), errorNumber = ex.Number });
        }
    }
}
