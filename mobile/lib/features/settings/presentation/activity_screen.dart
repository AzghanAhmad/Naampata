import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/theme/app_colors.dart';
import '../../../shared/extensions/formatting.dart';
import '../../../shared/widgets/widgets.dart';
import '../domain/settings_models.dart';
import 'settings_providers.dart';

/// `/settings/activity`: read-only account history (50 per page).
class ActivityScreen extends ConsumerWidget {
  const ActivityScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(activityProvider);
    final n = ref.read(activityProvider.notifier);
    return Scaffold(
      appBar: AppBar(title: const Text('Account activity')),
      body: SafeArea(
        child: PagedListView<ActivityEntry>(
          value: state,
          onRefresh: n.refresh,
          onLoadMore: n.loadMore,
          emptyIcon: Icons.history_rounded,
          emptyTitle: 'Nothing here yet',
          emptyMessage:
              "Changes to your account will be listed here. It can't be edited or cleared.",
          itemBuilder: (context, e, _) => AppCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(e.title, style: const TextStyle(fontWeight: FontWeight.w600)),
                const SizedBox(height: 2),
                Text(
                  ['By ${e.by}', if (e.at != null) formatDateTime(e.at!)].join(' · '),
                  style: Theme.of(context).textTheme.bodySmall?.copyWith(color: AppColors.muted),
                ),
                if ((e.reason ?? '').isNotEmpty) ...[const SizedBox(height: 4), Text(e.reason!)],
                if ((e.note ?? '').isNotEmpty) ...[const SizedBox(height: 4), Text(e.note!)],
              ],
            ),
          ),
        ),
      ),
    );
  }
}
