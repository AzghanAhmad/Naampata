import 'dart:async';

import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/constants/limits.dart';
import '../../../core/errors/api_exception.dart';
import '../../../core/routing/routes.dart';
import '../../../core/utils/validators.dart';
import '../../../shared/widgets/widgets.dart';
import '../domain/auth_models.dart';
import 'auth_controller.dart';
import 'widgets/auth_layout.dart';

/// 6-digit code entry for registration and password reset.
class CodeScreen extends ConsumerStatefulWidget {
  const CodeScreen({super.key, required this.args, this.cooldown = AuthLimits.resendCooldown});

  final CodeScreenArgs args;
  final Duration cooldown;

  @override
  ConsumerState<CodeScreen> createState() => _CodeScreenState();
}

class _CodeScreenState extends ConsumerState<CodeScreen> {
  final _code = TextEditingController();
  late CodeChallenge _challenge = widget.args.challenge;
  Timer? _timer;
  late int _secondsLeft = widget.cooldown.inSeconds;
  int _wrongTries = 0;
  bool _verifying = false;
  bool _resending = false;
  String? _error;
  String? _info;

  bool get _isReset => widget.args.purpose == CodePurpose.passwordReset;

  @override
  void initState() {
    super.initState();
    _startCooldown();
  }

  @override
  void dispose() {
    _timer?.cancel();
    _code.dispose();
    super.dispose();
  }

  void _startCooldown() {
    _timer?.cancel();
    setState(() => _secondsLeft = widget.cooldown.inSeconds);
    _timer = Timer.periodic(const Duration(seconds: 1), (t) {
      if (!mounted) return t.cancel();
      setState(() => _secondsLeft = (_secondsLeft - 1).clamp(0, 9999));
      if (_secondsLeft == 0) t.cancel();
    });
  }

  String get _tooManyTries => 'Too many wrong tries. Tap Resend code for a new one.';

  String _messageFor(ApiException e) {
    if (e.isConnectivity) return e.message;
    if (e.statusCode == 410 || e.code == 'CODE_EXPIRED') {
      return 'This code has expired. Tap Resend code.';
    }
    if (e.statusCode == 429) return _tooManyTries;
    if (e.statusCode == 400) {
      final left = AuthLimits.codeMaxTries - _wrongTries;
      if (left <= 0) return _tooManyTries;
      return "That code isn't right. Check it and try again. "
          '$left ${left == 1 ? 'try' : 'tries'} left.';
    }
    return e.message;
  }

  Future<void> _verify() async {
    if (_verifying) return;
    final invalid = Validators.code(_code.text);
    if (invalid != null) {
      setState(() => _error = invalid);
      return;
    }
    setState(() {
      _verifying = true;
      _error = null;
      _info = null;
    });
    try {
      final code = _code.text.trim();
      if (_isReset) {
        final token = await ref
            .read(authRepositoryProvider)
            .verifyResetCode(challengeId: _challenge.challengeId, code: code);
        if (!mounted) return;
        context.pushReplacement(Routes.resetPassword, extra: token);
      } else {
        await ref
            .read(authControllerProvider.notifier)
            .completeRegistration(challengeId: _challenge.challengeId, code: code);
        // Router redirect moves on (signed in).
      }
    } on ApiException catch (e) {
      if (!mounted) return;
      if (e.statusCode == 400) _wrongTries++;
      setState(() => _error = _messageFor(e));
      _code.clear();
    } catch (_) {
      if (!mounted) return;
      setState(() => _error = ApiException.unknown.message);
    } finally {
      if (mounted) setState(() => _verifying = false);
    }
  }

  Future<void> _resend() async {
    if (_resending || _secondsLeft > 0) return;
    setState(() {
      _resending = true;
      _error = null;
      _info = null;
    });
    try {
      final next = await ref.read(authRepositoryProvider).resendCode(_challenge.challengeId);
      if (!mounted) return;
      setState(() {
        _challenge = CodeChallenge(
          challengeId: next.challengeId.isEmpty ? _challenge.challengeId : next.challengeId,
          maskedEmail: next.maskedEmail.isEmpty ? _challenge.maskedEmail : next.maskedEmail,
          delivery: next.delivery,
          sends: next.sends,
        );
        _wrongTries = 0;
        _info = 'We sent a new code.';
      });
      _startCooldown();
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _resending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final masked = _challenge.maskedEmail;
    final showSpamHint = _challenge.sends >= AuthLimits.resendsBeforeSpamHint;
    return AuthScaffold(
      title: _isReset ? 'Enter your reset code' : 'Check your email',
      subtitle: masked.isEmpty ? 'We sent you a 6-digit code.' : 'We sent a code to $masked',
      children: [
        if (_isReset) ...[
          const InlineNotice('If an account exists, a code has been sent.', tone: NoticeTone.info),
          const SizedBox(height: 16),
        ],
        if (_error != null) ...[InlineNotice(_error!), const SizedBox(height: 16)],
        if (_info != null) ...[
          InlineNotice(_info!, tone: NoticeTone.success),
          const SizedBox(height: 16),
        ],
        AppTextField(
          label: '6-digit code',
          controller: _code,
          keyboardType: TextInputType.number,
          textInputAction: TextInputAction.done,
          autofillHints: const [AutofillHints.oneTimeCode],
          maxLength: AuthLimits.codeLength,
          inputFormatters: [FilteringTextInputFormatter.digitsOnly],
          enabled: !_verifying,
          autofocus: true,
          onChanged: (v) {
            if (v.length == AuthLimits.codeLength) _verify();
          },
          onSubmitted: (_) => _verify(),
        ),
        const SizedBox(height: 16),
        AppButton(label: 'Verify', loading: _verifying, onPressed: _verify),
        const SizedBox(height: 12),
        AppButton(
          label: _secondsLeft > 0 ? 'Resend code in ${_secondsLeft}s' : 'Resend code',
          variant: AppButtonVariant.outline,
          loading: _resending,
          onPressed: _secondsLeft > 0 ? null : _resend,
        ),
        if (showSpamHint) ...[
          const SizedBox(height: 12),
          const Text('Check spam, or try another email.'),
        ],
        const SizedBox(height: 4),
        Align(
          child: TextButton(
            onPressed: () => context.canPop() ? context.pop() : context.go(Routes.register),
            child: const Text('Change email'),
          ),
        ),
      ],
    );
  }
}
