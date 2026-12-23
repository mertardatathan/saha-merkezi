using System.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using TurfManagement.Api.Data;
using TurfManagement.Api.Models;
using TurfManagement.Api.Security;

namespace TurfManagement.Api.Controllers;

[ApiController]
[Route("api/[controller]")]
public sealed class OwnerController(SqlDbExecutor db) : ControllerBase
{
    private static readonly (int StartHour, int EndHour)[] DefaultHourlySlots =
    [
        (16, 17),
        (17, 18),
        (18, 19),
        (19, 20),
        (20, 21),
        (21, 22),
        (22, 23),
        (23,  0),
    ];

    private static (bool HasPrime, int StartHour, TimeSpan StartTimeSpan, decimal Multiplier) NormalizePrimeTime(UpsertOwnerPitchRequest req)
    {
        int startHour = 20;
        if (!string.IsNullOrWhiteSpace(req.PrimeStartTime))
        {
            string raw = req.PrimeStartTime.Trim();
            if (TimeSpan.TryParse(raw, out var ts))
            {
                startHour = Math.Clamp(ts.Hours, 16, 23);
            }
            else if (int.TryParse(raw, out int parsedHour))
            {
                startHour = Math.Clamp(parsedHour, 16, 23);
            }
        }

        decimal mult = req.HasPrimeTime
            ? Math.Clamp(Math.Round(req.PrimeMultiplier <= 1.00m ? 1.25m : req.PrimeMultiplier, 2), 1.05m, 3.00m)
            : 1.00m;

        return (req.HasPrimeTime, startHour, TimeSpan.FromHours(startHour), mult);
    }

    private static bool TryGetOwnerOrAdmin(HttpRequest request, out int userId, out bool isAdmin)
    {
        isAdmin = false;
        if (!TokenService.TryValidate(request, out userId, out string role))
        {
            return false;
        }
        isAdmin = string.Equals(role, "Admin", StringComparison.OrdinalIgnoreCase);
        return isAdmin || string.Equals(role, "Facility_Owner", StringComparison.OrdinalIgnoreCase);
    }

    private static (string Format, byte MaxPlayers) NormalizePitchFormat(string? raw)
    {
        string fmt = (raw ?? "7v7").Trim().ToLowerInvariant();
        return fmt switch
        {
            "6v6" => ("6v6", (byte)12),
            "8v8" => ("8v8", (byte)16),
            _ => ("7v7", (byte)14)
        };
    }

    [HttpGet("dashboard")]
    public async Task<IActionResult> GetDashboard()
    {
        if (!TryGetOwnerOrAdmin(Request, out int userId, out bool isAdmin))
        {
            return Unauthorized(new { error = "Bu panele yalnızca halı saha sahipleri erişebilir." });
        }

        const string facSql = @"
SELECT
    f.facility_id, f.owner_id, f.facility_name, f.city, f.district,
    ISNULL(f.neighborhood, f.district) AS neighborhood, f.address,
    f.contact_phone, ISNULL(f.description, N'') AS description,
    f.opening_hours, ISNULL(f.google_maps_url, '') AS google_maps_url,
    ISNULL(f.image_url, '') AS image_url,
    f.has_parking, f.has_showers, f.has_cafeteria, f.has_equipment_rental,
    f.has_camera_system, f.has_lighting, f.has_wifi, f.has_shoe_rental, f.has_tribune
FROM dbo.Facilities f
WHERE (@isAdmin = 1 OR f.owner_id = @userId)
ORDER BY f.facility_id ASC;";

        var facilities = await db.QueryAsync(
            "OWNER-FAC",
            facSql,
            r => new
            {
                facilityId = r.GetInt32(0),
                ownerId = r.GetInt32(1),
                facilityName = r.GetString(2),
                city = r.GetString(3),
                district = r.GetString(4),
                neighborhood = r.GetString(5),
                address = r.GetString(6),
                contactPhone = r.GetString(7),
                description = r.GetString(8),
                openingHours = r.GetString(9),
                googleMapsUrl = r.GetString(10),
                imageUrl = r.GetString(11),
                hasParking = r.GetBoolean(12),
                hasShowers = r.GetBoolean(13),
                hasCafeteria = r.GetBoolean(14),
                hasEquipmentRental = r.GetBoolean(15),
                hasCameraSystem = r.GetBoolean(16),
                hasLighting = r.GetBoolean(17),
                hasWifi = r.GetBoolean(18),
                hasShoeRental = r.GetBoolean(19),
                hasTribune = r.GetBoolean(20)
            },
            [new SqlParameter("@isAdmin", isAdmin ? 1 : 0), new SqlParameter("@userId", userId)],
            userId: userId,
            logToDb: false);

        const string pitchesSql = @"
SELECT
    p.pitch_id, p.facility_id, p.pitch_name, p.capacity_format, p.max_players,
    p.surface_type, p.is_indoor, p.base_hourly_price, p.is_active,
    CAST(CASE WHEN EXISTS (
        SELECT 1 FROM dbo.Pitch_Time_Slots pts
        WHERE pts.pitch_id = p.pitch_id AND pts.is_active = 1 AND pts.is_prime_time = 1
    ) THEN 1 ELSE 0 END AS BIT) AS has_prime_time,
    ISNULL((
        SELECT TOP (1) CONVERT(VARCHAR(5), pts.start_time, 108)
        FROM dbo.Pitch_Time_Slots pts
        WHERE pts.pitch_id = p.pitch_id AND pts.is_active = 1 AND pts.is_prime_time = 1
        ORDER BY pts.start_time ASC
    ), '20:00') AS prime_start_time,
    ISNULL((
        SELECT TOP (1) pts.price_multiplier
        FROM dbo.Pitch_Time_Slots pts
        WHERE pts.pitch_id = p.pitch_id AND pts.is_active = 1 AND pts.is_prime_time = 1
        ORDER BY pts.start_time ASC
    ), 1.25) AS prime_multiplier
FROM dbo.Pitches p
INNER JOIN dbo.Facilities f ON f.facility_id = p.facility_id
WHERE (@isAdmin = 1 OR f.owner_id = @userId)
ORDER BY p.facility_id ASC, p.pitch_id ASC;";

        var pitches = await db.QueryAsync(
            "OWNER-PITCHES",
            pitchesSql,
            r => new
            {
                pitchId = r.GetInt32(0),
                facilityId = r.GetInt32(1),
                pitchName = r.GetString(2),
                capacityFormat = r.GetString(3),
                maxPlayers = r.GetByte(4),
                surfaceType = r.GetString(5),
                isIndoor = r.GetBoolean(6),
                baseHourlyPrice = r.GetDecimal(7),
                isActive = r.GetBoolean(8),
                hasPrimeTime = r.GetBoolean(9),
                primeStartTime = r.GetString(10),
                primeMultiplier = r.GetDecimal(11)
            },
            [new SqlParameter("@isAdmin", isAdmin ? 1 : 0), new SqlParameter("@userId", userId)],
            userId: userId,
            logToDb: false);

        const string resSql = @"
SELECT
    r.reservation_id, r.reservation_date, r.total_price, r.deposit_paid,
    r.reservation_type, r.status,
    f.facility_id, f.facility_name, p.pitch_id, p.pitch_name, p.capacity_format,
    CONVERT(VARCHAR(5), pts.start_time, 108) AS start_time,
    CONVERT(VARCHAR(5), pts.end_time, 108) AS end_time,
    u.user_id AS organizer_id, u.full_name AS organizer_name, u.username AS organizer_username,
    u.phone_number AS organizer_phone,
    m.match_id, m.match_status,
    ISNULL(m.team_a_name, N'') AS team_a_name, ISNULL(m.team_b_name, N'') AS team_b_name
FROM dbo.Reservations r
INNER JOIN dbo.Pitches p ON p.pitch_id = r.pitch_id
INNER JOIN dbo.Facilities f ON f.facility_id = p.facility_id
INNER JOIN dbo.Pitch_Time_Slots pts ON pts.slot_id = r.slot_id
INNER JOIN dbo.Users u ON u.user_id = r.organizer_id
LEFT JOIN dbo.Matches m ON m.reservation_id = r.reservation_id
WHERE (@isAdmin = 1 OR f.owner_id = @userId)
ORDER BY r.reservation_date DESC, pts.start_time DESC, r.reservation_id DESC;";

        DateTime now = DateTime.Now;
        var reservations = await db.QueryAsync(
            "OWNER-RES",
            resSql,
            r =>
            {
                DateTime resDate = r.GetDateTime(1).Date;
                string startStr = r.GetString(11);
                bool isPast = resDate < now.Date ||
                              (resDate == now.Date && TimeSpan.TryParse(startStr, out var st) && st <= now.TimeOfDay);
                return new
                {
                    reservationId = r.GetInt32(0),
                    reservationDate = resDate.ToString("yyyy-MM-dd"),
                    totalPrice = r.GetDecimal(2),
                    depositPaid = r.GetDecimal(3),
                    reservationType = r.GetString(4),
                    status = r.GetString(5),
                    facilityId = r.GetInt32(6),
                    facilityName = r.GetString(7),
                    pitchId = r.GetInt32(8),
                    pitchName = r.GetString(9),
                    capacityFormat = r.GetString(10),
                    startTime = startStr,
                    endTime = r.GetString(12),
                    organizerId = r.GetInt32(13),
                    organizerName = r.GetString(14),
                    organizerUsername = r.GetString(15),
                    organizerPhone = r.GetString(16),
                    matchId = r.IsDBNull(17) ? (int?)null : r.GetInt32(17),
                    matchStatus = r.IsDBNull(18) ? null : r.GetString(18),
                    teamAName = r.GetString(19),
                    teamBName = r.GetString(20),
                    isPast
                };
            },
            [new SqlParameter("@isAdmin", isAdmin ? 1 : 0), new SqlParameter("@userId", userId)],
            userId: userId,
            logToDb: false);

        const string tourSql = @"
SELECT
    t.tournament_id, t.tournament_name, t.facility_id, f.facility_name,
    t.format_type, t.match_format, t.max_teams, t.entry_fee,
    t.start_date, t.end_date, t.status,
    (SELECT COUNT(*) FROM dbo.Tournament_Registrations tr WHERE tr.tournament_id = t.tournament_id AND tr.registration_status <> 'Withdrawn') AS registered_teams
FROM dbo.Tournaments t
INNER JOIN dbo.Facilities f ON f.facility_id = t.facility_id
WHERE (@isAdmin = 1 OR f.owner_id = @userId)
ORDER BY t.start_date DESC, t.tournament_id DESC;";

        var tournaments = await db.QueryAsync(
            "OWNER-TOURS",
            tourSql,
            r => new
            {
                tournamentId = r.GetInt32(0),
                tournamentName = r.GetString(1),
                facilityId = r.GetInt32(2),
                facilityName = r.GetString(3),
                formatType = r.GetString(4),
                matchFormat = r.GetString(5),
                maxTeams = r.GetByte(6),
                entryFee = r.GetDecimal(7),
                startDate = r.GetDateTime(8).ToString("yyyy-MM-dd"),
                endDate = r.GetDateTime(9).ToString("yyyy-MM-dd"),
                status = r.GetString(10),
                registeredTeams = r.GetInt32(11)
            },
            [new SqlParameter("@isAdmin", isAdmin ? 1 : 0), new SqlParameter("@userId", userId)],
            userId: userId,
            logToDb: false);

        const string tourTeamsSql = @"
SELECT
    tr.tournament_id, tr.team_id, tm.team_name, tm.abbreviation,
    tm.captain_id, tr.group_code, tr.registration_status
FROM dbo.Tournament_Registrations tr
INNER JOIN dbo.Teams tm ON tm.team_id = tr.team_id
INNER JOIN dbo.Tournaments t ON t.tournament_id = tr.tournament_id
INNER JOIN dbo.Facilities f ON f.facility_id = t.facility_id
WHERE (@isAdmin = 1 OR f.owner_id = @userId)
  AND tr.registration_status <> 'Withdrawn'
ORDER BY tr.tournament_id DESC, ISNULL(tr.group_code, 'Z'), tm.team_name ASC;";

        var tournamentTeams = await db.QueryAsync(
            "OWNER-TOUR-TEAMS",
            tourTeamsSql,
            r => new
            {
                tournamentId = r.GetInt32(0),
                teamId = r.GetInt32(1),
                teamName = r.GetString(2),
                abbreviation = r.GetString(3),
                captainId = r.GetInt32(4),
                groupCode = r.IsDBNull(5) ? null : r.GetString(5),
                registrationStatus = r.GetString(6)
            },
            [new SqlParameter("@isAdmin", isAdmin ? 1 : 0), new SqlParameter("@userId", userId)],
            userId: userId,
            logToDb: false);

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
INNER JOIN dbo.Tournaments t ON t.tournament_id = m.tournament_id
INNER JOIN dbo.Facilities f ON f.facility_id = t.facility_id
LEFT JOIN dbo.Teams ta ON ta.team_id = m.team_a_id
LEFT JOIN dbo.Teams tb ON tb.team_id = m.team_b_id
WHERE m.tournament_id IS NOT NULL
  AND (@isAdmin = 1 OR f.owner_id = @userId)
ORDER BY m.tournament_id DESC, ISNULL(m.fixture_round, 1) ASC, r.reservation_date ASC, pts.start_time ASC, m.match_id ASC;";

        var fixtures = await db.QueryAsync(
            "OWNER-FIXTURES",
            fixturesSql,
            r => new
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
            },
            [new SqlParameter("@isAdmin", isAdmin ? 1 : 0), new SqlParameter("@userId", userId)],
            userId: userId,
            logToDb: false);

        return Ok(new { facilities, pitches, reservations, tournaments, tournamentTeams, fixtures });
    }

    [HttpPut("facilities/{facilityId:int}")]
    public async Task<IActionResult> UpdateFacility(int facilityId, [FromBody] UpdateOwnerFacilityRequest req)
    {
        if (!TryGetOwnerOrAdmin(Request, out int userId, out bool isAdmin))
        {
            return Unauthorized(new { error = "Bu işlem için halı saha sahibi yetkisi gerekir." });
        }

        string name = (req.FacilityName ?? string.Empty).Trim();
        string phone = (req.ContactPhone ?? string.Empty).Trim();
        string address = (req.Address ?? string.Empty).Trim();
        string opening = string.IsNullOrWhiteSpace(req.OpeningHours) ? "09:00 - 01:00" : req.OpeningHours.Trim();
        if (name.Length < 3 || phone.Length < 7 || address.Length < 5)
        {
            return BadRequest(new { error = "Tesis adı, telefon ve adres alanları eksiksiz doldurulmalıdır." });
        }

        if (name.Length > 120) name = name[..120];
        if (phone.Length > 20) phone = phone[..20];
        if (address.Length > 250) address = address[..250];
        if (opening.Length > 40) opening = opening[..40];

        string? neighborhood = string.IsNullOrWhiteSpace(req.Neighborhood) ? null : req.Neighborhood.Trim();
        if (neighborhood is { Length: > 100 }) neighborhood = neighborhood[..100];

        string? description = string.IsNullOrWhiteSpace(req.Description) ? null : req.Description.Trim();
        if (description is { Length: > 800 }) description = description[..800];

        string? mapsUrl = string.IsNullOrWhiteSpace(req.GoogleMapsUrl) ? null : req.GoogleMapsUrl.Trim();
        if (mapsUrl is not null &&
            !(mapsUrl.StartsWith("https://", StringComparison.OrdinalIgnoreCase) ||
              mapsUrl.StartsWith("http://", StringComparison.OrdinalIgnoreCase)))
        {
            return BadRequest(new { error = "Google Haritalar bağlantısı http:// veya https:// ile başlamalıdır." });
        }
        if (mapsUrl is { Length: > 500 }) mapsUrl = mapsUrl[..500];

        const string sql = @"
UPDATE dbo.Facilities
SET facility_name = @name,
    contact_phone = @phone,
    neighborhood = ISNULL(@neighborhood, neighborhood),
    address = @address,
    opening_hours = @opening,
    description = @description,
    google_maps_url = @mapsUrl,
    has_parking = @parking,
    has_showers = @showers,
    has_cafeteria = @cafeteria,
    has_equipment_rental = @equip,
    has_camera_system = @camera,
    has_lighting = @lighting,
    has_wifi = @wifi,
    has_shoe_rental = @shoe,
    has_tribune = @tribune
WHERE facility_id = @facilityId
  AND (@isAdmin = 1 OR owner_id = @userId);";

        int affected = await db.ExecuteNonQueryAsync(
            "OWNER-FAC-UPD",
            sql,
            [
                new SqlParameter("@facilityId", facilityId),
                new SqlParameter("@isAdmin", isAdmin ? 1 : 0),
                new SqlParameter("@userId", userId),
                new SqlParameter("@name", name),
                new SqlParameter("@phone", phone),
                new SqlParameter("@neighborhood", (object?)neighborhood ?? DBNull.Value),
                new SqlParameter("@address", address),
                new SqlParameter("@opening", opening),
                new SqlParameter("@description", (object?)description ?? DBNull.Value),
                new SqlParameter("@mapsUrl", (object?)mapsUrl ?? DBNull.Value),
                new SqlParameter("@parking", req.HasParking),
                new SqlParameter("@showers", req.HasShowers),
                new SqlParameter("@cafeteria", req.HasCafeteria),
                new SqlParameter("@equip", req.HasEquipmentRental),
                new SqlParameter("@camera", req.HasCameraSystem),
                new SqlParameter("@lighting", req.HasLighting),
                new SqlParameter("@wifi", req.HasWifi),
                new SqlParameter("@shoe", req.HasShoeRental),
                new SqlParameter("@tribune", req.HasTribune)
            ],
            userId: userId);

        if (affected == 0)
        {
            return StatusCode(403, new { error = "Bu tesisi düzenleme yetkiniz yok veya tesis bulunamadı." });
        }

        return Ok(new { message = "Tesis bilgileri güncellendi." });
    }

    [HttpPost("facilities/{facilityId:int}/pitches")]
    public async Task<IActionResult> CreatePitch(int facilityId, [FromBody] UpsertOwnerPitchRequest req)
    {
        if (!TryGetOwnerOrAdmin(Request, out int userId, out bool isAdmin))
        {
            return Unauthorized(new { error = "Saha eklemek için halı saha sahibi yetkisi gerekir." });
        }

        var owners = await db.QueryAsync(
            "OWNER-PITCH-CHK",
            "SELECT owner_id FROM dbo.Facilities WHERE facility_id = @fid;",
            r => r.GetInt32(0),
            [new SqlParameter("@fid", facilityId)],
            userId: userId,
            logToDb: false);
        if (owners.Count == 0) return NotFound(new { error = "Tesis bulunamadı." });
        if (!isAdmin && owners[0] != userId)
        {
            return StatusCode(403, new { error = "Yalnızca kendi tesisinize saha ekleyebilirsiniz." });
        }

        string pitchName = (req.PitchName ?? string.Empty).Trim();
        if (pitchName.Length < 2)
        {
            return BadRequest(new { error = "Saha adı en az 2 karakter olmalıdır." });
        }
        if (pitchName.Length > 80) pitchName = pitchName[..80];

        if (req.BaseHourlyPrice <= 0 || req.BaseHourlyPrice > 50000)
        {
            return BadRequest(new { error = "Saatlik ücret 1 TL ile 50.000 TL arasında olmalıdır." });
        }

        var (format, maxPlayers) = NormalizePitchFormat(req.CapacityFormat);
        string surface = string.IsNullOrWhiteSpace(req.SurfaceType) ? "FIFA_Pro_Artificial" : req.SurfaceType.Trim();
        if (surface.Length > 40) surface = surface[..40];

        await using var conn = await db.OpenConnectionAsync();
        await using var tx = (SqlTransaction)await conn.BeginTransactionAsync();

        const string insertPitchSql = @"
INSERT INTO dbo.Pitches
    (facility_id, pitch_name, capacity_format, max_players, surface_type, is_indoor, base_hourly_price, is_active)
OUTPUT INSERTED.pitch_id
VALUES
    (@fid, @name, @fmt, @maxPlayers, @surface, @indoor, @price, @active);";

        int pitchId;
        await using (var cmd = new SqlCommand(insertPitchSql, conn, tx))
        {
            cmd.Parameters.AddWithValue("@fid", facilityId);
            cmd.Parameters.AddWithValue("@name", pitchName);
            cmd.Parameters.AddWithValue("@fmt", format);
            cmd.Parameters.AddWithValue("@maxPlayers", maxPlayers);
            cmd.Parameters.AddWithValue("@surface", surface);
            cmd.Parameters.AddWithValue("@indoor", req.IsIndoor);
            cmd.Parameters.AddWithValue("@price", req.BaseHourlyPrice);
            cmd.Parameters.AddWithValue("@active", req.IsActive);
            pitchId = Convert.ToInt32(await cmd.ExecuteScalarAsync());
        }

        const string insertSlotSql = @"
INSERT INTO dbo.Pitch_Time_Slots
    (pitch_id, day_of_week, start_time, end_time, is_prime_time, price_multiplier, is_active)
VALUES
    (@pid, @dow, @startTime, @endTime, @prime, @mult, 1);";

        var prime = NormalizePrimeTime(req);

        for (byte dow = 1; dow <= 7; dow++)
        {
            foreach (var s in DefaultHourlySlots)
            {
                bool isSlotPrime = prime.HasPrime && s.StartHour >= prime.StartHour;
                decimal slotMult = isSlotPrime ? prime.Multiplier : 1.00m;

                await using var slotCmd = new SqlCommand(insertSlotSql, conn, tx);
                slotCmd.Parameters.AddWithValue("@pid", pitchId);
                slotCmd.Parameters.AddWithValue("@dow", dow);
                slotCmd.Parameters.Add("@startTime", SqlDbType.Time).Value = TimeSpan.FromHours(s.StartHour);
                slotCmd.Parameters.Add("@endTime", SqlDbType.Time).Value = TimeSpan.FromHours(s.EndHour);
                slotCmd.Parameters.AddWithValue("@prime", isSlotPrime);
                slotCmd.Parameters.AddWithValue("@mult", slotMult);
                await slotCmd.ExecuteNonQueryAsync();
            }
        }

        await tx.CommitAsync();
        await db.RecordExternalExecutionAsync("OWNER-PITCH-ADD", insertPitchSql, [new SqlParameter("@fid", facilityId), new SqlParameter("@name", pitchName)], 0, userId);

        return Ok(new { pitchId, message = "Yeni saha ve haftalık saat dilimleri oluşturuldu." });
    }

    [HttpPut("pitches/{pitchId:int}")]
    public async Task<IActionResult> UpdatePitch(int pitchId, [FromBody] UpsertOwnerPitchRequest req)
    {
        if (!TryGetOwnerOrAdmin(Request, out int userId, out bool isAdmin))
        {
            return Unauthorized(new { error = "Saha düzenlemek için halı saha sahibi yetkisi gerekir." });
        }

        string pitchName = (req.PitchName ?? string.Empty).Trim();
        if (pitchName.Length < 2)
        {
            return BadRequest(new { error = "Saha adı en az 2 karakter olmalıdır." });
        }
        if (pitchName.Length > 80) pitchName = pitchName[..80];

        if (req.BaseHourlyPrice <= 0 || req.BaseHourlyPrice > 50000)
        {
            return BadRequest(new { error = "Saatlik ücret 1 TL ile 50.000 TL arasında olmalıdır." });
        }

        var (format, maxPlayers) = NormalizePitchFormat(req.CapacityFormat);
        string surface = string.IsNullOrWhiteSpace(req.SurfaceType) ? "FIFA_Pro_Artificial" : req.SurfaceType.Trim();
        if (surface.Length > 40) surface = surface[..40];

        var prime = NormalizePrimeTime(req);

        const string sql = @"
UPDATE p
SET p.pitch_name = @name,
    p.capacity_format = @fmt,
    p.max_players = @maxPlayers,
    p.surface_type = @surface,
    p.is_indoor = @indoor,
    p.base_hourly_price = @price,
    p.is_active = @active
FROM dbo.Pitches p
INNER JOIN dbo.Facilities f ON f.facility_id = p.facility_id
WHERE p.pitch_id = @pid
  AND (@isAdmin = 1 OR f.owner_id = @userId);";

        const string updateSlotsSql = @"
UPDATE dbo.Pitch_Time_Slots
SET is_prime_time = CASE WHEN @hasPrime = 1 AND start_time >= @primeStart THEN CAST(1 AS BIT) ELSE CAST(0 AS BIT) END,
    price_multiplier = CASE WHEN @hasPrime = 1 AND start_time >= @primeStart THEN @primeMult ELSE 1.00 END
WHERE pitch_id = @pid;";

        await using var conn = await db.OpenConnectionAsync();
        await using var tx = (SqlTransaction)await conn.BeginTransactionAsync();

        int affected;
        await using (var cmd = new SqlCommand(sql, conn, tx))
        {
            cmd.Parameters.AddWithValue("@pid", pitchId);
            cmd.Parameters.AddWithValue("@isAdmin", isAdmin ? 1 : 0);
            cmd.Parameters.AddWithValue("@userId", userId);
            cmd.Parameters.AddWithValue("@name", pitchName);
            cmd.Parameters.AddWithValue("@fmt", format);
            cmd.Parameters.AddWithValue("@maxPlayers", maxPlayers);
            cmd.Parameters.AddWithValue("@surface", surface);
            cmd.Parameters.AddWithValue("@indoor", req.IsIndoor);
            cmd.Parameters.AddWithValue("@price", req.BaseHourlyPrice);
            cmd.Parameters.AddWithValue("@active", req.IsActive);
            affected = await cmd.ExecuteNonQueryAsync();
        }

        if (affected == 0)
        {
            await tx.RollbackAsync();
            return StatusCode(403, new { error = "Bu sahayı düzenleme yetkiniz yok veya saha bulunamadı." });
        }

        await using (var slotCmd = new SqlCommand(updateSlotsSql, conn, tx))
        {
            slotCmd.Parameters.AddWithValue("@pid", pitchId);
            slotCmd.Parameters.AddWithValue("@hasPrime", prime.HasPrime ? 1 : 0);
            slotCmd.Parameters.Add("@primeStart", SqlDbType.Time).Value = prime.StartTimeSpan;
            slotCmd.Parameters.AddWithValue("@primeMult", prime.Multiplier);
            await slotCmd.ExecuteNonQueryAsync();
        }

        await tx.CommitAsync();
        await db.RecordExternalExecutionAsync(
            "OWNER-PITCH-UPD",
            sql,
            [
                new SqlParameter("@pid", pitchId),
                new SqlParameter("@hasPrime", prime.HasPrime),
                new SqlParameter("@primeStart", prime.StartTimeSpan.ToString(@"hh\:mm")),
                new SqlParameter("@primeMult", prime.Multiplier)
            ],
            0,
            userId);

        return Ok(new
        {
            pitchId,
            hasPrimeTime = prime.HasPrime,
            primeStartTime = $"{prime.StartHour:00}:00",
            primeMultiplier = prime.Multiplier,
            message = "Saha ayarları ve Prime Time tarifesi güncellendi."
        });
    }
}
