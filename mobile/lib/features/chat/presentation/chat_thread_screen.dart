import 'dart:typed_data';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/theme/app_colors.dart';
import '../../../shared/widgets/widgets.dart';
import '../../auth/presentation/widgets/auth_gate.dart';
import '../data/chat_photo.dart';
import '../data/foreground_poller.dart';
import '../domain/chat_models.dart';
import 'chat_photo_widgets.dart';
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
  final _scroll = ScrollController();
  late final ForegroundPoller _poller = ForegroundPoller(
    interval: widget.pollInterval,
    onTick: () =>
        ref.read(chatMessagesProvider(widget.threadId).notifier).poll(),
  )..start();
  bool _markedRead = false;
  Uint8List? _photo;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _poller.setVisible(TickerMode.valuesOf(context).enabled);
  }

  @override
  void dispose() {
    _poller.dispose();
    _text.dispose();
    _scroll.dispose();
    super.dispose();
  }

  void _send() {
    final text = _text.text;
    final photo = _photo;
    if (ChatValidation.compose(text, hasImage: photo != null) != null) return;
    _text.clear();
    setState(() => _photo = null);
    ref
        .read(chatMessagesProvider(widget.threadId).notifier)
        .send(text, image: photo);
    _jumpToNewest();
  }

  Future<void> _attach() async {
    final bytes = await pickChatPhoto(
      context,
      ref.read(chatPhotoPickerProvider),
    );
    if (bytes != null && mounted) setState(() => _photo = bytes);
  }

  /// The list is reversed, so the newest message is at offset 0.
  void _jumpToNewest() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted || !_scroll.hasClients) return;
      _scroll.animateTo(
        0,
        duration: const Duration(milliseconds: 200),
        curve: Curves.easeOut,
      );
    });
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
        resizeToAvoidBottomInset: true,
        backgroundColor: AppColors.canvas,
        appBar: AppBar(title: Text(_title, overflow: TextOverflow.ellipsis)),
        body: Column(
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
                  controller: _scroll,
                  messages: c.all,
                  onRetry: (id) => ref.read(provider.notifier).retry(id),
                  onDiscard: (id) => ref.read(provider.notifier).discard(id),
                ),
              ),
            ),
            _Composer(
              controller: _text,
              photo: _photo,
              onSend: _send,
              onAttach: _attach,
              onRemovePhoto: () => setState(() => _photo = null),
              onChanged: () => setState(() {}),
            ),
          ],
        ),
      ),
    );
  }
}

class _Messages extends StatelessWidget {
  const _Messages({
    required this.controller,
    required this.messages,
    required this.onRetry,
    required this.onDiscard,
  });
  final ScrollController controller;
  final List<ChatMessage> messages;
  final ValueChanged<String> onRetry;
  final ValueChanged<String> onDiscard;

  @override
  Widget build(BuildContext context) {
    final reversed = messages.reversed.toList();
    return ListView.builder(
      controller: controller,
      reverse: true,
      physics: const AlwaysScrollableScrollPhysics(),
      keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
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
  const MessageBubble({
    super.key,
    required this.message,
    this.onRetry,
    this.onDiscard,
  });
  final ChatMessage message;
  final VoidCallback? onRetry;
  final VoidCallback? onDiscard;

  @override
  Widget build(BuildContext context) {
    final m = message;
    final mine = m.fromMe;
    final t = Theme.of(context).textTheme;
    final failed = m.state == SendState.failed;
    final width = MediaQuery.sizeOf(context).width;
    final hasText = m.text.isNotEmpty;
    final bubble = Container(
      constraints: BoxConstraints(maxWidth: width * (m.hasImage ? 0.7 : 0.78)),
      padding: m.hasImage
          ? EdgeInsets.fromLTRB(4, 4, 4, hasText ? 8 : 4)
          : const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
      decoration: BoxDecoration(
        color: mine ? AppColors.navy900 : AppColors.surface,
        border: mine ? null : Border.all(color: AppColors.line),
        borderRadius: BorderRadius.only(
          topLeft: const Radius.circular(16),
          topRight: const Radius.circular(16),
          bottomLeft: Radius.circular(mine ? 16 : 6),
          bottomRight: Radius.circular(mine ? 6 : 16),
        ),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (m.hasImage)
            SizedBox(
              width: width * 0.7,
              child: ChatBubbleImage(message: m),
            ),
          if (hasText)
            Padding(
              padding: EdgeInsets.fromLTRB(
                m.hasImage ? 10 : 0,
                m.hasImage ? 8 : 0,
                m.hasImage ? 10 : 0,
                0,
              ),
              child: Text(
                m.text,
                style: t.bodyMedium?.copyWith(
                  color: mine ? Colors.white : AppColors.ink,
                ),
              ),
            ),
        ],
      ),
    );
    final String meta = switch (m.state) {
      SendState.sending => 'Sending…',
      SendState.failed => "Couldn't send",
      SendState.sent => DateFormat(
        'd MMM yyyy, HH:mm',
      ).format(m.sentAt.toLocal()),
    };
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Column(
        crossAxisAlignment: mine
            ? CrossAxisAlignment.end
            : CrossAxisAlignment.start,
        children: [
          bubble,
          const SizedBox(height: 2),
          Text(
            meta,
            style: t.bodySmall?.copyWith(
              color: failed ? AppColors.danger : AppColors.muted,
            ),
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
  const _Composer({
    required this.controller,
    required this.photo,
    required this.onSend,
    required this.onAttach,
    required this.onRemovePhoto,
    required this.onChanged,
  });
  final TextEditingController controller;
  final Uint8List? photo;
  final VoidCallback onSend;
  final VoidCallback onAttach;
  final VoidCallback onRemovePhoto;
  final VoidCallback onChanged;

  @override
  Widget build(BuildContext context) {
    final canSend =
        ChatValidation.compose(controller.text, hasImage: photo != null) ==
        null;
    return Material(
      color: AppColors.surface,
      elevation: 2,
      child: SafeArea(
        top: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(4, 8, 8, 8),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (photo != null)
                Padding(
                  padding: const EdgeInsets.only(left: 8, bottom: 6),
                  child: PendingPhotoChip(
                    bytes: photo!,
                    onRemove: onRemovePhoto,
                  ),
                ),
              Row(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  IconButton(
                    tooltip: 'Attach photo',
                    onPressed: onAttach,
                    style: IconButton.styleFrom(
                      minimumSize: const Size(48, 48),
                    ),
                    icon: const Icon(Icons.add_photo_alternate_outlined),
                  ),
                  Expanded(
                    child: TextField(
                      controller: controller,
                      minLines: 1,
                      maxLines: 4,
                      maxLength: ChatValidation.maxLength,
                      buildCounter: (
                        _, {
                        required currentLength,
                        required isFocused,
                        maxLength,
                      }) => null,
                      textCapitalization: TextCapitalization.sentences,
                      keyboardType: TextInputType.multiline,
                      onChanged: (_) => onChanged(),
                      decoration: const InputDecoration(
                        hintText: 'Write a message',
                      ),
                    ),
                  ),
                  const SizedBox(width: 4),
                  IconButton.filled(
                    tooltip: 'Send message',
                    onPressed: canSend ? onSend : null,
                    style: IconButton.styleFrom(
                      minimumSize: const Size(48, 48),
                    ),
                    icon: const Icon(Icons.send_rounded),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}
