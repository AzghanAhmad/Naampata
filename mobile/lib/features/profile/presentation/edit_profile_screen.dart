import 'dart:typed_data';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/errors/api_exception.dart';
import '../../../core/providers.dart';
import '../../../core/theme/app_colors.dart';
import '../../../shared/extensions/formatting.dart';
import '../../../shared/widgets/widgets.dart';
import '../../auth/domain/auth_models.dart';
import '../../auth/presentation/auth_controller.dart';
import '../domain/profile_models.dart';
import '../domain/profile_validators.dart';
import 'profile_providers.dart';

/// Picks a photo from the gallery and returns its bytes (null = cancelled).
/// Override in tests.
typedef AvatarPicker = Future<Uint8List?> Function();

final avatarPickerProvider = Provider<AvatarPicker>(
  (ref) => () async {
    final file = await ImagePicker().pickImage(
      source: ImageSource.gallery,
      maxWidth: 1600,
      imageQuality: 90,
    );
    return file?.readAsBytes();
  },
);

/// `/profile/edit`.
class EditProfileScreen extends ConsumerStatefulWidget {
  const EditProfileScreen({super.key});

  @override
  ConsumerState<EditProfileScreen> createState() => _EditProfileScreenState();
}

class _EditProfileScreenState extends ConsumerState<EditProfileScreen> {
  final _form = GlobalKey<FormState>();
  late final TextEditingController _first;
  late final TextEditingController _last;
  late final TextEditingController _phone;
  late final TextEditingController _bio;
  late final TextEditingController _zone;
  String? _country;
  bool _saving = false;
  bool _uploading = false;
  Object? _error;

  AppUser get _user => ref.read(currentUserProvider)!;

  @override
  void initState() {
    super.initState();
    final u = ref.read(currentUserProvider);
    _first = TextEditingController(text: u?.firstName ?? '');
    _last = TextEditingController(text: u?.lastName ?? '');
    _phone = TextEditingController(text: u?.phone ?? '');
    _bio = TextEditingController(text: u?.bio ?? '');
    _zone = TextEditingController(text: u?.timeZone ?? '');
    _country = u?.countryCode;
  }

  @override
  void dispose() {
    for (final c in [_first, _last, _phone, _bio, _zone]) {
      c.dispose();
    }
    super.dispose();
  }

  /// Only fields that changed (the API rejects unknown ones and rate-limits
  /// name / country changes).
  Map<String, Object?> _changes() {
    final u = _user;
    final out = <String, Object?>{};
    if (_first.text.trim() != u.firstName) out['firstName'] = _first.text.trim();
    if (_last.text.trim() != u.lastName) out['lastName'] = _last.text.trim();
    final phone = _phone.text.trim();
    if (phone.isNotEmpty && phone != (u.phone ?? '')) out['phone'] = phone;
    if (_bio.text.trim() != (u.bio ?? '').trim()) out['bio'] = _bio.text.trim();
    final zone = _zone.text.trim();
    if (zone.isNotEmpty && zone != (u.timeZone ?? '')) out['timeZone'] = zone;
    if (_country != null && _country != u.countryCode) out['countryCode'] = _country;
    return out;
  }

  Future<void> _save() async {
    if (_saving) return;
    if (!(_form.currentState?.validate() ?? false)) return;
    final changes = _changes();
    if (changes.isEmpty) {
      AppToast.show(context, 'Nothing to save yet.');
      return;
    }
    if (!ref.read(isOnlineProvider)) {
      setState(() => _error = ApiException.noNetwork);
      return;
    }
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      await ref.read(profileRepositoryProvider).update(changes);
      await ref.read(authControllerProvider.notifier).refreshUser();
      if (!mounted) return;
      AppToast.show(context, 'Profile saved.');
      context.canPop() ? context.pop() : context.go('/profile');
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _changePhoto() async {
    if (_uploading) return;
    final bytes = await ref.read(avatarPickerProvider)();
    if (bytes == null || !mounted) return;
    if (!ref.read(isOnlineProvider)) {
      AppToast.show(context, 'You need internet to change your photo.', error: true);
      return;
    }
    setState(() => _uploading = true);
    try {
      final repo = ref.read(profileRepositoryProvider);
      final url = await repo.uploadAvatar(bytes);
      await repo.update({'avatarUrl': url});
      await ref.read(authControllerProvider.notifier).refreshUser();
      if (mounted) AppToast.show(context, 'Photo updated.');
    } on ApiException catch (e) {
      if (mounted) AppToast.error(context, e);
    } finally {
      if (mounted) setState(() => _uploading = false);
    }
  }

  Future<void> _pickCountry(List<Country> countries) async {
    final picked = await showAppBottomSheet<Country>(
      context,
      builder: (_) => _CountrySheet(countries: countries, selected: _country),
    );
    if (picked != null) setState(() => _country = picked.code);
  }

  @override
  Widget build(BuildContext context) {
    final user = ref.watch(currentUserProvider);
    if (user == null) {
      return Scaffold(
        appBar: AppBar(title: const Text('Edit profile')),
        body: const LoadingView(),
      );
    }
    final err = _error;
    final fe = err is ApiException ? err.fieldErrors : const <String, String>{};
    final lockedUntil = user.countryChangeAvailableAt;
    final countryLocked = lockedUntil != null && lockedUntil.isAfter(DateTime.now());
    final countries = ref.watch(countriesProvider);
    final countryName = countries.value
        ?.where((c) => c.code == _country)
        .map((c) => c.name)
        .firstOrNull;

    return Scaffold(
      appBar: AppBar(title: const Text('Edit profile')),
      body: SafeArea(
        child: Form(
          key: _form,
          child: ListView(
            padding: const EdgeInsets.all(16),
            keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
            children: [
              if (err != null) ...[
                Semantics(
                  liveRegion: true,
                  child: Container(
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: const Color(0xFFFEF2F2),
                      borderRadius: BorderRadius.circular(12),
                      border: Border.all(color: const Color(0xFFFECACA)),
                    ),
                    child: Text(
                      friendlyError(err),
                      style: const TextStyle(color: Color(0xFF991B1B)),
                    ),
                  ),
                ),
                const SizedBox(height: 16),
              ],
              Center(
                child: Column(
                  children: [
                    AppAvatar(name: user.fullName, imageUrl: user.avatarUrl, size: 88),
                    const SizedBox(height: 8),
                    TextButton.icon(
                      onPressed: _uploading ? null : _changePhoto,
                      icon: _uploading
                          ? const SizedBox(
                              width: 16,
                              height: 16,
                              child: CircularProgressIndicator(strokeWidth: 2),
                            )
                          : const Icon(Icons.photo_camera_outlined),
                      label: Text(_uploading ? 'Uploading...' : 'Change photo'),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 8),
              AppTextField(
                label: 'First name',
                controller: _first,
                required: true,
                maxLength: ProfileValidators.nameMax,
                enabled: !_saving,
                textInputAction: TextInputAction.next,
                textCapitalization: TextCapitalization.words,
                autofillHints: const [AutofillHints.givenName],
                errorText: fe['firstName'],
                validator: ProfileValidators.firstName,
              ),
              const SizedBox(height: 16),
              AppTextField(
                label: 'Last name',
                controller: _last,
                required: true,
                maxLength: ProfileValidators.nameMax,
                enabled: !_saving,
                textInputAction: TextInputAction.next,
                textCapitalization: TextCapitalization.words,
                autofillHints: const [AutofillHints.familyName],
                helper: 'You can change your name up to 5 times in 30 days.',
                errorText: fe['lastName'],
                validator: ProfileValidators.lastName,
              ),
              const SizedBox(height: 16),
              AppTextField(
                label: 'Phone',
                controller: _phone,
                enabled: !_saving,
                keyboardType: TextInputType.phone,
                textInputAction: TextInputAction.next,
                autofillHints: const [AutofillHints.telephoneNumber],
                helper: 'Optional. Example: +92 321 1116966',
                errorText: fe['phone'],
                validator: ProfileValidators.phone,
              ),
              const SizedBox(height: 16),
              Text('Country', style: Theme.of(context).textTheme.labelLarge),
              const SizedBox(height: 6),
              InputDecorator(
                decoration: InputDecoration(
                  enabled: !countryLocked,
                  errorText: fe['countryCode'],
                  suffixIcon: const Icon(Icons.arrow_drop_down_rounded),
                ),
                child: InkWell(
                  onTap: countryLocked || _saving
                      ? null
                      : () {
                          final list = countries.value;
                          if (list == null) {
                            ref.invalidate(countriesProvider);
                            AppToast.show(context, 'Loading countries. Try again in a moment.');
                            return;
                          }
                          _pickCountry(list);
                        },
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(minHeight: 28),
                    child: Align(
                      alignment: Alignment.centerLeft,
                      child: Text(
                        countryName ?? _country ?? 'Choose your country',
                        style: TextStyle(
                          color: countryLocked
                              ? AppColors.muted
                              : (_country == null ? AppColors.placeholder : AppColors.ink),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
              Padding(
                padding: const EdgeInsets.only(top: 4),
                child: Text(
                  countryLocked
                      ? 'You changed your country recently. You can change it again ${relativeTime(lockedUntil)}.'
                      : 'You can change your country once every 24 hours.',
                  style: Theme.of(context).textTheme.bodySmall?.copyWith(color: AppColors.muted),
                ),
              ),
              if (countries.hasError && !countryLocked)
                Align(
                  alignment: Alignment.centerLeft,
                  child: TextButton(
                    onPressed: () => ref.invalidate(countriesProvider),
                    child: const Text("Couldn't load countries. Try again"),
                  ),
                ),
              const SizedBox(height: 16),
              AppTextField(
                label: 'Time zone',
                controller: _zone,
                enabled: !_saving,
                maxLength: ProfileValidators.timeZoneMax,
                textInputAction: TextInputAction.next,
                helper: 'Optional. Example: Asia/Karachi',
                errorText: fe['timeZone'],
                validator: ProfileValidators.timeZone,
              ),
              const SizedBox(height: 16),
              AppTextField(
                label: 'About you',
                controller: _bio,
                enabled: !_saving,
                maxLength: ProfileValidators.bioMax,
                showCounter: true,
                maxLines: 4,
                keyboardType: TextInputType.multiline,
                textCapitalization: TextCapitalization.sentences,
                errorText: fe['bio'],
                validator: ProfileValidators.bio,
              ),
              const SizedBox(height: 24),
              AppButton(label: 'Save changes', loading: _saving, onPressed: _save),
            ],
          ),
        ),
      ),
    );
  }
}

class _CountrySheet extends StatefulWidget {
  const _CountrySheet({required this.countries, this.selected});
  final List<Country> countries;
  final String? selected;

  @override
  State<_CountrySheet> createState() => _CountrySheetState();
}

class _CountrySheetState extends State<_CountrySheet> {
  String _q = '';

  @override
  Widget build(BuildContext context) {
    final q = _q.trim().toLowerCase();
    final list = q.isEmpty
        ? widget.countries
        : widget.countries.where((c) => c.name.toLowerCase().contains(q)).toList();
    return SizedBox(
      height: MediaQuery.sizeOf(context).height * 0.7,
      child: Column(
        children: [
          Padding(
            padding: const EdgeInsets.all(16),
            child: TextField(
              autofocus: false,
              decoration: const InputDecoration(
                hintText: 'Search countries',
                prefixIcon: Icon(Icons.search_rounded),
              ),
              onChanged: (v) => setState(() => _q = v),
            ),
          ),
          Expanded(
            child: list.isEmpty
                ? const EmptyState(title: 'No country found', icon: Icons.public_rounded)
                : ListView.builder(
                    itemCount: list.length,
                    itemBuilder: (_, i) {
                      final c = list[i];
                      return ListTile(
                        minTileHeight: 48,
                        title: Text(c.name),
                        trailing: c.code == widget.selected
                            ? const Icon(Icons.check_rounded, color: AppColors.brand600)
                            : null,
                        onTap: () => Navigator.of(context).pop(c),
                      );
                    },
                  ),
          ),
        ],
      ),
    );
  }
}
