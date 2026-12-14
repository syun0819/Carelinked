using Microsoft.AspNetCore.DataProtection.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace Carelinked.Cases;

internal sealed record CaseDeployment(bool Online);

public sealed class OnlineCaseDatabase(DbContextOptions<OnlineCaseDatabase> options)
    : CaseDatabase(options), IDataProtectionKeyContext
{
    public DbSet<DataProtectionKey> DataProtectionKeys { get; set; } = null!;

    protected override void OnModelCreating(ModelBuilder model)
    {
        model.Ignore<CareCase>();
        model.Ignore<CaseFacility>();
        model.Ignore<CaseActivity>();
        model.Ignore<Facility>();
        ConfigureMyList(model);
    }

    public static string ConnectionString(IConfiguration configuration)
    {
        var connection = configuration.GetConnectionString("Carelinked");
        if (!string.IsNullOrWhiteSpace(connection))
            return connection;

        if (!Uri.TryCreate(configuration["CaseManagement:PostgresUrl"], UriKind.Absolute, out var url)
            || url.Scheme is not ("postgres" or "postgresql")
            || string.IsNullOrWhiteSpace(url.Host) || url.AbsolutePath.Length < 2)
            throw new InvalidOperationException(
                "Configure ConnectionStrings:Carelinked or CaseManagement:PostgresUrl, or start the local API with Docker Compose.");

        var credentials = url.UserInfo.Split(':', 2);
        if (credentials.Length != 2 || credentials.Any(string.IsNullOrWhiteSpace))
            throw new InvalidOperationException("The PostgreSQL URL must contain a username and password.");

        return new NpgsqlConnectionStringBuilder
        {
            Host = url.Host,
            Port = url.Port > 0 ? url.Port : 5432,
            Database = Uri.UnescapeDataString(url.AbsolutePath[1..]),
            Username = Uri.UnescapeDataString(credentials[0]),
            Password = Uri.UnescapeDataString(credentials[1]),
            SslMode = SslMode.Require
        }.ConnectionString;
    }
}
