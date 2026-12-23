using System.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using TurfManagement.Api.Data;
using TurfManagement.Api.Models;
using TurfManagement.Api.Security;

namespace TurfManagement.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public sealed class FriendsController(SqlDbExecutor db) : ControllerBase
{
    private static object MapFriendRow(SqlDataReader r)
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
        string status = r.GetString(24);

        return new
        {
            friendshipId = r.GetInt32(0),
            userId = r.GetInt32(1),
            playerId = r.GetInt32(1),
            fullName = r.GetString(2),
            username = r.GetString(3),
            phoneNumber = status == "Accepted" ? r.GetString(4) : null,
            district = r.GetString(5),
            preferredPosition = r.GetString(6),
            secondaryPosition = r.IsDBNull(7) ? null : r.GetString(7),
            preferredFoot = r.GetString(8),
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
            cardName = r.IsDBNull(17) ? r.GetString(2).ToUpperInvariant() : r.GetString(17),
            cardPosition = r.IsDBNull(18) ? r.GetString(6) : r.GetString(18),
            nationality = r.IsDBNull(19) ? "TR" : r.GetString(19),
            avatarUrl = r.IsDBNull(20) ? null : r.GetString(20),
            avatarZoom = r.IsDBNull(21) ? 1.00m : r.GetDecimal(21),
            avatarOffsetX = r.IsDBNull(22) ? (short)0 : r.GetInt16(22),
            avatarOffsetY = r.IsDBNull(23) ? (short)0 : r.GetInt16(23),
            status,
            direction = r.GetString(25),
            createdAt = r.GetDateTime(26).ToString("yyyy-MM-dd HH:mm")
        };
    }

    [HttpGet]
    public async Task<IActionResult> GetMyFriends()
    {
        if (!TokenService.TryValidate(Request, out int userId, out _))
        {
            return Unauthorized(new { error = "Arkadaş listenizi görüntülemek için giriş yapmalısınız." });
        }

        const string sql = @"
SELECT
    f.friendship_id,
    u.user_id,
    u.full_name,
    u.username,
    u.phone_number,
    ISNULL(pp.district, N'Buca') AS district,
    ISNULL(pp.preferred_position, 'MID') AS preferred_position,
    pp.secondary_position,
    ISNULL(pp.preferred_foot, 'Right') AS preferred_foot,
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
    f.status,
    CASE WHEN f.requester_id = @userId THEN 'Outgoing' ELSE 'Incoming' END AS direction,
    f.created_at
FROM dbo.Friendships f
INNER JOIN dbo.Users u
    ON u.user_id = CASE WHEN f.requester_id = @userId THEN f.addressee_id ELSE f.requester_id END
LEFT JOIN dbo.Player_Profiles pp ON pp.player_id = u.user_id
WHERE (f.requester_id = @userId OR f.addressee_id = @userId)
  AND u.is_active = 1
ORDER BY f.status ASC, u.full_name ASC;";

        var rows = await db.QueryAsync(
            "FRIENDS-LIST",
            sql,
            MapFriendRow,
            [new SqlParameter("@userId", userId)],
            userId: userId,
            logToDb: false);

        var friends = rows.Where(x => (string)((dynamic)x).status == "Accepted").ToList();
        var incomingRequests = rows.Where(x => (string)((dynamic)x).status == "Pending" && (string)((dynamic)x).direction == "Incoming").ToList();
        var outgoingRequests = rows.Where(x => (string)((dynamic)x).status == "Pending" && (string)((dynamic)x).direction == "Outgoing").ToList();

        return Ok(new { friends, incomingRequests, outgoingRequests });
    }

    [HttpGet("discover")]
    public async Task<IActionResult> DiscoverPlayers([FromQuery] string? q = null)
    {
        if (!TokenService.TryValidate(Request, out int userId, out _))
        {
            return Unauthorized(new { error = "Oyuncu aramak için giriş yapmalısınız." });
        }

        string? rawTrim = string.IsNullOrWhiteSpace(q) ? null : q.Trim();
        string? searchPattern = rawTrim is null ? null : $"%{rawTrim}%";
        string? unamePattern = rawTrim is null ? null : $"%{UsernameHelper.NormalizeCandidate(rawTrim)}%";
        const string sql = @"
SELECT TOP (40)
    u.user_id,
    u.full_name,
    u.username,
    ISNULL(pp.district, N'Buca') AS district,
    ISNULL(pp.preferred_position, 'MID') AS preferred_position,
    ISNULL(pp.preferred_foot, 'Right') AS preferred_foot,
    ISNULL(pp.overall_rating, 70) AS overall_rating,
    ISNULL(pp.card_name, UPPER(LEFT(u.full_name, 30))) AS card_name,
    ISNULL(pp.card_position, ISNULL(pp.preferred_position, 'MID')) AS card_position,
    pp.avatar_url,
    f.friendship_id,
    CASE
        WHEN f.friendship_id IS NULL THEN 'None'
        WHEN f.status = 'Accepted' THEN 'Friends'
        WHEN f.requester_id = @userId THEN 'Outgoing'
        ELSE 'Incoming'
    END AS relation_status,
    ISNULL(pp.pace_rating, 70) AS pace_rating,
    ISNULL(pp.shooting_rating, 70) AS shooting_rating,
    ISNULL(pp.passing_rating, 70) AS passing_rating,
    ISNULL(pp.dribbling_rating, 70) AS dribbling_rating,
    ISNULL(pp.defending_rating, 70) AS defending_rating,
    ISNULL(pp.physical_rating, 70) AS physical_rating
FROM dbo.Users u
LEFT JOIN dbo.Player_Profiles pp ON pp.player_id = u.user_id
LEFT JOIN dbo.Friendships f
    ON f.user_low = CASE WHEN @userId < u.user_id THEN @userId ELSE u.user_id END
   AND f.user_high = CASE WHEN @userId < u.user_id THEN u.user_id ELSE @userId END
WHERE u.user_id <> @userId
  AND u.is_active = 1
  AND u.role NOT IN ('Admin', 'Facility_Owner')
  AND (
      @searchPattern IS NULL
      OR u.full_name LIKE @searchPattern
      OR u.username LIKE @unamePattern
      OR pp.district LIKE @searchPattern
      OR pp.preferred_position LIKE @searchPattern
  )
ORDER BY u.full_name ASC;";

        var rows = await db.QueryAsync(
            "FRIENDS-DISCOVER",
            sql,
            r =>
            {
                byte overall = r.GetByte(6);
                int selfBase = UsernameHelper.ComputeSelfBaseOvr(
                    r.GetByte(12), r.GetByte(13), r.GetByte(14), r.GetByte(15), r.GetByte(16), r.GetByte(17));
                int ovrDelta = UsernameHelper.ComputeOvrDelta(overall, selfBase);
                return new
                {
                    userId = r.GetInt32(0),
                    playerId = r.GetInt32(0),
                    fullName = r.GetString(1),
                    username = r.GetString(2),
                    district = r.GetString(3),
                    preferredPosition = r.GetString(4),
                    preferredFoot = r.GetString(5),
                    overallRating = overall,
                    selfBaseOvr = selfBase,
                    ovrDelta,
                    cardName = r.GetString(7),
                    cardPosition = r.GetString(8),
                    avatarUrl = r.IsDBNull(9) ? null : r.GetString(9),
                    friendshipId = r.IsDBNull(10) ? (int?)null : r.GetInt32(10),
                    relationStatus = r.GetString(11)
                };
            },
            [
                new SqlParameter("@userId", userId),
                new SqlParameter("@searchPattern", (object?)searchPattern ?? DBNull.Value),
                new SqlParameter("@unamePattern", (object?)unamePattern ?? DBNull.Value)
            ],
            userId: userId,
            logToDb: false);

        return Ok(rows);
    }

    [HttpPost("request")]
    public async Task<IActionResult> SendRequest([FromBody] SendFriendRequestDto req)
    {
        if (!TokenService.TryValidate(Request, out int userId, out _))
        {
            return Unauthorized(new { error = "Arkadaşlık isteği göndermek için giriş yapmalısınız." });
        }

        int targetUserId = req.TargetUserId;
        string? resolvedUsername = null;

        if (targetUserId <= 0 && !string.IsNullOrWhiteSpace(req.Username))
        {
            string uname = UsernameHelper.NormalizeCandidate(req.Username);
            if (string.IsNullOrWhiteSpace(uname))
            {
                return BadRequest(new { error = "Geçerli bir kullanıcı adı girin." });
            }

            const string lookupSql = "SELECT TOP (1) user_id, username FROM dbo.Users WHERE LOWER(username) = LOWER(@uname) AND is_active = 1 AND role NOT IN ('Admin', 'Facility_Owner');";
            var found = await db.QueryAsync(
                "FRIENDS-REQ-UNAME",
                lookupSql,
                r => new { userId = r.GetInt32(0), username = r.GetString(1) },
                [new SqlParameter("@uname", uname)],
                userId: userId,
                logToDb: false);

            var hit = found.FirstOrDefault();
            if (hit is null)
            {
                return NotFound(new { error = $"@{uname} kullanıcı adına sahip bir oyuncu bulunamadı." });
            }

            targetUserId = hit.userId;
            resolvedUsername = hit.username;
        }

        if (targetUserId <= 0)
        {
            return BadRequest(new { error = "Lütfen bir kullanıcı adı (@username) veya geçerli bir oyuncu seçin." });
        }

        if (targetUserId == userId)
        {
            return BadRequest(new { error = "Kendinize arkadaşlık isteği gönderemezsiniz." });
        }

        int low = Math.Min(userId, targetUserId);
        int high = Math.Max(userId, targetUserId);

        const string targetCheckSql = "SELECT TOP (1) username FROM dbo.Users WHERE user_id = @targetId AND is_active = 1 AND role NOT IN ('Admin', 'Facility_Owner');";
        var targetRows = await db.QueryAsync(
            "FRIENDS-REQ-CHK",
            targetCheckSql,
            r => r.GetString(0),
            [new SqlParameter("@targetId", targetUserId)],
            userId: userId,
            logToDb: false);
        if (targetRows.Count == 0)
        {
            return NotFound(new { error = "Hedef kullanıcı bulunamadı." });
        }
        resolvedUsername ??= targetRows[0];

        const string existingSql = @"
SELECT friendship_id, requester_id, addressee_id, status
FROM dbo.Friendships
WHERE user_low = @low AND user_high = @high;";

        var existingRows = await db.QueryAsync(
            "FRIENDS-REQ-PAIR",
            existingSql,
            r => new
            {
                friendshipId = r.GetInt32(0),
                requesterId = r.GetInt32(1),
                addresseeId = r.GetInt32(2),
                status = r.GetString(3)
            },
            [new SqlParameter("@low", low), new SqlParameter("@high", high)],
            userId: userId,
            logToDb: false);

        var pair = existingRows.FirstOrDefault();
        if (pair is not null)
        {
            if (pair.status == "Accepted")
            {
                return Conflict(new { error = $"@{resolvedUsername} zaten arkadaş listenizde." });
            }
            if (pair.requesterId == userId)
            {
                return Conflict(new { error = $"@{resolvedUsername} kullanıcısına zaten arkadaşlık isteği gönderdiniz." });
            }

            // Counter-request from addressee automatically accepts the pending incoming request
            const string acceptSql = @"
UPDATE dbo.Friendships
SET status = 'Accepted', responded_at = SYSDATETIME()
WHERE friendship_id = @fid;";
            await db.ExecuteNonQueryAsync("FRIENDS-AUTO-ACCEPT", acceptSql, [new SqlParameter("@fid", pair.friendshipId)], userId: userId);
            return Ok(new { friendshipId = pair.friendshipId, status = "Accepted", message = $"@{resolvedUsername} kullanıcısının gelen isteği onaylandı!" });
        }

        const string insertSql = @"
INSERT INTO dbo.Friendships (requester_id, addressee_id, status)
OUTPUT INSERTED.friendship_id
VALUES (@requesterId, @addresseeId, 'Pending');";

        try
        {
            int newId = await db.ExecuteScalarAsync<int>(
                "FRIENDS-REQUEST",
                insertSql,
                [new SqlParameter("@requesterId", userId), new SqlParameter("@addresseeId", targetUserId)],
                userId: userId);

            return Ok(new { friendshipId = newId, status = "Pending", message = $"@{resolvedUsername} kullanıcısına arkadaşlık isteği gönderildi." });
        }
        catch (SqlException ex) when (ex.Number is 2601 or 2627 or 547)
        {
            return Conflict(new { error = "Bu kullanıcı ile zaten aktif bir arkadaşlık kaydı var." });
        }
    }

    [HttpPost("{friendshipId:int}/accept")]
    public async Task<IActionResult> AcceptRequest(int friendshipId)
    {
        if (!TokenService.TryValidate(Request, out int userId, out _))
        {
            return Unauthorized(new { error = "İsteği onaylamak için giriş yapmalısınız." });
        }

        const string sql = @"
UPDATE dbo.Friendships
SET status = 'Accepted', responded_at = SYSDATETIME()
WHERE friendship_id = @fid
  AND addressee_id = @userId
  AND status = 'Pending';";

        int affected = await db.ExecuteNonQueryAsync(
            "FRIENDS-ACCEPT",
            sql,
            [new SqlParameter("@fid", friendshipId), new SqlParameter("@userId", userId)],
            userId: userId);

        if (affected == 0)
        {
            return NotFound(new { error = "Onaylanabilecek bekleyen arkadaşlık isteği bulunamadı." });
        }

        return Ok(new { friendshipId, status = "Accepted", message = "Arkadaşlık isteği kabul edildi." });
    }

    [HttpDelete("{friendshipId:int}")]
    public async Task<IActionResult> RemoveFriendship(int friendshipId)
    {
        if (!TokenService.TryValidate(Request, out int userId, out _))
        {
            return Unauthorized(new { error = "İşlem için giriş yapmalısınız." });
        }

        const string sql = @"
DELETE FROM dbo.Friendships
WHERE friendship_id = @fid
  AND (requester_id = @userId OR addressee_id = @userId);";

        int affected = await db.ExecuteNonQueryAsync(
            "FRIENDS-REMOVE",
            sql,
            [new SqlParameter("@fid", friendshipId), new SqlParameter("@userId", userId)],
            userId: userId);

        if (affected == 0)
        {
            return NotFound(new { error = "Arkadaşlık kaydı bulunamadı." });
        }

        return Ok(new { friendshipId, message = "Arkadaşlık kaydı kaldırıldı." });
    }
}
