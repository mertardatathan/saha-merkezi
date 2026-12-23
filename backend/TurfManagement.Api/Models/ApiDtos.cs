namespace TurfManagement.Api.Models;

public sealed class LoginRequest
{
    public string Identifier { get; set; } = string.Empty;
    public string Password { get; set; } = string.Empty;
}

public sealed class ChangePasswordRequest
{
    public string CurrentPassword { get; set; } = string.Empty;
    public string NewPassword { get; set; } = string.Empty;
}

public sealed class ForgotPasswordRequest
{
    public string Identifier { get; set; } = string.Empty;
}

public sealed class ResetPasswordRequest
{
    public string Identifier { get; set; } = string.Empty;
    public string VerificationCode { get; set; } = string.Empty;
    public string NewPassword { get; set; } = string.Empty;
}

public sealed class SendRegisterCodeRequest
{
    public string FullName { get; set; } = string.Empty;
    public string Username { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string PhoneNumber { get; set; } = string.Empty;
    public string Password { get; set; } = string.Empty;
}

public sealed class RegisterPlayerRequest
{
    public string FullName { get; set; } = string.Empty;
    public string Username { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string PhoneNumber { get; set; } = string.Empty;
    public string Password { get; set; } = string.Empty;
    public string VerificationCode { get; set; } = string.Empty;
    public string Role { get; set; } = "Player";
    public string PreferredPosition { get; set; } = "MID";
    public string? SecondaryPosition { get; set; }
    public string PreferredFoot { get; set; } = "Right";
    public short? BirthYear { get; set; }
    public string District { get; set; } = "Buca";
}

public sealed class UpdateMyProfileRequest
{
    public string FullName { get; set; } = string.Empty;
    public string? Username { get; set; }
    public string PhoneNumber { get; set; } = string.Empty;
    public string District { get; set; } = "Buca";
    public short? BirthYear { get; set; }
    public string PreferredPosition { get; set; } = "MID";
    public string? SecondaryPosition { get; set; }
    public string PreferredFoot { get; set; } = "Right";
    public byte? JerseyNumber { get; set; }
    public short? HeightCm { get; set; }
    public short? WeightKg { get; set; }
    public string? BioNote { get; set; }
    public string? CardName { get; set; }
    public string? CardPosition { get; set; }
    public string Nationality { get; set; } = "TR";
    public byte PaceRating { get; set; } = 70;
    public byte ShootingRating { get; set; } = 70;
    public byte PassingRating { get; set; } = 70;
    public byte DribblingRating { get; set; } = 70;
    public byte DefendingRating { get; set; } = 70;
    public byte PhysicalRating { get; set; } = 70;
    public string? AvatarUrl { get; set; }
    public decimal AvatarZoom { get; set; } = 1.00m;
    public short AvatarOffsetX { get; set; } = 0;
    public short AvatarOffsetY { get; set; } = 0;
}

public sealed class SendFriendRequestDto
{
    public int TargetUserId { get; set; }
    public string? Username { get; set; }
}

public sealed class UpdateMatchTacticsRequest
{
    public byte TeamSize { get; set; } = 7;
    public string TeamAFormation { get; set; } = "2-3-1";
    public string TeamBFormation { get; set; } = "2-3-1";
    public string? TeamAName { get; set; }
    public string? TeamBName { get; set; }
}

public sealed class AssignMatchSlotRequest
{
    public int PlayerId { get; set; }
    public string TeamSide { get; set; } = "A";
    public string SlotKey { get; set; } = "A_MID1";
}

public sealed class AssignMatchCaptainRequest
{
    public int PlayerId { get; set; }
    public string TeamSide { get; set; } = "A";
    public bool IsCaptain { get; set; } = true;
}

public sealed class AddPlayerToPoolRequest
{
    public int PlayerId { get; set; }
}

public sealed class UpsertFacilityReviewRequest
{
    public byte Rating { get; set; } = 5;
    public byte TurfQualityScore { get; set; } = 5;
    public byte LightingScore { get; set; } = 5;
    public byte CleanlinessScore { get; set; } = 5;
    public string Comment { get; set; } = string.Empty;
}

public sealed class CreateReservationRequest
{
    public int PitchId { get; set; }
    public int SlotId { get; set; }
    public int OrganizerId { get; set; }
    public DateTime ReservationDate { get; set; }
    public string ReservationType { get; set; } = "Single";
    public decimal DepositPaid { get; set; } = 0.00m;
    public string TeamAName { get; set; } = "Ev Sahibi";
    public string TeamBName { get; set; } = "Deplasman";
}

public sealed class JoinWaitlistRequest
{
    public int PitchId { get; set; }
    public int SlotId { get; set; }
    public DateTime TargetDate { get; set; }
    public int CaptainId { get; set; }
}

public sealed class AddRosterPlayerRequest
{
    public int PlayerId { get; set; }
    public string TeamSide { get; set; } = "A";
    public string TacticalPosition { get; set; } = string.Empty;
    public bool IsCaptain { get; set; } = false;
    public string RecruitmentSource { get; set; } = "Invited";
    public string PaymentStatus { get; set; } = "Unpaid";
    public int? ExecutedByUserId { get; set; }
}

public sealed class UpdatePaymentStatusRequest
{
    public string PaymentStatus { get; set; } = "Paid_Transfer";
    public int? ExecutedByUserId { get; set; }
}

public sealed class PlayerAttendanceDto
{
    public int PlayerId { get; set; }
    public string AttendanceStatus { get; set; } = "Present";
    public byte GoalsScored { get; set; } = 0;
    public byte Assists { get; set; } = 0;
}

public sealed class CompleteMatchRequest
{
    public byte TeamAScore { get; set; }
    public byte TeamBScore { get; set; }
    public int? CaptainId { get; set; }
    public List<PlayerAttendanceDto> Attendances { get; set; } = [];
}

public sealed class PlayerMatchRatingItemDto
{
    public int ReviewedPlayerId { get; set; }
    public decimal Rating10 { get; set; } = 7.5m;
    public string? Comment { get; set; }
}

public sealed class SubmitMatchRatingsRequest
{
    public int? MvpPlayerId { get; set; }
    public List<PlayerMatchRatingItemDto> Ratings { get; set; } = [];
}

public sealed class CreateReviewRequest
{
    public int ReviewerId { get; set; }
    public int ReviewedId { get; set; }
    public byte SkillRatingVote { get; set; }
    public byte FairPlayVote { get; set; }
    public bool IsMvpVote { get; set; }
    public string? Comment { get; set; }
}

public sealed class CreateMercenaryListingRequest
{
    public int MatchId { get; set; }
    public int CaptainId { get; set; }
    public string NeededPosition { get; set; } = "GK";
    public string TargetTeamSide { get; set; } = "B";
    public string? TargetSlotKey { get; set; }
    public byte MinRatingRequired { get; set; } = 65;
    public byte MinReliabilityRequired { get; set; } = 80;
    public byte QuotaNeeded { get; set; } = 1;
    public bool IsFreeForMercenary { get; set; } = true;
    public string? DescriptionNote { get; set; }
}

public sealed class ApplyMercenaryRequest
{
    public int ListingId { get; set; }
    public int ApplicantId { get; set; }
    public string? ApplicationNote { get; set; }
}

public sealed class ApproveMercenaryRequest
{
    public int ApplicationId { get; set; }
    public int CaptainId { get; set; }
    public string? TacticalPosition { get; set; }
}

public sealed class RegisterTournamentTeamRequest
{
    public int TeamId { get; set; }
    public string? GroupCode { get; set; } = "A";
    public int? OrganizerUserId { get; set; }
}

public sealed class CreateTeamRequest
{
    public string TeamName { get; set; } = string.Empty;
    public string Abbreviation { get; set; } = string.Empty;
    public string PrimaryJerseyColor { get; set; } = "#0F766E";
    public string HomeDistrict { get; set; } = "Buca";
    public List<int> MemberPlayerIds { get; set; } = [];
}

public sealed class AddTeamMemberRequest
{
    public int PlayerId { get; set; }
    public string SquadRole { get; set; } = "Starter";
    public byte? JerseyNumber { get; set; }
}

public sealed class CreateTournamentRequest
{
    public int FacilityId { get; set; }
    public string TournamentName { get; set; } = string.Empty;
    public string FormatType { get; set; } = "Group_Knockout";
    public string MatchFormat { get; set; } = "7v7";
    public byte MaxTeams { get; set; } = 8;
    public byte MinRosterSize { get; set; } = 7;
    public byte MaxRosterSize { get; set; } = 14;
    public decimal EntryFee { get; set; } = 0m;
    public DateTime StartDate { get; set; }
    public DateTime EndDate { get; set; }
}

public sealed class JoinMatchPoolRequest
{
    public string? InviteCode { get; set; }
}

public sealed class ClaimMatchSlotRequest
{
    public string TeamSide { get; set; } = "A";
    public string SlotKey { get; set; } = string.Empty;
    public string? InviteCode { get; set; }
}

public sealed class UpdateOwnerFacilityRequest
{
    public string FacilityName { get; set; } = string.Empty;
    public string ContactPhone { get; set; } = string.Empty;
    public string? Neighborhood { get; set; }
    public string Address { get; set; } = string.Empty;
    public string OpeningHours { get; set; } = "09:00 - 01:00";
    public string? Description { get; set; }
    public string? GoogleMapsUrl { get; set; }
    public bool HasParking { get; set; }
    public bool HasShowers { get; set; }
    public bool HasCafeteria { get; set; }
    public bool HasEquipmentRental { get; set; }
    public bool HasCameraSystem { get; set; }
    public bool HasLighting { get; set; }
    public bool HasWifi { get; set; }
    public bool HasShoeRental { get; set; }
    public bool HasTribune { get; set; }
}

public sealed class UpsertOwnerPitchRequest
{
    public string PitchName { get; set; } = string.Empty;
    public string CapacityFormat { get; set; } = "7v7";
    public string SurfaceType { get; set; } = "FIFA_Pro_Artificial";
    public bool IsIndoor { get; set; }
    public decimal BaseHourlyPrice { get; set; } = 1800m;
    public bool IsActive { get; set; } = true;
    public bool HasPrimeTime { get; set; } = false;
    public string PrimeStartTime { get; set; } = "20:00";
    public decimal PrimeMultiplier { get; set; } = 1.25m;
}

public sealed class UpdateTournamentStatusRequest
{
    public string Status { get; set; } = "Registration_Open";
}

public sealed class FixturePairingDraftDto
{
    public int TeamAId { get; set; }
    public int TeamBId { get; set; }
    public byte FixtureRound { get; set; } = 1;
    public string? FixtureStage { get; set; }
    public int? PitchId { get; set; }
    public DateTime? ReservationDate { get; set; }
    public string? StartTime { get; set; }
}

public sealed class StartTournamentFixturesRequest
{
    public bool AutoGenerate { get; set; } = true;
    public int? PitchId { get; set; }
    public DateTime? StartDate { get; set; }
    public List<FixturePairingDraftDto>? Fixtures { get; set; }
}

public sealed class CreateSingleFixtureRequest
{
    public int TeamAId { get; set; }
    public int TeamBId { get; set; }
    public byte FixtureRound { get; set; } = 1;
    public string? FixtureStage { get; set; }
    public int PitchId { get; set; }
    public DateTime ReservationDate { get; set; }
    public string StartTime { get; set; } = "19:00";
}

public sealed class UpdateTournamentFixtureRequest
{
    public int? TeamAScore { get; set; }
    public int? TeamBScore { get; set; }
    public bool CompleteMatch { get; set; }
    public string? FixtureStage { get; set; }
    public int? PitchId { get; set; }
    public DateTime? ReservationDate { get; set; }
    public string? StartTime { get; set; }
}

public sealed class UpdateAdminUserStatusRequest
{
    public bool IsActive { get; set; }
}

public sealed class UpdateAdminFacilityManageRequest
{
    public int OwnerId { get; set; }
    public bool IsVerified { get; set; }
}
