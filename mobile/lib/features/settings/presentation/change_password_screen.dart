import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/errors/api_exception.dart';
import '../../../core/providers.dart';
import '../../../core/theme/app_colors.dart';
import '../../../core/utils/validators.dart';
import '../../../shared/widgets/widgets.dart';
import '../../auth/presentation/auth_controller.dart';

/// `/settings/password`: `POST /auth/change-password`. The server ends your
/// other sessions; this device stays signed in.
class ChangePasswordScreen extends ConsumerStatefulWidget {
  const ChangePasswordScreen({super.key});

  @override
  ConsumerState<ChangePasswordScreen> createState() => _ChangePasswordScreenState();
}

class _ChangePasswordScreenState extends ConsumerState<ChangePasswordScreen> {
  final _form = GlobalKey<FormState>();
  final _current = TextEditingController();
  final _new = TextEditingController();
  final _confirm = TextEditingController();
  bool _saving = false;
  String? _error;

  @override
  void dispose() {
    _current.dispose();
    _new.dispose();
    _confirm.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_saving) return;
    if (!(_form.currentState?.validate() ?? false)) return;
    if (!ref.read(isOnlineProvider)) {
      setState(() => _error = ApiException.noNetwork.message);
      return;
    }
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await ref
          .read(authRepositoryProvider)
          .changePassword(currentPassword: _current.text, newPassword: _new.text);
      if (!mounted) return;
      AppToast.show(context, 'Password changed. Your other devices were signed out.');
      context.canPop() ? context.pop() : context.go('/settings');
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.fieldErrors['newPassword'] ?? e.message);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final email = ref.watch(currentUserProvider)?.email;
    return Scaffold(
      appBar: AppBar(title: const Text('Change password')),
      body: SafeArea(
        child: Form(
          key: _form,
          child: ListView(
            padding: const EdgeInsets.all(16),
            keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
            children: [
              if (_error != null) ...[
                Semantics(
                  liveRegion: true,
                  child: Text(_error!, style: const TextStyle(color: AppColors.danger)),
                ),
                const SizedBox(height: 12),
              ],
              AppTextField(
                label: 'Current password',
                controller: _current,
                obscure: true,
                required: true,
                enabled: !_saving,
                textInputAction: TextInputAction.next,
                autofillHints: const [AutofillHints.password],
                validator: Validators.loginPassword,
              ),
              const SizedBox(height: 16),
              AppTextField(
                label: 'New password',
                controller: _new,
                obscure: true,
                required: true,
                enabled: !_saving,
                helper: '8 to 64 characters.',
                textInputAction: TextInputAction.next,
                autofillHints: const [AutofillHints.newPassword],
                validator: (v) => Validators.newPassword(v, email: email),
              ),
              const SizedBox(height: 16),
              AppTextField(
                label: 'Confirm new password',
                controller: _confirm,
                obscure: true,
                required: true,
                enabled: !_saving,
                textInputAction: TextInputAction.done,
                onSubmitted: (_) => _submit(),
                validator: (v) => Validators.confirmPassword(v, _new.text),
              ),
              const SizedBox(height: 24),
              AppButton(label: 'Change password', loading: _saving, onPressed: _submit),
            ],
          ),
        ),
      ),
    );
  }
}
