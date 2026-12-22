import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/routing/routes.dart';
import '../../../core/theme/app_colors.dart';
import '../../../shared/widgets/widgets.dart';
import '../../following/presentation/following_list.dart';
import '../domain/saved_models.dart';
import 'saved_providers.dart';

enum SavedTab { saved, following }

/// Saved tab root: segmented control Saved | Following.
class SavedScreen extends ConsumerStatefulWidget {
  const SavedScreen({super.key, this.initialTab = SavedTab.saved});
  final SavedTab initialTab;

  @override
  ConsumerState<SavedScreen> createState() => _SavedScreenState();
}

class _SavedScreenState extends ConsumerState<SavedScreen> {
  late SavedTab _tab = widget.initialTab;

  Future<void> _clearAll() async {
    final ok = await showConfirmDialog(
      context,
      title: 'Clear your saved list?',
      message: 'Everything you saved will be removed. This cannot be undone.',
      confirmLabel: 'Clear all',
      destructive: true,
    );
    if (!ok || !mounted) return;
    try {
      await ref.read(savedProvider.notifier).clearAll();
    } catch (e) {
      if (mounted) AppToast.error(context, e);
    }
  }

  @override
  Widget build(BuildContext context) {
    final hasSaved = (ref.watch(savedProvider).value ?? const []).isNotEmpty;
    return Scaffold(
      body: SafeArea(
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 8, 8, 0),
              child: Row(
                children: [
                  Expanded(
                    child: Text(
                      'Saved',
                      style: Theme.of(context).textTheme.titleLarge
                          ?.copyWith(fontWeight: FontWeight.w700, color: AppColors.navy900),
                    ),
                  ),
                  if (_tab == SavedTab.saved && hasSaved)
                    TextButton(onPressed: _clearAll, child: const Text('Clear all')),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 8),
              child: SizedBox(
                width: double.infinity,
                child: SegmentedButton<SavedTab>(
                  showSelectedIcon: false,
                  segments: const [
                    ButtonSegment(value: SavedTab.saved, label: Text('Saved')),
                    ButtonSegment(value: SavedTab.following, label: Text('Following')),
                  ],
                  selected: {_tab},
                  onSelectionChanged: (s) => setState(() => _tab = s.first),
                ),
              ),
            ),
            Expanded(child: _tab == SavedTab.saved ? const SavedList() : const FollowingList()),
          ],
        ),
      ),
    );
  }
}

class SavedList extends ConsumerWidget {
  const SavedList({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final n = ref.read(savedProvider.notifier);
    return RefreshIndicator(
      onRefresh: n.refresh,
      child: AsyncValueView<List<SavedItem>>(
        value: ref.watch(savedProvider),
        onRetry: () => ref.invalidate(savedProvider),
        isEmpty: (l) => l.isEmpty,
        emptyTitle: 'Nothing saved yet',
        emptyMessage: 'Tap Save on a business or offer to keep it here.',
        emptyIcon: Icons.bookmark_border_rounded,
        emptyActionLabel: 'Find businesses',
        onEmptyAction: () => context.go(Routes.search),
        data: (items) => ListView.separated(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.all(16),
          itemCount: items.length,
          separatorBuilder: (_, _) => const SizedBox(height: 12),
          itemBuilder: (context, i) => SavedCard(
            item: items[i],
            onRemove: () async {
              try {
                await n.remove(items[i]);
              } catch (e) {
                if (context.mounted) AppToast.error(context, e);
              }
            },
          ),
        ),
      ),
    );
  }
}

class SavedCard extends StatelessWidget {
  const SavedCard({super.key, required this.item, required this.onRemove});
  final SavedItem item;
  final VoidCallback onRemove;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final route = item.route;
    return AppCard(
      padding: const EdgeInsets.all(12),
      onTap: () {
        if (route == null) {
          AppToast.show(context, 'This is no longer available. You can remove it from your list.');
        } else {
          context.push(route);
        }
      },
      child: Row(
        children: [
          NetworkImageBox(
            url: item.imageUrl,
            width: 64,
            height: 64,
            fallbackIcon: item.isBusiness ? Icons.storefront_outlined : Icons.local_offer_outlined,
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  item.title,
                  style: t.titleSmall?.copyWith(fontWeight: FontWeight.w600),
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                ),
                if (item.subtitle.isNotEmpty)
                  Text(
                    item.subtitle,
                    style: t.bodySmall?.copyWith(color: AppColors.muted),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                const SizedBox(height: 4),
                Wrap(
                  spacing: 6,
                  children: [
                    AppBadge(item.isBusiness ? 'Business' : 'Offer', tone: BadgeTone.navy),
                    if (item.unavailable) const AppBadge('Unavailable', tone: BadgeTone.warning),
                  ],
                ),
              ],
            ),
          ),
          IconButton(
            tooltip: 'Remove ${item.title} from saved',
            onPressed: onRemove,
            icon: const Icon(Icons.bookmark_remove_outlined),
            constraints: const BoxConstraints(minWidth: 48, minHeight: 48),
          ),
        ],
      ),
    );
  }
}
