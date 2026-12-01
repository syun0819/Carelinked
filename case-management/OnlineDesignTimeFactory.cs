using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace Carelinked.Cases;

public sealed class OnlineDesignTimeFactory : IDesignTimeDbContextFactory<OnlineCaseDatabase>
{
    public OnlineCaseDatabase CreateDbContext(string[] args)
    {
        // EF tooling builds the model for migrations without opening a connection.
        var options = new DbContextOptionsBuilder<OnlineCaseDatabase>()
            .UseNpgsql("Host=localhost;Database=carelinked_design")
            .Options;
        return new OnlineCaseDatabase(options);
    }
}
