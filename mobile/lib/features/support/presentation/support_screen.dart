import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/routing/routes.dart';
import '../../../core/theme/app_colors.dart';
import '../../../shared/extensions/formatting.dart';
import '../../../shared/widgets/widgets.dart';
import '../../auth/presentation/auth_controller.dart';
import '../domain/support_models.dart';
import 'contact_card.dart';
import 'support_providers.dart';

/// `/support`: signed-in users get "My tickets" and "Contact us"; guests get
/// the contact details, the new-message form and a sign-in hint.
class SupportScreen extends ConsumerWidget {
  const SupportScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final signedIn = ref.watch(isSignedInProvider);
    if (!signedIn) return const _GuestSupport();
    return DefaultTabController(
      length: 2,
      child: Scaffold(
        appBar: AppBar(
          title: const Text('Support'),
          bottom: const TabBar(
            tabs: [
              Tab(text: 'My tickets'),
              Tab(text: 'Contact us'),
            ],
          ),
        ),
        floatingActionButton: FloatingActionButton.extended(
          onPressed: () => context.push('/support/new'),
          icon: const Icon(Icons.edit_outlined),
          label: const Text('New ticket'),
        ),
        body: const SafeArea(child: TabBarView(children: [_TicketsTab(), _ContactTab()])),
      ),
    );
  }
}

class _GuestSupport extends StatelessWidget {
  const _GuestSupport();

  @override
  Widget build(BuildContext context) {
    final location = GoRouterState.of(context).uri.toString();
    return Scaffold(
      appBar: AppBar(title: const Text('Support')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            const ContactCard(),
            const SizedBox(height: 16),
            AppButton(
              label: 'Send us a message',
              icon: Icons.edit_outlined,
              onPressed: () => context.push('/support/new'),
            ),
            const SizedBox(height: 12),
            AppButton(
              label: 'Sign in to see your tickets',
              variant: AppButtonVariant.outline,
              onPressed: () => context.go(Routes.loginReturning(location)),
            ),
          ],
        ),
      ),
    );
  }
}

class _ContactTab extends StatelessWidget {
  const _ContactTab();

  @override
  Widget build(BuildContext context) => ListView(
    padding: const EdgeInsets.all(16),
    children: [
      const ContactCard(),
      const SizedBox(height: 12),
      Text(
        'Replies to your tickets also come by email.',
        style: Theme.of(context).textTheme.bodySmall?.copyWith(color: AppColors.muted),
      ),
    ],
  );
}

class _TicketsTab extends ConsumerWidget {
  const _TicketsTab();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(myTicketsProvider);
    final filter = ref.watch(ticketFilterProvider);
    final n = ref.read(myTicketsProvider.notifier);
    return Column(
      children: [
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
          child: Row(
            children: [
              for (final s in <TicketState?>[null, ...TicketState.values]) ...[
                ChoiceChip(
                  label: Text(s?.label ?? 'All'),
                  selected: filter == s,
                  onSelected: (_) => ref.read(ticketFilterProvider.notifier).set(s),
                ),
                const SizedBox(width: 8),
              ],
            ],
          ),
        ),
        Expanded(
          child: PagedListView<SupportTicket>(
            value: state,
            onRefresh: n.refresh,
            onLoadMore: n.loadMore,
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 96),
            emptyIcon: Icons.support_agent_rounded,
            emptyTitle: filter == null
                ? 'No tickets yet'
                : 'No ${filter.label.toLowerCase()} tickets',
            emptyMessage: filter == null
                ? 'Need help? Start a ticket and we will reply by email.'
                : 'Try another filter.',
            emptyActionLabel: filter == null ? 'New ticket' : null,
            onEmptyAction: filter == null ? () => context.push('/support/new') : null,
            itemBuilder: (context, t, _) => TicketTile(ticket: t),
          ),
        ),
      ],
    );
  }
}

class TicketTile extends StatelessWidget {
  const TicketTile({super.key, required this.ticket});
  final SupportTicket ticket;

  @override
  Widget build(BuildContext context) {
    final t = ticket;
    final tone = switch (t.state) {
      TicketState.open => BadgeTone.info,
      TicketState.answered => BadgeTone.success,
      TicketState.closed => BadgeTone.neutral,
    };
    final when = t.lastActivityAt ?? t.createdAt;
    return AppCard(
      onTap: () => context.push('/support/${t.id}'),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  'Ticket #${t.number}',
                  style: Theme.of(context).textTheme.labelLarge?.copyWith(color: AppColors.muted),
                ),
              ),
              AppBadge(t.state.label, tone: tone),
            ],
          ),
          const SizedBox(height: 4),
          Text(
            t.subject,
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            style: Theme.of(context).textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w600),
          ),
          const SizedBox(height: 4),
          Text(
            [t.topic, if (when != null) relativeTime(when)].where((e) => e.isNotEmpty).join(' · '),
            style: Theme.of(context).textTheme.bodySmall?.copyWith(color: AppColors.muted),
          ),
        ],
      ),
    );
  }
}
