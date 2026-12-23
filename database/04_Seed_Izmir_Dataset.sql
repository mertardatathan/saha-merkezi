-- ============================================================================
-- CME 3201 / 3401 Database Management Systems - Term Project Phase 2
-- Script 04: Realistic İzmir Artificial Turf Ecosystem Seed Dataset (All 17 Tables)
-- ============================================================================
USE [TurfManagementDB];
GO

SET NOCOUNT ON;
SET ANSI_NULLS ON;
SET QUOTED_IDENTIFIER ON;
GO

-- ============================================================================
-- 1. Users (22 Users: 1 Admin, 3 Facility Owners, 4 Team Members/Captains, 14 Players)
-- BCrypt placeholders used for initial seed accounts
-- ============================================================================
INSERT INTO dbo.Users (full_name, email, phone_number, password_hash, role, is_active)
VALUES
(N'System Moderator',      'admin@turfsystem.com',              '+905550000001', '$2a$11$SeedHashAdminOnlyPlaceholder000000000000000000000001', 'Admin',          1), -- 1
(N'Kemal Demir',           'kemal.bucaarena@turf.com',          '+905550000002', '$2a$11$SeedHashOwnerPlaceholder00000000000000000000000002', 'Facility_Owner', 1), -- 2
(N'Hasan Yılmaz',          'hasan.egehalisaha@turf.com',        '+905550000003', '$2a$11$SeedHashOwnerPlaceholder00000000000000000000000003', 'Facility_Owner', 1), -- 3
(N'Murat Kaya',            'murat.bostanliturf@turf.com',       '+905550000004', '$2a$11$SeedHashOwnerPlaceholder00000000000000000000000004', 'Facility_Owner', 1), -- 4
(N'Ahmet Afşin Akgün',     'ahmetafsin.akgun@ogr.deu.edu.tr',   '+905551000005', '$2a$11$SeedHashPlayerPlaceholder0000000000000000000000005', 'Match_Captain',  1), -- 5 (Match Captain)
(N'Mert Arda Tathan',      'mertarda.tathan@ogr.deu.edu.tr',    '+905551000006', '$2a$11$SeedHashPlayerPlaceholder0000000000000000000000006', 'Player',         1), -- 6 (Solo GK Mercenary)
(N'Bekir Güngördü',        'bekir.gungordu@ogr.deu.edu.tr',     '+905551000007', '$2a$11$SeedHashPlayerPlaceholder0000000000000000000000007', 'Club_Captain',   1), -- 7 (Club Captain)
(N'Fidan Hüseynli',        'huseynli.fidan@ogr.deu.edu.tr',     '+905551000008', '$2a$11$SeedHashPlayerPlaceholder0000000000000000000000008', 'Match_Captain',  1), -- 8
(N'Burak Şahin',           'burak.sahin@ogr.deu.edu.tr',        '+905551000009', '$2a$11$SeedHashPlayerPlaceholder0000000000000000000000009', 'Match_Captain',  1), -- 9 (Waitlist Captain)
(N'Caner Özkan',           'caner.ozkan@ogr.deu.edu.tr',        '+905551000010', '$2a$11$SeedHashPlayerPlaceholder0000000000000000000000010', 'Player',         1), -- 10 (Low Karma = 55)
(N'Emre Aydın',            'emre.aydin@ogr.deu.edu.tr',         '+905551000011', '$2a$11$SeedHashPlayerPlaceholder0000000000000000000000011', 'Club_Captain',   1), -- 11
(N'Kaan Yıldız',           'kaan.yildiz@ogr.deu.edu.tr',        '+905551000012', '$2a$11$SeedHashPlayerPlaceholder0000000000000000000000012', 'Player',         1), -- 12
(N'Arda Çelik',            'arda.celik@ogr.deu.edu.tr',         '+905551000013', '$2a$11$SeedHashPlayerPlaceholder0000000000000000000000013', 'Player',         1), -- 13
(N'Ege Koç',               'ege.koc@ogr.deu.edu.tr',            '+905551000014', '$2a$11$SeedHashPlayerPlaceholder0000000000000000000000014', 'Player',         1), -- 14
(N'Kerem Arslan',          'kerem.arslan@ogr.deu.edu.tr',       '+905551000015', '$2a$11$SeedHashPlayerPlaceholder0000000000000000000000015', 'Player',         1), -- 15
(N'Oğuzhan Tekin',         'oguzhan.tekin@ogr.deu.edu.tr',      '+905551000016', '$2a$11$SeedHashPlayerPlaceholder0000000000000000000000016', 'Player',         1), -- 16
(N'Batuhan Aksoy',         'batuhan.aksoy@ogr.deu.edu.tr',      '+905551000017', '$2a$11$SeedHashPlayerPlaceholder0000000000000000000000017', 'Player',         1), -- 17
(N'Tuna Karaca',           'tuna.karaca@ogr.deu.edu.tr',        '+905551000018', '$2a$11$SeedHashPlayerPlaceholder0000000000000000000000018', 'Player',         1), -- 18
(N'Yusuf Polat',           'yusuf.polat@ogr.deu.edu.tr',        '+905551000019', '$2a$11$SeedHashPlayerPlaceholder0000000000000000000000019', 'Player',         1), -- 19
(N'Deniz Kurt',            'deniz.kurt@ogr.deu.edu.tr',         '+905551000020', '$2a$11$SeedHashPlayerPlaceholder0000000000000000000000020', 'Player',         1), -- 20
(N'Berkay Şen',            'berkay.sen@ogr.deu.edu.tr',         '+905551000021', '$2a$11$SeedHashPlayerPlaceholder0000000000000000000000021', 'Player',         1), -- 21
(N'Umut Yüksel',           'umut.yuksel@ogr.deu.edu.tr',        '+905551000022', '$2a$11$SeedHashPlayerPlaceholder0000000000000000000000022', 'Player',         1); -- 22
GO

-- ============================================================================
-- 2. Player_Profiles (18 Football Players: Users 5..22)
-- ============================================================================
INSERT INTO dbo.Player_Profiles (
    player_id, preferred_position, secondary_position, preferred_foot, birth_year, district,
    pace_rating, shooting_rating, passing_rating, defending_rating, physical_rating, overall_rating,
    reliability_score, matches_played, total_goals, total_assists, mvp_count, no_show_count
)
VALUES
(5,  'MID', 'FWD', 'Right', 2003, N'Buca',      80, 78, 84, 70, 77, 81, 98, 12, 7,  11, 2, 0),
(6,  'GK',  'DEF', 'Right', 2003, N'Buca',      72, 48, 76, 86, 84, 82, 96, 15, 0,  2,  3, 0),
(7,  'DEF', 'MID', 'Left',  2002, N'Bornova',   76, 65, 78, 84, 83, 80, 95, 10, 2,  5,  1, 0),
(8,  'MID', 'DEF', 'Right', 2002, N'Balçova',   79, 74, 85, 75, 76, 80, 100, 9, 4,  8,  1, 0),
(9,  'FWD', 'MID', 'Right', 2003, N'Buca',      84, 82, 74, 55, 75, 78, 92, 8,  9,  3,  1, 0),
(10, 'MID', NULL,  'Left',  2004, N'Buca',      71, 68, 70, 62, 69, 69, 55, 6,  2,  1,  0, 3), -- < 60% Karma for CON-02 test!
(11, 'FWD', 'MID', 'Right', 2003, N'Bornova',   86, 85, 77, 52, 79, 83, 94, 11, 14, 4,  2, 0),
(12, 'GK',  NULL,  'Right', 2002, N'Bornova',   68, 45, 72, 82, 80, 77, 90, 7,  0,  0,  0, 0),
(13, 'DEF', 'GK',  'Right', 2003, N'Karşıyaka', 73, 60, 72, 80, 81, 76, 88, 6,  1,  2,  0, 1),
(14, 'DEF', 'MID', 'Left',  2003, N'Buca',      75, 62, 74, 79, 78, 75, 95, 5,  1,  3,  0, 0),
(15, 'MID', 'FWD', 'Both',  2004, N'Konak',     78, 75, 79, 68, 74, 77, 91, 8,  5,  6,  1, 0),
(16, 'FWD', NULL,  'Right', 2003, N'Buca',      82, 80, 71, 50, 76, 76, 89, 7,  8,  2,  0, 0),
(17, 'DEF', NULL,  'Right', 2004, N'Bornova',   72, 58, 70, 78, 79, 74, 93, 4,  0,  1,  0, 0),
(18, 'MID', 'DEF', 'Left',  2003, N'Karşıyaka', 77, 70, 78, 73, 75, 76, 97, 6,  3,  4,  0, 0),
(19, 'FWD', 'MID', 'Right', 2004, N'Buca',      81, 79, 73, 54, 72, 75, 85, 5,  5,  2,  0, 1),
(20, 'GK',  NULL,  'Left',  2003, N'Balçova',   69, 44, 71, 81, 82, 78, 92, 6,  0,  1,  0, 0),
(21, 'DEF', 'MID', 'Right', 2003, N'Buca',      74, 61, 73, 77, 80, 75, 90, 5,  1,  2,  0, 0),
(22, 'MID', 'FWD', 'Right', 2004, N'Bornova',   76, 73, 76, 65, 73, 74, 88, 4,  2,  3,  0, 0);
GO

-- ============================================================================
-- 3. Facilities (3 Commercial Turf Complexes in İzmir)
-- ============================================================================
INSERT INTO dbo.Facilities (
    owner_id, facility_name, city, district, address, latitude, longitude, contact_phone,
    has_parking, has_showers, has_cafeteria, has_equipment_rental, has_camera_system, is_verified
)
VALUES
(2, N'Buca Arena Spor Kompleksi',  N'İzmir', N'Buca',      N'Tınaztepe Kampüs Yolu No: 42, Buca/İzmir',      38.372150, 27.198420, '+902324501010', 1, 1, 1, 1, 1, 1),
(3, N'Bornova Ege Halı Saha',      N'İzmir', N'Bornova',   N'Kazımdirik Mah. 296. Sokak No: 18, Bornova',     38.459810, 27.213490, '+902323882020', 1, 1, 1, 1, 0, 1),
(4, N'Bostanlı Turf Park',         N'İzmir', N'Karşıyaka', N'Cemal Gürsel Cad. Sahil Şeridi No: 90, Bostanlı',38.456120, 27.098760, '+902323303030', 1, 1, 1, 0, 1, 1);
GO

-- ============================================================================
-- 4. Pitches (6 Pitches across 6v6, 7v7, 8v8 formats)
-- ============================================================================
INSERT INTO dbo.Pitches (facility_id, pitch_name, capacity_format, max_players, surface_type, is_indoor, base_hourly_price, is_active)
VALUES
(1, N'Buca Arena - Pitch 1 (Pro 7v7)', '7v7', 14, 'FIFA Quality Pro Turf', 0, 1000.00, 1), -- 1 (Prime = 1350 TL!)
(1, N'Buca Arena - Pitch 2 (Indoor 6v6)', '6v6', 12, 'ShockPad Synthetic', 1, 900.00,  1), -- 2
(1, N'Buca Arena - Pitch 3 (Large 8v8)',  '8v8', 16, 'FIFA Quality Turf',  0, 1400.00, 1), -- 3
(2, N'Ege Saha - A (7v7)',             '7v7', 14, 'Hybrid Turf',           0, 950.00,  1), -- 4
(2, N'Ege Saha - B (6v6)',             '6v6', 12, 'Synthetic Turf',        1, 850.00,  1), -- 5
(3, N'Bostanlı Sahil - 1 (7v7)',       '7v7', 14, 'FIFA Quality Pro Turf', 0, 1100.00, 1); -- 6
GO

-- ============================================================================
-- 5. Pitch_Time_Slots (Daytime 1.00x and Prime-Time 1.35x hourly slots)
-- ============================================================================
INSERT INTO dbo.Pitch_Time_Slots (pitch_id, day_of_week, start_time, end_time, is_prime_time, price_multiplier, is_active)
VALUES
(1, 5, '16:00:00', '17:00:00', 0, 1.00, 1), -- 1: Fri 16-17 (1000 TL)
(1, 5, '20:00:00', '21:00:00', 1, 1.35, 1), -- 2: Fri 20-21 (1350 TL)
(1, 5, '21:00:00', '22:00:00', 1, 1.35, 1), -- 3: Fri 21-22 (1350 TL)
(1, 5, '22:00:00', '23:00:00', 1, 1.35, 1), -- 4: Fri 22-23 (1350 TL)
(1, 6, '21:00:00', '22:00:00', 1, 1.35, 1), -- 5: Sat 21-22 (1350 TL)
(2, 5, '21:00:00', '22:00:00', 1, 1.30, 1), -- 6: Pitch 2 Fri 21-22 (1170 TL)
(3, 6, '20:00:00', '21:00:00', 1, 1.35, 1), -- 7: Pitch 3 Sat 20-21 (1890 TL)
(4, 5, '21:00:00', '22:00:00', 1, 1.30, 1), -- 8: Pitch 4 Fri 21-22 (1235 TL)
(5, 7, '19:00:00', '20:00:00', 0, 1.15, 1), -- 9: Pitch 5 Sun 19-20 (977.50 TL)
(6, 5, '21:00:00', '22:00:00', 1, 1.35, 1); -- 10: Pitch 6 Fri 21-22 (1485 TL)
GO

-- ============================================================================
-- 6. Teams & 7. Team_Members (4 Amateur Clubs — disjoint rosters to satisfy CON-07)
-- ============================================================================
INSERT INTO dbo.Teams (captain_id, team_name, abbreviation, primary_jersey_color, home_district, team_rating)
VALUES
(7,  N'DEÜ CENG FC',       'CENG', 'Navy Blue', N'Buca',      80), -- 1
(11, N'Bornova United',    'BRN',  'Crimson',   N'Bornova',   79), -- 2
(8,  N'Balçova Athletic',  'BAL',  'Emerald',   N'Balçova',   77), -- 3
(18, N'Bostanlı Lions',    'BST',  'Gold',      N'Karşıyaka', 76); -- 4
GO

INSERT INTO dbo.Team_Members (team_id, player_id, squad_role, jersey_number, is_active)
VALUES
-- Team 1 (DEÜ CENG FC): players 5, 6, 7, 14, 16, 19, 21
(1, 7,  'Captain',    4,  1),
(1, 5,  'Starter',    10, 1),
(1, 6,  'Starter',    1,  1),
(1, 14, 'Starter',    5,  1),
(1, 16, 'Starter',    9,  1),
(1, 19, 'Starter',    11, 1),
(1, 21, 'Substitute', 15, 1),
-- Team 2 (Bornova United): players 11, 12, 17, 22, 9, 13, 15
(2, 11, 'Captain',    9,  1),
(2, 12, 'Starter',    1,  1),
(2, 17, 'Starter',    3,  1),
(2, 22, 'Starter',    8,  1),
(2, 9,  'Starter',    7,  1),
(2, 13, 'Starter',    6,  1),
(2, 15, 'Substitute', 14, 1),
-- Team 3 (Balçova Athletic): players 8, 20
(3, 8,  'Captain',    8,  1),
(3, 20, 'Starter',    1,  1),
-- Team 4 (Bostanlı Lions): player 18
(4, 18, 'Captain',    6,  1);
GO

-- ============================================================================
-- 8. Tournaments & 9. Tournament_Registrations
-- ============================================================================
INSERT INTO dbo.Tournaments (
    facility_id, organizer_id, tournament_name, format_type, match_format,
    max_teams, min_roster_size, max_roster_size, entry_fee, start_date, end_date, status
)
VALUES
(1, 2, N'Buca Champions Cup 2026', 'Group_Knockout', '7v7', 16, 7, 14, 5000.00, '2026-12-01', '2026-12-28', 'Ongoing');
GO

INSERT INTO dbo.Tournament_Registrations (tournament_id, team_id, group_code, registration_status)
VALUES
(1, 1, 'A', 'Approved'), -- DEÜ CENG FC
(1, 2, 'A', 'Approved'), -- Bornova United
(1, 3, 'B', 'Approved'), -- Balçova Athletic
(1, 4, 'B', 'Approved'); -- Bostanlı Lions
GO

-- ============================================================================
-- 10. Reservations, 11. Waitlist_Entries & 12. Matches
-- Scenario A (match_id=1): Upcoming Friday 21:00 7v7 match with 13/14 players needing GK Mercenary
-- Scenario B (match_id=2): Completed Tournament Fixture (DEÜ CENG FC 3-1 Bornova United)
-- Scenario C (match_id=3): Upcoming Recurring 'Abone' match for Match Completion / No-Show test
-- ============================================================================
INSERT INTO dbo.Reservations (pitch_id, slot_id, organizer_id, reservation_date, total_price, deposit_paid, reservation_type, status)
VALUES
(1, 3, 5,  '2026-12-04', 1350.00, 350.00, 'Single',             'Confirmed'), -- res 1 (Fri 21-22, Pitch 1)
(1, 5, 7,  '2026-12-02', 1350.00, 500.00, 'Tournament_Fixture', 'Confirmed'), -- res 2 (Tournament fixture)
(4, 8, 8,  '2026-12-05', 1235.00, 235.00, 'Recurring_Abone',    'Confirmed'); -- res 3 (Upcoming Abone)
GO

INSERT INTO dbo.Waitlist_Entries (pitch_id, slot_id, target_date, captain_id, queue_position, status)
VALUES
(1, 3, '2026-12-04', 9,  1, 'Waiting'),
(1, 3, '2026-12-04', 11, 2, 'Waiting');
GO

INSERT INTO dbo.Matches (
    reservation_id, tournament_id, team_a_id, team_b_id,
    team_a_name, team_b_name, team_a_formation, team_b_formation,
    team_a_score, team_b_score, mvp_player_id, match_status
)
VALUES
(1, NULL, NULL, NULL, N'Ahmet Squad',  N'Buca Wolves',   '3-2-1', '3-2-1', NULL, NULL, NULL, 'Scheduled'), -- match 1 (Mercenary test)
(2, 1,    1,    2,    N'DEÜ CENG FC',  N'Bornova United','2-3-1', '2-3-1', NULL, NULL, NULL, 'Scheduled'), -- match 2 (Tournament fixture -> completed via proc!)
(3, NULL, NULL, NULL, N'Balçova FC',   N'Ege Stars',     '3-2-1', '2-3-1', NULL, NULL, NULL, 'Ready');     -- match 3
GO

-- ============================================================================
-- 13. Match_Rosters
-- Match 1: 13 players (Team A: 7, Team B: 6 without GK -> Vacant B_GK!)
-- ============================================================================
INSERT INTO dbo.Match_Rosters (match_id, player_id, team_side, tactical_position, is_captain, recruitment_source, allocated_fee_share, payment_status)
VALUES
-- Match 1 - Team A (7 players)
(1, 12, 'A', 'A_GK',  0, 'Invited', 103.85, 'Paid_Cash'),
(1, 7,  'A', 'A_CB1', 0, 'Invited', 103.85, 'Paid_Transfer'),
(1, 13, 'A', 'A_CB2', 0, 'Invited', 103.85, 'Unpaid'),
(1, 14, 'A', 'A_RB',  0, 'Invited', 103.85, 'Paid_Cash'),
(1, 5,  'A', 'A_CM1', 1, 'Invited', 103.80, 'Paid_Transfer'), -- Captain
(1, 8,  'A', 'A_CM2', 0, 'Invited', 103.85, 'Paid_Cash'),
(1, 9,  'A', 'A_ST',  0, 'Invited', 103.85, 'Paid_Transfer'),
-- Match 1 - Team B (6 field players; B_GK open for Mercenary!)
(1, 17, 'B', 'B_CB1', 0, 'Invited', 103.85, 'Unpaid'),
(1, 21, 'B', 'B_CB2', 0, 'Invited', 103.85, 'Paid_Cash'),
(1, 15, 'B', 'B_LB',  0, 'Invited', 103.85, 'Unpaid'),
(1, 18, 'B', 'B_CM1', 0, 'Invited', 103.85, 'Paid_Cash'),
(1, 11, 'B', 'B_CM2', 0, 'Invited', 103.85, 'Paid_Transfer'),
(1, 16, 'B', 'B_ST',  0, 'Invited', 103.85, 'Unpaid'),

-- Match 2 (Tournament Fixture: DEÜ CENG FC vs Bornova United)
(2, 7,  'A', 'A_CB1', 1, 'Tournament', 0.00, 'Exempt'),
(2, 16, 'A', 'A_ST',  0, 'Tournament', 0.00, 'Exempt'),
(2, 19, 'A', 'A_LW',  0, 'Tournament', 0.00, 'Exempt'),
(2, 22, 'B', 'B_CM1', 1, 'Tournament', 0.00, 'Exempt');
GO

-- Re-balance Match 1 split fees cleanly (1,350 / 13 -> 103.85 * 12 + 103.80 = 1350.00)
EXEC dbo.sp_RecalculateMatchSplitFees @match_id = 1;
GO

-- Complete Match 2 (Tournament score 3-1) via Stored Procedure so Tournament_Registrations triggers fire,
-- then mark Match 2 attendance & submit Post_Match_Reviews!
UPDATE dbo.Match_Rosters
SET attendance_status = 'Present',
    goals_scored = CASE WHEN player_id = 16 THEN 2 WHEN player_id = 19 THEN 1 WHEN player_id = 22 THEN 1 ELSE 0 END,
    assists = CASE WHEN player_id = 7 THEN 2 ELSE 0 END
WHERE match_id = 2;
GO

EXEC dbo.sp_CompleteMatchAndLogScores @match_id = 2, @team_a_score = 3, @team_b_score = 1;
GO

-- ============================================================================
-- 14. Mercenary_Listings & 15. Mercenary_Applications
-- Listing 1: Needs GK on Team B for Match 1 (min_rating=70, min_rel=80, Free=1)
-- ============================================================================
INSERT INTO dbo.Mercenary_Listings (
    match_id, captain_id, needed_position, target_team_side,
    min_rating_required, min_reliability_required, quota_needed, is_free_for_mercenary, description_note, status
)
VALUES
(1, 5, 'GK', 'B', 70, 80, 1, 1, N'Urgent goalkeeper needed for tonight 21:00 at Buca Arena - Pitch fee 100% exempt!', 'Open');
GO

-- Eligible solo GK Mert (player 6, rating=82, karma=96%) applies
INSERT INTO dbo.Mercenary_Applications (listing_id, applicant_id, application_note, status)
VALUES
(1, 6, N'Experienced GK living 5 mins from Buca Arena, gloves ready.', 'Pending');
GO

-- ============================================================================
-- 16. Post_Match_Reviews (For completed Tournament Match 2)
-- ============================================================================
INSERT INTO dbo.Post_Match_Reviews (match_id, reviewer_id, reviewed_id, skill_rating_vote, fair_play_vote, is_mvp_vote, comment)
VALUES
(2, 7,  16, 88, 95, 1, N'Scored 2 crucial goals and tracked back constantly.'),
(2, 19, 16, 86, 92, 1, N'Clinical finishing inside the box.'),
(2, 22, 7,  84, 96, 1, N'Solid defensive leadership.');
GO

-- ============================================================================
-- 17. Sql_Query_Logs (Initial Phase 2 Query Log Audit Records)
-- ============================================================================
INSERT INTO dbo.Sql_Query_Logs (executed_by_user_id, operation_code, sql_query_text, parameters_summary, execution_duration_ms)
VALUES
(5, 'OP-06', N'SELECT * FROM dbo.vw_Available_Pitch_Slots WHERE district = @district AND capacity_format = @format;', N'@district=Buca, @format=7v7', 14),
(5, 'OP-07', N'EXEC dbo.sp_CreateAtomicReservation @pitch_id, @slot_id, @organizer_id, @reservation_date;', N'@pitch_id=1, @slot_id=3, @date=2026-12-04', 22),
(6, 'OP-13', N'INSERT INTO dbo.Mercenary_Applications (listing_id, applicant_id, application_note) VALUES (@listing_id, @applicant_id, @note);', N'@listing_id=1, @applicant_id=6', 9);
GO

PRINT 'Script 04 completed: Izmir seed dataset inserted across all 17 tables.';
GO
