import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../../core/errors/api_exception.dart';
import '../../../core/providers.dart';
import '../../../core/theme/app_colors.dart';
import '../../../shared/extensions/formatting.dart';
import '../../../shared/widgets/widgets.dart';
import '../../auth/presentation/auth_controller.dart';
import '../../reviews/presentation/widgets/photo_attachments.dart';
import '../data/request_repository.dart';
import '../domain/request_models.dart';
import 'requests_providers.dart';
import 'widgets/category_picker.dart';
import 'widgets/place_picker.dart';

/// `/requests/new` (optionally `?from=<id>` to repost) and `/requests/:id/edit`.
class RequestFormScreen extends ConsumerWidget {
  const RequestFormScreen({super.key, this.editId, this.fromId});
  final String? editId;
  final String? fromId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final sourceId = editId ?? fromId;
    Widget body;
    if (sourceId == null) {
      body = const RequestForm();
    } else {
      body = AsyncValueView<ConsumerRequest?>(
        value: ref.watch(requestSourceProvider(sourceId)),
        onRetry: () => ref.invalidate(requestSourceProvider(sourceId)),
        isEmpty: (r) => r == null && editId != null,
        emptyTitle: "We couldn't find that Request",
        emptyMessage: 'It may have been removed.',
        data: (r) => RequestForm(initial: r, editId: editId),
      );
    }
    return Scaffold(
      appBar: AppBar(title: Text(editId != null ? 'Edit Request' : 'Post a Request')),
      body: SafeArea(child: body),
    );
  }
}

class RequestForm extends ConsumerStatefulWidget {
  const RequestForm({super.key, this.initial, this.editId});
  final ConsumerRequest? initial;
  final String? editId;

  @override
  ConsumerState<RequestForm> createState() => _RequestFormState();
}

class _RequestFormState extends ConsumerState<RequestForm> {
  late final _title = TextEditingController(text: widget.initial?.title ?? '');
  late final _desc = TextEditingController(text: widget.initial?.description ?? '');
  late final _budget = TextEditingController(text: widget.initial?.budget ?? '');
  late List<String> _categories = [...?widget.initial?.categoryIds];
  late List<String> _photos = [...?widget.initial?.photos];
  late PlaceSelection _place = PlaceSelection(
    scope: widget.initial?.effectiveScope ?? RequestScope.local,
    countryCode: widget.initial?.countryCode ?? ref.read(currentUserProvider)?.countryCode,
    radiusKm: widget.initial?.radiusKm ?? 10,
  );
  bool _uploading = false;
  bool _submitting = false;
  bool _showErrors = false;
  String? _apiError;
  Map<String, String> _fieldErrors = const {};

  bool get _editing => widget.editId != null;

  @override
  void initState() {
    super.initState();
    _loadCityNames();
  }

  Future<void> _loadCityNames() async {
    final ids = widget.initial?.cityIds ?? const [];
    if (ids.isEmpty) return;
    final cities = <CityRef>[];
    for (final id in ids) {
      try {
        cities.add(CityRef(id: id, name: await ref.read(cityNameProvider(id).future)));
      } catch (_) {
        // The user can pick the city again.
      }
    }
    if (mounted) setState(() => _place = _place.copyWith(cities: cities));
  }

  @override
  void dispose() {
    _title.dispose();
    _desc.dispose();
    _budget.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    setState(() {
      _showErrors = true;
      _apiError = null;
      _fieldErrors = const {};
    });
    if (RequestValidation.title(_title.text) != null ||
        RequestValidation.description(_desc.text) != null ||
        RequestValidation.budget(_budget.text) != null ||
        RequestValidation.categories(_categories) != null ||
        RequestValidation.place(_place) != null) {
      return;
    }
    if (!ref.read(isOnlineProvider)) {
      setState(() => _apiError = 'You need internet to post a Request.');
      return;
    }
    setState(() => _submitting = true);
    final draft = RequestDraft(
      title: _title.text,
      description: _desc.text,
      categoryIds: _categories,
      place: _place,
      budget: _budget.text,
      photos: _photos,
    );
    final repo = ref.read(requestRepositoryProvider);
    try {
      final r = _editing ? await repo.update(widget.editId!, draft) : await repo.create(draft);
      ref.invalidate(myRequestsProvider);
      if (!mounted) return;
      final n = r.matchedCount;
      AppToast.show(
        context,
        _editing
            ? 'Your Request was updated.'
            : (n > 0
                  ? 'Your Request is live. We sent it to ${countLabel('matching business', n, plural: 'matching businesses')}.'
                  : 'Your Request is live. No matching business yet; it stays open for 7 days.'),
      );
      if (context.canPop()) {
        context.pop();
      } else {
        context.go('/requests');
      }
    } on ApiException catch (e) {
      if (mounted) {
        setState(() {
          _apiError = e.message; // daily limit (409/429) arrives readable
          _fieldErrors = e.fieldErrors;
        });
      }
    } catch (e) {
      if (mounted) setState(() => _apiError = friendlyError(e));
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  String? _err(String? local, String field) => _fieldErrors[field] ?? (_showErrors ? local : null);

  @override
  Widget build(BuildContext context) {
    final t = Theme.of(context).textTheme;
    return SingleChildScrollView(
      keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
      padding: EdgeInsets.fromLTRB(16, 16, 16, 24 + MediaQuery.viewInsetsOf(context).bottom),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (_editing)
            Container(
              padding: const EdgeInsets.all(12),
              margin: const EdgeInsets.only(bottom: 16),
              decoration: BoxDecoration(
                color: const Color(0xFFEFF6FF),
                borderRadius: BorderRadius.circular(12),
              ),
              child: const Text(
                'Editing your open Request. Businesses it already reached keep it and see it marked Edited; new matches are told once.',
              ),
            ),
          CategoryPicker(
            selected: _categories,
            onChanged: (c) => setState(() => _categories = c),
            errorText: _showErrors ? RequestValidation.categories(_categories) : null,
          ),
          const SizedBox(height: 20),
          AppTextField(
            label: 'Title',
            required: true,
            controller: _title,
            maxLength: RequestValidation.titleMax,
            showCounter: true,
            hint: 'What do you need? e.g. AC repair for split unit',
            errorText: _err(RequestValidation.title(_title.text), 'title'),
            enabled: !_submitting,
            textCapitalization: TextCapitalization.sentences,
            textInputAction: TextInputAction.next,
            onChanged: (_) => setState(() {}),
          ),
          const SizedBox(height: 16),
          AppTextField(
            label: 'Description',
            required: true,
            controller: _desc,
            maxLines: 5,
            maxLength: RequestValidation.descMax,
            showCounter: true,
            hint: 'Describe your need: what, when, and any important details',
            errorText: _err(RequestValidation.description(_desc.text), 'description'),
            enabled: !_submitting,
            keyboardType: TextInputType.multiline,
            textCapitalization: TextCapitalization.sentences,
            onChanged: (_) => setState(() {}),
          ),
          const SizedBox(height: 16),
          AppTextField(
            label: 'Budget',
            controller: _budget,
            maxLength: RequestValidation.budgetMax,
            showCounter: true,
            hint: 'e.g. 50–80 USD',
            errorText: _err(RequestValidation.budget(_budget.text), 'budget'),
            enabled: !_submitting,
            onChanged: (_) => setState(() {}),
          ),
          const SizedBox(height: 16),
          PhotoAttachments(
            urls: _photos,
            max: RequestValidation.maxPhotos,
            onChanged: (u) => setState(() => _photos = u),
            onBusyChanged: (b) => setState(() => _uploading = b),
          ),
          const SizedBox(height: 20),
          PlacePicker(
            value: _place,
            onChanged: (p) => setState(() => _place = p),
            errorText: _showErrors ? RequestValidation.place(_place) : null,
          ),
          const SizedBox(height: 16),
          Container(
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: const Color(0xFFFFFBEB),
              borderRadius: BorderRadius.circular(12),
            ),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Icon(Icons.warning_amber_rounded, size: 18, color: Color(0xFF92400E)),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    'For a real emergency, call your local emergency services now. NAAMPATA Requests are not an emergency service.',
                    style: t.bodySmall?.copyWith(color: const Color(0xFF92400E)),
                  ),
                ),
              ],
            ),
          ),
          if (_apiError != null) ...[
            const SizedBox(height: 16),
            Semantics(
              liveRegion: true,
              child: Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: const Color(0xFFFEF2F2),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Text(_apiError!, style: const TextStyle(color: Color(0xFFB91C1C))),
              ),
            ),
          ],
          const SizedBox(height: 20),
          AppButton(
            label: _uploading ? 'Uploading photos…' : (_editing ? 'Save changes' : 'Post Request'),
            loading: _submitting,
            onPressed: _uploading ? null : _submit,
          ),
          const SizedBox(height: 8),
          Text(
            'Your Request is sent only to businesses that match it.',
            style: t.bodySmall?.copyWith(color: AppColors.muted),
            textAlign: TextAlign.center,
          ),
        ],
      ),
    );
  }
}
