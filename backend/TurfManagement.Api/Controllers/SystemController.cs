using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using TurfManagement.Api.Data;
using TurfManagement.Api.Security;

namespace TurfManagement.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public sealed class SystemController(SqlDbExecutor db) : ControllerBase
{
    [HttpGet("status")]
    public async Task<IActionResult> GetStatus()
    {
        if (!TokenService.TryValidate(Request, out _, out string role) ||
            !string.Equals(role, "Admin", StringComparison.OrdinalIgnoreCase))
        {
            return Unauthorized(new { error = "Bu alana yalnızca Admin erişebilir." });
        }

        const string sql = @"
SELECT
    CAST(@@SERVERNAME AS NVARCHAR(128)) AS server_name,
    DB_NAME() AS database_name,
    (SELECT COUNT(*) FROM sys.tables) AS table_count,
    (SELECT COUNT(*) FROM sys.triggers WHERE parent_class_desc = 'OBJECT_OR_COLUMN') AS trigger_count,
    (SELECT COUNT(*) FROM sys.views) AS view_count,
    (SELECT COUNT(*) FROM sys.procedures) AS procedure_count,
    (SELECT COUNT(*) FROM dbo.Sql_Query_Logs) AS logged_queries_count;";

        var rows = await db.QueryAsync("SYS-STATUS", sql, r => new
        {
            serverName = r.GetString(0),
            databaseName = r.GetString(1),
            tableCount = r.GetInt32(2),
            triggerCount = r.GetInt32(3),
            viewCount = r.GetInt32(4),
            procedureCount = r.GetInt32(5),
            loggedQueriesCount = r.GetInt32(6),
            logFilePath = db.LogFilePath,
            checkedAt = DateTime.Now
        }, logToDb: false);

        return Ok(rows.FirstOrDefault());
    }

    [HttpGet("query-logs")]
    public async Task<IActionResult> GetQueryLogs([FromQuery] int top = 50)
    {
        if (!TokenService.TryValidate(Request, out _, out string role) || role != "Admin")
        {
            return Unauthorized(new { error = "Bu alana yalnızca Admin erişebilir." });
        }

        int safeTop = Math.Clamp(top, 1, 200);

        string sql = $@"
SELECT TOP ({safeTop})
    l.log_id,
    l.executed_at,
    l.operation_code,
    ISNULL(u.full_name, N'System / Anonymous') AS executed_by,
    l.sql_query_text,
    l.parameters_summary,
    l.execution_duration_ms
FROM dbo.Sql_Query_Logs l
LEFT JOIN dbo.Users u ON u.user_id = l.executed_by_user_id
ORDER BY l.log_id DESC;";

        // logToDb = false prevents log-viewer polling from creating recursive log entries in the DB table,
        // while still appending to sql_query_log.txt.
        var dbLogs = await db.QueryAsync("SYS-QUERYLOGS", sql, r => new
        {
            logId = r.GetInt64(0),
            executedAt = r.GetDateTime(1),
            operationCode = r.IsDBNull(2) ? null : r.GetString(2),
            executedBy = r.GetString(3),
            sqlQueryText = r.GetString(4),
            parametersSummary = r.IsDBNull(5) ? null : r.GetString(5),
            executionDurationMs = r.IsDBNull(6) ? (int?)null : r.GetInt32(6)
        }, logToDb: false);

        var fileTail = await db.ReadRecentFileLogLinesAsync(20);

        return Ok(new
        {
            logFilePath = db.LogFilePath,
            totalReturned = dbLogs.Count,
            databaseLogs = dbLogs,
            recentFileLogLines = fileTail
        });
    }

    [HttpGet("overview")]
    public async Task<IActionResult> GetOverview()
    {
        if (!TokenService.TryValidate(Request, out int adminUserId, out string role) ||
            !string.Equals(role, "Admin", StringComparison.OrdinalIgnoreCase))
        {
            return Unauthorized(new { error = "Bu alana yalnızca Admin erişebilir." });
        }

        const string kpiSql = @"
SELECT
    (SELECT COUNT(*) FROM dbo.Users) AS total_users,
    (SELECT COUNT(*) FROM dbo.Users WHERE role = 'Player' AND is_active = 1) AS active_players,
    (SELECT COUNT(*) FROM dbo.Users WHERE role = 'Facility_Owner') AS owner_count,
    (SELECT COUNT(*) FROM dbo.Facilities) AS total_facilities,
    (SELECT COUNT(*) FROM dbo.Facilities WHERE is_verified = 1) AS verified_facilities,
    (SELECT COUNT(*) FROM dbo.Reservations WHERE status IN ('Pending', 'Confirmed')) AS active_reservations,
    (SELECT COUNT(*) FROM dbo.Tournaments) AS total_tournaments,
    (SELECT COUNT(*) FROM dbo.Tournaments WHERE status = 'Ongoing') AS ongoing_tournaments;";

        var kpis = await db.QueryAsync(
            "ADMIN-OVERVIEW-KPI",
            kpiSql,
            r => new
            {
                totalUsers = r.GetInt32(0),
                activePlayers = r.GetInt32(1),
                ownerCount = r.GetInt32(2),
                totalFacilities = r.GetInt32(3),
                verifiedFacilities = r.GetInt32(4),
                activeReservations = r.GetInt32(5),
                totalTournaments = r.GetInt32(6),
                ongoingTournaments = r.GetInt32(7)
            },
            userId: adminUserId,
            logToDb: false);

        const string usersSql = @"
SELECT user_id, full_name, username, email, phone_number, role, is_active, created_at
FROM dbo.Users
ORDER BY
    CASE role WHEN 'Admin' THEN 0 WHEN 'Facility_Owner' THEN 1 ELSE 2 END,
    created_at DESC;";

        var users = await db.QueryAsync(
            "ADMIN-OVERVIEW-USERS",
            usersSql,
            r => new
            {
                userId = r.GetInt32(0),
                fullName = r.GetString(1),
                username = r.GetString(2),
                email = r.GetString(3),
                phoneNumber = r.GetString(4),
                role = r.GetString(5),
                isActive = r.GetBoolean(6),
                createdAt = r.GetDateTime(7).ToString("yyyy-MM-dd HH:mm")
            },
            userId: adminUserId,
            logToDb: false);

        const string facilitiesSql = @"
SELECT
    f.facility_id, f.owner_id, ISNULL(u.full_name, N'Atanmamış') AS owner_name,
    f.facility_name, f.city, f.district, f.contact_phone, f.is_verified,
    (SELECT COUNT(*) FROM dbo.Pitches p WHERE p.facility_id = f.facility_id AND p.is_active = 1) AS active_pitches,
    (SELECT COUNT(*) FROM dbo.Tournaments t WHERE t.facility_id = f.facility_id) AS tournament_count
FROM dbo.Facilities f
LEFT JOIN dbo.Users u ON u.user_id = f.owner_id
ORDER BY f.facility_id ASC;";

        var facilities = await db.QueryAsync(
            "ADMIN-OVERVIEW-FAC",
            facilitiesSql,
            r => new
            {
                facilityId = r.GetInt32(0),
                ownerId = r.GetInt32(1),
                ownerName = r.GetString(2),
                facilityName = r.GetString(3),
                city = r.GetString(4),
                district = r.GetString(5),
                contactPhone = r.GetString(6),
                isVerified = r.GetBoolean(7),
                activePitches = r.GetInt32(8),
                tournamentCount = r.GetInt32(9)
            },
            userId: adminUserId,
            logToDb: false);

        return Ok(new
        {
            kpis = kpis.FirstOrDefault(),
            users,
            facilities
        });
    }

    [HttpPut("users/{targetUserId:int}/status")]
    public async Task<IActionResult> UpdateUserStatus(int targetUserId, [FromBody] TurfManagement.Api.Models.UpdateAdminUserStatusRequest req)
    {
        if (!TokenService.TryValidate(Request, out int adminUserId, out string role) ||
            !string.Equals(role, "Admin", StringComparison.OrdinalIgnoreCase))
        {
            return Unauthorized(new { error = "Bu alana yalnızca Admin erişebilir." });
        }

        if (targetUserId == adminUserId && !req.IsActive)
        {
            return BadRequest(new { error = "Kendi admin hesabınızı pasife alamazsınız." });
        }

        int affected = await db.ExecuteNonQueryAsync(
            "ADMIN-USER-STATUS",
            "UPDATE dbo.Users SET is_active = @active WHERE user_id = @uid;",
            [
                new SqlParameter("@active", req.IsActive),
                new SqlParameter("@uid", targetUserId)
            ],
            userId: adminUserId);

        if (affected == 0)
        {
            return NotFound(new { error = "Kullanıcı bulunamadı." });
        }

        return Ok(new
        {
            userId = targetUserId,
            isActive = req.IsActive,
            message = req.IsActive ? "Kullanıcı hesabı aktifleştirildi." : "Kullanıcı hesabı askıya alındı."
        });
    }

    [HttpPut("facilities/{facilityId:int}/manage")]
    public async Task<IActionResult> ManageFacility(int facilityId, [FromBody] TurfManagement.Api.Models.UpdateAdminFacilityManageRequest req)
    {
        if (!TokenService.TryValidate(Request, out int adminUserId, out string role) ||
            !string.Equals(role, "Admin", StringComparison.OrdinalIgnoreCase))
        {
            return Unauthorized(new { error = "Bu alana yalnızca Admin erişebilir." });
        }

        var ownerRows = await db.QueryAsync(
            "ADMIN-FAC-OWNER-CHK",
            "SELECT user_id, role FROM dbo.Users WHERE user_id = @uid AND is_active = 1;",
            r => new { userId = r.GetInt32(0), role = r.GetString(1) },
            [new SqlParameter("@uid", req.OwnerId)],
            userId: adminUserId,
            logToDb: false);

        if (ownerRows.Count == 0 ||
            !(string.Equals(ownerRows[0].role, "Facility_Owner", StringComparison.OrdinalIgnoreCase) ||
              string.Equals(ownerRows[0].role, "Admin", StringComparison.OrdinalIgnoreCase)))
        {
            return BadRequest(new { error = "Seçilen sahip yalnızca aktif bir Facility_Owner veya Admin olabilir." });
        }

        int affected = await db.ExecuteNonQueryAsync(
            "ADMIN-FAC-MANAGE",
            "UPDATE dbo.Facilities SET owner_id = @ownerId, is_verified = @verified WHERE facility_id = @fid;",
            [
                new SqlParameter("@ownerId", req.OwnerId),
                new SqlParameter("@verified", req.IsVerified),
                new SqlParameter("@fid", facilityId)
            ],
            userId: adminUserId);

        if (affected == 0)
        {
            return NotFound(new { error = "Tesis bulunamadı." });
        }

        return Ok(new
        {
            facilityId,
            ownerId = req.OwnerId,
            isVerified = req.IsVerified,
            message = "Tesis sahip ve onay ayarları güncellendi."
        });
    }
}
