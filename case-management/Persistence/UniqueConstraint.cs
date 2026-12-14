using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace Carelinked.Cases;

internal static class UniqueConstraint
{
    public static bool IsViolation(DbUpdateException error, string name) => error.InnerException switch
    {
        SqliteException { SqliteExtendedErrorCode: 2067 } => true,
        PostgresException { SqlState: PostgresErrorCodes.UniqueViolation } postgres => postgres.ConstraintName == name,
        _ => false
    };
}
