import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/routing/routes.dart';
import '../../../core/theme/app_colors.dart';
import '../../../shared/extensions/formatting.dart';
import '../../../shared/widgets/widgets.dart';
import '../../auth/presentation/widgets/auth_gate.dart';
import '../data/foreground_poller.dart';
import '../domain/chat_models.dart';
import 'chat_providers.dart';

/// `/chat`: my conversations, refreshed every 10 s while visible.
class ChatListScreen extends ConsumerStatefulWidget {
  const ChatListScreen({
    super.key,
    this.pollInterval = const Duration(seconds: 10),
  });
  final Duration pollInterval;

  @override
  ConsumerState<ChatListScreen> createState() => _ChatListScreenState();
}

class _ChatListScreenState extends ConsumerState<ChatListScreen> {
  late final ForegroundPoller _poller = ForegroundPoller(
    interval: widget.pollInterval,
    onTick: () => ref.read(chatThreadsProvider.notifier).poll(),
  )..start();

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _poller.setVisible(TickerMode.valuesOf(context).enabled);
  }

  @override
  void dispose() {
    _poller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final n = ref.read(chatThreadsProvider.notifier);
    return AuthGate(
      message: 'Sign in to message businesses.',
      child: Scaffold(
        appBar: AppBar(title: const Text('Messages')),
        body: SafeArea(
          child: PagedListView<ChatThread>(
            value: ref.watch(chatThreadsProvider),
            onRefresh: n.refresh,
            onLoadMore: n.loadMore,
            padding: const EdgeInsets.all(16),
            emptyTitle: 'No messages yet',
            emptyMessage: 'Open a business and tap Message to start a chat. Replies to your Requests arrive here too.',
            emptyIcon: Icons.chat_bubble_outline_rounded,
            emptyActionLabel: 'Find businesses',
            onEmptyAction: () => context.go(Routes.search),
            itemBuilder: (context, t, i) => ThreadTile(
              thread: t,
              onTap: () => context.push(
                '/chat/${t.id}',
                extra: {'businessName': t.businessName},
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class ThreadTile extends StatelessWidget {
  const ThreadTile({super.key, required this.thread, required this.onTap});
  final ChatThread thread;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    final th = thread;
    return AppCard(
      padding: const EdgeInsets.all(12),
      onTap: onTap,
      child: Row(
        children: [
          AppAvatar(name: th.businessName, size: 44),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  th.businessName,
                  style: t.titleSmall?.copyWith(
                    fontWeight: th.hasUnread
                        ? FontWeight.w700
                        : FontWeight.w600,
                  ),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
                Row(
                  children: [
                    if (th.lastIsPhoto) ...[
                      Icon(
                        Icons.photo_camera_outlined,
                        size: 14,
                        color: th.hasUnread ? AppColors.ink : AppColors.muted,
                      ),
                      const SizedBox(width: 4),
                    ],
                    Expanded(
                      child: Text(
                        (th.lastMessage ?? '').isEmpty
                            ? 'No messages yet'
                            : th.lastMessage!,
                        style: t.bodySmall?.copyWith(
                          color: th.hasUnread ? AppColors.ink : AppColors.muted,
                          fontWeight: th.hasUnread ? FontWeight.w600 : null,
                        ),
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(width: 8),
          Column(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              if (th.lastMessageAt != null)
                Text(
                  relativeTime(th.lastMessageAt!),
                  style: t.bodySmall?.copyWith(color: AppColors.muted),
                ),
              const SizedBox(height: 6),
              if (th.hasUnread)
                Semantics(
                  label: 'Unread messages',
                  child: Container(
                    key: const ValueKey('unread-dot'),
                    width: 10,
                    height: 10,
                    decoration: const BoxDecoration(
                      color: AppColors.brand500,
                      shape: BoxShape.circle,
                    ),
                  ),
                )
              else
                const SizedBox(height: 10),
            ],
          ),
        ],
      ),
    );
  }
}
