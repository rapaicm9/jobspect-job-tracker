using System.Text;
using Jobspect.Infrastructure.Persistence;
using Jobspect.Modules.Applications.Domain;
using Jobspect.Modules.Applications.Persistence;
using Jobspect.Modules.Billing.Contracts;
using Jobspect.SharedKernel;
using Jobspect.SharedKernel.Paging;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace Jobspect.Modules.Applications.Features.ListApplications;

/// <summary>
/// Lists the caller's own applications. The owner from the token is always the
/// filter, so a user only ever sees their own.
/// <para>
/// Ordering is one of the aggregate's own date columns - applied date newest first
/// unless asked otherwise - or the next thing with a date on it, or one custom-field
/// answer, which replaces both. Whichever it is the id breaks ties: a UUIDv7, so
/// time-ordered, and without it a page edge could repeat or skip an application
/// among rows sharing a value. Narrowing by campaign, by stage, by how far an
/// application got, by words in the role or company and by a custom-field answer all
/// compose with every ordering.
/// </para>
/// <para>
/// The custom-field parameters are Pro, and the check sits here rather than on the
/// route because both tiers read their applications - it is those parameters that
/// are out of reach, not the call. Narrowing to a campaign or a stage is not gated:
/// a Free account has one campaign, and a downgraded account still has to be able
/// to look inside what it holds. Nor is showing an answer with its row, because
/// reading back what was recorded never is.
/// </para>
/// </summary>
internal sealed class ListApplicationsHandler(
    ApplicationsDbContext dbContext,
    CustomFieldFilterResolver filterResolver,
    CustomFieldSortResolver sortResolver,
    NextDates nextDates,
    OwnershipGuard ownership,
    IEntitlementQuery entitlements,
    TimeProvider timeProvider)
{
    private static readonly Stage[] OutcomeStages =
        [.. Enum.GetValues<Stage>().Where(stage => stage.IsTerminal())];

    public async Task<Result<PagedResponse<ApplicationSummaryResponse>>> HandleAsync(
        UserId ownerId,
        ApplicationNarrowing narrowing,
        CustomFieldFilter? filter,
        CustomFieldSort? sort,
        BuiltInSort builtInSort,
        IReadOnlyCollection<Guid> shownFields,
        PageRequest page,
        CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(narrowing);
        ArgumentNullException.ThrowIfNull(builtInSort);
        ArgumentNullException.ThrowIfNull(shownFields);
        ArgumentNullException.ThrowIfNull(page);

        if ((filter is not null || sort is not null)
            && !await entitlements.HasEntitlementAsync(ownerId, Entitlement.CustomFields, cancellationToken))
        {
            return CustomFieldErrors.QueryNotEntitled;
        }

        // A campaign that is not the caller's own is refused rather than answered
        // with an empty page - an empty page already means "nothing matched", and a
        // client cannot tell a mistyped id from a campaign it has emptied.
        if (narrowing.CampaignId is { } id && !await ownership.OwnsCampaignAsync(ownerId, id, cancellationToken))
        {
            return ApplicationErrors.UnknownCampaign(id);
        }

        string? probe = null;
        if (filter is not null)
        {
            var resolved = await filterResolver.ResolveAsync(ownerId, filter, cancellationToken);
            if (resolved.IsFailure)
            {
                return resolved.Error;
            }

            probe = resolved.Value;
        }

        if (sort is null)
        {
            return builtInSort.Key is BuiltInSortKey.NextDate
                ? await ByNextDateAsync(
                    ownerId, narrowing, probe, builtInSort, shownFields, page, cancellationToken)
                : await ByColumnAsync(
                    ownerId, narrowing, probe, builtInSort, shownFields, page, cancellationToken);
        }

        var plan = await sortResolver.ResolveAsync(ownerId, sort, cancellationToken);
        return plan.IsFailure
            ? plan.Error
            : await ByAnswerAsync(
                ownerId, narrowing, probe, plan.Value, sort.Tag, shownFields, page, cancellationToken);
    }

    /// <summary>
    /// Ordered by one of the list's own columns, which LINQ expresses and - for the
    /// ascending cases - an index serves.
    /// <para>
    /// A deadline is optional, and rows without one sort last whichever way the
    /// dates run, so its resume condition has three cases rather than two: past this
    /// date, level with it and past this id, or anywhere in the undated tail. Get
    /// that wrong and a page boundary quietly repeats or drops the rows around it.
    /// </para>
    /// </summary>
    private async Task<Result<PagedResponse<ApplicationSummaryResponse>>> ByColumnAsync(
        UserId ownerId,
        ApplicationNarrowing narrowing,
        string? probe,
        BuiltInSort sort,
        IReadOnlyCollection<Guid> shownFields,
        PageRequest page,
        CancellationToken cancellationToken)
    {
        var query = Narrow(ownerId, narrowing, probe);

        if (page.Position is { } position)
        {
            if (SortKeys.Position(position.SortKey, sort.Tag) is not { } payload)
            {
                return ApplicationErrors.SortCursorMismatch;
            }

            var resumed = sort.Key is BuiltInSortKey.AppliedDate
                ? ResumeByAppliedDate(query, payload, position.Id, sort.Descending)
                : ResumeByDeadline(query, payload, position.Id, sort.Descending);

            if (resumed is null)
            {
                return ApplicationErrors.SortCursorMismatch;
            }

            query = resumed;
        }

        var ordered = Order(query, sort);
        var rows = await ordered.Take(page.Limit + 1).ToListAsync(cancellationToken);

        return await PageAsync(
            ownerId, rows, page.Limit, shownFields, sort.KeyFor, timeProvider.GetUtcNow(), cancellationToken);
    }

    /// <summary>
    /// Ordered by what is due next, which no column holds: see <see cref="NextDates"/>
    /// for what counts. The rows with nothing ahead of them follow whichever way the
    /// dates run, the open ones first: something may still come of those, and nothing
    /// will of the closed. Rows level with each other are newest applied first, in the
    /// dates and in both halves of the tail.
    /// <para>
    /// Every page is read as things stood when the first one was. The order depends on
    /// the clock, and one that moved between pages would drop a row from the dated part
    /// into a tail the walk has not reached, or out of a page it has already left.
    /// </para>
    /// </summary>
    private async Task<Result<PagedResponse<ApplicationSummaryResponse>>> ByNextDateAsync(
        UserId ownerId,
        ApplicationNarrowing narrowing,
        string? probe,
        BuiltInSort sort,
        IReadOnlyCollection<Guid> shownFields,
        PageRequest page,
        CancellationToken cancellationToken)
    {
        var asOf = timeProvider.GetUtcNow();
        (DateTimeOffset? NextAt, bool Closed, DateOnly AppliedDate)? resume = null;

        if (page.Position is { } position)
        {
            if (SortKeys.Position(position.SortKey, sort.Tag) is not { } payload
                || SortKeys.ToNextDate(payload) is not { } key)
            {
                return ApplicationErrors.SortCursorMismatch;
            }

            asOf = key.AsOf;
            resume = (key.NextAt, key.Closed, key.AppliedDate);
        }

        var query =
            from application in Narrow(ownerId, narrowing, probe)
            join next in await nextDates.ForAsync(ownerId, asOf, cancellationToken)
                on application.Id equals next.Id
            select new
            {
                Application = application,
                next.NextAt,
                Closed = OutcomeStages.Contains(application.Stage),
            };

        if (resume is { } last && page.Position is { Id: var lastId })
        {
            var appliedDate = last.AppliedDate;

            if (last.NextAt is not { } at)
            {
                var closed = last.Closed;

                // Past the open half, or further along whichever half this stopped in.
                query = query.Where(row => row.NextAt == null
                    && ((!closed && row.Closed)
                        || (row.Closed == closed
                            && (row.Application.AppliedDate < appliedDate
                                || (row.Application.AppliedDate == appliedDate && row.Application.Id < lastId)))));
            }
            else
            {
                query = sort.Descending
                    ? query.Where(row => row.NextAt == null
                        || row.NextAt < at
                        || (row.NextAt == at
                            && (row.Application.AppliedDate < appliedDate
                                || (row.Application.AppliedDate == appliedDate && row.Application.Id < lastId))))
                    : query.Where(row => row.NextAt == null
                        || row.NextAt > at
                        || (row.NextAt == at
                            && (row.Application.AppliedDate < appliedDate
                                || (row.Application.AppliedDate == appliedDate && row.Application.Id < lastId))));
            }
        }

        var undatedLast = query.OrderBy(row => row.NextAt == null);
        var ordered = sort.Descending
            ? undatedLast.ThenByDescending(row => row.NextAt)
            : undatedLast.ThenBy(row => row.NextAt);

        // Only ever a question in the tail, since a closed application has no next date.
        var rows = await ordered
            .ThenBy(row => row.Closed)
            .ThenByDescending(row => row.Application.AppliedDate)
            .ThenByDescending(row => row.Application.Id)
            .Take(page.Limit + 1)
            .ToListAsync(cancellationToken);

        var nextAt = rows.ToDictionary(row => row.Application.Id, row => row.NextAt);

        return await PageAsync(
            ownerId,
            [.. rows.Select(row => row.Application)],
            page.Limit,
            shownFields,
            a => SortKeys.Tagged(
                sort.Tag, SortKeys.ForNextDate(asOf, nextAt[a.Id], a.Stage.IsTerminal(), a.AppliedDate)),
            asOf,
            cancellationToken);
    }

    private static IQueryable<Application>? ResumeByAppliedDate(
        IQueryable<Application> query, string payload, Guid lastId, bool descending)
    {
        if (SortKeys.ToDate(payload) is not { } appliedDate)
        {
            return null;
        }

        return descending
            ? query.Where(a =>
                a.AppliedDate < appliedDate || (a.AppliedDate == appliedDate && a.Id < lastId))
            : query.Where(a =>
                a.AppliedDate > appliedDate || (a.AppliedDate == appliedDate && a.Id > lastId));
    }

    /// <summary>
    /// The three-case resume. The first arm cannot let an undated row through even
    /// though it names no null: a comparison against null is null in SQL, never
    /// true, so the undated tail is reached only by the arm that asks for it.
    /// </summary>
    private static IQueryable<Application>? ResumeByDeadline(
        IQueryable<Application> query, string payload, Guid lastId, bool descending)
    {
        if (SortKeys.ToOptionalDate(payload) is not { } resume)
        {
            return null;
        }

        if (!resume.Dated)
        {
            // Already inside the tail, which is walked by id in the sort's own
            // direction - so the dated rows are behind us and stay there.
            return descending
                ? query.Where(a => a.ApplicationDeadline == null && a.Id < lastId)
                : query.Where(a => a.ApplicationDeadline == null && a.Id > lastId);
        }

        var deadline = resume.Date;

        return descending
            ? query.Where(a =>
                a.ApplicationDeadline < deadline
                || (a.ApplicationDeadline == deadline && a.Id < lastId)
                || a.ApplicationDeadline == null)
            : query.Where(a =>
                a.ApplicationDeadline > deadline
                || (a.ApplicationDeadline == deadline && a.Id > lastId)
                || a.ApplicationDeadline == null);
    }

    /// <summary>
    /// Undated rows last in both directions. Ascending gets that from PostgreSQL,
    /// which sorts nulls last for <c>ASC</c>; descending needs the
    /// <c>IS NULL</c> key in front, because <c>DESC</c> alone puts them first.
    /// </summary>
    private static IQueryable<Application> Order(IQueryable<Application> query, BuiltInSort sort) =>
        (sort.Key, sort.Descending) switch
        {
            (BuiltInSortKey.AppliedDate, true) =>
                query.OrderByDescending(a => a.AppliedDate).ThenByDescending(a => a.Id),
            (BuiltInSortKey.AppliedDate, false) =>
                query.OrderBy(a => a.AppliedDate).ThenBy(a => a.Id),
            (_, true) => query
                .OrderBy(a => a.ApplicationDeadline == null)
                .ThenByDescending(a => a.ApplicationDeadline)
                .ThenByDescending(a => a.Id),
            _ => query.OrderBy(a => a.ApplicationDeadline).ThenBy(a => a.Id),
        };

    private IQueryable<Application> Narrow(UserId ownerId, ApplicationNarrowing narrowing, string? probe)
    {
        var (ids, terms, campaignId, stages, pipelineStages) = narrowing;

        var query = dbContext.Applications
            .AsNoTracking()
            .Where(a => a.OwnerId == ownerId);

        // Beside the ownership check rather than instead of it, so an id belonging
        // to somebody else is simply not in the page.
        if (ids.Count > 0)
        {
            query = query.Where(a => ids.Contains(a.Id));
        }

        // One predicate a word, so that each may be in either place. No index serves
        // it: a substring has no place in a B-tree, and what is scanned is one owner's
        // own applications.
        foreach (var term in terms)
        {
            query = query.Where(a =>
                a.Role.ToLower().Contains(term)
                || dbContext.Companies.Any(c =>
                    c.OwnerId == ownerId && c.Id == a.CompanyId && c.Name.ToLower().Contains(term)));
        }

        if (campaignId is { } id)
        {
            query = query.Where(a => a.CampaignId == id);
        }

        if (stages.Count > 0)
        {
            query = query.Where(a => stages.Contains(a.Stage));
        }

        if (pipelineStages.Count > 0)
        {
            // An open application is where it is. A closed one is where it was closed
            // from, which the timeline knows: the last move that closed it, since it
            // may have been reopened and closed again. A corrected outcome is a move
            // between two outcomes and says nothing about the pipeline.
            query = query.Where(a =>
                pipelineStages.Contains(a.Stage)
                || (OutcomeStages.Contains(a.Stage)
                    && dbContext.ActivityLog
                        .Where(e => e.ApplicationId == a.Id && e.TransitionKind == TransitionKind.Terminal)
                        .OrderByDescending(e => e.CreatedAt)
                        .ThenByDescending(e => e.Id)
                        .Take(1)
                        .Any(e => pipelineStages.Contains(e.FromStage!.Value))));
        }

        if (probe is not null)
        {
            // Containment, not a path comparison: `@>` is the one operator a
            // jsonb_path_ops GIN index serves, and the probe was built to be the
            // JSON this field's values actually are.
            query = query.Where(a => EF.Functions.JsonContains(a.CustomFieldValues, probe));
        }

        return query;
    }

    /// <summary>
    /// Ordered by one custom-field answer, which has to be SQL rather than LINQ:
    /// the ordering is <c>custom_field_values -&gt;&gt; $field</c>, and no
    /// expression tree produces that. Composing an <c>ORDER BY</c> outside a
    /// <c>FromSql</c> would be the only thing that decided row order, so the whole
    /// query - predicate, order, limit - is written here and nothing is layered on
    /// top of it.
    /// <para>
    /// Everything a client sent travels as a parameter, the field id included: it
    /// is the right-hand side of an operator, not a fragment of SQL. The only
    /// pieces built into the text are chosen from the plan - a direction keyword
    /// and what an answer is compared as.
    /// </para>
    /// <para>
    /// Unanswered applications sort last whichever way the answers run, so the
    /// resume condition has three cases rather than two: past this answer, level
    /// with it and past this id, or anywhere in the unanswered tail. Get that
    /// wrong and a page boundary quietly repeats or drops the rows around it.
    /// </para>
    /// </summary>
    private async Task<Result<PagedResponse<ApplicationSummaryResponse>>> ByAnswerAsync(
        UserId ownerId,
        ApplicationNarrowing narrowing,
        string? probe,
        CustomFieldSortPlan plan,
        string tag,
        IReadOnlyCollection<Guid> shownFields,
        PageRequest page,
        CancellationToken cancellationToken)
    {
        var (ids, terms, campaignId, stages, pipelineStages) = narrowing;
        var order = plan.OrderExpression("@fieldId", "@options");
        var direction = plan.Descending ? "DESC" : "ASC";
        var past = plan.Descending ? "<" : ">";

        var parameters = new List<NpgsqlParameter>
        {
            new("owner", ownerId.Value),
            new("fieldId", plan.FieldId.ToString()),

            // One more than asked for, so the envelope can tell whether anything
            // follows without counting what follows.
            new("limit", page.Limit + 1),
        };

        if (plan.Options is { } options)
        {
            parameters.Add(new NpgsqlParameter("options", options));
        }

        var where = new StringBuilder("a.owner_id = @owner");

        // Every narrowing the LINQ path applies has to be applied here too: this
        // query is written whole, so a filter omitted from it is a filter the client
        // asked for and silently did not get.
        if (ids.Count > 0)
        {
            parameters.Add(new NpgsqlParameter("ids", ids.ToArray()));
            where.Append(" AND a.id = ANY(@ids)");
        }

        foreach (var (index, term) in terms.Index())
        {
            // strpos rather than LIKE, which would read a % or a _ in the term as a
            // wildcard. EF escapes them on the other path.
            parameters.Add(new NpgsqlParameter($"term{index}", term));
            where.Append(
                $" AND (strpos(lower(a.role), @term{index}) > 0"
                + $" OR EXISTS (SELECT 1 FROM {ApplicationsDbContext.Schema}.companies AS c"
                + " WHERE c.owner_id = @owner AND c.id = a.company_id"
                + $" AND strpos(lower(c.name), @term{index}) > 0))");
        }

        if (campaignId is { } id)
        {
            parameters.Add(new NpgsqlParameter("campaignId", id));
            where.Append(" AND a.campaign_id = @campaignId");
        }

        if (stages.Count > 0)
        {
            // The names, because the column stores the converted enum as text.
            parameters.Add(new NpgsqlParameter("stages", stages.Select(s => s.ToString()).ToArray()));
            where.Append(" AND a.stage = ANY(@stages)");
        }

        if (pipelineStages.Count > 0)
        {
            parameters.Add(new NpgsqlParameter(
                "pipelineStages", pipelineStages.Select(s => s.ToString()).ToArray()));
            parameters.Add(new NpgsqlParameter("outcomes", OutcomeStages.Select(s => s.ToString()).ToArray()));
            where.Append(
                " AND (a.stage = ANY(@pipelineStages) OR (a.stage = ANY(@outcomes) AND ("
                + $"SELECT e.from_stage FROM {ApplicationsDbContext.Schema}.activity_log AS e"
                + $" WHERE e.application_id = a.id AND e.transition_kind = '{nameof(TransitionKind.Terminal)}'"
                + " ORDER BY e.created_at DESC, e.id DESC LIMIT 1) = ANY(@pipelineStages)))");
        }

        if (probe is not null)
        {
            parameters.Add(new NpgsqlParameter("probe", probe));
            where.Append(" AND a.custom_field_values @> @probe::jsonb");
        }

        if (page.Position is { } position)
        {
            if (SortKeys.Position(position.SortKey, tag) is not { } payload
                || SortKeys.ToAnswer(payload) is not { } resume)
            {
                return ApplicationErrors.SortCursorMismatch;
            }

            parameters.Add(new NpgsqlParameter("lastId", position.Id));

            if (!resume.Answered)
            {
                where.Append($" AND {order} IS NULL AND a.id {past} @lastId");
            }
            else if (plan.ToParameter(resume.Answer) is { } last)
            {
                parameters.Add(new NpgsqlParameter("last", last));
                where.Append(
                    $" AND (({order} IS NOT NULL AND {order} {past} @last)"
                    + $" OR ({order} = @last AND a.id {past} @lastId)"
                    + $" OR {order} IS NULL)");
            }
            else
            {
                // The cursor decoded and is answer-shaped, but its answer is not
                // this field's kind - it came from a sort on a different field.
                // Refused rather than restarted: a client looping over page one
                // forever is worse than an error.
                return ApplicationErrors.SortCursorMismatch;
            }
        }

        var sql = $"""
            SELECT a.* FROM {ApplicationsDbContext.Schema}.applications AS a
            WHERE {where}
            ORDER BY {order} {direction} NULLS LAST, a.id {direction}
            LIMIT @limit
            """;

        var rows = await dbContext.Applications
            .FromSqlRaw(sql, [.. parameters])
            .AsNoTracking()
            .ToListAsync(cancellationToken);

        return await PageAsync(
            ownerId,
            rows,
            page.Limit,
            shownFields,
            a => SortKeys.Tagged(tag, SortKeys.ForAnswer(plan.Render(a.CustomFieldValues))),
            timeProvider.GetUtcNow(),
            cancellationToken);
    }

    /// <summary>
    /// One page from rows a path has already read, with what a row shows and does not
    /// hold itself: its company's name, how far a closed one got, and its interviews
    /// either side of now.
    /// <para>
    /// Rows map after materialization on every path: the stored stage and work mode
    /// are converted enums, so the string projection can't happen in SQL, and the rest
    /// arrives from queries of its own rather than from joins. A join is not available
    /// to the path sorted by an answer - it writes its own <c>ORDER BY</c>, and
    /// composing anything over a <c>FromSql</c> wraps it in a subquery that discards
    /// that ordering - so lookups keyed by the page's ids are what every path can
    /// share.
    /// </para>
    /// </summary>
    private async Task<PagedResponse<ApplicationSummaryResponse>> PageAsync(
        UserId ownerId,
        List<Application> rows,
        int limit,
        IReadOnlyCollection<Guid> shownFields,
        Func<Application, string> sortKey,
        DateTimeOffset asOf,
        CancellationToken cancellationToken)
    {
        var names = await CompanyNamesAsync(ownerId, rows, cancellationToken);
        var closedFrom = await ClosedFromAsync(ownerId, rows, cancellationToken);
        var interviews = await InterviewsAsync(ownerId, rows, asOf, cancellationToken);

        return PageBuilder.FromRows(
            rows,
            limit,
            a => a.ToSummary(
                Name(names, a.CompanyId),
                a.Stage.IsActive() ? a.Stage : closedFrom.GetValueOrDefault(a.Id),
                interviews.GetValueOrDefault(a.Id),
                shownFields),
            a => new Cursor(a.Id, sortKey(a)));
    }

    /// <summary>
    /// The names of the companies this page names, owner-scoped like every other
    /// read here - the application already belongs to the caller, and the query
    /// staying the ownership boundary is what keeps that true if this is ever
    /// called from somewhere else.
    /// </summary>
    private async Task<Dictionary<Guid, string>> CompanyNamesAsync(
        UserId ownerId, List<Application> rows, CancellationToken cancellationToken)
    {
        var ids = rows
            .Select(a => a.CompanyId)
            .OfType<Guid>()
            .Distinct()
            .ToArray();

        if (ids.Length == 0)
        {
            return [];
        }

        return await dbContext.Companies
            .AsNoTracking()
            .Where(c => c.OwnerId == ownerId && ids.Contains(c.Id))
            .ToDictionaryAsync(c => c.Id, c => c.Name, cancellationToken);
    }

    /// <summary>
    /// The stage each closed application on this page was closed from, by the last
    /// move that closed it. Read oldest first, so that a later close overwrites an
    /// earlier one.
    /// </summary>
    private async Task<Dictionary<Guid, Stage?>> ClosedFromAsync(
        UserId ownerId, List<Application> rows, CancellationToken cancellationToken)
    {
        var ids = rows.Where(a => a.Stage.IsTerminal()).Select(a => a.Id).ToArray();
        if (ids.Length == 0)
        {
            return [];
        }

        var closings = await dbContext.ActivityLog
            .AsNoTracking()
            .Where(e => e.OwnerId == ownerId
                && ids.Contains(e.ApplicationId)
                && e.TransitionKind == TransitionKind.Terminal)
            .OrderBy(e => e.CreatedAt)
            .ThenBy(e => e.Id)
            .Select(e => new { e.ApplicationId, e.FromStage })
            .ToListAsync(cancellationToken);

        var closedFrom = new Dictionary<Guid, Stage?>();
        foreach (var closing in closings)
        {
            closedFrom[closing.ApplicationId] = closing.FromStage;
        }

        return closedFrom;
    }

    /// <summary>
    /// For each open application on this page, the soonest pending round still ahead
    /// and the last one that has been with no result on record. What settles the last
    /// one is the rule <see cref="NextDates"/> orders by, which leaves it out of the
    /// order after a while and not off the row.
    /// </summary>
    private async Task<Dictionary<Guid, RowInterviews>> InterviewsAsync(
        UserId ownerId, List<Application> rows, DateTimeOffset asOf, CancellationToken cancellationToken)
    {
        var stages = rows.Where(a => a.Stage.IsActive()).ToDictionary(a => a.Id, a => a.Stage);
        if (stages.Count == 0)
        {
            return [];
        }

        var ids = stages.Keys.ToArray();
        var rounds = await dbContext.Interviews
            .AsNoTracking()
            .Where(i => i.OwnerId == ownerId
                && ids.Contains(i.ApplicationId)
                && i.Outcome != InterviewOutcome.Cancelled)
            .OrderBy(i => i.ScheduledAt)
            .ThenBy(i => i.Id)
            .Select(i => new { i.ApplicationId, i.ScheduledAt, i.Type, i.Outcome })
            .ToListAsync(cancellationToken);

        var next = rounds
            .Where(i => i.Outcome is InterviewOutcome.Pending && i.ScheduledAt >= asOf)
            .DistinctBy(i => i.ApplicationId)
            .ToDictionary(i => i.ApplicationId, i => new InterviewDateResponse(i.ScheduledAt, i.Type));

        var unrecorded = rounds
            .GroupBy(i => i.ApplicationId, (_, diary) => diary.Last())
            .Where(i => i.Outcome is InterviewOutcome.Pending && i.ScheduledAt < asOf)
            .ToList();

        var stageAt = await StagesAtAsync(
            ownerId,
            unrecorded.ToDictionary(i => i.ApplicationId, i => i.ScheduledAt),
            cancellationToken);

        var last = unrecorded
            .Where(i => stageAt.GetValueOrDefault(i.ApplicationId, stages[i.ApplicationId]) == stages[i.ApplicationId])
            .ToDictionary(i => i.ApplicationId, i => new InterviewDateResponse(i.ScheduledAt, i.Type));

        return next.Keys.Union(last.Keys).ToDictionary(
            id => id,
            id => new RowInterviews(next.GetValueOrDefault(id), last.GetValueOrDefault(id)));
    }

    /// <summary>
    /// The stage each application was in at an instant, for those that have moved
    /// since: where the first move after it started from. Compared rather than counted
    /// as a move, so that one taken back again leaves things as they were.
    /// </summary>
    private async Task<Dictionary<Guid, Stage>> StagesAtAsync(
        UserId ownerId, Dictionary<Guid, DateTimeOffset> instants, CancellationToken cancellationToken)
    {
        if (instants.Count == 0)
        {
            return [];
        }

        var ids = instants.Keys.ToArray();
        var moves = await dbContext.ActivityLog
            .AsNoTracking()
            .Where(e => e.OwnerId == ownerId
                && ids.Contains(e.ApplicationId)
                && e.Kind == ActivityKind.StageChanged)
            .OrderBy(e => e.CreatedAt)
            .ThenBy(e => e.Id)
            .Select(e => new { e.ApplicationId, e.CreatedAt, e.FromStage })
            .ToListAsync(cancellationToken);

        return moves
            .Where(move => move.CreatedAt > instants[move.ApplicationId])
            .DistinctBy(move => move.ApplicationId)
            .ToDictionary(move => move.ApplicationId, move => move.FromStage!.Value);
    }

    /// <summary>
    /// Null when the application names no company, and also when it names one this
    /// query did not return - a company deleted between the two reads is a name
    /// nobody can supply, not a reason to fail the page.
    /// </summary>
    private static string? Name(Dictionary<Guid, string> names, Guid? companyId) =>
        companyId is { } id && names.TryGetValue(id, out var name) ? name : null;
}
