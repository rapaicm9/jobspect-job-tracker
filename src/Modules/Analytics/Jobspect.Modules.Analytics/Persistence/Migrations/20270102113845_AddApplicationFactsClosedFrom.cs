using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Jobspect.Modules.Analytics.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class AddApplicationFactsClosedFrom : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "closed_from",
                schema: "analytics",
                table: "application_facts",
                type: "character varying(16)",
                maxLength: 16,
                nullable: true);

            migrationBuilder.AddColumn<DateTimeOffset>(
                name: "closed_from_recorded_at",
                schema: "analytics",
                table: "application_facts",
                type: "timestamp with time zone",
                nullable: true);

            // The closures behind these rows are pruned, so the furthest stage each
            // application reached is the nearest thing left to where it stopped.
            // Without a timestamp, so that a closure still owed overwrites the guess.
            migrationBuilder.Sql(
                """
                UPDATE analytics.application_facts
                SET closed_from = CASE
                    WHEN reached_offer_at IS NOT NULL THEN 'Offer'
                    WHEN reached_interview_at IS NOT NULL THEN 'Interview'
                    WHEN reached_screening_at IS NOT NULL THEN 'Screening'
                    ELSE 'Applied'
                END
                WHERE outcome IS NOT NULL;
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "closed_from",
                schema: "analytics",
                table: "application_facts");

            migrationBuilder.DropColumn(
                name: "closed_from_recorded_at",
                schema: "analytics",
                table: "application_facts");
        }
    }
}
