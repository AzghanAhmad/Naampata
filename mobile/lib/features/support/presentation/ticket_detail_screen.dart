import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/errors/api_exception.dart';
import '../../../core/providers.dart';
import '../../../core/theme/app_colors.dart';
import '../../../shared/extensions/formatting.dart';
import '../../../shared/widgets/widgets.dart';
import '../domain/support_models.dart';
import 'support_providers.dart';

/// `/support/:id`: ticket thread + reply box (closed tickets cannot be
/// replied to). Users cannot attach images: the API accepts attachments from
/// support agents only.
class TicketDetailScreen extends ConsumerStatefulWidget {
  const TicketDetailScreen({super.key, required this.ticketId});
  final String ticketId;

  @override
  ConsumerState<TicketDetailScreen> createState() => _TicketDetailScreenState();
}

class _TicketDetailScreenState extends ConsumerState<TicketDetailScreen> {
  final _reply = TextEditingController();
  bool _sending = false;
  String? _error;

  @override
  void dispose() {
    _reply.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    final text = _reply.text.trim();
    if (text.isEmpty) {
      setState(() => _error = 'Write a message first.');
      return;
    }
    if (text.length > SupportLimits.replyMax) {
      setState(() => _error = 'Use at most ${SupportLimits.replyMax} characters.');
      return;
    }
    if (!ref.read(isOnlineProvider)) {
      setState(() => _error = ApiException.noNetwork.message);
      return;
    }
    setState(() {
      _sending = true;
      _error = null;
    });
    try {
      await ref.read(supportRepositoryProvider).reply(widget.ticketId, text);
      _reply.clear();
      ref.invalidate(ticketDetailProvider(widget.ticketId));
      ref.invalidate(myTicketsProvider);
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final value = ref.watch(ticketDetailProvider(widget.ticketId));
    return Scaffold(
      appBar: AppBar(
        title: Text(value.value == null ? 'Ticket' : 'Ticket #${value.value!.number}'),
      ),
      body: SafeArea(
        child: AsyncValueView<SupportTicket>(
          value: value,
          onRetry: () => ref.invalidate(ticketDetailProvider(widget.ticketId)),
          data: _body,
        ),
      ),
    );
  }

  Widget _body(SupportTicket t) {
    return Column(
      children: [
        Expanded(
          child: RefreshIndicator(
            onRefresh: () async {
              ref.invalidate(ticketDetailProvider(widget.ticketId));
              try {
                await ref.read(ticketDetailProvider(widget.ticketId).future);
              } catch (_) {}
            },
            child: ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.all(16),
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        t.subject,
                        style: Theme.of(context).textTheme.titleMedium
                            ?.copyWith(fontWeight: FontWeight.w600),
                      ),
                    ),
                    const SizedBox(width: 8),
                    AppBadge(
                      t.state.label,
                      tone: switch (t.state) {
                        TicketState.open => BadgeTone.info,
                        TicketState.answered => BadgeTone.success,
                        TicketState.closed => BadgeTone.neutral,
                      },
                    ),
                  ],
                ),
                if (t.topic.isNotEmpty)
                  Padding(
                    padding: const EdgeInsets.only(top: 4, bottom: 8),
                    child: Text(
                      t.topic,
                      style: Theme.of(context).textTheme.bodySmall
                          ?.copyWith(color: AppColors.muted),
                    ),
                  ),
                const SizedBox(height: 8),
                for (final m in t.messages) ...[
                  MessageBubble(message: m),
                  const SizedBox(height: 12),
                ],
              ],
            ),
          ),
        ),
        _composer(t),
      ],
    );
  }

  Widget _composer(SupportTicket t) {
    if (t.isClosed) {
      return Container(
        width: double.infinity,
        color: AppColors.slate100,
        padding: const EdgeInsets.all(16),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Text(
              'This ticket is closed. Start a new one if you still need help.',
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: 12),
            AppButton(
              label: 'New ticket',
              variant: AppButtonVariant.outline,
              onPressed: () => context.push('/support/new'),
            ),
          ],
        ),
      );
    }
    return Material(
      elevation: 4,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            AppTextField(
              label: 'Reply',
              controller: _reply,
              maxLength: SupportLimits.replyMax,
              showCounter: true,
              maxLines: 4,
              enabled: !_sending,
              errorText: _error,
              keyboardType: TextInputType.multiline,
              textCapitalization: TextCapitalization.sentences,
            ),
            const SizedBox(height: 12),
            AppButton(label: 'Send reply', loading: _sending, onPressed: _send),
          ],
        ),
      ),
    );
  }
}

class MessageBubble extends StatelessWidget {
  const MessageBubble({super.key, required this.message});
  final SupportMessage message;

  @override
  Widget build(BuildContext context) {
    final m = message;
    final team = m.fromTeam;
    return Align(
      alignment: team ? Alignment.centerLeft : Alignment.centerRight,
      child: ConstrainedBox(
        constraints: BoxConstraints(maxWidth: MediaQuery.sizeOf(context).width * 0.85),
        child: DecoratedBox(
          decoration: BoxDecoration(
            color: team ? AppColors.navy50 : AppColors.brand50,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: team ? AppColors.navy100 : AppColors.brand100),
          ),
          child: Padding(
            padding: const EdgeInsets.all(12),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  [
                    team ? 'NAAMPATA team' : 'You',
                    if (m.createdAt != null) relativeTime(m.createdAt!),
                  ].join(' · '),
                  style: Theme.of(context).textTheme.labelSmall?.copyWith(color: AppColors.muted),
                ),
                const SizedBox(height: 4),
                Text(m.body),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
