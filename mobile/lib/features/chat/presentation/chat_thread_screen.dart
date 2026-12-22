import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/theme/app_colors.dart';
import '../../../shared/widgets/widgets.dart';
import '../../auth/presentation/widgets/auth_gate.dart';
import '../data/foreground_poller.dart';
import '../domain/chat_models.dart';
import 'chat_providers.dart';

/// `/chat/:id`: messages (polled every 5 s while open) + composer.
class ChatThreadScreen extends ConsumerStatefulWidget {
  const ChatThreadScreen({
    super.key,
    required this.threadId,
    this.businessName,
    this.pollInterval = const Duration(seconds: 5),
  });

  final String threadId;
  final String? businessName;
  final Duration pollInterval;

  @override
  ConsumerState<ChatThreadScreen> createState() => _ChatThreadScreenState();
}

class _ChatThreadScreenState extends ConsumerState<ChatThreadScreen> {
  final _text = TextEditingController();
  late final ForegroundPoller _poller = ForegroundPoller(
    interval: widget.pollInterval,
    onTick: () => ref.read(chatMessagesProvider(widget.threadId).notifier).poll(),
  )..start();
  bool _markedRead = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _poller.setVisible(TickerMode.valuesOf(context).enabled);
  }

  @override
  void dispose() {
    _poller.dispose();
    _text.dispose();
    super.dispose();
  }

  void _send() {
    final text = _text.text;
    if (ChatValidation.message(text) != null) return;
    _text.clear();
    setState(() {});
    ref.read(chatMessagesProvider(widget.threadId).notifier).send(text);
  }

  String get _title {
    if ((widget.businessName ?? '').isNotEmpty) return widget.businessName!;
    final fromList = ref
        .watch(chatThreadsProvider)
        .value
        ?.items
        .where((t) => t.id == widget.threadId)
        .firstOrNull;
    return fromList?.businessName ?? 'Chat';
  }

  @override
  Widget build(BuildContext context) {
    final provider = chatMessagesProvider(widget.threadId);
    final conv = ref.watch(provider);
    if (conv.hasValue && !_markedRead) {
      _markedRead = true;
      // The server clears the unread flag on read; mirror it in the list.
      WidgetsBinding.instance.addPostFrameCallback((_) {
        // ignore: deprecated_member_use
        if (mounted && ref.exists(chatThreadsProvider)) {
          ref.read(chatThreadsProvider.notifier).markRead(widget.threadId);
        }
      });
    }
    return AuthGate(
      message: 'Sign in to message businesses.',
      child: Scaffold(
        appBar: AppBar(title: Text(_title, overflow: TextOverflow.ellipsis)),
        body: SafeArea(
          child: Column(
            children: [
              Expanded(
                child: AsyncValueView<Conversation>(
                  value: conv,
                  onRetry: () => ref.invalidate(provider),
                  isEmpty: (c) => c.all.isEmpty,
                  emptyTitle: 'No messages yet',
                  emptyMessage: 'Say hello below.',
                  emptyIcon: Icons.chat_bubble_outline_rounded,
                  data: (c) => _Messages(
                    messages: c.all,
                    onRetry: (id) => ref.read(provider.notifier).retry(id),
                    onDiscard: (id) => ref.read(provider.notifier).discard(id),
                  ),
                ),
              ),
              _Composer(controller: _text, onSend: _send, onChanged: () => setState(() {})),
            ],
          ),
        ),
      ),
    );
  }
}

class _Messages extends StatelessWidget {
  const _Messages({required this.messages, required this.onRetry, required this.onDiscard});
  final List<ChatMessage> messages;
  final ValueChanged<String> onRetry;
  final ValueChanged<String> onDiscard;

  @override
  Widget build(BuildContext context) {
    final reversed = messages.reversed.toList();
    return ListView.builder(
      reverse: true,
      padding: const EdgeInsets.all(16),
      itemCount: reversed.length,
      itemBuilder: (context, i) => MessageBubble(
        message: reversed[i],
        onRetry: () => onRetry(reversed[i].id),
        onDiscard: () => onDiscard(reversed[i].id),
      ),
    );
  }
}

class MessageBubble extends StatelessWidget {
  const MessageBubble({super.key, required this.message, this.onRetry, this.onDiscard});
  final ChatMessage message;
  final VoidCallback? onRetry;
  final VoidCallback? onDiscard;

  @override
  Widget build(BuildContext context) {
    final m = message;
    final mine = m.fromMe;
    final t = Theme.of(context).textTheme;
    final failed = m.state == SendState.failed;
    final bubble = Container(
      constraints: BoxConstraints(maxWidth: MediaQuery.sizeOf(context).width * 0.78),
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
      decoration: BoxDecoration(
        color: mine ? AppColors.navy900 : AppColors.slate100,
        borderRadius: BorderRadius.only(
          topLeft: const Radius.circular(16),
          topRight: const Radius.circular(16),
          bottomLeft: Radius.circular(mine ? 16 : 6),
          bottomRight: Radius.circular(mine ? 6 : 16),
        ),
      ),
      child: Text(
        m.text,
        style: t.bodyMedium?.copyWith(color: mine ? Colors.white : AppColors.ink),
      ),
    );
    final String meta = switch (m.state) {
      SendState.sending => 'Sending…',
      SendState.failed => "Couldn't send",
      SendState.sent => DateFormat.jm().format(m.sentAt.toLocal()).toLowerCase(),
    };
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Column(
        crossAxisAlignment: mine ? CrossAxisAlignment.end : CrossAxisAlignment.start,
        children: [
          bubble,
          const SizedBox(height: 2),
          Text(
            meta,
            style: t.bodySmall?.copyWith(color: failed ? AppColors.danger : AppColors.muted),
          ),
          if (failed)
            Wrap(
              children: [
                TextButton(
                  onPressed: onRetry,
                  style: TextButton.styleFrom(minimumSize: const Size(48, 48)),
                  child: const Text('Retry'),
                ),
                TextButton(
                  onPressed: onDiscard,
                  style: TextButton.styleFrom(
                    minimumSize: const Size(48, 48),
                    foregroundColor: AppColors.muted,
                  ),
                  child: const Text('Delete'),
                ),
              ],
            ),
        ],
      ),
    );
  }
}

class _Composer extends StatelessWidget {
  const _Composer({required this.controller, required this.onSend, required this.onChanged});
  final TextEditingController controller;
  final VoidCallback onSend;
  final VoidCallback onChanged;

  @override
  Widget build(BuildContext context) {
    final canSend = ChatValidation.message(controller.text) == null;
    return Material(
      color: AppColors.surface,
      elevation: 2,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(12, 8, 8, 8),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.end,
          children: [
            Expanded(
              child: TextField(
                controller: controller,
                minLines: 1,
                maxLines: 5,
                maxLength: ChatValidation.maxLength,
                buildCounter: (_, {required currentLength, required isFocused, maxLength}) => null,
                textCapitalization: TextCapitalization.sentences,
                keyboardType: TextInputType.multiline,
                onChanged: (_) => onChanged(),
                decoration: const InputDecoration(hintText: 'Write a message'),
              ),
            ),
            const SizedBox(width: 4),
            IconButton.filled(
              tooltip: 'Send message',
              onPressed: canSend ? onSend : null,
              style: IconButton.styleFrom(minimumSize: const Size(48, 48)),
              icon: const Icon(Icons.send_rounded),
            ),
          ],
        ),
      ),
    );
  }
}
