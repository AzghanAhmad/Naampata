import 'dart:typed_data';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/errors/api_exception.dart';
import '../../../core/providers.dart';
import '../../../core/theme/app_colors.dart';
import '../../../shared/widgets/widgets.dart';
import '../../auth/presentation/widgets/auth_gate.dart';
import '../data/chat_photo.dart';
import '../data/chat_repository.dart';
import '../domain/chat_models.dart';
import 'chat_photo_widgets.dart';
import 'chat_providers.dart';

/// `/chat/new?businessId=&businessName=`: writes the first message, then
/// replaces itself with the thread.
class NewChatScreen extends ConsumerStatefulWidget {
  const NewChatScreen({super.key, required this.businessId, this.businessName});
  final String? businessId;
  final String? businessName;

  @override
  ConsumerState<NewChatScreen> createState() => _NewChatScreenState();
}

class _NewChatScreenState extends ConsumerState<NewChatScreen> {
  final _text = TextEditingController();
  bool _busy = false;
  bool _showError = false;
  String? _apiError;
  Uint8List? _photo;
  String? _uploadedUrl; // kept so a failed send does not upload twice

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    setState(() {
      _showError = true;
      _apiError = null;
    });
    if (ChatValidation.compose(_text.text, hasImage: _photo != null) != null) {
      return;
    }
    if (!ref.read(isOnlineProvider)) {
      setState(() => _apiError = 'You need internet to send a message.');
      return;
    }
    setState(() => _busy = true);
    try {
      if (_photo != null) {
        _uploadedUrl ??= await ref
            .read(chatPhotoPickerProvider)
            .upload(_photo!);
      }
      final thread = await ref
          .read(chatRepositoryProvider)
          .start(widget.businessId!, text: _text.text, imageUrl: _uploadedUrl);
      ref.invalidate(chatThreadsProvider);
      ref.invalidate(chatMessagesProvider(thread.id));
      if (!mounted) return;
      context.replace(
        '/chat/${thread.id}',
        extra: {'businessName': thread.businessName},
      );
    } catch (e) {
      if (mounted) setState(() => _apiError = friendlyError(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _attach() async {
    final bytes = await pickChatPhoto(
      context,
      ref.read(chatPhotoPickerProvider),
    );
    if (bytes != null && mounted) {
      setState(() {
        _photo = bytes;
        _uploadedUrl = null;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final name = widget.businessName;
    Widget body;
    if ((widget.businessId ?? '').isEmpty) {
      body = const EmptyState(
        title: 'No business chosen',
        message: 'Open a business and tap Message.',
        icon: Icons.chat_bubble_outline_rounded,
      );
    } else {
      body = SingleChildScrollView(
        keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
        padding: EdgeInsets.fromLTRB(
          16,
          16,
          16,
          24 + MediaQuery.viewInsetsOf(context).bottom,
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              name == null || name.isEmpty
                  ? 'Send your first message'
                  : 'Message $name',
              style: Theme.of(context).textTheme.titleLarge
                  ?.copyWith(fontWeight: FontWeight.w600),
            ),
            const SizedBox(height: 12),
            AppTextField(
              label: 'Your message',
              controller: _text,
              maxLines: 6,
              maxLength: ChatValidation.maxLength,
              showCounter: true,
              hint: 'Say what you need',
              enabled: !_busy,
              keyboardType: TextInputType.multiline,
              textCapitalization: TextCapitalization.sentences,
              errorText: _showError
                  ? ChatValidation.compose(_text.text, hasImage: _photo != null)
                  : null,
              onChanged: (_) => setState(() {}),
            ),
            const SizedBox(height: 8),
            if (_photo != null)
              PendingPhotoChip(
                bytes: _photo!,
                onRemove: () => setState(() {
                  _photo = null;
                  _uploadedUrl = null;
                }),
              )
            else
              Align(
                alignment: Alignment.centerLeft,
                child: TextButton.icon(
                  onPressed: _busy ? null : _attach,
                  icon: const Icon(Icons.add_photo_alternate_outlined),
                  label: const Text('Attach photo'),
                ),
              ),
            const SizedBox(height: 8),
            const Text(
              'Never send goods or money before you have agreed terms directly.',
              style: TextStyle(color: AppColors.muted, fontSize: 12),
            ),
            if (_apiError != null) ...[
              const SizedBox(height: 12),
              Semantics(
                liveRegion: true,
                child: Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: const Color(0xFFFEF2F2),
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Text(
                    _apiError!,
                    style: const TextStyle(color: Color(0xFFB91C1C)),
                  ),
                ),
              ),
            ],
            const SizedBox(height: 20),
            AppButton(label: 'Send message', loading: _busy, onPressed: _send),
          ],
        ),
      );
    }
    return AuthGate(
      message: 'Sign in to message businesses.',
      child: Scaffold(
        appBar: AppBar(title: const Text('New message')),
        body: SafeArea(child: body),
      ),
    );
  }
}
