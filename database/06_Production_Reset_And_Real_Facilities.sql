-- ============================================================================
-- Saha Merkezi v3.0 — Production Reset, Single Admin User (Mert Arda)
-- & 5 Real Buca / İzmir Halı Saha Facilities + 7-Day Weekly Slot Schedule
-- ============================================================================
USE [TurfManagementDB];
GO

SET NOCOUNT ON;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-- 1. Extend dbo.Facilities idempotently for rich commercial detail pages
IF COL_LENGTH('dbo.Facilities', 'neighborhood') IS NULL
    ALTER TABLE dbo.Facilities ADD neighborhood NVARCHAR(100) NULL;
IF COL_LENGTH('dbo.Facilities', 'description') IS NULL
    ALTER TABLE dbo.Facilities ADD description NVARCHAR(800) NULL;
IF COL_LENGTH('dbo.Facilities', 'opening_hours') IS NULL
    ALTER TABLE dbo.Facilities ADD opening_hours VARCHAR(40) NOT NULL CONSTRAINT DF_Fac_Hours DEFAULT ('09:00 - 01:00');
IF COL_LENGTH('dbo.Facilities', 'google_maps_url') IS NULL
    ALTER TABLE dbo.Facilities ADD google_maps_url VARCHAR(500) NULL;
IF COL_LENGTH('dbo.Facilities', 'has_lighting') IS NULL
    ALTER TABLE dbo.Facilities ADD has_lighting BIT NOT NULL CONSTRAINT DF_Fac_Lighting DEFAULT (1);
IF COL_LENGTH('dbo.Facilities', 'has_wifi') IS NULL
    ALTER TABLE dbo.Facilities ADD has_wifi BIT NOT NULL CONSTRAINT DF_Fac_Wifi DEFAULT (1);
IF COL_LENGTH('dbo.Facilities', 'has_shoe_rental') IS NULL
    ALTER TABLE dbo.Facilities ADD has_shoe_rental BIT NOT NULL CONSTRAINT DF_Fac_Shoe DEFAULT (1);
IF COL_LENGTH('dbo.Facilities', 'has_tribune') IS NULL
    ALTER TABLE dbo.Facilities ADD has_tribune BIT NOT NULL CONSTRAINT DF_Fac_Tribune DEFAULT (0);
IF COL_LENGTH('dbo.Facilities', 'image_url') IS NULL
    ALTER TABLE dbo.Facilities ADD image_url VARCHAR(255) NULL;
GO

-- 2. Create dbo.Facility_Reviews idempotently for user reviews & ratings
IF OBJECT_ID('dbo.Facility_Reviews', 'U') IS NULL
BEGIN
    CREATE TABLE dbo.Facility_Reviews (
        facility_review_id INT IDENTITY(1,1) NOT NULL,
        facility_id        INT NOT NULL,
        user_id            INT NOT NULL,
        rating             TINYINT NOT NULL,
        turf_quality_score TINYINT NOT NULL CONSTRAINT DF_FR_Turf DEFAULT (5),
        lighting_score     TINYINT NOT NULL CONSTRAINT DF_FR_Lighting DEFAULT (5),
        cleanliness_score  TINYINT NOT NULL CONSTRAINT DF_FR_Clean DEFAULT (5),
        comment            NVARCHAR(600) NOT NULL,
        created_at         DATETIME2(0) NOT NULL CONSTRAINT DF_FR_CreatedAt DEFAULT (SYSDATETIME()),
        CONSTRAINT PK_Facility_Reviews PRIMARY KEY CLUSTERED (facility_review_id),
        CONSTRAINT FK_FR_Facilities FOREIGN KEY (facility_id) REFERENCES dbo.Facilities(facility_id) ON DELETE NO ACTION,
        CONSTRAINT FK_FR_Users FOREIGN KEY (user_id) REFERENCES dbo.Users(user_id) ON DELETE NO ACTION,
        CONSTRAINT UQ_FacilityReviews_FacilityUser UNIQUE (facility_id, user_id),
        CONSTRAINT CK_FR_Rating CHECK (rating BETWEEN 1 AND 5),
        CONSTRAINT CK_FR_Turf CHECK (turf_quality_score BETWEEN 1 AND 5),
        CONSTRAINT CK_FR_Lighting CHECK (lighting_score BETWEEN 1 AND 5),
        CONSTRAINT CK_FR_Clean CHECK (cleanliness_score BETWEEN 1 AND 5)
    );
END
GO

-- 3. Wipe all mock/test data in strict child-to-parent FK order & reseed identities
DELETE FROM dbo.Facility_Reviews;
DELETE FROM dbo.Sql_Query_Logs;
DELETE FROM dbo.Post_Match_Reviews;
DELETE FROM dbo.Mercenary_Applications;
DELETE FROM dbo.Mercenary_Listings;
DELETE FROM dbo.Match_Rosters;
DELETE FROM dbo.Matches;
DELETE FROM dbo.Tournament_Registrations;
DELETE FROM dbo.Tournaments;
DELETE FROM dbo.Team_Members;
DELETE FROM dbo.Teams;
DELETE FROM dbo.Waitlist_Entries;
DELETE FROM dbo.Reservations;
DELETE FROM dbo.Pitch_Time_Slots;
DELETE FROM dbo.Pitches;
DELETE FROM dbo.Facilities;
DELETE FROM dbo.Player_Profiles;
DELETE FROM dbo.Users;
GO

DBCC CHECKIDENT ('dbo.Facility_Reviews', RESEED, 0);
DBCC CHECKIDENT ('dbo.Sql_Query_Logs', RESEED, 0);
DBCC CHECKIDENT ('dbo.Post_Match_Reviews', RESEED, 0);
DBCC CHECKIDENT ('dbo.Mercenary_Applications', RESEED, 0);
DBCC CHECKIDENT ('dbo.Mercenary_Listings', RESEED, 0);
DBCC CHECKIDENT ('dbo.Match_Rosters', RESEED, 0);
DBCC CHECKIDENT ('dbo.Matches', RESEED, 0);
DBCC CHECKIDENT ('dbo.Tournament_Registrations', RESEED, 0);
DBCC CHECKIDENT ('dbo.Tournaments', RESEED, 0);
DBCC CHECKIDENT ('dbo.Team_Members', RESEED, 0);
DBCC CHECKIDENT ('dbo.Teams', RESEED, 0);
DBCC CHECKIDENT ('dbo.Waitlist_Entries', RESEED, 0);
DBCC CHECKIDENT ('dbo.Reservations', RESEED, 0);
DBCC CHECKIDENT ('dbo.Pitch_Time_Slots', RESEED, 0);
DBCC CHECKIDENT ('dbo.Pitches', RESEED, 0);
DBCC CHECKIDENT ('dbo.Facilities', RESEED, 0);
DBCC CHECKIDENT ('dbo.Users', RESEED, 0);
GO

-- 4. Seed sample Admin account (replace password_hash via PasswordHasher before production)
INSERT INTO dbo.Users (full_name, email, phone_number, password_hash, role, is_active)
VALUES (
    N'System Admin',
    'admin@example.com',
    '05000000000',
    'PBKDF2$PLACEHOLDER_SET_VIA_APP_OR_HASHER',
    'Admin',
    1
);

INSERT INTO dbo.Player_Profiles (
    player_id, preferred_position, secondary_position, preferred_foot, birth_year, district,
    pace_rating, shooting_rating, passing_rating, defending_rating, physical_rating, overall_rating,
    reliability_score, matches_played, total_goals, total_assists, mvp_count, no_show_count
)
VALUES (
    1, 'GK', 'MID', 'Right', 2003, N'Buca',
    78, 65, 82, 86, 84, 85,
    100, 0, 0, 0, 0, 0
);
GO

-- 5. Seed 5 Real Halı Saha Facilities in Buca / İzmir (facility_id 1..5)
INSERT INTO dbo.Facilities (
    owner_id, facility_name, city, district, neighborhood, address,
    latitude, longitude, contact_phone, description, opening_hours, google_maps_url, image_url,
    has_parking, has_showers, has_cafeteria, has_equipment_rental, has_camera_system,
    has_lighting, has_wifi, has_shoe_rental, has_tribune, is_verified
)
VALUES
(
    1,
    N'Bench Cafe Halısaha',
    N'İzmir',
    N'Buca',
    N'Vali Rahmi Bey Mah. (Şirinyer)',
    N'Vali Rahmi Bey Mah., Forbes Sokak No:197, 35380 Buca / İzmir',
    38.387700,
    27.162200,
    '0232 420 48 48',
    N'Şirinyer Forbes Caddesi yürüyüş aksı üzerinde konumlanan, maç öncesi ve sonrası geniş kafe/teras alanıyla öne çıkan modern halı saha tesisi. Yüksek kaliteli darbe emici suni çim zemini ve LED projektör aydınlatmasıyla akşam maçları için idealdir.',
    '10:00 - 01:00',
    'https://www.google.com/maps/search/?api=1&query=Bench+Cafe+Hali+Saha+Forbes+Sokak+No+197+Buca+Izmir',
    '/bench-cafe.jpg',
    1, 1, 1, 1, 1, 1, 1, 1, 1, 1
),
(
    1,
    N'Şahlanlar Halısaha',
    N'İzmir',
    N'Buca',
    N'Yıldız Mah. (Buca Koop.)',
    N'Yıldız Mah., 220/71 Sokak No:7, Buca Koop., 35390 Buca / İzmir',
    38.373500,
    27.193400,
    '0232 453 01 53',
    N'Buca Koop. ve DEÜ Tınaztepe Kampüsü çevresindeki en köklü spor komplekslerinden biri. Hem açık hem kapalı saha seçenekleri, geniş otoparkı, temiz soyunma odaları ve turnuva standartlarındaki saha ölçüleriyle kesintisiz maç keyfi sunar.',
    '09:00 - 02:00',
    'https://www.google.com/maps/search/?api=1&query=Sahlanlar+Hali+Saha+220%2F71+Sokak+No+7+Buca+Izmir',
    '/sahlanlar-sportland-hali-saha.jpg',
    1, 1, 1, 1, 1, 1, 1, 1, 1, 1
),
(
    1,
    N'Cemil Şeboy Bucaspor Tesisleri',
    N'İzmir',
    N'Buca',
    N'Kozağaç Mah.',
    N'Kozağaç Mah., Özmen Caddesi No:73, 35390 Buca / İzmir',
    38.383000,
    27.170800,
    '0232 440 82 82',
    N'Profesyonel kulüp standartlarında bakım gören çim kalitesi, geniş 8v8 ve 7v7 saha alternatifleri, seyirci tribünü ve merkezi Kozağaç konumuyla Buca''nın en çok tercih edilen futbol tesislerinden biridir.',
    '09:00 - 01:00',
    'https://www.google.com/maps/search/?api=1&query=Cemil+Seboy+Bucaspor+Tesisleri+Ozmen+Caddesi+No+73+Buca+Izmir',
    '/cemil-seboy-halisaha.jpg',
    1, 1, 1, 1, 1, 1, 1, 0, 1, 1
),
(
    1,
    N'ORTASAHA Spor Tesisleri',
    N'İzmir',
    N'Buca',
    N'Yaylacık Mah.',
    N'Yaylacık Mah., Gazi Osman Paşa Caddesi No:112, 35400 Buca / İzmir',
    38.395400,
    27.176900,
    '0537 677 19 28',
    N'Yaylacık Gazi Osman Paşa Caddesi üzerinde kolay ulaşılabilir konumda; yenilenmiş FIFA sertifikalı halı zemini, kapalı saha seçeneği, sıcak duş imkanları ve samimi tesis atmosferiyle haftalık abone maçlarının vazgeçilmez adresidir.',
    '10:00 - 02:00',
    'https://www.google.com/maps/search/?api=1&query=ORTASAHA+Spor+Tesisleri+Gazi+Osman+Pasa+Caddesi+No+112+Buca+Izmir',
    '/ortasaha-halisaha.jpg',
    1, 1, 1, 1, 0, 1, 1, 1, 0, 1
),
(
    1,
    N'Korupark Sportland Halısaha',
    N'İzmir',
    N'Buca',
    N'Efeler Mah. (Şirinyer)',
    N'Efeler Mah., Uğur Mumcu Caddesi, Ötüken Parkı Girişi, Şirinyer, Buca / İzmir',
    38.383500,
    27.155500,
    '0232 438 26 18',
    N'Şirinyer Ötüken Parkı girişindeki yeşil alan içerisinde ferah oyun deneyimi sunan kompleks. Geniş dinlenme kafeteryası, HD maç kayıt kamerası, krampon kiralama ve düzenli turnuva organizasyonlarıyla öne çıkar.',
    '09:00 - 02:00',
    'https://www.google.com/maps/search/?api=1&query=Korupark+Sportland+Hali+Saha+Otuken+Parki+Buca+Izmir',
    '/korupark-halisaha.png',
    1, 1, 1, 1, 1, 1, 1, 1, 1, 1
);
GO

-- 6. Seed 10 Pitches (2 per facility)
INSERT INTO dbo.Pitches (facility_id, pitch_name, capacity_format, max_players, surface_type, is_indoor, base_hourly_price, is_active)
VALUES
(1, N'Saha 1 (Açık 7v7)',      '7v7', 14, 'FIFA Quality Sentetik Cim', 0, 1200.00, 1),
(1, N'Saha 2 (Butik 6v6)',     '6v6', 12, 'ShockPad Suni Cim',         0, 1050.00, 1),
(2, N'Saha A (Açık 7v7)',      '7v7', 14, 'FIFA Quality Pro Cim',      0, 1250.00, 1),
(2, N'Saha B (Kapalı 7v7)',    '7v7', 14, 'Hibrit Sentetik Cim',       1, 1400.00, 1),
(3, N'Bucaspor Saha 1 (8v8)',  '8v8', 16, 'FIFA Quality Pro Cim',      0, 1500.00, 1),
(3, N'Bucaspor Saha 2 (7v7)',  '7v7', 14, 'FIFA Quality Pro Cim',      0, 1300.00, 1),
(4, N'Ortasaha 1 (Açık 7v7)',  '7v7', 14, 'ShockPad Pro Cim',          0, 1200.00, 1),
(4, N'Ortasaha 2 (Kapalı 6v6)','6v6', 12, 'Sentetik Cim',              1, 1120.00, 1),
(5, N'Korupark Saha 1 (7v7)',  '7v7', 14, 'FIFA Quality Sentetik Cim', 0, 1250.00, 1),
(5, N'Korupark Saha 2 (8v8)',  '8v8', 16, 'FIFA Quality Sentetik Cim', 0, 1450.00, 1);
GO

-- 7. Generate Full 7-Day x 8-Hour (16:00 - 00:00) Schedule for All 10 Pitches (560 Slots)
;WITH Days AS (
    SELECT 1 AS dow UNION ALL SELECT 2 UNION ALL SELECT 3 UNION ALL
    SELECT 4 UNION ALL SELECT 5 UNION ALL SELECT 6 UNION ALL SELECT 7
),
Hours AS (
    SELECT CAST('16:00:00' AS TIME(0)) AS s, CAST('17:00:00' AS TIME(0)) AS e, CAST(0 AS BIT) AS prime, CAST(1.00 AS DECIMAL(4,2)) AS mult UNION ALL
    SELECT CAST('17:00:00' AS TIME(0)),      CAST('18:00:00' AS TIME(0)),      CAST(0 AS BIT),          CAST(1.00 AS DECIMAL(4,2)) UNION ALL
    SELECT CAST('18:00:00' AS TIME(0)),      CAST('19:00:00' AS TIME(0)),      CAST(0 AS BIT),          CAST(1.00 AS DECIMAL(4,2)) UNION ALL
    SELECT CAST('19:00:00' AS TIME(0)),      CAST('20:00:00' AS TIME(0)),      CAST(1 AS BIT),          CAST(1.25 AS DECIMAL(4,2)) UNION ALL
    SELECT CAST('20:00:00' AS TIME(0)),      CAST('21:00:00' AS TIME(0)),      CAST(1 AS BIT),          CAST(1.25 AS DECIMAL(4,2)) UNION ALL
    SELECT CAST('21:00:00' AS TIME(0)),      CAST('22:00:00' AS TIME(0)),      CAST(1 AS BIT),          CAST(1.25 AS DECIMAL(4,2)) UNION ALL
    SELECT CAST('22:00:00' AS TIME(0)),      CAST('23:00:00' AS TIME(0)),      CAST(1 AS BIT),          CAST(1.25 AS DECIMAL(4,2)) UNION ALL
    SELECT CAST('23:00:00' AS TIME(0)),      CAST('00:00:00' AS TIME(0)),      CAST(1 AS BIT),          CAST(1.25 AS DECIMAL(4,2))
)
INSERT INTO dbo.Pitch_Time_Slots (pitch_id, day_of_week, start_time, end_time, is_prime_time, price_multiplier, is_active)
SELECT p.pitch_id, d.dow, h.s, h.e, h.prime, h.mult, 1
FROM dbo.Pitches p
CROSS JOIN Days d
CROSS JOIN Hours h
ORDER BY p.pitch_id, d.dow, h.s;
GO

PRINT 'Production reset completed: 1 Admin user (Mert Arda), 5 real Buca facilities, 10 pitches, 560 weekly slots.';
GO
