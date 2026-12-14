using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Carelinked.Cases.Migrations.Online
{
    /// <inheritdoc />
    public partial class SavedFacilityFollowUp : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateOnly>(
                name: "FollowUpOn",
                table: "SavedFacilities",
                type: "date",
                nullable: true);

            migrationBuilder.AddColumn<DateOnly>(
                name: "FollowUpOn",
                table: "SavedContacts",
                type: "date",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "FollowUpOn",
                table: "SavedFacilities");

            migrationBuilder.DropColumn(
                name: "FollowUpOn",
                table: "SavedContacts");
        }
    }
}
