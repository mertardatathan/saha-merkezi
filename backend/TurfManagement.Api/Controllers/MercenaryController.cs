using System.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using TurfManagement.Api.Data;
using TurfManagement.Api.Models;
using TurfManagement.Api.Security;

namespace TurfManagement.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public sealed class MercenaryController(SqlDbExecutor db) : ControllerBase
{
    private static string NormalizePosition(string? raw)
    {
        string upper = (raw ?? "MID").Trim().ToUpperInvariant();
        return upper switch
        {
            "GK" => "GK",
            "DEF" or "CB" or "LB" or "RB" or "LWB" or "RWB" or "SW" => "DEF",
            "FWD" or "ST" or "CF" or "LW" or "RW" or "LF" or "RF" => "FWD",
            "MID" or "CM" or "CDM" or "CAM" or "LM" or "RM" => "MID",
            _ => "MID"
        };
    }

    [HttpGet("listings")]
    public async Task<IActionResult> GetListings([FromQuery] bool includeAll = false)
    {
        string listingsSql = includeAll
            ? @"
SELECT
    ml.listing_id, ml.match_id, ml.needed_position, ml.target_team_side,
    ml.min_rating_required, ml.min_reliability_required, ml.quota_needed, ml.quota_filled,
    (ml.quota_needed - ml.quota_filled) AS remaining_slots,
    ml.is_free_for_mercenary, ml.description_note, ml.status AS listing_status,
    u.full_name AS captain_name, ml.captain_id,
    f.facility_name, f.district, p.pitch_name, p.capacity_format,
    r.reservation_date, CONVERT(VARCHAR(5), pts.start_time, 108) AS start_time, r.total_price,
    ml.target_slot_key, m.team_a_name, m.team_b_name, m.match_status
FROM dbo.Mercenary_Listings ml
INNER JOIN dbo.Users u ON u.user_id = ml.captain_id
INNER JOIN dbo.Matches m ON m.match_id = ml.match_id
INNER JOIN dbo.Reservations r ON r.reservation_id = m.reservation_id
INNER JOIN dbo.Pitches p ON p.pitch_id = r.pitch_id
INNER JOIN dbo.Facilities f ON f.facility_id = p.facility_id
INNER JOIN dbo.Pitch_Time_Slots pts ON pts.slot_id = r.slot_id
ORDER BY ml.listing_id DESC;"
            : @"
SELECT
    v.listing_id, v.match_id, v.needed_position, v.target_team_side,
    v.min_rating_required, v.min_reliability_required, v.quota_needed, v.quota_filled,
    v.remaining_slots, v.is_free_for_mercenary, v.description_note, v.listing_status,
    v.captain_name, ml.captain_id,
    v.facility_name, v.district, v.pitch_name, v.capacity_format,
    v.reservation_date, CONVERT(VARCHAR(5), v.start_time, 108) AS start_time, v.total_price,
    ml.target_slot_key, m.team_a_name, m.team_b_name, m.match_status
FROM dbo.vw_Open_Mercenary_Marketplace v
INNER JOIN dbo.Mercenary_Listings ml ON ml.listing_id = v.listing_id
INNER JOIN dbo.Matches m ON m.match_id = ml.match_id
ORDER BY v.listing_id DESC;";

        var listings = await db.QueryAsync("OP-12-FEED", listingsSql, r =>
        {
            DateTime resDate = r.GetDateTime(18).Date;
            string startStr = r.GetString(19);
            string mStatus = r.GetString(24);
            DateTime now = DateTime.Now;
            bool isPast = mStatus is "Completed" or "Cancelled" ||
                          resDate < now.Date ||
                          (resDate == now.Date && TimeSpan.TryParse(startStr, out var st) && st <= now.TimeOfDay);
            return new
            {
                listingId = r.GetInt32(0),
                matchId = r.GetInt32(1),
                neededPosition = r.GetString(2),
                targetTeamSide = r.GetString(3),
                minRatingRequired = r.GetByte(4),
                minReliabilityRequired = r.GetByte(5),
                quotaNeeded = r.GetByte(6),
                quotaFilled = r.GetByte(7),
                remainingSlots = Convert.ToInt32(r.GetValue(8)),
                isFreeForMercenary = r.GetBoolean(9),
                descriptionNote = r.IsDBNull(10) ? null : r.GetString(10),
                listingStatus = r.GetString(11),
                captainName = r.GetString(12),
                captainId = r.GetInt32(13),
                facilityName = r.GetString(14),
                district = r.GetString(15),
                pitchName = r.GetString(16),
                capacityFormat = r.GetString(17),
                reservationDate = resDate.ToString("yyyy-MM-dd"),
                startTime = startStr,
                totalPrice = r.GetDecimal(20),
                targetSlotKey = r.IsDBNull(21) ? null : r.GetString(21),
                teamAName = r.GetString(22),
                teamBName = r.GetString(23),
                matchStatus = mStatus,
                isPast
            };
        }, logToDb: false);

        const string appsSql = @"
SELECT
    ma.application_id,
    ma.listing_id,
    ma.applicant_id,
    u.full_name,
    u.username,
    ISNULL(pp.preferred_position, 'MID') AS preferred_position,
    pp.secondary_position,
    ISNULL(pp.preferred_foot, 'Right') AS preferred_foot,
    ISNULL(pp.district, N'Buca') AS district,
    ISNULL(pp.pace_rating, 70) AS pace_rating,
    ISNULL(pp.shooting_rating, 70) AS shooting_rating,
    ISNULL(pp.passing_rating, 70) AS passing_rating,
    ISNULL(pp.dribbling_rating, 70) AS dribbling_rating,
    ISNULL(pp.defending_rating, 70) AS defending_rating,
    ISNULL(pp.physical_rating, 70) AS physical_rating,
    ISNULL(pp.overall_rating, 70) AS overall_rating,
    ISNULL(pp.reliability_score, 100) AS reliability_score,
    pp.card_name,
    pp.card_position,
    pp.nationality,
    pp.avatar_url,
    pp.avatar_zoom,
    pp.avatar_offset_x,
    pp.avatar_offset_y,
    ISNULL(pp.matches_played, 0) AS matches_played,
    ISNULL(pp.total_goals, 0) AS total_goals,
    ISNULL(pp.total_assists, 0) AS total_assists,
    ISNULL(pp.mvp_count, 0) AS mvp_count,
    ma.application_note,
    ma.status,
    ma.applied_at
FROM dbo.Mercenary_Applications ma
INNER JOIN dbo.Users u ON u.user_id = ma.applicant_id
INNER JOIN dbo.Player_Profiles pp ON pp.player_id = ma.applicant_id
ORDER BY ma.application_id DESC;";

        var apps = await db.QueryAsync("OP-13-APPS", appsSql, r =>
        {
            byte pace = r.GetByte(9);
            byte shooting = r.GetByte(10);
            byte passing = r.GetByte(11);
            byte dribbling = r.GetByte(12);
            byte defending = r.GetByte(13);
            byte physical = r.GetByte(14);
            byte overall = r.GetByte(15);
            int selfBase = UsernameHelper.ComputeSelfBaseOvr(pace, shooting, passing, dribbling, defending, physical);
            int ovrDelta = UsernameHelper.ComputeOvrDelta(overall, selfBase);

            return new
            {
                applicationId = r.GetInt32(0),
                listingId = r.GetInt32(1),
                applicantId = r.GetInt32(2),
                applicantName = r.GetString(3),
                username = r.GetString(4),
                preferredPosition = r.GetString(5),
                secondaryPosition = r.IsDBNull(6) ? null : r.GetString(6),
                preferredFoot = r.GetString(7),
                district = r.GetString(8),
                paceRating = pace,
                shootingRating = shooting,
                passingRating = passing,
                dribblingRating = dribbling,
                defendingRating = defending,
                physicalRating = physical,
                overallRating = overall,
                selfBaseOvr = selfBase,
                ovrDelta,
                reliabilityScore = r.GetByte(16),
                cardName = r.IsDBNull(17) ? r.GetString(3).ToUpperInvariant() : r.GetString(17),
                cardPosition = r.IsDBNull(18) ? r.GetString(5) : r.GetString(18),
                nationality = r.IsDBNull(19) ? "TR" : r.GetString(19),
                avatarUrl = r.IsDBNull(20) ? null : r.GetString(20),
                avatarZoom = r.IsDBNull(21) ? 1.00m : r.GetDecimal(21),
                avatarOffsetX = r.IsDBNull(22) ? (short)0 : r.GetInt16(22),
                avatarOffsetY = r.IsDBNull(23) ? (short)0 : r.GetInt16(23),
                matchesPlayed = r.GetInt32(24),
                totalGoals = r.GetInt32(25),
                totalAssists = r.GetInt32(26),
                mvpCount = r.GetInt32(27),
                applicationNote = r.IsDBNull(28) ? null : r.GetString(28),
                status = r.GetString(29),
                appliedAt = r.GetDateTime(30)
            };
        }, logToDb: false);

        return Ok(new { listings, applications = apps });
    }

    [HttpPost("listings")]
    public async Task<IActionResult> CreateListing([FromBody] CreateMercenaryListingRequest req)
    {
        if (!TokenService.TryValidate(Request, out int userId, out _))
        {
            return Unauthorized(new { error = "Eksik oyuncu ilanı açmak için giriş yapmalısınız." });
        }

        const string matchOwnerSql = @"
SELECT
    r.organizer_id,
    m.match_status,
    r.status AS reservation_status,
    r.reservation_date,
    CONVERT(VARCHAR(5), pts.start_time, 108) AS start_time
FROM dbo.Matches m
INNER JOIN dbo.Reservations r ON r.reservation_id = m.reservation_id
INNER JOIN dbo.Pitch_Time_Slots pts ON pts.slot_id = r.slot_id
WHERE m.match_id = @matchId;";

        var matchRows = await db.QueryAsync(
            "OP-12-AUTH",
            matchOwnerSql,
            r => new
            {
                organizerId = r.GetInt32(0),
                matchStatus = r.GetString(1),
                resStatus = r.GetString(2),
                resDate = r.GetDateTime(3).Date,
                startTime = r.GetString(4)
            },
            [new SqlParameter("@matchId", req.MatchId)]);

        if (matchRows.Count == 0)
        {
            return NotFound(new { error = "İlgili maç bulunamadı." });
        }

        if (matchRows[0].organizerId != userId)
        {
            return StatusCode(403, new { error = "Yalnızca bu maçı rezerve eden organizatör eksik oyuncu ilanı açabilir." });
        }

        if (matchRows[0].matchStatus is not ("Scheduled" or "Ready") || matchRows[0].resStatus is not ("Pending" or "Confirmed"))
        {
            return Conflict(new { error = "Tamamlanmış veya iptal edilmiş maçlar için yeni ilan açılamaz." });
        }

        DateTime nowCreate = DateTime.Now;
        bool isMatchPast = matchRows[0].resDate < nowCreate.Date ||
                           (matchRows[0].resDate == nowCreate.Date &&
                            TimeSpan.TryParse(matchRows[0].startTime, out var stCreate) &&
                            stCreate <= nowCreate.TimeOfDay);
        if (isMatchPast)
        {
            return BadRequest(new { error = "Geçmiş tarihli veya saati başlamış maçlar için eksik oyuncu ilanı açılamaz." });
        }

        string neededPos = NormalizePosition(req.NeededPosition);
        string teamSide = string.Equals(req.TargetTeamSide?.Trim(), "A", StringComparison.OrdinalIgnoreCase) ? "A" : "B";
        byte minRating = Math.Clamp(req.MinRatingRequired, (byte)1, (byte)100);
        byte minReliability = Math.Clamp(req.MinReliabilityRequired, (byte)60, (byte)100);
        byte quota = Math.Clamp(req.QuotaNeeded, (byte)1, (byte)10);
        string? targetSlotKey = string.IsNullOrWhiteSpace(req.TargetSlotKey) ? null : req.TargetSlotKey.Trim();
        if (targetSlotKey is { Length: > 15 })
        {
            targetSlotKey = targetSlotKey[..15];
        }

        const string sql = @"
INSERT INTO dbo.Mercenary_Listings
    (match_id, captain_id, needed_position, target_team_side, target_slot_key, min_rating_required, min_reliability_required, quota_needed, is_free_for_mercenary, description_note, status)
OUTPUT INSERTED.listing_id
VALUES
    (@matchId, @captainId, @neededPos, @teamSide, @targetSlotKey, @minRating, @minReliability, @quotaNeeded, @isFree, @note, 'Open');";

        var parameters = new[]
        {
            new SqlParameter("@matchId", req.MatchId),
            new SqlParameter("@captainId", userId),
            new SqlParameter("@neededPos", neededPos),
            new SqlParameter("@teamSide", teamSide),
            new SqlParameter("@targetSlotKey", (object?)targetSlotKey ?? DBNull.Value),
            new SqlParameter("@minRating", minRating),
            new SqlParameter("@minReliability", minReliability),
            new SqlParameter("@quotaNeeded", quota),
            new SqlParameter("@isFree", req.IsFreeForMercenary),
            new SqlParameter("@note", string.IsNullOrWhiteSpace(req.DescriptionNote) ? DBNull.Value : req.DescriptionNote.Trim())
        };

        try
        {
            int newId = await db.ExecuteScalarAsync<int>("OP-12", sql, parameters, userId);
            return CreatedAtAction(nameof(GetListings), new { listingId = newId, status = "Open" });
        }
        catch (SqlException ex) when (ex.Number is 547)
        {
            return BadRequest(new { error = "İlan bilgileri geçersiz.", errorNumber = ex.Number });
        }
    }

    [HttpPost("apply")]
    public async Task<IActionResult> ApplyToListing([FromBody] ApplyMercenaryRequest req)
    {
        if (!TokenService.TryValidate(Request, out int userId, out _))
        {
            return Unauthorized(new { error = "İlanlara başvurmak için giriş yapmalısınız." });
        }

        const string listingCheckSql = @"
SELECT
    ml.captain_id,
    ml.match_id,
    ml.status,
    m.match_status,
    r.status AS reservation_status,
    r.reservation_date,
    CONVERT(VARCHAR(5), pts.start_time, 108) AS start_time
FROM dbo.Mercenary_Listings ml
INNER JOIN dbo.Matches m ON m.match_id = ml.match_id
INNER JOIN dbo.Reservations r ON r.reservation_id = m.reservation_id
INNER JOIN dbo.Pitch_Time_Slots pts ON pts.slot_id = r.slot_id
WHERE ml.listing_id = @listingId;";

        var listingRows = await db.QueryAsync(
            "OP-13-PRE",
            listingCheckSql,
            r => new
            {
                captainId = r.GetInt32(0),
                matchId = r.GetInt32(1),
                status = r.GetString(2),
                matchStatus = r.GetString(3),
                resStatus = r.GetString(4),
                resDate = r.GetDateTime(5).Date,
                startTime = r.GetString(6)
            },
            [new SqlParameter("@listingId", req.ListingId)]);

        if (listingRows.Count == 0)
        {
            return NotFound(new { error = "İlan bulunamadı." });
        }

        if (listingRows[0].captainId == userId)
        {
            return BadRequest(new { error = "Kendi açtığınız eksik oyuncu ilanına başvuramazsınız." });
        }

        if (listingRows[0].status != "Open")
        {
            return Conflict(new { error = "Bu ilan artık başvurulara açık değil." });
        }

        DateTime nowApply = DateTime.Now;
        bool isListingPast = listingRows[0].matchStatus is not ("Scheduled" or "Ready") ||
                             listingRows[0].resStatus is not ("Pending" or "Confirmed") ||
                             listingRows[0].resDate < nowApply.Date ||
                             (listingRows[0].resDate == nowApply.Date &&
                              TimeSpan.TryParse(listingRows[0].startTime, out var stApply) &&
                              stApply <= nowApply.TimeOfDay);
        if (isListingPast)
        {
            return Conflict(new { error = "Maç saati geçmiş veya tamamlanmış ilanlara başvuru yapılamaz." });
        }

        const string inRosterSql = @"
SELECT COUNT(*)
FROM dbo.Match_Rosters
WHERE match_id = @matchId AND player_id = @applicantId;";

        int alreadyInMatch = await db.ExecuteScalarAsync<int>(
            "OP-13-ROSTER",
            inRosterSql,
            [
                new SqlParameter("@matchId", listingRows[0].matchId),
                new SqlParameter("@applicantId", userId)
            ],
            userId);

        if (alreadyInMatch > 0)
        {
            return Conflict(new { error = "Bu maçın kadrosunda zaten yer alıyorsunuz." });
        }

        const string sql = @"
INSERT INTO dbo.Mercenary_Applications (listing_id, applicant_id, application_note, status)
VALUES (@listingId, @applicantId, @note, 'Pending');
SELECT CAST(SCOPE_IDENTITY() AS INT);";

        var parameters = new[]
        {
            new SqlParameter("@listingId", req.ListingId),
            new SqlParameter("@applicantId", userId),
            new SqlParameter("@note", string.IsNullOrWhiteSpace(req.ApplicationNote) ? DBNull.Value : req.ApplicationNote.Trim())
        };

        try
        {
            int appId = await db.ExecuteScalarAsync<int>("OP-13", sql, parameters, userId);
            return Ok(new { applicationId = appId, status = "Pending" });
        }
        catch (SqlException ex)
        {
            string friendly = ex.Number switch
            {
                2601 or 2627 => "Bu ilana zaten başvuru yaptınız.",
                50002 or 50004 => "OVR reytinginiz veya güvenilirlik puanınız bu ilanın minimum şartını karşılamıyor.",
                _ => "Başvuru tamamlanamadı."
            };
            return Conflict(new { error = friendly, errorNumber = ex.Number });
        }
    }

    [HttpPost("approve")]
    public async Task<IActionResult> ApproveApplicant([FromBody] ApproveMercenaryRequest req)
    {
        if (!TokenService.TryValidate(Request, out int userId, out _))
        {
            return Unauthorized(new { error = "Başvuru onaylamak için giriş yapmalısınız." });
        }

        const string procName = "dbo.sp_ApproveMercenaryApplicant";
        SqlParameter[] parameters =
        [
            new("@application_id", req.ApplicationId),
            new("@captain_id", userId),
            new("@tactical_position", string.IsNullOrWhiteSpace(req.TacticalPosition) ? DBNull.Value : req.TacticalPosition.Trim())
        ];

        try
        {
            await db.ExecuteNonQueryAsync("OP-14", procName, parameters, userId, CommandType.StoredProcedure);
            return Ok(new
            {
                applicationId = req.ApplicationId,
                status = "Accepted",
                message = "Başvuru onaylandı, oyuncu kadroya eklendi ve saha ücreti paylaşımı güncellendi."
            });
        }
        catch (SqlException ex) when (ex.Number == 50014)
        {
            return StatusCode(403, new { error = "Yalnızca ilanı açan maç kaptanı başvuruları onaylayabilir.", errorNumber = ex.Number });
        }
        catch (SqlException ex) when (ex.Number == 50012)
        {
            return NotFound(new { error = "Başvuru kaydı bulunamadı.", errorNumber = ex.Number });
        }
        catch (SqlException ex)
        {
            string friendly = ex.Number switch
            {
                50013 => "Bu başvuru artık beklemede değil.",
                50015 => "İlan kontenjanı dolmuş veya ilan kapatılmış.",
                2601 or 2627 => "Oyuncu zaten maç kadrosunda yer alıyor.",
                _ => "Başvuru onaylanamadı."
            };
            return Conflict(new { error = friendly, errorNumber = ex.Number });
        }
    }

    [HttpPost("applications/{applicationId:int}/reject")]
    public async Task<IActionResult> RejectApplicant(int applicationId)
    {
        if (!TokenService.TryValidate(Request, out int userId, out _))
        {
            return Unauthorized(new { error = "Başvuru reddetmek için giriş yapmalısınız." });
        }

        const string checkSql = @"
SELECT ml.captain_id, ma.status
FROM dbo.Mercenary_Applications ma
INNER JOIN dbo.Mercenary_Listings ml ON ml.listing_id = ma.listing_id
WHERE ma.application_id = @applicationId;";

        var rows = await db.QueryAsync(
            "OP-14-CHK",
            checkSql,
            r => new { captainId = r.GetInt32(0), status = r.GetString(1) },
            [new SqlParameter("@applicationId", applicationId)]);

        if (rows.Count == 0)
        {
            return NotFound(new { error = "Başvuru bulunamadı." });
        }

        if (rows[0].captainId != userId)
        {
            return StatusCode(403, new { error = "Yalnızca ilanı açan maç kaptanı başvuruları reddedebilir." });
        }

        if (rows[0].status != "Pending")
        {
            return Conflict(new { error = "Yalnızca beklemedeki başvurular reddedilebilir." });
        }

        await db.ExecuteNonQueryAsync(
            "OP-14-REJ",
            "UPDATE dbo.Mercenary_Applications SET status = 'Rejected' WHERE application_id = @applicationId;",
            [new SqlParameter("@applicationId", applicationId)],
            userId);

        return Ok(new { applicationId, status = "Rejected" });
    }

    [HttpPost("listings/{listingId:int}/cancel")]
    public async Task<IActionResult> CancelListing(int listingId)
    {
        if (!TokenService.TryValidate(Request, out int userId, out _))
        {
            return Unauthorized(new { error = "İlan iptal etmek için giriş yapmalısınız." });
        }

        const string checkSql = @"
SELECT captain_id, status
FROM dbo.Mercenary_Listings
WHERE listing_id = @listingId;";

        var rows = await db.QueryAsync(
            "OP-12-CHK",
            checkSql,
            r => new { captainId = r.GetInt32(0), status = r.GetString(1) },
            [new SqlParameter("@listingId", listingId)]);

        if (rows.Count == 0)
        {
            return NotFound(new { error = "İlan bulunamadı." });
        }

        if (rows[0].captainId != userId)
        {
            return StatusCode(403, new { error = "Yalnızca ilanı açan kaptan ilanı iptal edebilir." });
        }

        if (rows[0].status != "Open")
        {
            return Conflict(new { error = "Yalnızca açık ilanlar iptal edilebilir." });
        }

        const string cancelSql = @"
BEGIN TRANSACTION;
UPDATE dbo.Mercenary_Listings
SET status = 'Cancelled'
WHERE listing_id = @listingId;

UPDATE dbo.Mercenary_Applications
SET status = 'Rejected'
WHERE listing_id = @listingId AND status = 'Pending';
COMMIT TRANSACTION;";

        await db.ExecuteNonQueryAsync(
            "OP-12-CANCEL",
            cancelSql,
            [new SqlParameter("@listingId", listingId)],
            userId);

        return Ok(new { listingId, status = "Cancelled" });
    }
}
