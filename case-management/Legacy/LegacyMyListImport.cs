using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

namespace Carelinked.Cases;

internal static class LegacyMyListImport
{
    public static async Task RunAsync(string path, OnlineCaseDatabase destination)
    {
        var sourceConnectionString = new SqliteConnectionStringBuilder
        {
            DataSource = path,
            Mode = SqliteOpenMode.ReadOnly,
            Pooling = false
        }.ToString();
        await using var connection = new SqliteConnection(sourceConnectionString);
        await connection.OpenAsync();
        await using var source = new CaseDatabase(new DbContextOptionsBuilder<CaseDatabase>()
            .UseSqlite(connection).Options);
        await using var sourceTransaction = connection.BeginTransaction(deferred: true);
        await source.Database.UseTransactionAsync(sourceTransaction);

        var accounts = await source.Accounts.Select(account => new ListAccount
        {
            Id = account.Id, Email = account.Email, EmailKey = account.EmailKey, PasswordHash = account.PasswordHash
        }).ToListAsync();
        var facilities = await source.SavedFacilities.AsNoTracking().ToListAsync();
        var contacts = await source.SavedContacts.AsNoTracking().ToListAsync();

        await destination.Database.MigrateAsync();
        await using var destinationTransaction = await destination.Database.BeginTransactionAsync();
        await destination.Database.ExecuteSqlRawAsync(
            """LOCK TABLE "Accounts", "SavedFacilities", "SavedContacts" IN SHARE ROW EXCLUSIVE MODE""");
        if (await destination.Accounts.AnyAsync() || await destination.SavedFacilities.AnyAsync()
                || await destination.SavedContacts.AnyAsync())
            throw new InvalidOperationException("Import requires an empty PostgreSQL My List database.");

        destination.Accounts.AddRange(accounts);
        destination.SavedFacilities.AddRange(facilities);
        destination.SavedContacts.AddRange(contacts);
        await destination.SaveChangesAsync();
        await destinationTransaction.CommitAsync();

        Console.WriteLine($"Imported {accounts.Count} accounts, {facilities.Count} saved facilities, and {contacts.Count} contact records.");
    }
}
