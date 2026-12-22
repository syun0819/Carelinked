using Microsoft.EntityFrameworkCore.Migrations;

namespace Carelinked.Cases.Migrations.Online;

public partial class AccountSecurity : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.AddColumn<bool>("EmailVerified", "Accounts", type: "boolean", nullable: false, defaultValue: false);
        migrationBuilder.AddColumn<long>("SessionVersion", "Accounts", type: "bigint", nullable: false, defaultValue: 0L);
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.DropColumn("EmailVerified", "Accounts");
        migrationBuilder.DropColumn("SessionVersion", "Accounts");
    }
}
