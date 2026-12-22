using Microsoft.EntityFrameworkCore;

namespace Carelinked.Cases;

public class CaseDatabase(DbContextOptions options) : DbContext(options)
{
    public DbSet<CareCase> Cases => Set<CareCase>();
    public DbSet<Facility> Facilities => Set<Facility>();
    public DbSet<CaseFacility> CaseFacilities => Set<CaseFacility>();
    public DbSet<CaseActivity> Activities => Set<CaseActivity>();
    public DbSet<ListAccount> Accounts => Set<ListAccount>();
    public DbSet<SavedFacility> SavedFacilities => Set<SavedFacility>();
    public DbSet<SavedContact> SavedContacts => Set<SavedContact>();

    protected override void OnModelCreating(ModelBuilder model)
    {
        model.Entity<CareCase>().Property(item => item.Version).IsConcurrencyToken();
        model.Entity<CareCase>().HasIndex(item => item.OwnerId);
        model.Entity<CareCase>().HasMany(item => item.Facilities).WithOne().HasForeignKey(item => item.CaseId);
        model.Entity<CareCase>().HasMany(item => item.Activities).WithOne().HasForeignKey(item => item.CaseId);
        model.Entity<CareCase>().Property(item => item.UpdatedAt)
            .HasConversion(value => value, value => DateTime.SpecifyKind(value, DateTimeKind.Utc));
        model.Entity<CaseFacility>().HasKey(item => new { item.CaseId, item.FacilityId });
        model.Entity<CaseActivity>().HasIndex(item => new { item.CaseId, item.OccurredAt });
        model.Entity<CaseActivity>().Property(item => item.OccurredAt)
            .HasConversion(value => value, value => DateTime.SpecifyKind(value, DateTimeKind.Utc));
        ConfigureMyList(model);
    }

    protected static void ConfigureMyList(ModelBuilder model)
    {
        model.Entity<ListAccount>().HasIndex(item => item.EmailKey).IsUnique();
        model.Entity<SavedFacility>().HasIndex(item => new { item.OwnerId, item.FacilityKey }).IsUnique();
        model.Entity<SavedFacility>().HasMany(item => item.Contacts).WithOne().HasForeignKey(item => item.SavedFacilityId);
        model.Entity<SavedFacility>().Property(item => item.Version).IsConcurrencyToken();
        model.Entity<SavedFacility>().Property(item => item.UpdatedAt)
            .HasConversion(value => value, value => DateTime.SpecifyKind(value, DateTimeKind.Utc));
        model.Entity<SavedContact>().HasIndex(item => new { item.SavedFacilityId, item.OccurredAt });
        model.Entity<SavedContact>().Property(item => item.OccurredAt)
            .HasConversion(value => value, value => DateTime.SpecifyKind(value, DateTimeKind.Utc));
    }
}

public sealed class CareCase
{
    public Guid Id { get; init; } = Guid.NewGuid();
    public Guid? OwnerId { get; set; }
    public int AreaId { get; set; }
    public string AreaLabel { get; set; } = "";
    public string CareType { get; set; } = "";
    public double RadiusKm { get; set; }
    public string Status { get; set; } = "active";
    public int Version { get; set; } = 1;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
    public List<CaseFacility> Facilities { get; } = [];
    public List<CaseActivity> Activities { get; } = [];
}

public sealed class Facility
{
    public Guid Id { get; init; }
    public string Name { get; init; } = "";
    public string Suburb { get; init; } = "";
    public string Postcode { get; init; } = "";
    public string State { get; init; } = "";
    public string CareType { get; init; } = "";
    public double Latitude { get; init; }
    public double Longitude { get; init; }
}

public sealed class CaseFacility
{
    public Guid CaseId { get; init; }
    public Guid FacilityId { get; init; }
    public Facility Facility { get; init; } = null!;
    public string ContactStatus { get; set; } = "to_contact";
    public string? LatestNote { get; set; }
    public double DistanceKmAtSelection { get; init; }
}

public sealed class CaseActivity
{
    public Guid Id { get; init; } = Guid.NewGuid();
    public Guid CaseId { get; init; }
    public DateTime OccurredAt { get; init; } = DateTime.UtcNow;
    public string Actor { get; init; } = "";
    public string Action { get; init; } = "";
    public string Detail { get; init; } = "";
}

public sealed class ListAccount
{
    public Guid Id { get; init; } = Guid.NewGuid();
    public string Email { get; init; } = "";
    public string EmailKey { get; init; } = "";
    public string PasswordHash { get; set; } = "";
    public bool EmailVerified { get; set; }
    public long SessionVersion { get; set; }
}

public sealed class SavedFacility
{
    public Guid Id { get; init; } = Guid.NewGuid();
    public Guid OwnerId { get; init; }
    public ListAccount Owner { get; init; } = null!;
    public string FacilityKey { get; init; } = "";
    public string Name { get; init; } = "";
    public string Address { get; init; } = "";
    public string CareType { get; init; } = "";
    public string ContactStatus { get; set; } = "to_contact";
    public string? LatestNote { get; set; }
    public DateOnly? FollowUpOn { get; set; }
    public int Version { get; set; } = 1;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;
    public List<SavedContact> Contacts { get; } = [];
}

public sealed class SavedContact
{
    public Guid Id { get; init; } = Guid.NewGuid();
    public Guid SavedFacilityId { get; init; }
    public string Status { get; init; } = "";
    public string? Note { get; init; }
    public DateOnly? FollowUpOn { get; init; }
    public DateTime OccurredAt { get; init; } = DateTime.UtcNow;
}
