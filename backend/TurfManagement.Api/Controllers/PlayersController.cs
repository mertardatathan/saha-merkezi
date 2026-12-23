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
public sealed class PlayersController(SqlDbExecutor db) : ControllerBase
{
    private static readonly HashSet<string> ValidCardPositions = new(StringComparer.OrdinalIgnoreCase)
    {
        "ST", "CF", "LW", "RW", "CAM", "CM", "CDM", "LM", "RM", "CB", "LB", "RB", "LWB", "RWB", "GK", "FWD", "MID", "DEF"
    };

    private static string InferCategoryPosition(string? cardPos, string? fallbackPref)
    {
        string upper = (cardPos ?? string.Empty).Trim().ToUpperInvariant();
        if (upper == "GK") return "GK";
        if (upper is "CB" or "LB" or "RB" or "LWB" or "RWB" or "DEF") return "DEF";
        if (upper is "ST" or "CF" or "LW" or "RW" or "FWD") return "FWD";
        if (upper is "CAM" or "CM" or "CDM" or "LM" or "RM" or "MID") return "MID";
        return fallbackPref is "GK" or "DEF" or "MID" or "FWD" ? fallbackPref : "MID";
    }

    [HttpGet]
    public async Task<IActionResult> GetAllPlayers([FromQuery] string? district = null)
    {
        const string sql = @"
SELECT
    u.user_id,
    u.full_name,
    u.username,
    u.role,
    pp.preferred_position,
    pp.secondary_position,
    pp.preferred_foot,
    pp.district,
    pp.pace_rating,
    pp.shooting_rating,
    pp.passing_rating,
    pp.dribbling_rating,
    pp.defending_rating,
    pp.physical_rating,
    pp.overall_rating,
    pp.reliability_score,
    pp.matches_played,
    pp.total_goals,
    pp.total_assists,
    pp.mvp_count,
    pp.no_show_count,
    pp.birth_year,
    pp.card_name,
    pp.card_position,
    pp.nationality,
    pp.jersey_number,
    pp.height_cm,
    pp.weight_kg,
    pp.bio_note,
    pp.avatar_url,
    pp.avatar_zoom,
    pp.avatar_offset_x,
    pp.avatar_offset_y
FROM dbo.Player_Profiles pp
INNER JOIN dbo.Users u ON u.user_id = pp.player_id
WHERE u.is_active = 1
  AND u.role NOT IN ('Admin', 'Facility_Owner')
  AND (@district IS NULL OR pp.district = @district)
ORDER BY pp.overall_rating DESC, pp.reliability_score DESC;";

        var parameters = new[]
        {
            new SqlParameter("@district", string.IsNullOrWhiteSpace(district) ? DBNull.Value : district)
        };

        var list = await db.QueryAsync("OP-03", sql, r =>
        {
            byte pace = r.GetByte(8);
            byte shooting = r.GetByte(9);
            byte passing = r.GetByte(10);
            byte dribbling = r.GetByte(11);
            byte defending = r.GetByte(12);
            byte physical = r.GetByte(13);
            byte overall = r.GetByte(14);
            int selfBase = UsernameHelper.ComputeSelfBaseOvr(pace, shooting, passing, dribbling, defending, physical);
            int ovrDelta = UsernameHelper.ComputeOvrDelta(overall, selfBase);

            return new
            {
                playerId = r.GetInt32(0),
                fullName = r.GetString(1),
                username = r.GetString(2),
                role = r.GetString(3),
                preferredPosition = r.GetString(4),
                secondaryPosition = r.IsDBNull(5) ? null : r.GetString(5),
                preferredFoot = r.GetString(6),
                district = r.GetString(7),
                paceRating = pace,
                shootingRating = shooting,
                passingRating = passing,
                dribblingRating = dribbling,
                defendingRating = defending,
                physicalRating = physical,
                overallRating = overall,
                selfBaseOvr = selfBase,
                ovrDelta,
                reliabilityScore = r.GetByte(15),
                matchesPlayed = r.GetInt32(16),
                totalGoals = r.GetInt32(17),
                totalAssists = r.GetInt32(18),
                mvpCount = r.GetInt32(19),
                noShowCount = r.GetInt32(20),
                birthYear = r.IsDBNull(21) ? (short?)null : r.GetInt16(21),
                cardName = r.IsDBNull(22) ? null : r.GetString(22),
                cardPosition = r.IsDBNull(23) ? null : r.GetString(23),
                nationality = r.IsDBNull(24) ? "TR" : r.GetString(24),
                jerseyNumber = r.IsDBNull(25) ? (byte?)null : r.GetByte(25),
                heightCm = r.IsDBNull(26) ? (short?)null : r.GetInt16(26),
                weightKg = r.IsDBNull(27) ? (short?)null : r.GetInt16(27),
                bioNote = r.IsDBNull(28) ? null : r.GetString(28),
                avatarUrl = r.IsDBNull(29) ? null : r.GetString(29),
                avatarZoom = r.IsDBNull(30) ? 1.00m : r.GetDecimal(30),
                avatarOffsetX = r.IsDBNull(31) ? (short)0 : r.GetInt16(31),
                avatarOffsetY = r.IsDBNull(32) ? (short)0 : r.GetInt16(32)
            };
        }, parameters, logToDb: false);

        return Ok(list);
    }

    [HttpGet("me")]
    public async Task<IActionResult> GetMyProfile()
    {
        if (!TokenService.TryValidate(Request, out int userId, out _))
        {
            return Unauthorized(new { error = "Profilinizi görüntülemek için giriş yapmalısınız." });
        }

        const string sql = @"
SELECT
    u.user_id,
    u.full_name,
    u.username,
    u.email,
    u.phone_number,
    u.role,
    ISNULL(pp.preferred_position, 'MID') AS preferred_position,
    pp.secondary_position,
    ISNULL(pp.preferred_foot, 'Right') AS preferred_foot,
    pp.birth_year,
    ISNULL(pp.district, N'Buca') AS district,
    ISNULL(pp.pace_rating, 70) AS pace_rating,
    ISNULL(pp.shooting_rating, 70) AS shooting_rating,
    ISNULL(pp.passing_rating, 70) AS passing_rating,
    ISNULL(pp.dribbling_rating, 70) AS dribbling_rating,
    ISNULL(pp.defending_rating, 70) AS defending_rating,
    ISNULL(pp.physical_rating, 70) AS physical_rating,
    ISNULL(pp.overall_rating, 70) AS overall_rating,
    ISNULL(pp.reliability_score, 100) AS reliability_score,
    ISNULL(pp.matches_played, 0) AS matches_played,
    ISNULL(pp.total_goals, 0) AS total_goals,
    ISNULL(pp.total_assists, 0) AS total_assists,
    ISNULL(pp.mvp_count, 0) AS mvp_count,
    ISNULL(pp.no_show_count, 0) AS no_show_count,
    pp.card_name,
    ISNULL(pp.card_position, ISNULL(pp.preferred_position, 'MID')) AS card_position,
    ISNULL(pp.nationality, 'TR') AS nationality,
    pp.jersey_number,
    pp.height_cm,
    pp.weight_kg,
    pp.bio_note,
    pp.avatar_url,
    ISNULL(pp.avatar_zoom, 1.00) AS avatar_zoom,
    ISNULL(pp.avatar_offset_x, 0) AS avatar_offset_x,
    ISNULL(pp.avatar_offset_y, 0) AS avatar_offset_y,
    CAST(ROUND((
        CAST(ISNULL(pp.pace_rating, 70) AS FLOAT) + ISNULL(pp.shooting_rating, 70) + ISNULL(pp.passing_rating, 70) +
        ISNULL(pp.dribbling_rating, 70) + ISNULL(pp.defending_rating, 70) + ISNULL(pp.physical_rating, 70)
    ) / 6.0, 0) AS INT) AS self_base_ovr,
    (SELECT CAST(ROUND(AVG(CAST(pmr.skill_rating_vote AS FLOAT)) / 10.0, 2) AS DECIMAL(4,2))
     FROM dbo.Post_Match_Reviews pmr WHERE pmr.reviewed_id = u.user_id) AS career_avg_rating_10,
    (SELECT COUNT(*) FROM dbo.Post_Match_Reviews pmr WHERE pmr.reviewed_id = u.user_id) AS career_rating_count
FROM dbo.Users u
LEFT JOIN dbo.Player_Profiles pp ON pp.player_id = u.user_id
WHERE u.user_id = @userId AND u.is_active = 1;";

        var rows = await db.QueryAsync("PROFILE-GET", sql, r =>
        {
            byte overall = r.GetByte(17);
            int selfBase = r.GetInt32(35);
            return new
            {
                playerId = r.GetInt32(0),
                userId = r.GetInt32(0),
                fullName = r.GetString(1),
                username = r.GetString(2),
                email = r.GetString(3),
                phoneNumber = r.GetString(4),
                role = r.GetString(5),
                preferredPosition = r.GetString(6),
                secondaryPosition = r.IsDBNull(7) ? null : r.GetString(7),
                preferredFoot = r.GetString(8),
                birthYear = r.IsDBNull(9) ? (short?)null : r.GetInt16(9),
                district = r.GetString(10),
                paceRating = r.GetByte(11),
                shootingRating = r.GetByte(12),
                passingRating = r.GetByte(13),
                dribblingRating = r.GetByte(14),
                defendingRating = r.GetByte(15),
                physicalRating = r.GetByte(16),
                overallRating = overall,
                reliabilityScore = r.GetByte(18),
                matchesPlayed = r.GetInt32(19),
                totalGoals = r.GetInt32(20),
                totalAssists = r.GetInt32(21),
                mvpCount = r.GetInt32(22),
                noShowCount = r.GetInt32(23),
                cardName = r.IsDBNull(24) ? r.GetString(1).ToUpperInvariant() : r.GetString(24),
                cardPosition = r.GetString(25),
                nationality = r.GetString(26),
                jerseyNumber = r.IsDBNull(27) ? (byte?)null : r.GetByte(27),
                heightCm = r.IsDBNull(28) ? (short?)null : r.GetInt16(28),
                weightKg = r.IsDBNull(29) ? (short?)null : r.GetInt16(29),
                bioNote = r.IsDBNull(30) ? string.Empty : r.GetString(30),
                avatarUrl = r.IsDBNull(31) ? null : r.GetString(31),
                avatarZoom = r.GetDecimal(32),
                avatarOffsetX = r.GetInt16(33),
                avatarOffsetY = r.GetInt16(34),
                selfBaseOvr = selfBase,
                ovrDelta = UsernameHelper.ComputeOvrDelta(overall, selfBase),
                careerAvgRating10 = r.IsDBNull(36) ? (decimal?)null : r.GetDecimal(36),
                careerRatingCount = r.GetInt32(37)
            };
        }, [new SqlParameter("@userId", userId)], userId: userId, logToDb: false);

        var profile = rows.FirstOrDefault();
        return profile is null ? NotFound(new { error = "Profil bulunamadı." }) : Ok(profile);
    }

    [HttpPut("me")]
    public async Task<IActionResult> UpdateMyProfile([FromBody] UpdateMyProfileRequest req)
    {
        if (!TokenService.TryValidate(Request, out int userId, out string userRole))
        {
            return Unauthorized(new { error = "Profilinizi güncellemek için giriş yapmalısınız." });
        }

        if (string.IsNullOrWhiteSpace(req.FullName) || string.IsNullOrWhiteSpace(req.PhoneNumber))
        {
            return BadRequest(new { error = "Ad Soyad ve Telefon Numarası zorunludur." });
        }

        string? nextUsername = null;
        if (req.Username is not null)
        {
            if (!UsernameHelper.TryNormalize(req.Username, out string normUsername, out string unameErr))
            {
                return BadRequest(new { error = unameErr });
            }
            nextUsername = normUsername;
        }

        string fullName = req.FullName.Trim();
        if (fullName.Length > 100) fullName = fullName[..100];
        string phone = req.PhoneNumber.Trim();
        if (phone.Length > 20) phone = phone[..20];

        string? avatarUrl = string.IsNullOrWhiteSpace(req.AvatarUrl) ? null : req.AvatarUrl.Trim();
        if (avatarUrl is not null)
        {
            if (avatarUrl.Length > 2_000_000)
            {
                return BadRequest(new { error = "Fotoğraf boyutu çok büyük (maksimum ~1.5 MB). Lütfen daha küçük bir görsel seçin." });
            }
            if (!(avatarUrl.StartsWith("data:image/", StringComparison.OrdinalIgnoreCase) ||
                  avatarUrl.StartsWith("/", StringComparison.Ordinal) ||
                  avatarUrl.StartsWith("http://", StringComparison.OrdinalIgnoreCase) ||
                  avatarUrl.StartsWith("https://", StringComparison.OrdinalIgnoreCase)))
            {
                return BadRequest(new { error = "Geçersiz fotoğraf formatı." });
            }
        }

        string cardPos = (req.CardPosition ?? req.PreferredPosition ?? "MID").Trim().ToUpperInvariant();
        if (!ValidCardPositions.Contains(cardPos)) cardPos = "MID";

        string prefPos = req.PreferredPosition is "GK" or "DEF" or "MID" or "FWD"
            ? req.PreferredPosition
            : InferCategoryPosition(cardPos, "MID");

        string? secPos = req.SecondaryPosition is "GK" or "DEF" or "MID" or "FWD"
            ? req.SecondaryPosition
            : null;

        string prefFoot = req.PreferredFoot is "Right" or "Left" or "Both" ? req.PreferredFoot : "Right";
        string district = string.IsNullOrWhiteSpace(req.District) ? "Buca" : req.District.Trim();
        if (district.Length > 60) district = district[..60];

        short? birthYear = req.BirthYear is >= 1950 and <= 2018 ? req.BirthYear : null;
        byte? jerseyNumber = req.JerseyNumber is >= 1 and <= 99 ? req.JerseyNumber : null;
        short? heightCm = req.HeightCm is >= 120 and <= 230 ? req.HeightCm : null;
        short? weightKg = req.WeightKg is >= 35 and <= 160 ? req.WeightKg : null;

        string? bioNote = string.IsNullOrWhiteSpace(req.BioNote) ? null : req.BioNote.Trim();
        if (bioNote is not null && bioNote.Length > 280) bioNote = bioNote[..280];

        string rawCardName = string.IsNullOrWhiteSpace(req.CardName) ? fullName : req.CardName.Trim();
        string cardName = rawCardName.ToUpperInvariant();
        if (cardName.Length > 30) cardName = cardName[..30];

        string nationality = string.IsNullOrWhiteSpace(req.Nationality) ? "TR" : req.Nationality.Trim().ToUpperInvariant();
        if (nationality.Length > 8) nationality = nationality[..8];

        byte pace = (byte)Math.Clamp((int)req.PaceRating, 1, 99);
        byte shooting = (byte)Math.Clamp((int)req.ShootingRating, 1, 99);
        byte passing = (byte)Math.Clamp((int)req.PassingRating, 1, 99);
        byte dribbling = (byte)Math.Clamp((int)req.DribblingRating, 1, 99);
        byte defending = (byte)Math.Clamp((int)req.DefendingRating, 1, 99);
        byte physical = (byte)Math.Clamp((int)req.PhysicalRating, 1, 99);
        byte overall = (byte)Math.Clamp((int)Math.Round((pace + shooting + passing + dribbling + defending + physical) / 6.0), 1, 99);

        decimal avatarZoom = Math.Clamp(req.AvatarZoom, 0.50m, 3.00m);
        short offsetX = Math.Clamp(req.AvatarOffsetX, (short)-100, (short)100);
        short offsetY = Math.Clamp(req.AvatarOffsetY, (short)-100, (short)100);

        const string updateUserSql = @"
UPDATE dbo.Users
SET full_name = @full_name,
    phone_number = @phone_number,
    username = COALESCE(@username, username)
WHERE user_id = @user_id;";

        const string upsertProfileSql = @"
IF EXISTS (SELECT 1 FROM dbo.Player_Profiles WHERE player_id = @user_id)
BEGIN
    UPDATE dbo.Player_Profiles
    SET preferred_position = @preferred_position,
        secondary_position = @secondary_position,
        preferred_foot = @preferred_foot,
        birth_year = @birth_year,
        district = @district,
        pace_rating = @pace_rating,
        shooting_rating = @shooting_rating,
        passing_rating = @passing_rating,
        dribbling_rating = @dribbling_rating,
        defending_rating = @defending_rating,
        physical_rating = @physical_rating,
        overall_rating = @overall_rating,
        card_name = @card_name,
        card_position = @card_position,
        nationality = @nationality,
        jersey_number = @jersey_number,
        height_cm = @height_cm,
        weight_kg = @weight_kg,
        bio_note = @bio_note,
        avatar_url = @avatar_url,
        avatar_zoom = @avatar_zoom,
        avatar_offset_x = @avatar_offset_x,
        avatar_offset_y = @avatar_offset_y
    WHERE player_id = @user_id;
END
ELSE
BEGIN
    INSERT INTO dbo.Player_Profiles
        (player_id, preferred_position, secondary_position, preferred_foot, birth_year, district,
         pace_rating, shooting_rating, passing_rating, dribbling_rating, defending_rating, physical_rating, overall_rating,
         card_name, card_position, nationality, jersey_number, height_cm, weight_kg, bio_note, avatar_url,
         avatar_zoom, avatar_offset_x, avatar_offset_y)
    VALUES
        (@user_id, @preferred_position, @secondary_position, @preferred_foot, @birth_year, @district,
         @pace_rating, @shooting_rating, @passing_rating, @dribbling_rating, @defending_rating, @physical_rating, @overall_rating,
         @card_name, @card_position, @nationality, @jersey_number, @height_cm, @weight_kg, @bio_note, @avatar_url,
         @avatar_zoom, @avatar_offset_x, @avatar_offset_y);
END;";

        var sw = Stopwatch.StartNew();
        try
        {
            await using var conn = await db.OpenConnectionAsync();
            await using var tx = (SqlTransaction)await conn.BeginTransactionAsync();

            var userParams = new[]
            {
                new SqlParameter("@user_id", userId),
                new SqlParameter("@full_name", fullName),
                new SqlParameter("@phone_number", phone),
                new SqlParameter("@username", (object?)nextUsername ?? DBNull.Value)
            };

            await using (var cmd1 = new SqlCommand(updateUserSql, conn, tx))
            {
                cmd1.Parameters.AddRange(userParams);
                await cmd1.ExecuteNonQueryAsync();
            }

            if (userRole is not ("Admin" or "Facility_Owner"))
            {
                var profileParams = new[]
                {
                    new SqlParameter("@user_id", userId),
                    new SqlParameter("@preferred_position", prefPos),
                    new SqlParameter("@secondary_position", (object?)secPos ?? DBNull.Value),
                    new SqlParameter("@preferred_foot", prefFoot),
                    new SqlParameter("@birth_year", (object?)birthYear ?? DBNull.Value),
                    new SqlParameter("@district", district),
                    new SqlParameter("@pace_rating", pace),
                    new SqlParameter("@shooting_rating", shooting),
                    new SqlParameter("@passing_rating", passing),
                    new SqlParameter("@dribbling_rating", dribbling),
                    new SqlParameter("@defending_rating", defending),
                    new SqlParameter("@physical_rating", physical),
                    new SqlParameter("@overall_rating", overall),
                    new SqlParameter("@card_name", cardName),
                    new SqlParameter("@card_position", cardPos),
                    new SqlParameter("@nationality", nationality),
                    new SqlParameter("@jersey_number", (object?)jerseyNumber ?? DBNull.Value),
                    new SqlParameter("@height_cm", (object?)heightCm ?? DBNull.Value),
                    new SqlParameter("@weight_kg", (object?)weightKg ?? DBNull.Value),
                    new SqlParameter("@bio_note", (object?)bioNote ?? DBNull.Value),
                    new SqlParameter("@avatar_url", (object?)avatarUrl ?? DBNull.Value),
                    new SqlParameter("@avatar_zoom", avatarZoom),
                    new SqlParameter("@avatar_offset_x", offsetX),
                    new SqlParameter("@avatar_offset_y", offsetY)
                };

                await using (var cmd2 = new SqlCommand(upsertProfileSql, conn, tx))
                {
                    cmd2.Parameters.AddRange(profileParams);
                    await cmd2.ExecuteNonQueryAsync();
                }

                await using (var calCmd = new SqlCommand("dbo.sp_RecalculatePlayerCalibration", conn, tx) { CommandType = CommandType.StoredProcedure })
                {
                    calCmd.Parameters.AddWithValue("@player_id", userId);
                    await calCmd.ExecuteNonQueryAsync();
                }
            }

            await tx.CommitAsync();
            sw.Stop();

            await db.RecordExternalExecutionAsync("PROFILE-UPDATE", $"{updateUserSql} {upsertProfileSql}",
                [new SqlParameter("@user_id", userId), new SqlParameter("@full_name", fullName), new SqlParameter("@overall_rating", overall)],
                sw.ElapsedMilliseconds, userId);

            // Fetch latest merged profile so email, role, career counters are returned accurately
            return await GetMyProfile();
        }
        catch (SqlException ex) when (ex.Number is 2601 or 2627)
        {
            sw.Stop();
            await db.RecordExternalExecutionAsync("PROFILE-UPDATE:ERR", updateUserSql, null, sw.ElapsedMilliseconds, userId);
            if (ex.Message.Contains("UQ_Users_Username", StringComparison.OrdinalIgnoreCase) ||
                ex.Message.Contains("username", StringComparison.OrdinalIgnoreCase))
            {
                return Conflict(new { error = "Bu kullanıcı adı başka bir oyuncu tarafından kullanılıyor." });
            }
            return Conflict(new { error = "Bu telefon numarası başka bir hesaba kayıtlı." });
        }
        catch (SqlException ex) when (ex.Number == 547)
        {
            sw.Stop();
            await db.RecordExternalExecutionAsync("PROFILE-UPDATE:ERR", upsertProfileSql, null, sw.ElapsedMilliseconds, userId);
            return BadRequest(new { error = "Profil alanlarından biri geçersiz değer içeriyor." });
        }
    }

    [HttpGet("{id:int}")]
    public async Task<IActionResult> GetPlayerById(int id)
    {
        const string sql = @"
SELECT
    u.user_id,
    u.full_name,
    u.username,
    u.role,
    pp.preferred_position,
    pp.secondary_position,
    pp.preferred_foot,
    pp.birth_year,
    pp.district,
    pp.pace_rating,
    pp.shooting_rating,
    pp.passing_rating,
    pp.dribbling_rating,
    pp.defending_rating,
    pp.physical_rating,
    pp.overall_rating,
    pp.reliability_score,
    pp.matches_played,
    pp.total_goals,
    pp.total_assists,
    pp.mvp_count,
    pp.no_show_count,
    pp.card_name,
    pp.card_position,
    pp.nationality,
    pp.jersey_number,
    pp.height_cm,
    pp.weight_kg,
    pp.bio_note,
    pp.avatar_url,
    pp.avatar_zoom,
    pp.avatar_offset_x,
    pp.avatar_offset_y
FROM dbo.Player_Profiles pp
INNER JOIN dbo.Users u ON u.user_id = pp.player_id
WHERE pp.player_id = @playerId AND u.is_active = 1;";

        var rows = await db.QueryAsync("OP-03", sql, r =>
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
                playerId = r.GetInt32(0),
                fullName = r.GetString(1),
                username = r.GetString(2),
                role = r.GetString(3),
                preferredPosition = r.GetString(4),
                secondaryPosition = r.IsDBNull(5) ? null : r.GetString(5),
                preferredFoot = r.GetString(6),
                birthYear = r.IsDBNull(7) ? (short?)null : r.GetInt16(7),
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
                matchesPlayed = r.GetInt32(17),
                totalGoals = r.GetInt32(18),
                totalAssists = r.GetInt32(19),
                mvpCount = r.GetInt32(20),
                noShowCount = r.GetInt32(21),
                cardName = r.IsDBNull(22) ? null : r.GetString(22),
                cardPosition = r.IsDBNull(23) ? null : r.GetString(23),
                nationality = r.IsDBNull(24) ? "TR" : r.GetString(24),
                jerseyNumber = r.IsDBNull(25) ? (byte?)null : r.GetByte(25),
                heightCm = r.IsDBNull(26) ? (short?)null : r.GetInt16(26),
                weightKg = r.IsDBNull(27) ? (short?)null : r.GetInt16(27),
                bioNote = r.IsDBNull(28) ? null : r.GetString(28),
                avatarUrl = r.IsDBNull(29) ? null : r.GetString(29),
                avatarZoom = r.IsDBNull(30) ? 1.00m : r.GetDecimal(30),
                avatarOffsetX = r.IsDBNull(31) ? (short)0 : r.GetInt16(31),
                avatarOffsetY = r.IsDBNull(32) ? (short)0 : r.GetInt16(32)
            };
        }, [new SqlParameter("@playerId", id)], userId: id, logToDb: false);

        var player = rows.FirstOrDefault();
        return player is null ? NotFound(new { error = "Oyuncu bulunamadı." }) : Ok(player);
    }
}
