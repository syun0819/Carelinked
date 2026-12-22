using Microsoft.EntityFrameworkCore;

namespace Carelinked.Cases;

internal static class LocalSchema
{
    public static async Task UpgradeAsync(CaseDatabase db)
    {
        if (await db.Database.EnsureCreatedAsync())
            return;

        await using var transaction = await db.Database.BeginTransactionAsync();
        var columns = await db.Database.SqlQueryRaw<string>("SELECT name AS Value FROM pragma_table_info('Cases')").ToListAsync();
        if (!columns.Contains("OwnerId"))
            await db.Database.ExecuteSqlRawAsync("""ALTER TABLE "Cases" ADD COLUMN "OwnerId" TEXT NULL""");

        await db.Database.ExecuteSqlRawAsync("""
            CREATE INDEX IF NOT EXISTS "IX_Cases_OwnerId" ON "Cases" ("OwnerId");
            CREATE TABLE IF NOT EXISTS "Accounts" (
                "Id" TEXT NOT NULL PRIMARY KEY, "Email" TEXT NOT NULL,
                "EmailKey" TEXT NOT NULL, "PasswordHash" TEXT NOT NULL
            );
            CREATE UNIQUE INDEX IF NOT EXISTS "IX_Accounts_EmailKey" ON "Accounts" ("EmailKey");
            CREATE TABLE IF NOT EXISTS "SavedFacilities" (
                "Id" TEXT NOT NULL PRIMARY KEY, "OwnerId" TEXT NOT NULL REFERENCES "Accounts" ("Id") ON DELETE CASCADE,
                "FacilityKey" TEXT NOT NULL, "Name" TEXT NOT NULL, "Address" TEXT NOT NULL, "CareType" TEXT NOT NULL,
                "ContactStatus" TEXT NOT NULL, "LatestNote" TEXT NULL, "Version" INTEGER NOT NULL, "UpdatedAt" TEXT NOT NULL
            );
            CREATE UNIQUE INDEX IF NOT EXISTS "IX_SavedFacilities_OwnerId_FacilityKey"
                ON "SavedFacilities" ("OwnerId", "FacilityKey");
            CREATE TABLE IF NOT EXISTS "SavedContacts" (
                "Id" TEXT NOT NULL PRIMARY KEY,
                "SavedFacilityId" TEXT NOT NULL REFERENCES "SavedFacilities" ("Id") ON DELETE CASCADE,
                "Status" TEXT NOT NULL, "Note" TEXT NULL, "OccurredAt" TEXT NOT NULL
            );
            CREATE INDEX IF NOT EXISTS "IX_SavedContacts_SavedFacilityId_OccurredAt"
                ON "SavedContacts" ("SavedFacilityId", "OccurredAt");
            """);
        var accountColumns = await db.Database.SqlQueryRaw<string>(
            "SELECT name AS Value FROM pragma_table_info('Accounts')").ToListAsync();
        if (!accountColumns.Contains("EmailVerified"))
            await db.Database.ExecuteSqlRawAsync("""ALTER TABLE "Accounts" ADD COLUMN "EmailVerified" INTEGER NOT NULL DEFAULT 0""");
        if (!accountColumns.Contains("SessionVersion"))
            await db.Database.ExecuteSqlRawAsync("""ALTER TABLE "Accounts" ADD COLUMN "SessionVersion" INTEGER NOT NULL DEFAULT 0""");

        var facilityColumns = await db.Database.SqlQueryRaw<string>(
            "SELECT name AS Value FROM pragma_table_info('SavedFacilities')").ToListAsync();
        if (!facilityColumns.Contains("FollowUpOn"))
            await db.Database.ExecuteSqlRawAsync("""ALTER TABLE "SavedFacilities" ADD COLUMN "FollowUpOn" TEXT NULL""");

        var contactColumns = await db.Database.SqlQueryRaw<string>(
            "SELECT name AS Value FROM pragma_table_info('SavedContacts')").ToListAsync();
        if (!contactColumns.Contains("FollowUpOn"))
            await db.Database.ExecuteSqlRawAsync("""ALTER TABLE "SavedContacts" ADD COLUMN "FollowUpOn" TEXT NULL""");

        await transaction.CommitAsync();
    }
}
