import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/theme/app_colors.dart';
import '../../../shared/widgets/widgets.dart';
import '../../auth/presentation/widgets/auth_gate.dart';
import '../data/request_repository.dart';
import '../domain/request_models.dart';
import 'requests_providers.dart';

/// `/requests`: my Requests with Live / Closed / Expired chips.
class RequestsScreen extends ConsumerStatefulWidget {
  const RequestsScreen({super.key});

  @override
  ConsumerState<RequestsScreen> createState() => _RequestsScreenState();
}

class _RequestsScreenState extends ConsumerState<RequestsScreen> {
  RequestState? _filter;

  Future<void> _solve(ConsumerRequest r) async {
    final ok = await showConfirmDialog(
      context,
      title: 'Mark as solved?',
      message: 'Your Request closes and businesses stop seeing it. You can repost it later.',
      confirmLabel: 'Mark as solved',
    );
    if (!ok || !mounted) return;
    try {
      await ref.read(requestRepositoryProvider).close(r.id);
      await ref.read(myRequestsProvider.notifier).refresh();
      if (mounted) AppToast.show(context, 'Marked as solved.');
    } catch (e) {
      if (mounted) AppToast.error(context, e);
    }
  }

  @override
  Widget build(BuildContext context) {
    final n = ref.read(myRequestsProvider.notifier);
    final now = DateTime.now();
    final state = ref
        .watch(myRequestsProvider)
        .whenData(
          (s) => s.copyWith(
            items: _filter == null
                ? s.items
                : [
                    for (final r in s.items)
                      if (r.stateAt(now) == _filter) r,
                  ],
          ),
        );
    return AuthGate(
      message: 'Sign in to post and manage your Requests.',
      child: Scaffold(
        appBar: AppBar(
          title: const Text('My Requests'),
          actions: [
            IconButton(
              tooltip: 'New Request',
              onPressed: () => context.push('/requests/new'),
              icon: const Icon(Icons.add_rounded),
            ),
          ],
        ),
        floatingActionButton: FloatingActionButton.extended(
          onPressed: () => context.push('/requests/new'),
          icon: const Icon(Icons.edit_note_rounded),
          label: const Text('Post a Request'),
        ),
        body: SafeArea(
          child: Column(
            children: [
              SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
                child: Row(
                  children: [
                    Padding(
                      padding: const EdgeInsets.only(right: 8),
                      child: ChoiceChip(
                        label: const Text('All'),
                        selected: _filter == null,
                        onSelected: (_) => setState(() => _filter = null),
                      ),
                    ),
                    for (final s in RequestState.values)
                      Padding(
                        padding: const EdgeInsets.only(right: 8),
                        child: ChoiceChip(
                          label: Text(s.label),
                          selected: _filter == s,
                          onSelected: (_) => setState(() => _filter = s),
                        ),
                      ),
                  ],
                ),
              ),
              Expanded(
                child: PagedListView<ConsumerRequest>(
                  value: state,
                  onRefresh: n.refresh,
                  onLoadMore: n.loadMore,
                  padding: const EdgeInsets.fromLTRB(16, 12, 16, 96),
                  emptyTitle: _filter == null
                      ? 'No Requests yet'
                      : 'No ${_filter!.label.toLowerCase()} Requests',
                  emptyMessage: 'Tell businesses what you need and they can reply in chat.',
                  emptyIcon: Icons.campaign_outlined,
                  emptyActionLabel: 'Post a Request',
                  onEmptyAction: () => context.push('/requests/new'),
                  itemBuilder: (context, r, i) => RequestCard(
                    request: r,
                    now: now,
                    onEdit: () => context.push('/requests/${r.id}/edit'),
                    onSolve: () => _solve(r),
                    onRepost: () => context.push('/requests/new?from=${r.id}'),
                    onResponses: () => context.push('/chat'),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class RequestCard extends ConsumerWidget {
  const RequestCard({
    super.key,
    required this.request,
    required this.onEdit,
    required this.onSolve,
    required this.onRepost,
    required this.onResponses,
    this.now,
  });

  final ConsumerRequest request;
  final DateTime? now;
  final VoidCallback onEdit;
  final VoidCallback onSolve;
  final VoidCallback onRepost;
  final VoidCallback onResponses;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = Theme.of(context).textTheme;
    final r = request;
    final at = now ?? DateTime.now();
    final state = r.stateAt(at);
    final names = ref.watch(categoryNamesProvider);
    final cats = [for (final id in r.categoryIds) ?names[id]];
    return AppCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Text(r.title, style: t.titleSmall?.copyWith(fontWeight: FontWeight.w600)),
              ),
              const SizedBox(width: 8),
              AppBadge(
                state.label,
                tone: switch (state) {
                  RequestState.live => BadgeTone.success,
                  RequestState.closed => BadgeTone.neutral,
                  RequestState.expired => BadgeTone.warning,
                },
                dot: state == RequestState.live,
              ),
            ],
          ),
          if (cats.isNotEmpty) ...[
            const SizedBox(height: 4),
            Text(cats.join(', '), style: t.bodySmall?.copyWith(color: AppColors.muted)),
          ],
          const SizedBox(height: 6),
          Wrap(
            spacing: 6,
            runSpacing: 4,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              AppBadge(r.effectiveScope.badge, tone: BadgeTone.navy),
              if (r.editedAt != null) const AppBadge('Edited'),
              if ((r.budget ?? '').isNotEmpty) Text('Budget ${r.budget}', style: t.bodySmall),
            ],
          ),
          const SizedBox(height: 6),
          _LocationLine(request: r),
          const SizedBox(height: 6),
          Text(
            r.summaryLine(now: at),
            style: t.bodySmall?.copyWith(color: AppColors.muted),
          ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 4,
            children: [
              if (r.responseCount > 0 || state == RequestState.live)
                TextButton(
                  onPressed: onResponses,
                  style: TextButton.styleFrom(minimumSize: const Size(48, 48)),
                  child: const Text('View responses'),
                ),
              if (state == RequestState.live) ...[
                TextButton(
                  onPressed: onEdit,
                  style: TextButton.styleFrom(minimumSize: const Size(48, 48)),
                  child: const Text('Edit'),
                ),
                TextButton(
                  onPressed: onSolve,
                  style: TextButton.styleFrom(minimumSize: const Size(48, 48)),
                  child: const Text('Mark as solved'),
                ),
              ] else
                TextButton(
                  onPressed: onRepost,
                  style: TextButton.styleFrom(minimumSize: const Size(48, 48)),
                  child: const Text('Repost'),
                ),
            ],
          ),
        ],
      ),
    );
  }
}

class _LocationLine extends ConsumerWidget {
  const _LocationLine({required this.request});
  final ConsumerRequest request;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final r = request;
    final style = Theme.of(context).textTheme.bodySmall;
    final String text;
    switch (r.effectiveScope) {
      case RequestScope.local:
        final names = [for (final id in r.cityIds) ref.watch(cityNameProvider(id)).value ?? '']
            .where((e) => e.isNotEmpty);
        text = names.isEmpty ? 'Nearby' : names.join(', ');
      case RequestScope.national:
        final countries = ref.watch(countriesProvider).value;
        text =
            countries?.where((c) => c.code == r.countryCode).firstOrNull?.name ??
            r.countryCode ??
            'Whole country';
      case RequestScope.international:
        text = 'Worldwide';
    }
    return Row(
      children: [
        const Icon(Icons.place_outlined, size: 16, color: AppColors.muted),
        const SizedBox(width: 4),
        Expanded(child: Text(text, style: style)),
      ],
    );
  }
}
