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
public sealed class PitchesController(SqlDbExecutor db) : ControllerBase
{
    private static readonly string[] TurkishDayNames =
    [
        "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"
    ];

    private static readonly string[] TurkishDayShort =
    [
        "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"
    ];

    [HttpGet("facilities")]
    public async Task<IActionResult> GetFacilities()
    {
        const string sql = @"
SELECT
    f.facility_id,
    f.owner_id,
    f.facility_name,
    f.city,
    f.district,
    ISNULL(f.neighborhood, f.district) AS neighborhood,
    f.address,
    f.latitude,
    f.longitude,
    f.contact_phone,
    ISNULL(f.description, N'') AS description,
    f.opening_hours,
    ISNULL(f.google_maps_url, '') AS google_maps_url,
    ISNULL(f.image_url, '') AS image_url,
    f.has_parking,
    f.has_showers,
    f.has_cafeteria,
    f.has_equipment_rental,
    f.has_camera_system,
    f.has_lighting,
    f.has_wifi,
    f.has_shoe_rental,
    f.has_tribune,
    COUNT(DISTINCT p.pitch_id) AS pitch_count,
    ISNULL(MIN(p.base_hourly_price), 0) AS min_base_price,
    ISNULL(MAX(p.base_hourly_price), 0) AS max_base_price,
    ISNULL((
        SELECT MAX(CAST(ROUND(p3.base_hourly_price * pts3.price_multiplier, 2) AS DECIMAL(10,2)))
        FROM dbo.Pitches p3
        INNER JOIN dbo.Pitch_Time_Slots pts3 ON pts3.pitch_id = p3.pitch_id AND pts3.is_active = 1
        WHERE p3.facility_id = f.facility_id AND p3.is_active = 1
    ), 0) AS max_prime_price,
    CAST(ISNULL(MAX(CAST(p.is_indoor AS INT)), 0) AS BIT) AS has_indoor,
    ISNULL(STUFF((
        SELECT DISTINCT ', ' + p2.capacity_format
        FROM dbo.Pitches p2
        WHERE p2.facility_id = f.facility_id AND p2.is_active = 1
        FOR XML PATH(''), TYPE
    ).value('.', 'NVARCHAR(MAX)'), 1, 2, ''), '') AS formats_csv,
    ISNULL((SELECT CAST(AVG(CAST(fr.rating AS DECIMAL(4,2))) AS DECIMAL(4,2)) FROM dbo.Facility_Reviews fr WHERE fr.facility_id = f.facility_id), 0.00) AS avg_rating,
    (SELECT COUNT(*) FROM dbo.Facility_Reviews fr WHERE fr.facility_id = f.facility_id) AS review_count,
    CAST(CASE WHEN EXISTS (
        SELECT 1
        FROM dbo.Pitches p4
        INNER JOIN dbo.Pitch_Time_Slots pts4 ON pts4.pitch_id = p4.pitch_id AND pts4.is_active = 1
        WHERE p4.facility_id = f.facility_id AND p4.is_active = 1 AND pts4.is_prime_time = 1
    ) THEN 1 ELSE 0 END AS BIT) AS has_prime_time
FROM dbo.Facilities f
LEFT JOIN dbo.Pitches p ON p.facility_id = f.facility_id AND p.is_active = 1
WHERE f.is_verified = 1
GROUP BY
    f.facility_id, f.owner_id, f.facility_name, f.city, f.district, f.neighborhood, f.address,
    f.latitude, f.longitude, f.contact_phone, f.description, f.opening_hours, f.google_maps_url, f.image_url,
    f.has_parking, f.has_showers, f.has_cafeteria, f.has_equipment_rental, f.has_camera_system,
    f.has_lighting, f.has_wifi, f.has_shoe_rental, f.has_tribune
ORDER BY f.facility_id;";

        var rows = await db.QueryAsync("OP-04", sql, r => new
        {
            facilityId = r.GetInt32(0),
            ownerId = r.GetInt32(1),
            facilityName = r.GetString(2),
            city = r.GetString(3),
            district = r.GetString(4),
            neighborhood = r.GetString(5),
            address = r.GetString(6),
            latitude = r.IsDBNull(7) ? (decimal?)null : r.GetDecimal(7),
            longitude = r.IsDBNull(8) ? (decimal?)null : r.GetDecimal(8),
            contactPhone = r.GetString(9),
            description = r.GetString(10),
            openingHours = r.GetString(11),
            googleMapsUrl = r.GetString(12),
            imageUrl = r.GetString(13),
            hasParking = r.GetBoolean(14),
            hasShowers = r.GetBoolean(15),
            hasCafeteria = r.GetBoolean(16),
            hasEquipmentRental = r.GetBoolean(17),
            hasCameraSystem = r.GetBoolean(18),
            hasLighting = r.GetBoolean(19),
            hasWifi = r.GetBoolean(20),
            hasShoeRental = r.GetBoolean(21),
            hasTribune = r.GetBoolean(22),
            pitchCount = r.GetInt32(23),
            minBasePrice = r.GetDecimal(24),
            maxBasePrice = r.GetDecimal(25),
            maxPrimePrice = r.GetDecimal(26),
            hasIndoor = r.GetBoolean(27),
            formatsCsv = r.GetString(28),
            avgRating = r.GetDecimal(29),
            reviewCount = r.GetInt32(30),
            hasPrimeTime = r.GetBoolean(31)
        }, logToDb: false);

        return Ok(rows);
    }

    [HttpGet("facilities/{id:int}")]
    public async Task<IActionResult> GetFacilityDetail(int id)
    {
        const string facSql = @"
SELECT
    f.facility_id,
    f.facility_name,
    f.city,
    f.district,
    ISNULL(f.neighborhood, f.district) AS neighborhood,
    f.address,
    f.latitude,
    f.longitude,
    f.contact_phone,
    ISNULL(f.description, N'') AS description,
    f.opening_hours,
    ISNULL(f.google_maps_url, '') AS google_maps_url,
    ISNULL(f.image_url, '') AS image_url,
    f.has_parking,
    f.has_showers,
    f.has_cafeteria,
    f.has_equipment_rental,
    f.has_camera_system,
    f.has_lighting,
    f.has_wifi,
    f.has_shoe_rental,
    f.has_tribune,
    ISNULL((SELECT CAST(AVG(CAST(fr.rating AS DECIMAL(4,2))) AS DECIMAL(4,2)) FROM dbo.Facility_Reviews fr WHERE fr.facility_id = f.facility_id), 0.00) AS avg_rating,
    ISNULL((SELECT CAST(AVG(CAST(fr.turf_quality_score AS DECIMAL(4,2))) AS DECIMAL(4,2)) FROM dbo.Facility_Reviews fr WHERE fr.facility_id = f.facility_id), 0.00) AS avg_turf,
    ISNULL((SELECT CAST(AVG(CAST(fr.lighting_score AS DECIMAL(4,2))) AS DECIMAL(4,2)) FROM dbo.Facility_Reviews fr WHERE fr.facility_id = f.facility_id), 0.00) AS avg_lighting,
    ISNULL((SELECT CAST(AVG(CAST(fr.cleanliness_score AS DECIMAL(4,2))) AS DECIMAL(4,2)) FROM dbo.Facility_Reviews fr WHERE fr.facility_id = f.facility_id), 0.00) AS avg_cleanliness,
    (SELECT COUNT(*) FROM dbo.Facility_Reviews fr WHERE fr.facility_id = f.facility_id) AS review_count
FROM dbo.Facilities f
WHERE f.facility_id = @facilityId AND f.is_verified = 1;";

        var facRows = await db.QueryAsync("OP-04-DETAIL", facSql, r => new
        {
            facilityId = r.GetInt32(0),
            facilityName = r.GetString(1),
            city = r.GetString(2),
            district = r.GetString(3),
            neighborhood = r.GetString(4),
            address = r.GetString(5),
            latitude = r.IsDBNull(6) ? (decimal?)null : r.GetDecimal(6),
            longitude = r.IsDBNull(7) ? (decimal?)null : r.GetDecimal(7),
            contactPhone = r.GetString(8),
            description = r.GetString(9),
            openingHours = r.GetString(10),
            googleMapsUrl = r.GetString(11),
            imageUrl = r.GetString(12),
            hasParking = r.GetBoolean(13),
            hasShowers = r.GetBoolean(14),
            hasCafeteria = r.GetBoolean(15),
            hasEquipmentRental = r.GetBoolean(16),
            hasCameraSystem = r.GetBoolean(17),
            hasLighting = r.GetBoolean(18),
            hasWifi = r.GetBoolean(19),
            hasShoeRental = r.GetBoolean(20),
            hasTribune = r.GetBoolean(21),
            avgRating = r.GetDecimal(22),
            avgTurf = r.GetDecimal(23),
            avgLighting = r.GetDecimal(24),
            avgCleanliness = r.GetDecimal(25),
            reviewCount = r.GetInt32(26)
        }, [new SqlParameter("@facilityId", id)], logToDb: false);

        var facility = facRows.FirstOrDefault();
        if (facility is null) return NotFound(new { error = "Halı saha tesisi bulunamadı." });

        const string pitchesSql = @"
SELECT
    p.pitch_id, p.pitch_name, p.capacity_format, p.max_players, p.surface_type, p.is_indoor, p.base_hourly_price,
    CAST(CASE WHEN EXISTS (
        SELECT 1 FROM dbo.Pitch_Time_Slots pts
        WHERE pts.pitch_id = p.pitch_id AND pts.is_active = 1 AND pts.is_prime_time = 1
    ) THEN 1 ELSE 0 END AS BIT) AS has_prime_time,
    (
        SELECT TOP (1) CONVERT(VARCHAR(5), pts.start_time, 108)
        FROM dbo.Pitch_Time_Slots pts
        WHERE pts.pitch_id = p.pitch_id AND pts.is_active = 1 AND pts.is_prime_time = 1
        ORDER BY pts.start_time ASC
    ) AS prime_start_time,
    CAST(ROUND(p.base_hourly_price * ISNULL((
        SELECT MAX(pts.price_multiplier)
        FROM dbo.Pitch_Time_Slots pts
        WHERE pts.pitch_id = p.pitch_id AND pts.is_active = 1 AND pts.is_prime_time = 1
    ), 1.00), 2) AS DECIMAL(10,2)) AS prime_hourly_price
FROM dbo.Pitches p
WHERE p.facility_id = @facilityId AND p.is_active = 1
ORDER BY p.pitch_id;";

        var pitches = await db.QueryAsync("OP-04-PITCHES", pitchesSql, r => new
        {
            pitchId = r.GetInt32(0),
            pitchName = r.GetString(1),
            capacityFormat = r.GetString(2),
            maxPlayers = r.GetByte(3),
            surfaceType = r.GetString(4),
            isIndoor = r.GetBoolean(5),
            baseHourlyPrice = r.GetDecimal(6),
            hasPrimeTime = r.GetBoolean(7),
            primeStartTime = r.IsDBNull(8) ? null : r.GetString(8),
            primeHourlyPrice = r.GetDecimal(9)
        }, [new SqlParameter("@facilityId", id)], logToDb: false);

        const string visitorsSql = @"
SELECT TOP (5)
    u.user_id,
    u.full_name,
    ISNULL(pp.preferred_position, 'MID') AS preferred_position,
    ISNULL(pp.overall_rating, 70) AS overall_rating,
    COUNT(DISTINCT r.reservation_id) AS visit_count,
    MAX(r.reservation_date) AS last_visit_date
FROM dbo.Reservations r
INNER JOIN dbo.Pitches p ON p.pitch_id = r.pitch_id
LEFT JOIN dbo.Matches m ON m.reservation_id = r.reservation_id
LEFT JOIN dbo.Match_Rosters mr ON mr.match_id = m.match_id AND mr.attendance_status <> 'No-Show'
INNER JOIN dbo.Users u ON u.user_id = r.organizer_id OR u.user_id = mr.player_id
LEFT JOIN dbo.Player_Profiles pp ON pp.player_id = u.user_id
WHERE p.facility_id = @facilityId
  AND r.status IN ('Confirmed', 'Completed')
GROUP BY u.user_id, u.full_name, pp.preferred_position, pp.overall_rating
ORDER BY visit_count DESC, last_visit_date DESC, u.user_id ASC;";

        var topVisitors = await db.QueryAsync("OP-04-TOP5", visitorsSql, r => new
        {
            userId = r.GetInt32(0),
            fullName = r.GetString(1),
            preferredPosition = r.GetString(2),
            overallRating = r.GetByte(3),
            visitCount = r.GetInt32(4),
            lastVisitDate = r.GetDateTime(5).ToString("yyyy-MM-dd")
        }, [new SqlParameter("@facilityId", id)], logToDb: false);

        const string reviewsSql = @"
SELECT
    fr.facility_review_id,
    fr.user_id,
    u.full_name,
    ISNULL(pp.preferred_position, 'MID') AS preferred_position,
    fr.rating,
    fr.turf_quality_score,
    fr.lighting_score,
    fr.cleanliness_score,
    fr.comment,
    fr.created_at
FROM dbo.Facility_Reviews fr
INNER JOIN dbo.Users u ON u.user_id = fr.user_id
LEFT JOIN dbo.Player_Profiles pp ON pp.player_id = fr.user_id
WHERE fr.facility_id = @facilityId
ORDER BY fr.created_at DESC, fr.facility_review_id DESC;";

        var reviews = await db.QueryAsync("OP-04-REVIEWS", reviewsSql, r => new
        {
            reviewId = r.GetInt32(0),
            userId = r.GetInt32(1),
            authorName = r.GetString(2),
            preferredPosition = r.GetString(3),
            rating = r.GetByte(4),
            turfQualityScore = r.GetByte(5),
            lightingScore = r.GetByte(6),
            cleanlinessScore = r.GetByte(7),
            comment = r.GetString(8),
            createdAt = r.GetDateTime(9).ToString("yyyy-MM-dd HH:mm")
        }, [new SqlParameter("@facilityId", id)], logToDb: false);

        return Ok(new { facility, pitches, topVisitors, reviews });
    }

    [HttpGet("facilities/{id:int}/weekly-schedule")]
    public async Task<IActionResult> GetFacilityWeeklySchedule(int id, [FromQuery] DateTime? weekStart = null)
    {
        DateTime anchor = (weekStart ?? DateTime.Today).Date;
        int diff = ((int)anchor.DayOfWeek + 6) % 7; // Monday = 0 .. Sunday = 6
        DateTime monday = anchor.AddDays(-diff);

        var days = Enumerable.Range(0, 7).Select(i =>
        {
            DateTime d = monday.AddDays(i);
            return new
            {
                date = d.ToString("yyyy-MM-dd"),
                dayOfWeek = i + 1,
                dayName = TurkishDayNames[i],
                dayShort = TurkishDayShort[i],
                displayDate = d.ToString("dd.MM")
            };
        }).ToList();

        const string sql = @"
WITH WeekDays AS (
    SELECT @d0 AS target_date, CAST(1 AS TINYINT) AS dow UNION ALL
    SELECT @d1, 2 UNION ALL
    SELECT @d2, 3 UNION ALL
    SELECT @d3, 4 UNION ALL
    SELECT @d4, 5 UNION ALL
    SELECT @d5, 6 UNION ALL
    SELECT @d6, 7
)
SELECT
    p.pitch_id,
    p.pitch_name,
    p.capacity_format,
    p.is_indoor,
    pts.slot_id,
    wd.target_date,
    wd.dow,
    CONVERT(VARCHAR(5), pts.start_time, 108) AS start_time,
    CONVERT(VARCHAR(5), pts.end_time, 108) AS end_time,
    pts.is_prime_time,
    pts.price_multiplier,
    CAST(ROUND(p.base_hourly_price * pts.price_multiplier, 2) AS DECIMAL(10,2)) AS effective_slot_price,
    CASE WHEN r.reservation_id IS NULL THEN CAST(1 AS BIT) ELSE CAST(0 AS BIT) END AS is_available,
    r.reservation_id,
    r.status AS reservation_status,
    r.organizer_id,
    u.full_name AS organizer_name,
    (
        SELECT COUNT(*)
        FROM dbo.Waitlist_Entries wl
        WHERE wl.pitch_id = p.pitch_id
          AND wl.slot_id = pts.slot_id
          AND wl.target_date = wd.target_date
          AND wl.status = 'Waiting'
    ) AS waitlist_count
FROM dbo.Pitches p
INNER JOIN dbo.Pitch_Time_Slots pts ON pts.pitch_id = p.pitch_id AND pts.is_active = 1
INNER JOIN WeekDays wd ON wd.dow = pts.day_of_week
LEFT JOIN dbo.Reservations r
    ON r.pitch_id = p.pitch_id
   AND r.slot_id = pts.slot_id
   AND r.reservation_date = wd.target_date
   AND r.status IN ('Pending', 'Confirmed')
LEFT JOIN dbo.Users u ON u.user_id = r.organizer_id
WHERE p.facility_id = @facilityId
  AND p.is_active = 1
ORDER BY p.pitch_id ASC, pts.start_time ASC, wd.target_date ASC;";

        var parameters = new[]
        {
            new SqlParameter("@facilityId", id),
            new SqlParameter("@d0", SqlDbType.Date) { Value = monday },
            new SqlParameter("@d1", SqlDbType.Date) { Value = monday.AddDays(1) },
            new SqlParameter("@d2", SqlDbType.Date) { Value = monday.AddDays(2) },
            new SqlParameter("@d3", SqlDbType.Date) { Value = monday.AddDays(3) },
            new SqlParameter("@d4", SqlDbType.Date) { Value = monday.AddDays(4) },
            new SqlParameter("@d5", SqlDbType.Date) { Value = monday.AddDays(5) },
            new SqlParameter("@d6", SqlDbType.Date) { Value = monday.AddDays(6) }
        };

        DateTime now = DateTime.Now;
        var slots = await db.QueryAsync("OP-06-WEEKLY", sql, r =>
        {
            DateTime slotDate = r.GetDateTime(5).Date;
            string startTimeStr = r.GetString(7);
            bool rawAvail = r.GetBoolean(12);
            bool isPast = slotDate < now.Date ||
                          (slotDate == now.Date && TimeSpan.TryParse(startTimeStr, out var st) && st <= now.TimeOfDay);
            return new
            {
                pitchId = r.GetInt32(0),
                pitchName = r.GetString(1),
                capacityFormat = r.GetString(2),
                isIndoor = r.GetBoolean(3),
                slotId = r.GetInt32(4),
                targetDate = slotDate.ToString("yyyy-MM-dd"),
                dayOfWeek = Convert.ToInt32(r.GetValue(6)),
                startTime = startTimeStr,
                endTime = r.GetString(8),
                isPrimeTime = r.GetBoolean(9),
                priceMultiplier = r.GetDecimal(10),
                effectiveSlotPrice = r.GetDecimal(11),
                isAvailable = rawAvail && !isPast,
                isPast,
                reservationId = r.IsDBNull(13) ? (int?)null : r.GetInt32(13),
                reservationStatus = r.IsDBNull(14) ? null : r.GetString(14),
                organizerId = r.IsDBNull(15) ? (int?)null : r.GetInt32(15),
                organizerName = r.IsDBNull(16) ? null : r.GetString(16),
                waitlistCount = r.GetInt32(17)
            };
        }, parameters, logToDb: false);

        return Ok(new
        {
            facilityId = id,
            weekStart = monday.ToString("yyyy-MM-dd"),
            weekEnd = monday.AddDays(6).ToString("yyyy-MM-dd"),
            days,
            slots
        });
    }

    [HttpPost("facilities/{id:int}/reviews")]
    public async Task<IActionResult> UpsertFacilityReview(int id, [FromBody] UpsertFacilityReviewRequest req)
    {
        if (!TokenService.TryValidate(Request, out int userId, out _))
        {
            return Unauthorized(new { error = "Değerlendirme paylaşmak için giriş yapmanız gerekiyor." });
        }

        if (string.IsNullOrWhiteSpace(req.Comment) || req.Comment.Trim().Length < 4)
        {
            return BadRequest(new { error = "Lütfen en az 4 karakterlik bir yorum yazın." });
        }

        string cleanComment = req.Comment.Trim();
        if (cleanComment.Length > 500)
        {
            return BadRequest(new { error = "Değerlendirme yorumu en fazla 500 karakter olabilir." });
        }

        int facExists = await db.ExecuteScalarAsync<int>(
            "OP-04-FACCHK",
            "SELECT COUNT(1) FROM dbo.Facilities WHERE facility_id = @facilityId AND is_verified = 1;",
            [new SqlParameter("@facilityId", id)],
            userId: userId,
            logToDb: false);
        if (facExists == 0)
        {
            return NotFound(new { error = "Halı saha tesisi bulunamadı." });
        }

        byte clamp(byte v) => (byte)Math.Clamp(v, (byte)1, (byte)5);

        const string sql = @"
IF EXISTS (SELECT 1 FROM dbo.Facility_Reviews WHERE facility_id = @facilityId AND user_id = @userId)
BEGIN
    UPDATE dbo.Facility_Reviews
    SET rating = @rating,
        turf_quality_score = @turfScore,
        lighting_score = @lightScore,
        cleanliness_score = @cleanScore,
        comment = @comment,
        created_at = SYSDATETIME()
    WHERE facility_id = @facilityId AND user_id = @userId;
END
ELSE
BEGIN
    INSERT INTO dbo.Facility_Reviews
        (facility_id, user_id, rating, turf_quality_score, lighting_score, cleanliness_score, comment)
    VALUES
        (@facilityId, @userId, @rating, @turfScore, @lightScore, @cleanScore, @comment);
END";

        var parameters = new[]
        {
            new SqlParameter("@facilityId", id),
            new SqlParameter("@userId", userId),
            new SqlParameter("@rating", clamp(req.Rating)),
            new SqlParameter("@turfScore", clamp(req.TurfQualityScore)),
            new SqlParameter("@lightScore", clamp(req.LightingScore)),
            new SqlParameter("@cleanScore", clamp(req.CleanlinessScore)),
            new SqlParameter("@comment", cleanComment)
        };

        await db.ExecuteNonQueryAsync("OP-04-REVIEW-UPSERT", sql, parameters, userId);
        return Ok(new { message = "Değerlendirmeniz kaydedildi." });
    }

    [HttpDelete("facilities/{facilityId:int}/reviews/{reviewId:int}")]
    public async Task<IActionResult> DeleteFacilityReview(int facilityId, int reviewId)
    {
        if (!TokenService.TryValidate(Request, out int userId, out string role))
        {
            return Unauthorized(new { error = "Bu işlem için giriş yapmanız gerekiyor." });
        }

        const string sql = @"
DELETE FROM dbo.Facility_Reviews
WHERE facility_review_id = @reviewId
  AND facility_id = @facilityId
  AND (user_id = @userId OR @role = 'Admin');";

        var parameters = new[]
        {
            new SqlParameter("@reviewId", reviewId),
            new SqlParameter("@facilityId", facilityId),
            new SqlParameter("@userId", userId),
            new SqlParameter("@role", role)
        };

        int affected = await db.ExecuteNonQueryAsync("OP-04-REVIEW-DEL", sql, parameters, userId);
        if (affected == 0)
            return NotFound(new { error = "Yorum bulunamadı veya silme yetkiniz yok." });

        return Ok(new { message = "Yorum silindi." });
    }

    [HttpGet("available-slots")]
    public async Task<IActionResult> GetAvailableSlots(
        [FromQuery] DateTime? date = null,
        [FromQuery] string? district = null,
        [FromQuery] string? format = null)
    {
        DateTime targetDate = (date ?? DateTime.Today).Date;
        byte targetDow = (byte)(((int)targetDate.DayOfWeek + 6) % 7 + 1);

        const string sql = @"
SELECT
    v.facility_id,
    v.facility_name,
    v.district,
    v.pitch_id,
    v.pitch_name,
    v.capacity_format,
    v.max_players,
    v.surface_type,
    v.is_indoor,
    v.base_hourly_price,
    v.slot_id,
    v.day_of_week,
    CONVERT(VARCHAR(5), v.start_time, 108) AS start_time,
    CONVERT(VARCHAR(5), v.end_time, 108) AS end_time,
    v.is_prime_time,
    v.price_multiplier,
    v.effective_slot_price,
    CASE WHEN r.reservation_id IS NULL THEN CAST(1 AS BIT) ELSE CAST(0 AS BIT) END AS is_available,
    r.reservation_id AS active_reservation_id,
    r.status AS reservation_status,
    (
        SELECT COUNT(*)
        FROM dbo.Waitlist_Entries wl
        WHERE wl.pitch_id = v.pitch_id
          AND wl.slot_id = v.slot_id
          AND wl.target_date = @targetDate
          AND wl.status = 'Waiting'
    ) AS waitlist_count
FROM dbo.vw_Available_Pitch_Slots v
LEFT JOIN dbo.Reservations r
    ON r.pitch_id = v.pitch_id
   AND r.slot_id = v.slot_id
   AND r.reservation_date = @targetDate
   AND r.status IN ('Pending', 'Confirmed')
WHERE v.day_of_week = @targetDow
  AND (@district IS NULL OR v.district = @district)
  AND (@format IS NULL OR v.capacity_format = @format)
ORDER BY v.is_prime_time DESC, v.start_time ASC, v.facility_name ASC;";

        var parameters = new[]
        {
            new SqlParameter("@targetDate", SqlDbType.Date) { Value = targetDate },
            new SqlParameter("@targetDow", SqlDbType.TinyInt) { Value = targetDow },
            new SqlParameter("@district", string.IsNullOrWhiteSpace(district) ? DBNull.Value : district),
            new SqlParameter("@format", string.IsNullOrWhiteSpace(format) ? DBNull.Value : format)
        };

        DateTime now = DateTime.Now;
        var slots = await db.QueryAsync("OP-06", sql, r =>
        {
            string startTimeStr = r.GetString(12);
            bool rawAvail = r.GetBoolean(17);
            bool isPast = targetDate.Date < now.Date ||
                          (targetDate.Date == now.Date && TimeSpan.TryParse(startTimeStr, out var st) && st <= now.TimeOfDay);
            return new
            {
                facilityId = r.GetInt32(0),
                facilityName = r.GetString(1),
                district = r.GetString(2),
                pitchId = r.GetInt32(3),
                pitchName = r.GetString(4),
                capacityFormat = r.GetString(5),
                maxPlayers = r.GetByte(6),
                surfaceType = r.GetString(7),
                isIndoor = r.GetBoolean(8),
                baseHourlyPrice = r.GetDecimal(9),
                slotId = r.GetInt32(10),
                dayOfWeek = r.GetByte(11),
                startTime = startTimeStr,
                endTime = r.GetString(13),
                isPrimeTime = r.GetBoolean(14),
                priceMultiplier = r.GetDecimal(15),
                effectiveSlotPrice = r.GetDecimal(16),
                isAvailable = rawAvail && !isPast,
                isPast,
                activeReservationId = r.IsDBNull(18) ? (int?)null : r.GetInt32(18),
                reservationStatus = r.IsDBNull(19) ? null : r.GetString(19),
                waitlistCount = r.GetInt32(20),
                targetDate = targetDate.ToString("yyyy-MM-dd")
            };
        }, parameters, logToDb: false);

        return Ok(slots);
    }

    [HttpGet("reservations")]
    public async Task<IActionResult> GetReservations()
    {
        const string sql = @"
SELECT
    r.reservation_id,
    r.reservation_date,
    r.total_price,
    r.deposit_paid,
    r.reservation_type,
    r.status,
    r.created_at,
    f.facility_id,
    f.facility_name,
    f.district,
    p.pitch_name,
    p.capacity_format,
    CONVERT(VARCHAR(5), pts.start_time, 108) AS start_time,
    CONVERT(VARCHAR(5), pts.end_time, 108) AS end_time,
    u.user_id AS organizer_id,
    u.full_name AS organizer_name,
    m.match_id
FROM dbo.Reservations r
INNER JOIN dbo.Pitches p ON p.pitch_id = r.pitch_id
INNER JOIN dbo.Facilities f ON f.facility_id = p.facility_id
INNER JOIN dbo.Pitch_Time_Slots pts ON pts.slot_id = r.slot_id
INNER JOIN dbo.Users u ON u.user_id = r.organizer_id
LEFT JOIN dbo.Matches m ON m.reservation_id = r.reservation_id
ORDER BY r.reservation_id DESC;";

        var rows = await db.QueryAsync("OP-06-RES", sql, r => new
        {
            reservationId = r.GetInt32(0),
            reservationDate = r.GetDateTime(1).ToString("yyyy-MM-dd"),
            totalPrice = r.GetDecimal(2),
            depositPaid = r.GetDecimal(3),
            reservationType = r.GetString(4),
            status = r.GetString(5),
            createdAt = r.GetDateTime(6),
            facilityId = r.GetInt32(7),
            facilityName = r.GetString(8),
            district = r.GetString(9),
            pitchName = r.GetString(10),
            capacityFormat = r.GetString(11),
            startTime = r.GetString(12),
            endTime = r.GetString(13),
            organizerId = r.GetInt32(14),
            organizerName = r.GetString(15),
            matchId = r.IsDBNull(16) ? (int?)null : r.GetInt32(16)
        }, logToDb: false);

        return Ok(rows);
    }

    [HttpPost("reservations")]
    public async Task<IActionResult> CreateAtomicReservation([FromBody] CreateReservationRequest req)
    {
        if (!TokenService.TryValidate(Request, out int authUserId, out _))
        {
            return Unauthorized(new { error = "Rezervasyon yapmak için giriş yapmanız gerekiyor." });
        }

        if (req.ReservationDate.Date < DateTime.Today)
        {
            return BadRequest(new { error = "Geçmiş tarih veya saate halı saha rezervasyonu yapılamaz.", errorNumber = 50025 });
        }

        if (req.ReservationDate.Date < DateTime.Today)
        {
            return BadRequest(new { error = "Geçmiş tarih veya saate halı saha rezervasyonu yapılamaz.", errorNumber = 50025 });
        }

        string cleanResType = req.ReservationType == "Recurring_Abone" ? "Recurring_Abone" : "Single";
        decimal cleanDeposit = req.DepositPaid < 0 ? 0.00m : req.DepositPaid;
        string cleanTeamA = string.IsNullOrWhiteSpace(req.TeamAName) ? "EV SAHİBİ" : req.TeamAName.Trim();
        string cleanTeamB = string.IsNullOrWhiteSpace(req.TeamBName) ? "DEPLASMAN" : req.TeamBName.Trim();
        if (cleanTeamA.Length > 80) cleanTeamA = cleanTeamA[..80];
        if (cleanTeamB.Length > 80) cleanTeamB = cleanTeamB[..80];

        const string procName = "dbo.sp_CreateAtomicReservation";
        var sw = Stopwatch.StartNew();

        var pOutRes = new SqlParameter("@new_reservation_id", SqlDbType.Int) { Direction = ParameterDirection.Output };
        var pOutMatch = new SqlParameter("@new_match_id", SqlDbType.Int) { Direction = ParameterDirection.Output };

        SqlParameter[] parameters =
        [
            new("@pitch_id", req.PitchId),
            new("@slot_id", req.SlotId),
            new("@organizer_id", authUserId),
            new("@reservation_date", SqlDbType.Date) { Value = req.ReservationDate.Date },
            new("@reservation_type", cleanResType),
            new("@deposit_paid", cleanDeposit),
            new("@team_a_name", cleanTeamA),
            new("@team_b_name", cleanTeamB),
            pOutRes,
            pOutMatch
        ];

        try
        {
            await using var conn = await db.OpenConnectionAsync();
            await using var cmd = new SqlCommand(procName, conn) { CommandType = CommandType.StoredProcedure };
            cmd.Parameters.AddRange(parameters);
            await cmd.ExecuteNonQueryAsync();
            sw.Stop();

            int resId = Convert.ToInt32(pOutRes.Value);
            int matchId = Convert.ToInt32(pOutMatch.Value);

            string? inviteCode = null;
            const string inviteSql = "SELECT TOP (1) invite_code FROM dbo.Matches WHERE match_id = @mid;";
            await using (var invCmd = new SqlCommand(inviteSql, conn))
            {
                invCmd.Parameters.AddWithValue("@mid", matchId);
                inviteCode = (await invCmd.ExecuteScalarAsync())?.ToString();
            }

            await db.RecordExternalExecutionAsync("OP-07", $"EXEC {procName}", parameters, sw.ElapsedMilliseconds, authUserId);
            return CreatedAtAction(nameof(GetReservations), new { reservationId = resId, matchId, inviteCode, status = "Confirmed" });
        }
        catch (SqlException ex) when (ex.Number == 50025)
        {
            sw.Stop();
            await db.RecordExternalExecutionAsync("OP-07:ERR", $"EXEC {procName}", parameters, sw.ElapsedMilliseconds, authUserId);
            return BadRequest(new { error = "Geçmiş tarih veya saate halı saha rezervasyonu yapılamaz.", errorNumber = ex.Number });
        }
        catch (SqlException ex)
        {
            sw.Stop();
            await db.RecordExternalExecutionAsync("OP-07:ERR", $"EXEC {procName}", parameters, sw.ElapsedMilliseconds, authUserId);
            string friendly = ex.Number switch
            {
                50001 => "Seçtiğiniz tarih ve saat dilimi az önce başka bir kullanıcı tarafından rezerve edildi.",
                50011 => "Geçersiz veya aktif olmayan saha/saat seçimi.",
                _ => "Rezervasyon oluşturulamadı."
            };
            return Conflict(new { error = friendly, errorNumber = ex.Number });
        }
    }

    [HttpPost("reservations/{id:int}/cancel")]
    public async Task<IActionResult> CancelReservation(int id)
    {
        if (!TokenService.TryValidate(Request, out int authUserId, out string role))
        {
            return Unauthorized(new { error = "Rezervasyon iptali için giriş yapmanız gerekiyor." });
        }

        const string checkSql = @"
SELECT
    r.organizer_id,
    r.status,
    r.reservation_date,
    CONVERT(VARCHAR(5), pts.start_time, 108) AS start_time,
    m.match_id,
    m.match_status,
    f.owner_id AS facility_owner_id
FROM dbo.Reservations r
INNER JOIN dbo.Pitches p ON p.pitch_id = r.pitch_id
INNER JOIN dbo.Facilities f ON f.facility_id = p.facility_id
INNER JOIN dbo.Pitch_Time_Slots pts ON pts.slot_id = r.slot_id
LEFT JOIN dbo.Matches m ON m.reservation_id = r.reservation_id
WHERE r.reservation_id = @reservationId;";

        var rows = await db.QueryAsync(
            "OP-08-CANCEL-CHK",
            checkSql,
            r => new
            {
                organizerId = r.GetInt32(0),
                status = r.GetString(1),
                resDate = r.GetDateTime(2).Date,
                startTime = r.GetString(3),
                matchId = r.IsDBNull(4) ? (int?)null : r.GetInt32(4),
                matchStatus = r.IsDBNull(5) ? null : r.GetString(5),
                facilityOwnerId = r.GetInt32(6)
            },
            [new SqlParameter("@reservationId", id)],
            userId: authUserId,
            logToDb: false);

        var resRow = rows.FirstOrDefault();
        if (resRow is null)
        {
            return NotFound(new { error = "Rezervasyon bulunamadı." });
        }
        bool isOwnerOfFacility = string.Equals(role, "Facility_Owner", StringComparison.OrdinalIgnoreCase) &&
                                 resRow.facilityOwnerId == authUserId;
        if (resRow.organizerId != authUserId &&
            !isOwnerOfFacility &&
            !string.Equals(role, "Admin", StringComparison.OrdinalIgnoreCase))
        {
            return StatusCode(403, new { error = "Bu rezervasyonu iptal etme yetkiniz yok." });
        }
        if (resRow.status is not ("Pending" or "Confirmed") || resRow.matchStatus is "Completed" or "Cancelled")
        {
            return BadRequest(new { error = "Tamamlanmış veya zaten iptal edilmiş bir rezervasyon iptal edilemez." });
        }

        DateTime now = DateTime.Now;
        bool isPast = resRow.resDate < now.Date ||
                      (resRow.resDate == now.Date && TimeSpan.TryParse(resRow.startTime, out var st) && st <= now.TimeOfDay);
        if (isPast && !string.Equals(role, "Admin", StringComparison.OrdinalIgnoreCase))
        {
            return BadRequest(new { error = "Maç saati geçmiş bir rezervasyon iptal edilemez." });
        }

        const string sql = @"
SET XACT_ABORT ON;
BEGIN TRANSACTION;

UPDATE dbo.Reservations
SET status = 'Cancelled'
WHERE reservation_id = @reservationId
  AND status IN ('Pending', 'Confirmed');

UPDATE dbo.Matches
SET match_status = 'Cancelled'
WHERE reservation_id = @reservationId
  AND match_status IN ('Scheduled', 'Ready');

UPDATE ml
SET ml.status = 'Cancelled'
FROM dbo.Mercenary_Listings ml
INNER JOIN dbo.Matches m ON m.match_id = ml.match_id
WHERE m.reservation_id = @reservationId
  AND ml.status = 'Open';

COMMIT TRANSACTION;";

        var parameters = new[] { new SqlParameter("@reservationId", id) };
        await db.ExecuteNonQueryAsync("OP-08-CANCEL", sql, parameters, authUserId);

        return Ok(new { reservationId = id, status = "Cancelled", note = "Rezervasyon ve bağlı maç iptal edildi." });
    }

    [HttpPost("waitlist")]
    public async Task<IActionResult> JoinWaitlist([FromBody] JoinWaitlistRequest req)
    {
        if (!TokenService.TryValidate(Request, out int authUserId, out _))
        {
            return Unauthorized(new { error = "Yedek sıraya katılmak için giriş yapmanız gerekiyor." });
        }

        const string slotTimeSql = "SELECT CONVERT(VARCHAR(5), start_time, 108) FROM dbo.Pitch_Time_Slots WHERE slot_id = @slot_id;";
        var startTimes = await db.QueryAsync(
            "OP-08-TIMECHK",
            slotTimeSql,
            r => r.GetString(0),
            [new SqlParameter("@slot_id", req.SlotId)],
            userId: authUserId,
            logToDb: false);
        if (startTimes.Count == 0)
        {
            return NotFound(new { error = "Seçilen saat dilimi bulunamadı." });
        }
        DateTime now = DateTime.Now;
        bool isPast = req.TargetDate.Date < now.Date ||
                      (req.TargetDate.Date == now.Date && TimeSpan.TryParse(startTimes[0], out var st) && st <= now.TimeOfDay);
        if (isPast)
        {
            return BadRequest(new { error = "Geçmiş tarih veya saat dilimi için yedek sıraya katılamazsınız." });
        }

        const string sql = @"
INSERT INTO dbo.Waitlist_Entries (pitch_id, slot_id, target_date, captain_id, queue_position, status)
OUTPUT INSERTED.waitlist_id, INSERTED.queue_position
SELECT
    @pitch_id,
    @slot_id,
    @target_date,
    @captain_id,
    ISNULL(MAX(queue_position), 0) + 1,
    'Waiting'
FROM dbo.Waitlist_Entries
WHERE pitch_id = @pitch_id
  AND slot_id = @slot_id
  AND target_date = @target_date
  AND status IN ('Waiting', 'Notified');";

        var parameters = new[]
        {
            new SqlParameter("@pitch_id", req.PitchId),
            new SqlParameter("@slot_id", req.SlotId),
            new SqlParameter("@target_date", SqlDbType.Date) { Value = req.TargetDate.Date },
            new SqlParameter("@captain_id", authUserId)
        };

        try
        {
            var rows = await db.QueryAsync("OP-08", sql, r => new
            {
                waitlistId = r.GetInt32(0),
                queuePosition = r.GetInt32(1),
                status = "Waiting"
            }, parameters, userId: authUserId);

            return Ok(rows.First());
        }
        catch (SqlException ex) when (ex.Number is 2601 or 2627 or 547)
        {
            return Conflict(new { error = "Bu saat diliminin yedek listesinde zaten kaydınız var.", errorNumber = ex.Number });
        }
    }
}
