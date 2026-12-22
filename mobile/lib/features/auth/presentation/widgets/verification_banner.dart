import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../../../core/errors/api_exception.dart';
import '../../../../core/theme/app_colors.dart';
import '../../../../shared/widgets/widgets.dart';
import '../auth_controller.dart';

/// Banner for UNVERIFIED accounts (they can sign in but cannot post, review
/// or message until the email is verified).
class VerificationBanner extends ConsumerStatefulWidget {
  const VerificationBanner({super.key});

  @override
  ConsumerState<VerificationBanner> createState() => _VerificationBannerState();
}

class _VerificationBannerState extends ConsumerState<VerificationBanner> {
  bool _sending = false;

  Future<void> _resend(String email) async {
    setState(() => _sending = true);
    try {
      await ref.read(authRepositoryProvider).resendVerification(email);
      if (mounted) {
        AppToast.show(context, 'If your email needs verifying, we sent a new link.');
      }
    } on ApiException catch (e) {
      if (mounted) AppToast.error(context, e);
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final user = ref.watch(currentUserProvider);
    if (user == null || !user.isUnverified) return const SizedBox.shrink();
    return Material(
      color: const Color(0xFFFFFBEB),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
        child: Row(
          children: [
            const Icon(Icons.mark_email_unread_outlined, size: 18, color: AppColors.warning),
            const SizedBox(width: 8),
            const Expanded(
              child: Text(
                'Verify your email to post, review or message.',
                style: TextStyle(color: Color(0xFF92400E), fontSize: 13),
              ),
            ),
            TextButton(
              onPressed: _sending ? null : () => _resend(user.email),
              child: Text(_sending ? 'Sending...' : 'Resend email'),
            ),
          ],
        ),
      ),
    );
  }
}
